// AAV7 rig: re-creates the Blender drivers (same names, same formulas).
// The GLB keeps Blender axes (Z up, front = -Y); `conv` turns them into three.js axes.
import * as THREE from 'three';
const V3 = THREE.Vector3, rad = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp;
export const APS = ['US', 'DE', 'IL', 'EU', 'RU', 'UA'];
const SHOES = 85, HALF = 1.305;

export class Vehicle {
  constructor(gltf, rig, mats) {
    this.rig = rig; this.mats = mats;
    this.root = new THREE.Group();
    const conv = new THREE.Group(); conv.rotation.x = -Math.PI / 2; this.root.add(conv); this.conv = conv;
    this.ch = new THREE.Group(); this.ch.rotation.order = 'ZYX'; conv.add(this.ch);
    // current control values, and the values they ease towards
    this.c = { turret_yaw: 0, gun_pitch: 0, ramp_open: 0, ramp_door: 0, bowplane_open: 0, engine_grille: 0, hatch_driver: 0, hatch_commander: 0, hatch_gunner: 0, hatch_troopcmdr: 0, cargo_hatch_L: 0, cargo_hatch_R: 0, jet_deflector_L: 0, jet_deflector_R: 0, steer: 0, throttle: 0, brake: 0, gear: 0, park_brake: 0, antenna_tilt: 0, aps_deploy: 0, aps_yaw_L: 0, aps_yaw_R: 0 };
    this.t = { ...this.c };
    this.rate = { turret_yaw: 45, gun_pitch: 30, aps_yaw_L: 240, aps_yaw_R: 240, steer: 3, throttle: 4, brake: 5, gear: 3, ramp_open: .33, bowplane_open: .4, engine_grille: .6 };
    this.travel = { L: 0, R: 0 }; this.fan = 0; this.fanSpeed = 1;
    this.m2 = 0; this.mk = 0; this.aps = 0;
    this.susp = { L: new Float32Array(6), R: new Float32Array(6) };
    this.heave = this.pitch = this.roll = 0; this.vh = this.vp = this.vr = 0;
    this.p = {}; this.base = {};
    const src = {}; gltf.scene.traverse(o => { if (o.name.startsWith('P_')) src[o.name.slice(2)] = o; });
    for (const o of Object.values(src)) o.traverse(m => { if (m.isMesh) { m.material = mats[m.material.name] || m.material; m.castShadow = m.receiveShadow = true; } });
    const loose = n => /^(RoadWheel|Sprocket|Idler|ReturnRoller|TrackShoe)$/.test(n) || n.startsWith('Src_');
    this.src = src;
    for (const [n, o] of Object.entries(src)) {
      if (loose(n)) continue;
      const par = rig.parts[n].parent; (par ? src[par] : this.ch).add(o);
      o.rotation.order = 'ZYX'; this.p[n] = o; this.base[n] = o.position.clone();
    }
    this.apsParts = APS.map(k => Object.keys(this.p).filter(n => n.startsWith('APS_' + k)).map(n => this.p[n]));
    this.wheels = [];
    const wheel = (name, side, y, z, r, arm) => {
      const s = side === 'L' ? 1 : -1, g = new THREE.Group(), m = src[name].clone();
      m.position.set(0, 0, 0); m.rotation.set(0, 0, s < 0 ? Math.PI : 0); g.add(m);
      const par = arm ? this.p[arm] : this.ch; g.position.set(s * HALF, y, z); if (arm) g.position.sub(par.position);
      par.add(g); this.wheels.push({ g, r, side });
    };
    const Y = rig.YC;
    for (const s of ['L', 'R']) {
      rig.WY.forEach((y, i) => wheel('RoadWheel', s, y, rig.RWZ, .33, `Arm_${s}${i + 1}`));
      wheel('Sprocket', s, rig.spr[0] - Y, rig.spr[1], .2668); wheel('Idler', s, rig.iy - Y, .74, .30);
      wheel('ReturnRoller', s, 4.64 - Y, .90, .15); wheel('ReturnRoller', s, 6.37 - Y, .90, .15);
    }
    const mesh = n => { let r; src[n].traverse(m => { if (m.isMesh) r ||= m; }); return r; };
    const inst = (n, k, par) => { const m = mesh(n), i = new THREE.InstancedMesh(m.geometry, m.material, k); i.frustumCulled = false; i.castShadow = i.receiveShadow = true; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); par.add(i); return i; };
    this.inst = inst;
    this.shoes = inst('TrackShoe', SHOES * 2, this.ch);
    // track path resampled evenly
    this.path = resample(rig.track, 420);
    // ammunition belts, in turret space
    const tur = new V3(...rig.turret);
    const belt = (pts, pitch, n) => { const p = pts.map(q => new V3(...q).sub(tur)), c = polyline(p), k = Math.floor(c.len / pitch), im = inst(n, k, this.p.Turret); im.castShadow = false; return { c, pitch, k, im }; };
    this.b50 = belt(rig.belt50, .0245, 'Src_Cart50'); this.b40 = belt(rig.belt40, .047, 'Src_Cart40');
    this.eject50 = new V3(...rig.E50).sub(tur); this.eject40 = new V3(...rig.E40).sub(tur);
    this.flash = { m2: this.p.Flash_M2, mk: this.p.Flash_MK19 };
    this.moved = true; this.lastBelt = -1;
  }
  setAPS(k) { this.aps = k; this.apsParts.forEach((ps, i) => ps.forEach(o => o.visible = i + 1 === k)); }
  // contact(side,i) -> ground height under that wheel, relative to the root origin
  ride(dt, contact, extra = {}) {
    const { rig } = this, W = rig.WY, n = Math.min(4, Math.max(1, Math.ceil(dt / .012))), h = dt / n;
    const SS = W.reduce((a, y) => a + y * y, 0) * 2, g = {}; for (const s of 'LR') g[s] = W.map((_, i) => contact(s, i));
    for (let k = 0; k < n; k++) {
      let F = 0, P = 0, R = 0, gr = 0;
      for (const s of 'LR') for (let i = 0; i < 6; i++) {
        const x = s === 'L' ? HALF : -HALF, y = W[i], raw = g[s][i] - (this.heave + this.pitch * y - this.roll * x);
        let f = clamp(raw, -.13, .17); if (raw > -.13) gr += 1 / 12; if (raw > .15) f += (raw - .15) * 4;
        this.susp[s][i] = clamp(raw, -.13, .17); F += f / 12; P += f * y / SS; R -= f * x / (12 * HALF * HALF);
      }
      // Hanging wheels carry no load. The wheel stations are not symmetric about the centre, so counting them would tip the hull.
      const off = extra.water !== undefined ? 1 - Math.min(1, gr * 3) : 0; P *= 1 - off; R *= 1 - off;
      const float = extra.water !== undefined ? Math.max(0, extra.water - this.heave) : 0; // depth of the hull reference below the surface
      const buoy = float > 0 ? 11.5 * Math.min(1.6, float / extra.wl) : 0, wet = Math.min(1, float / extra.wl || 0);
      this.vh += (90 * F + buoy - this.vh * (7 + 4 * wet)) * h;
      this.vp += (70 * P - this.vp * (6 + 7 * wet * off) + (extra.pitchAcc || 0) + wet * (14 + 28 * off) * ((extra.trimP || 0) - this.pitch)) * h;
      this.vr += (70 * R - this.vr * (6 + 7 * wet * off) + (extra.rollAcc || 0) + wet * (14 + 28 * off) * ((extra.trimR || 0) - this.roll)) * h;
      this.heave += this.vh * h; this.pitch = clamp(this.pitch + this.vp * h, -.6, .6); this.roll = clamp(this.roll + this.vr * h, -.5, .5);
    }
    this.wet = Math.min(1, (extra.water !== undefined ? Math.max(0, extra.water - this.heave) : 0) / (extra.wl || 1));
  }
  update(dt) {
    const { p, c, t, rig, base } = this;
    for (const k in t) { const r = (this.rate[k] || .75) * dt, d = t[k] - c[k]; c[k] = Math.abs(d) <= r ? t[k] : c[k] + Math.sign(d) * r; }
    const e = v => v * v * (3 - 2 * v);
    this.ch.position.z = this.heave; this.ch.rotation.set(this.pitch, this.roll, 0);
    p.Turret.rotation.z = rad(c.turret_yaw); p.Guns.rotation.x = -rad(c.gun_pitch); p.GunnerYoke.rotation.x = rad(c.gun_pitch) * .35;
    p.Ramp.rotation.x = -rad(95.5) * e(c.ramp_open); p.BowPlane.rotation.x = -rad(169) * e(c.bowplane_open);
    p.Hatch_Driver.rotation.x = -rad(112) * e(c.hatch_driver); p.Hatch_Commander.rotation.x = -rad(112) * e(c.hatch_commander); p.Hatch_Gunner.rotation.x = -rad(112) * e(c.hatch_gunner);
    p.Hatch_TroopCmdr.rotation.y = rad(108) * e(c.hatch_troopcmdr); p.EngineGrille.rotation.x = -rad(75) * e(c.engine_grille);
    for (const k of [1, 2]) { p['CargoHatch_L' + k].rotation.y = rad(165) * e(c.cargo_hatch_L); p['CargoHatch_R' + k].rotation.y = -rad(165) * e(c.cargo_hatch_R); }
    spin(p.RampDoor, RD, -rad(115) * e(c.ramp_door)); p.JetDeflector_L.rotation.z = -rad(88) * c.jet_deflector_L; p.JetDeflector_R.rotation.z = rad(88) * c.jet_deflector_R;
    this.ax ||= new V3(...rig.ax); spin(p.SteeringWheel, this.ax, -rad(120) * c.steer);
    p.Pedal_Throttle.rotation.x = rad(14) * c.throttle; p.Pedal_Brake.rotation.x = rad(14) * c.brake; p.GearLever.rotation.x = rad(30) * c.gear; p.ParkBrake.rotation.x = -rad(28) * c.park_brake;
    this.fan += dt * this.fanSpeed * 5; p.CoolingFan.rotation.z = this.fan * 6.28318;
    spin(p.Handwheel_Traverse, HT, rad(c.turret_yaw) * 12); spin(p.Handwheel_Elevation, HE, rad(c.gun_pitch) * 24);
    p.Antenna_L.rotation.x = p.Antenna_R.rotation.x = rad(78) * c.antenna_tilt; p.Antenna_Turret.rotation.x = -rad(78) * c.antenna_tilt;
    const fr = this.m2 % 1; p.M2_Barrel.position.y = base.M2_Barrel.y + (this.m2 > 0 && fr > .001 ? .03 * Math.max(0, 1 - 3 * fr) : 0);
    if (this.aps === 3) { p.APS_IL_Launcher_L.rotation.z = rad(c.aps_yaw_L); p.APS_IL_Launcher_R.rotation.z = rad(c.aps_yaw_R); }
    if (this.aps === 4) { p.APS_EU_Launcher_L.rotation.z = rad(c.aps_yaw_L); p.APS_EU_Launcher_R.rotation.z = rad(c.aps_yaw_R); }
    if (this.aps === 6) for (const [n, d] of rig.UM) p[n].position.set(base[n].x + d[0] * .19 * c.aps_deploy, base[n].y + d[1] * .19 * c.aps_deploy, base[n].z + d[2] * .19 * c.aps_deploy);
    for (const s of 'LR') for (let i = 0; i < 6; i++) p[`Arm_${s}${i + 1}`].rotation.x = Math.asin(clamp(Math.sin(rig.A0) + this.susp[s][i] / rig.AL, -.95, .95)) - rig.A0;
    for (const w of this.wheels) w.g.rotation.x = this.travel[w.side] / w.r % 6.2831853;
    this.track(); this.belts();
    this.root.updateMatrixWorld(true);
    for (const s of 'LR') { this.aim(p['RampCyl_' + s], p['RampRod_' + s], true); for (const i of [1, 2, 6]) this.aim(p[`DamperUp_${s}${i}`], p[`DamperLo_${s}${i}`]); }
  }
  // ram rods live in chassis space in the GLB but follow the ramp: carry the pivot with it
  aim(cyl, rod, ram) {
    if (ram) { const R = this.p.Ramp, o = this.base[rod.name.slice(2)]; rod.position.copy(o).sub(R.position).applyAxisAngle(XA, R.rotation.x).add(R.position); rod.updateMatrixWorld(); }
    const a = cyl.getWorldPosition(A), b = rod.getWorldPosition(B), d = D.copy(b).sub(a).normalize();
    for (const [o, up] of [[cyl, -1], [rod, -1]]) { Q.copy(o.parent.getWorldQuaternion(Q2)).invert(); o.quaternion.setFromUnitVectors(T.set(0, 0, up), E3.copy(d).applyQuaternion(Q)); o.updateMatrixWorld(); }
  }
  track() {
    const { rig, path } = this, n = path.length, M = this.shoes.instanceMatrix.array;
    let q = 0;
    for (const s of 'LR') {
      const W = this.susp[s], py = PY, pz = PZ, L = PL; let len = 0;
      for (let i = 0; i <= n; i++) {
        const a = path[i % n]; let z = a[1];
        if (z < .62) for (let k = 0; k < 6; k++) { const d = a[0] - rig.WY[k], t = 1 - Math.max(d / (k === 5 ? rig.DR : rig.DS), -d / (k === 0 ? rig.DF : rig.DS)); if (t > 0) z += t * W[k]; }
        py[i] = a[0]; pz[i] = z; if (i) len += Math.hypot(py[i] - py[i - 1], pz[i] - pz[i - 1]); L[i] = len;
      }
      const tr = this.travel[s], x = s === 'L' ? HALF : -HALF; let j = 0, st = ((tr % len) + len) % len, seg = len / SHOES, first = st % seg;
      for (let k = 0; k < SHOES; k++) {
        const u = first + k * seg; while (L[j + 1] < u && j < n - 1) j++;
        const f = (u - L[j]) / (L[j + 1] - L[j] || 1), dy = py[j + 1] - py[j], dz = pz[j + 1] - pz[j], h = Math.hypot(dy, dz) || 1, co = dy / h, si = dz / h;
        M[q] = 1; M[q + 1] = M[q + 2] = M[q + 3] = M[q + 4] = 0; M[q + 5] = co; M[q + 6] = si; M[q + 7] = M[q + 8] = 0; M[q + 9] = -si; M[q + 10] = co; M[q + 11] = 0;
        M[q + 12] = x; M[q + 13] = py[j] + dy * f; M[q + 14] = pz[j] + dz * f; M[q + 15] = 1; q += 16;
      }
    }
    this.shoes.instanceMatrix.needsUpdate = true;
  }
  belts() {
    const key = this.m2 + this.mk * 1e4; if (key === this.lastBelt) return; this.lastBelt = key;
    for (const [b, r] of [[this.b50, this.m2], [this.b40, this.mk]]) {
      const f = 1 - (r % 1); for (let i = 0; i < b.k; i++) { b.c.at((i + f) * b.pitch, A); Mx.makeTranslation(A.x, A.y, A.z); b.im.setMatrixAt(i, Mx); }
      b.im.instanceMatrix.needsUpdate = true;
    }
  }
  // world position / direction helpers; coordinates are Blender chassis or part coordinates
  world(part, x, y, z, out = new V3()) { return (part ? this.p[part] : this.ch).localToWorld(out.set(x, y, z)); }
  dir(part, x, y, z, out = new V3()) { return out.set(x, y, z).transformDirection((part ? this.p[part] : this.ch).matrixWorld); }
}
const RD = new V3(0, .158, .987).normalize(), HT = new V3(-.8, .3, .5).normalize(), HE = new V3(0, .9, .4).normalize(), XA = new V3(1, 0, 0);
const A = new V3(), B = new V3(), D = new V3(), T = new V3(), E3 = new V3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Mx = new THREE.Matrix4();
const PY = new Float64Array(500), PZ = new Float64Array(500), PL = new Float64Array(500);
function spin(o, ax, a) { o.quaternion.setFromAxisAngle(ax, a); }
function resample(p, n) {
  const L = [0]; for (let i = 1; i <= p.length; i++) { const a = p[i - 1], b = p[i % p.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const out = []; let j = 0; for (let i = 0; i < n; i++) { const u = L[p.length] * i / n; while (L[j + 1] < u) j++; const f = (u - L[j]) / (L[j + 1] - L[j] || 1), a = p[j], b = p[(j + 1) % p.length]; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
  return out;
}
function polyline(p) {
  const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + p[i].distanceTo(p[i - 1]));
  return { len: L[L.length - 1], at(u, o) { let j = 0; while (j < p.length - 2 && L[j + 1] < u) j++; return o.lerpVectors(p[j], p[j + 1], (u - L[j]) / (L[j + 1] - L[j] || 1)); } };
}
