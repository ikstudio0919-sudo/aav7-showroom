// particles, casings, tracers and sound
import * as THREE from 'three';
const V3 = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a);
export class Particles {
  constructor(scene, n = 2600) {
    this.n = n; this.i = 0; this.p = []; const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.siz = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('siz', new THREE.BufferAttribute(this.siz, 1));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { h: { value: 800 } },
      vertexShader: 'attribute vec4 col;attribute float siz;varying vec4 c;uniform float h;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(600.,siz*h/max(.05,-p.z));if(siz<=0.)gl_Position=vec4(2.,2.,2.,1.);}',
      fragmentShader: 'varying vec4 c;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float a=pow(1.-d,1.4);gl_FragColor=vec4(c.rgb,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor=vec4(gl_FragColor.rgb*a*abs(c.a),a*max(c.a,0.));}' });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 5; scene.add(this.o);
    for (let i = 0; i < n; i++) this.p.push({ life: 0, v: new V3() });
  }
  // o: {p,v,size,grow,life,color:[r,g,b],a,add,grav,drag}
  emit(o) {
    const i = this.i = (this.i + 1) % this.n, q = this.p[i]; q.v.copy(o.v || ZERO); q.life = q.max = o.life; q.size = o.size; q.grow = o.grow || 0; q.a = o.a ?? 1; q.add = o.add; q.grav = o.grav || 0; q.drag = o.drag || 0; q.floor = o.floor;
    this.pos.set([o.p.x, o.p.y, o.p.z], i * 3); this.col.set([...o.color, 0], i * 4); this.live = true;
  }
  update(dt) {
    if (!this.live) return; let any = false;
    for (let i = 0; i < this.n; i++) {
      const q = this.p[i]; if (q.life <= 0) { this.siz[i] = 0; continue; } any = true; q.life -= dt; const k = 1 - q.life / q.max, j = i * 3, d = Math.exp(-q.drag * dt);
      q.v.multiplyScalar(d); q.v.y -= q.grav * dt; this.pos[j] += q.v.x * dt; this.pos[j + 1] += q.v.y * dt; this.pos[j + 2] += q.v.z * dt; if (q.floor !== undefined && this.pos[j + 1] < q.floor) { this.pos[j + 1] = q.floor; q.v.y = 0; }
      this.siz[i] = q.life > 0 ? q.size + q.grow * Math.sqrt(k) : 0; const a = q.a * (q.add ? 1 : Math.min(1, k * 8)) * (1 - k); this.col[i * 4 + 3] = q.add ? -a : a;
    }
    const g = this.o.geometry.attributes; g.position.needsUpdate = g.col.needsUpdate = g.siz.needsUpdate = true; this.live = any;
  }
  puff(p, dir, n, o) { for (let i = 0; i < n; i++) this.emit({ ...o, p: T1.copy(p).add(T2.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(o.jit || .05)), v: T3.copy(dir).multiplyScalar(rnd(.4, 1)).add(T2.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(o.spread || .5)), life: o.life * rnd(.6, 1.2) }); }
  boom(p, s = 1) {
    this.puff(p, UP, 22, { color: [.17, .16, .15], a: .34, size: .5 * s, grow: 3.2 * s, life: 2.4, spread: 4.5 * s, drag: 2.6, jit: .3 * s });
    this.puff(p, ZERO, 9, { color: [1.7, .55, .10], a: .42, add: true, size: .5 * s, grow: 2.2 * s, life: .42, spread: 4 * s, drag: 5, jit: .25 * s });
    this.puff(p, ZERO, 3, { color: [3, 2, .9], a: .6, add: true, size: .8 * s, grow: 1.2 * s, life: .12, spread: 1 });
    this.puff(p, UP, 40, { color: [4, 1.6, .35], add: true, size: .06 * s, life: .8, spread: 13 * s, grav: 9, drag: .8 });
  }
}
const ZERO = new V3(), UP = new V3(0, 1, 0), T1 = new V3(), T2 = new V3(), T3 = new V3(), M = new THREE.Matrix4(), Qa = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new V3(1, 1, 1);

