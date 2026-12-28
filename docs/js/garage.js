// The garage: raw geometry exported from the Blender file, lit by lightmaps baked in Cycles.
// Node names and pivots match the .blend; crane and robots use the same formulas as its drivers.
import * as THREE from 'three';
const V3 = THREE.Vector3, ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = THREE.MathUtils.clamp, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const GTEX = ['lm_floor', 'lm_room', 'lm_props', 'floor_c', 'floor_r', 'atlas', 'atlase', 'grunge'];
export const ZONES = {
  crane: ['天車', '雙樑橋式天車，吊著整組動力包'], parts: ['備品區', '負重輪、主動輪、惰輪、托帶輪、履帶片、扭力桿、避震器、空氣濾芯與軟管'], engine: ['動力包檢修', '翻轉式引擎架、吊掛架、傳動箱、測試台與排煙臂'], tools: ['工具室', '抽屜工具櫃、工具牆、電動工具、虎鉗與齒輪'],
  machine: ['機工區', '加工中心、油壓機、鑽床、車床、焊接台、空壓機與零件清洗槽'], diag: ['診斷站', '整車檢測牆、三座操作台與伺服器機櫃'], robot: ['機械手臂', '兩具六軸手臂，前端為光學掃描頭'], lift: ['搬運與登車', '堆高機、登車平台、油壓升降台'], door: ['主廠門', '寬 8 公尺的捲門，門面為車號 651'],
};
// world-space views (three.js axes: x = vehicle left, y up, z = towards the bow side)
export const GVIEWS = {
  gall: { n: '全景', w: 1, o: [1, 2.2, -1], az: -.80, el: .15, d: 19 }, gcrane: { n: '天車', w: 1, z: 'crane', o: [14.4, 2.7, -13], az: -.85, el: .06, d: 8.6 }, gparts: { n: '備品區', w: 1, z: 'parts', o: [19.6, 1.9, 4.6], az: -1.25, el: .07, d: 9.5 }, gtools: { n: '工具室', w: 1, z: 'tools', o: [-20.4, 1.35, 8.4], az: 1.25, el: .1, d: 6.6 },
  gmach: { n: '機工區', w: 1, z: 'machine', o: [-20, 1.4, -3.2], az: 1.2, el: .1, d: 8.4 }, gengine: { n: '動力包', w: 1, z: 'engine', o: [11.9, 1.05, -11.6], az: -.5, el: .22, d: 4.8 }, gdiag: { n: '診斷站', w: 1, z: 'diag', o: [0, 3.1, 20.4], az: 2.8, el: .02, d: 11.2 }, grobot: { n: '機械手臂', w: 1, z: 'robot', o: [-8.2, 1.7, -3.2], az: -.9, el: .1, d: 5.6 },
};
export function buildGarage(R, J, T, vehMats) {
  const g = new THREE.Group(), conv = new THREE.Group(); conv.rotation.x = -Math.PI / 2; g.add(conv);
  const U = { env: { value: null }, dim: { value: 1 }, lamp: { value: 1 } }, raw = Uint8Array.from(atob(J.bin), c => c.charCodeAt(0)).buffer, cache = {};
  const C = THREE.ShaderChunk, sub = (s, a, b) => { if (!s.includes(a)) console.warn('shader chunk changed:', a); return s.replace(a, b); };
  // Baked light replaces the moving sun and the diffuse part of the environment; reflections are box-projected onto the hall.
  const begin = sub(C.lights_fragment_begin, 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color = vec3( 0.0 );');
  const maps = sub(sub(C.lights_fragment_maps, 'iblIrradiance += getIBLIrradiance( geometryNormal );', ''), 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * smoothstep( 0.0, 1.6, dot( lightMapIrradiance, vec3( .33 ) ) );');
  const envp = sub(C.envmap_physical_pars_fragment, 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix ); { vec3 q = max( ( vec3( 22., 11., 22. ) - vGW ) / reflectVec, ( vec3( -22., -.12, -22. ) - vGW ) / reflectVec ); reflectVec = vGW + reflectVec * min( min( q.x, q.y ), q.z ) - vec3( 0., 2.2, 0. ); }');
  function patch(m, extra) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { gDim: U.dim, gLamp: U.lamp }, extra?.uniforms);
      s.vertexShader = sub(s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;'), '#include <project_vertex>', '#include <project_vertex>\nvGW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      let f = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;uniform float gDim,gLamp;' + (extra?.pars || '')).replace('#include <envmap_physical_pars_fragment>', envp).replace('#include <lights_fragment_begin>', begin).replace('#include <lights_fragment_maps>', maps.replace('* lightMapIntensity', '* lightMapIntensity * gDim'));
      for (const [a, b] of extra?.rep || []) f = sub(f, a, b); s.fragmentShader = f;
    }; m.customProgramCacheKey = () => 'garage' + (extra?.key || ''); return m;
  }
  function material(name, lm) {
    const k = name + lm; if (cache[k]) return cache[k]; const L = { lightMap: T['lm_' + lm], lightMapIntensity: 8 * Math.PI, side: THREE.DoubleSide }; let m;
    if (name.startsWith('M_AAV7')) { const v = vehMats[name]; m = patch(new THREE.MeshStandardMaterial({ ...L, map: v.map, roughnessMap: v.roughnessMap, metalnessMap: v.metalnessMap, aoMap: v.aoMap, normalMap: v.normalMap, metalness: 1, roughness: 1 })); return cache[k] = m; }
    const q = J.mats[name], col = new THREE.Color().setRGB(...q.c), n = name.slice(3);
    if (q.e && n !== 'atlas') { m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true, side: THREE.DoubleSide }); m.userData.base = col.clone().multiplyScalar(q.e); m.userData.lamp = n === 'led' || n === 'led2'; m.color.copy(m.userData.base); return cache[k] = m; }
    L.color = col; L.roughness = q.r; L.metalness = q.m;
    if (n === 'floor') m = patch(new THREE.MeshStandardMaterial({ ...L, map: T.floor_c, roughnessMap: T.floor_r }));
    else if (n === 'atlas') m = patch(new THREE.MeshStandardMaterial({ ...L, map: T.atlas }), { key: 'a', uniforms: { gE: { value: T.atlase } }, pars: 'uniform sampler2D gE;', rep: [['#include <emissivemap_fragment>', 'float gem = texture2D( gE, vMapUv ).r; totalEmissiveRadiance = diffuseColor.rgb * gem * 1.35; diffuseColor.rgb *= 1.0 - gem * .7;']] });
    else if (n === 'glass' || n === 'rubber') m = patch(new THREE.MeshStandardMaterial(L));
    else m = patch(new THREE.MeshStandardMaterial({ ...L, map: T.grunge }), { key: 'g', rep: [['#include <map_fragment>', 'vec4 gr = texture2D( map, vMapUv ); diffuseColor.rgb *= gr.r;'], ['#include <roughnessmap_fragment>', 'float roughnessFactor = min( 1.0, roughness / .68 * gr.g );']] });
    return cache[k] = m;
  }
  const N = { static: conv };
  for (const n of J.nodes) { const o = new THREE.Group(); o.name = n.n; o.applyMatrix4(new THREE.Matrix4().fromArray(n.m)); N[n.n] = o; }
  for (const n of J.nodes) (n.par ? N[n.par] : conv).add(N[n.n]);
  for (const p of J.prims) {
    const n = p.nv, P = new Uint16Array(raw, p.p, n * 3), A = new Float32Array(n * 3), Q = new Uint16Array(raw, p.u, n * 2), B = new Float32Array(n * 2), geo = new THREE.BufferGeometry();
    for (let i = 0; i < n * 3; i++) A[i] = P[i] / 65535 * p.ps[i % 3] + p.pl[i % 3]; for (let i = 0; i < n; i++) { B[i * 2] = Q[i * 2] / 65535 * p.us[0] + p.ul[0]; B[i * 2 + 1] = 1 - (Q[i * 2 + 1] / 65535 * p.us[1] + p.ul[1]); }
    const lm = new Uint16Array(raw, p.l, n * 2).slice(); for (let i = 1; i < lm.length; i += 2) lm[i] = 65535 - lm[i];
    geo.setAttribute('position', new THREE.BufferAttribute(A, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(B, 2)); geo.setAttribute('uv1', new THREE.BufferAttribute(lm, 2, true)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(raw, p.n, n * 4).slice(), 4, true)); geo.setIndex(new THREE.BufferAttribute(p.w ? new Uint32Array(raw, p.i, p.ni).slice() : new Uint16Array(raw, p.i, p.ni).slice(), 1));
    const m = new THREE.Mesh(geo, material(p.mat, p.lm)); m.userData.lm = p.lm; N[p.node].add(m);
  }
  // turntable: moves with the vehicle, so it is lit live and receives its shadow
  const std = (c, r = .8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), disc = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.35, .12, 128), std(0x2e3131, .38, .1)); top.position.y = -.06; top.receiveShadow = true; disc.add(top);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.28, .028, 8, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .03, .05) })); ring.position.y = -.015; disc.add(ring);
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const x = cv.getContext('2d'); x.translate(512, 512); x.fillStyle = 'rgba(232,226,210,.8)'; for (let i = 0; i < 72; i++) { x.save(); x.rotate(i * Math.PI / 36); x.fillRect(-1.5, -500, 3, i % 9 ? 14 : 34); x.restore(); } const mt = new THREE.CanvasTexture(cv); mt.colorSpace = THREE.SRGBColorSpace; mt.anisotropy = 8;
  const mk = new THREE.Mesh(new THREE.CircleGeometry(6.1, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: mt, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 })); mk.position.y = .003; mk.receiveShadow = true; disc.add(mk); g.add(disc);
  // scan fans of the two robots
  const fan = []; for (const k of [1, 2]) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([0, -.4, 0, -.75, -3.4, 0, .75, -3.4, 0], 3)); q.setAttribute('color', new THREE.Float32BufferAttribute([1, .42, .06, 0, 0, 0, 0, 0, 0], 3)); const f = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); f.visible = false; N[`Robot${k}_J5`].add(f); fan.push(f); }
  // reflections: the hall itself, seen from the middle at 2.2 m
  const es = new THREE.Scene(), pm = new THREE.PMREMGenerator(R); es.background = new THREE.Color(.05, .055, .06); g.position.y = -2.2; es.add(g); disc.visible = false; g.updateMatrixWorld(true);
  const env = pm.fromScene(es, 0, .1, 100).texture; pm.dispose(); es.remove(g); g.position.y = 0; disc.visible = true;
  for (const m of Object.values(cache)) if (m.isMeshStandardMaterial) { m.envMap = env; m.envMapIntensity = 1; m.needsUpdate = true; }
  // ---- motion
  const S = { x: 15.1, y: 13.4, z: 4.35, scan: 0, crane: 0, robot: 0, ct: 0, night: 0, k: 1 };
  const KEY = [[0, 15.1, 13.4, 4.35], [3, 15.1, 13.4, 6.2], [9, 4.5, 10.2, 6.2], [15, -9, 15.5, 6.2], [23, 12.2, 12.4, 6.2], [26, 15.1, 13.4, 5.2], [29, 15.1, 13.4, 4.35], [31, 15.1, 13.4, 4.35]];
  function update(dt) {
    if (S.crane || S.ct > 0) { S.ct += dt; if (S.ct >= 31) S.ct = S.crane ? S.ct - 31 : 0; let i = 0; while (i < KEY.length - 2 && KEY[i + 1][0] <= S.ct) i++; const a = KEY[i], b = KEY[i + 1], k = ss(a[0], b[0], S.ct); S.x = a[1] + (b[1] - a[1]) * k; S.y = a[2] + (b[2] - a[2]) * k; S.z = a[3] + (b[3] - a[3]) * k; }
    N.Crane_Bridge.position.y = S.y; N.Crane_Trolley.position.x = S.x; N.Crane_Hook.position.z = S.z; N.Crane_Cables.scale.z = 8.7 - S.z;
    S.rk = ease(S.rk || 0, S.robot, 2, dt); S.scan += dt * .09 * S.rk; const s1 = Math.sin(6.28318 * S.scan), a2 = 12.56637 * S.scan;
    for (const [k, s] of [[1, 1], [2, -1]]) { N[`Robot${k}_J1`].rotation.z = s * Math.PI / 2 + .62 * s * s1; N[`Robot${k}_J2`].rotation.x = .30 + .16 * Math.sin(a2); N[`Robot${k}_J3`].rotation.x = .34 - .22 * Math.sin(a2 + .6); N[`Robot${k}_J5`].rotation.x = .12 + .10 * Math.sin(a2 + .6); const f = fan[k - 1]; f.visible = S.rk > .1; f.rotation.x = Math.sin(S.scan * 60) * .35; f.material.opacity = .55 * S.rk; }
    S.k = ease(S.k, S.night ? .26 : 1, 3, dt); U.dim.value = S.k; for (const m of Object.values(cache)) if (m.userData.lamp) m.color.copy(m.userData.base).multiplyScalar(S.k); else if (m.isMeshStandardMaterial) m.envMapIntensity = .25 + .75 * S.k;
  }
  // which work area does a ray hit?  boxes come from the Blender objects
  const bx = Object.entries(J.box).map(([k, [a, b]]) => [k, new THREE.Box3(new V3(a[0], a[2], -b[1]), new V3(b[0], b[2], -a[1]))]), sph = new THREE.Sphere(new V3(0, 1.5, 0), 3.6), h = new V3();
  function pick(ray) { if (ray.intersectSphere(sph, h)) return null; let best = null, bd = 1e9; for (const k of [1, 2]) { N[`Robot${k}_J1`].getWorldPosition(h); h.y = 1.3; if (ray.distanceToPoint(h) < .8) { const d = h.distanceTo(ray.origin); if (d < bd) { bd = d; best = 'robot'; } } } for (const [k, b] of bx) { if (b.containsPoint(ray.origin) || !ray.intersectBox(b, h)) continue; const d = h.distanceTo(ray.origin); if (d < bd) { bd = d; best = k; } } N.Crane_Hook.getWorldPosition(h); if (ray.distanceToPoint(h) < 1.3 && h.distanceTo(ray.origin) < bd + 2) best = 'crane'; return best; }
  update(0); return { g, disc, env, S, N, update, pick, mats: cache };
}