export class Casings {
  constructor(vehicle, scene, name, n) {
    this.im = vehicle.inst(name, n, scene); this.n = n; this.i = 0; this.q = []; M.makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) { this.q.push({ on: 0, p: new V3(), v: new V3(), r: new V3(), w: new V3() }); this.im.setMatrixAt(i, M); } this.veh = vehicle;
  }
  add(p, v) { const c = this.q[this.i = (this.i + 1) % this.n]; c.on = 1; c.t = 0; c.p.copy(p); c.v.copy(v); c.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); c.w.set(rnd(-22, 22), rnd(-9, 9), rnd(-22, 22)); }
  shift(d) { for (const c of this.q) c.p.add(d); }
  clear() { for (const c of this.q) c.on = 1, c.p.y = -999; }
  update(dt, ground) {
    let ch = false;
    for (let i = 0; i < this.n; i++) {
      const c = this.q[i]; if (c.on !== 1) continue; ch = true; c.t += dt; c.v.y -= 9.81 * dt; c.p.addScaledVector(c.v, dt); c.r.addScaledVector(c.w, dt);
      const l = this.veh.ch.worldToLocal(T1.copy(c.p)), deck = Math.abs(l.x) < 1.35 && l.y > -3.0 && l.y < 3.7 && l.z > 2.3 && l.z < 2.64, gy = ground(c.p.x, c.p.z) + .014;
      const hit = deck && c.v.y < 0 ? (c.p.y += 2.64 - l.z, 1) : c.p.y < gy ? (c.p.y = gy, 2) : 0;
      if (hit) { c.v.y = Math.abs(c.v.y) * .35; c.v.x *= .6; c.v.z *= .6; c.w.multiplyScalar(.45); if (hit === 1) c.v.x += Math.sign(l.x) * .25; if (c.v.length() < .35) { c.w.set(0, 0, 0); if (hit === 2) c.on = 2; } }
      Qa.setFromEuler(E.set(c.r.x, c.r.y, c.r.z)); this.im.setMatrixAt(i, M.compose(c.p, Qa, ONE));
    }
    if (ch) this.im.instanceMatrix.needsUpdate = true;
  }
}
export class Tracers {
  constructor(scene) { this.q = []; this.scene = scene; this.g = new THREE.CylinderGeometry(.011, .011, 1, 6).rotateX(Math.PI / 2); this.m = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3.2, .8) }); this.gm = new THREE.MeshStandardMaterial({ color: 0x3b4030, roughness: .7 }); this.gg = new THREE.CapsuleGeometry(.033, .11, 4, 8).rotateX(Math.PI / 2); }
  fire(p, v, o = {}) { const m = new THREE.Mesh(o.grenade ? this.gg : this.g, o.grenade ? this.gm : this.m); if (!o.grenade) m.scale.z = 2.2; m.position.copy(p); if (!o.grenade) m.position.addScaledVector(v, 1.6 / v.length()); m.visible = o.visible !== false; this.scene.add(m); this.q.push({ m, v: v.clone(), t: 0, g: o.g ?? 3, life: o.life || 2.2, end: o.end, room: o.room }); }
  shift(d) { for (const b of this.q) b.m.position.add(d); }
  update(dt, test) {
    this.q = this.q.filter(b => {
      b.t += dt; b.v.y -= b.g * dt; const a = T1.copy(b.m.position); b.m.position.addScaledVector(b.v, dt); b.m.lookAt(T2.copy(b.m.position).add(b.v));
      const hit = test(a, b.m.position, b); if (hit || b.t > b.life) { b.end && b.end(b.m.position, hit); this.scene.remove(b.m); return false; } return true;
    });
  }
}
export class Sound {
  on = false;
  start() {
    if (!this.ac) {
      const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)(), n = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
      this.out = ac.createGain(); this.out.gain.value = .5; this.out.connect(ac.destination);
      const f = this.f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; const g = this.eg = ac.createGain(); g.gain.value = 0; f.connect(g).connect(this.out);
      this.osc = [1, .5, 1.51].map(k => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.k = k; o.connect(f); o.start(); return o; });
      const s = ac.createBufferSource(); s.buffer = n; s.loop = true; const ng = ac.createGain(); ng.gain.value = .5; s.connect(ng).connect(f); s.start();
    } this.ac.resume(); this.on = true;
  }
  stop() { this.on = false; this.ac?.suspend(); }
  engine(rpm, load) { if (!this.on) return; const t = this.ac.currentTime; for (const o of this.osc) o.frequency.setTargetAtTime(rpm / 60 * 2 * o.k, t, .08); this.f.frequency.setTargetAtTime(160 + load * 500 + rpm * .08, t, .1); this.eg.gain.setTargetAtTime(.10 + load * .14, t, .1); }
  bang(freq = 900, len = .16, vol = .7) { if (!this.on) return; const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq * 3, t); f.frequency.exponentialRampToValueAtTime(freq * .15, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len * 1.6); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * .5, len * 2); }
}
