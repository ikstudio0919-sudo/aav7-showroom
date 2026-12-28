import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Vehicle } from './rig.js';
import { beach, height, wave } from './world.js';
import { buildGarage, GTEX, GVIEWS, ZONES } from './garage.js';
import { Particles, Casings, Tracers, Sound } from './fx.js';
import { APSD, dataHTML } from './data.js';
const $ = i => document.getElementById(i), V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a), ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const VLAND = 100 / 3.6, VSEA = 15 * .514444, WL = 1.56;           // user-set limits: 100 km/h on land, 15 knots afloat
const touch = matchMedia('(pointer:coarse)').matches, low = touch || Math.min(innerWidth, innerHeight) < 600;
if (touch) document.body.classList.add('touch');
$('data').innerHTML = dataHTML();

const R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio, low ? 1.5 : 1.75)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.AgXToneMapping; R.toneMappingExposure = 1.12; R.localClippingEnabled = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .04, 6000);
const sun = new THREE.DirectionalLight(0xfff4e4, 2.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 60 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; scene.add(sun, sun.target);
const inL = new THREE.PointLight(0xfff0d8, 0, 6, 1.6), fl = new THREE.PointLight(0xff9a45, 0, 14, 1.8); scene.add(fl);

// ------------------------------------------------ loading
let done = 0, total = 1; const bar = () => { $('lb').style.width = Math.min(100, done / total * 100) + '%'; $('lt').textContent = `正在載入車輛與車庫 ${(done / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`; };
async function get(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); const rd = r.body.getReader(), c = []; for (;;) { const { done: d, value } = await rd.read(); if (d) break; c.push(value); done += value.length; bar(); } return new Blob(c); }
const SETS = ['HULL', 'DECK', 'EAAK', 'TURRET', 'RUN', 'INTERIOR', 'COCKPIT', 'TURINT', 'ENGINE', 'APS'], cut = new THREE.Plane(new V3(-1, 0, 0), 99);
async function tex(set, k, srgb) { const q = low ? '1k' : '2k', b = await get(`tex/${set}_${k ? k + '_' : ''}${q}.jpg`), i = await createImageBitmap(b, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(i); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = low ? 4 : 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; R.initTexture(t); return t; }
async function load() {
  const man = await (await fetch('manifest.json')).json(); total = man[low ? '1k' : '2k'];
  const gt = Promise.all([get('garage.json').then(b => b.text()).then(JSON.parse), ...GTEX.map(async k => [k, await tex('G_' + k, '', !/_r$|atlase|grunge/.test(k))])]);
  const [blob, rig, ...mm] = await Promise.all([get('aav7.json'), fetch('rig.json').then(r => r.json()), ...SETS.map(async s => {
    const [c, o, n] = await Promise.all([tex(s, 'c', true), tex(s, 'o'), tex(s, 'n')]);
    return ['M_AAV7_' + s, new THREE.MeshStandardMaterial({ map: c, aoMap: o, roughnessMap: o, metalnessMap: o, metalness: 1, roughness: 1, normalMap: n, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, clippingPlanes: [cut], clipShadows: false })];
  })]);
  const mats = Object.fromEntries(mm); mats.M_AAV7_FLASH = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .8, .16), transparent: true, opacity: .7, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(atob(JSON.parse(await blob.text()).glb), c => c.charCodeAt(0)).buffer, '');
  const [J, ...tt] = await gt, T = Object.fromEntries(tt); for (const k of GTEX) { if (k.startsWith('lm_')) { T[k].flipY = false; T[k].channel = 1; T[k].wrapS = T[k].wrapT = THREE.ClampToEdgeWrapping; } T[k].needsUpdate = true; }
  return { veh: new Vehicle(gltf, rig, mats), mats, J, T };
}
await document.fonts.load('400 100px "Saira Stencil One"', 'AAV7651').catch(() => {});
let veh, mats, J, T; try { ({ veh, mats, J, T } = await load()); } catch (e) { $('lt').textContent = '載入失敗，請重新整理頁面。' + e.message; throw e; }
veh.setAPS(3); const S = veh.t; scene.add(veh.root); veh.ch.add(inL);
const hall = buildGarage(R, J, T, mats); J = null; let coast = null; scene.add(hall.g);
const fx = new Particles(scene, low ? 1200 : 2600), snd = new Sound(), tr = new Tracers(scene);
const c50 = new Casings(veh, scene, 'Src_Case50', low ? 60 : 160), l50 = new Casings(veh, scene, 'Src_Link50', low ? 40 : 120), c40 = new Casings(veh, scene, 'Src_Case40', 50);

// ------------------------------------------------ state
let mode = 'show', view = 'out', t = 0, turning = !matchMedia('(prefers-reduced-motion:reduce)').matches, runV = 0, bump = 0, fireM = 0, fireG = 0, smokeN = 0, tour = null, eaak = true;
const D = { x: 46, z: 0, v: 0, yaw: -Math.PI / 2, yr: 0, wet: 0, cam: 0 }, keys = {}, stick = { x: 0, y: 0 };
const ground = (x, z) => mode === 'drive' ? height(x, z) : Math.hypot(x, z) < 6.25 ? 0 : -.12;
let mt; function say(s, ms = 2600) { $('msg').textContent = s; $('msg').classList.add('s'); clearTimeout(mt); mt = setTimeout(() => $('msg').classList.remove('s'), ms); }

// ------------------------------------------------ cameras. Orbit views: target in vehicle axes (x left, y up, z forward). Seats: eye in Blender part axes.
const VIEWS = {
  out: { n: '外觀', o: [0, 1.55, .1], az: .72, el: .20, d: 12.6 }, rear: { n: '車尾', o: [0, 1.4, -2.2], az: 2.6, el: .16, d: 9.5, s: { ramp_open: 1 } }, top: { n: '俯視', o: [0, 1.5, 0], az: .5, el: .95, d: 13 },
  gun: { n: '武器', o: [-.85, 3.0, 1.2], az: -.75, el: .22, d: 4.6 }, run: { n: '行走裝置', o: [1.4, .7, 0], az: 1.45, el: .06, d: 6.6 }, eng: { n: '引擎艙', o: [-.27, 2.2, 1.9], az: .35, el: .72, d: 5, s: { engine_grille: 1 } },
  drv: { n: '駕駛艙', part: null, e: [.72, -1.42, 2.12], yaw: 0, p: -.22, f: 74, l: 2.2 }, cmd: { n: '車長席', part: null, e: [.42, -1.35, 2.12], yaw: 2.35, p: -.24, f: 74, l: 2.2 }, gnr: { n: '砲塔內部', part: 'Turret', e: [0, .62, .46], yaw: 0, p: -.30, f: 78, l: 2.4 },
  trp: { n: '兵員艙', part: null, e: [.42, 3.1, 1.85], yaw: .06, p: -.10, f: 74, l: 3 },
  ...GVIEWS,
};
const C = { az: .72, el: .2, d: 12.6, o: new V3(0, 1.55, .1), T: { az: .72, el: .2, d: 12.6, o: new V3(0, 1.55, .1) }, ly: 0, lp: 0, f: 38, hy: 0 };
function setView(k) {
  const q = VIEWS[k]; view = k; for (const b of [...$('views').children, ...$('gviews').children]) b.setAttribute('aria-pressed', b.dataset.k === k); if (q.z) say(ZONES[q.z][0] + '：' + ZONES[q.z][1], 5000);
  if (q.o) { const w = innerWidth < 820 ? (q.w ? 1 : 1.05) : 1; Object.assign(C.T, { az: q.az + Math.round((C.az - q.az) / 6.28318) * 6.28318, el: q.el, d: q.d * w }); C.T.o.set(...q.o); if (q.s) for (const s in q.s) setDoor(s, q.s[s]); } else { C.ly = q.yaw; C.lp = q.p; C.f = q.f; }
  if (!q.o || k === 'gun') setTurn(false);
}
const DV = ['追車', '駕駛探頭', '駕駛艙內', '武器瞄準'];
function look(dx, dy) { if (seat()) { const k = C.f / 60 * .0042; C.ly += dx * k; C.lp = clamp(C.lp + dy * k, -1.35, 1.2); } else { C.T.az -= dx * .0055; C.T.el = clamp(C.T.el + dy * .0045, -.12, 1.5); const q = VIEWS[view]; if (mode === 'show' && q.z && q.z !== 'robot') { const c = q.az + Math.round((C.T.az - q.az) / 6.28318) * 6.28318; C.T.az = clamp(C.T.az, c - 1.0, c + 1.0); C.T.el = clamp(C.T.el, -.05, .8); } } }
function zoom(k) { if (seat()) C.f = clamp(C.f * k, 20, 95); else C.T.d = clamp(C.T.d * k, 2.2, mode === 'drive' ? 40 : VIEWS[view].w ? 19 : 14); }
const seat = () => mode === 'drive' ? [null, { part: null, e: [.76, -2.16, 3.06] }, { ...VIEWS.drv, e: [.76, -1.80, 2.06] }, { part: 'Guns', e: [.03, -1.15, .62], gun: 1 }][D.cam] : VIEWS[view].o ? null : VIEWS[view];
const E1 = new V3(), E2 = new V3(), Q1 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), ZUP = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2);
const YA = new V3(0, 0, 1), XA = new V3(1, 0, 0);
function camera(dt) {
  const s = seat(); $('aim').style.display = s?.gun ? 'block' : 'none';
  if (s) {
    const par = s.part ? veh.p[s.part] : veh.ch; par.localToWorld(cam.position.set(...s.e));
    if (s.gun) { C.ly = 0; C.lp = 0; } // look along the barrels
    par.getWorldQuaternion(Q1).multiply(Q3.setFromAxisAngle(YA, C.ly + Math.PI)).multiply(ZUP).multiply(Q3.setFromAxisAngle(XA, C.lp)); cam.quaternion.copy(Q1);
    cam.fov = ease(cam.fov, s.gun ? 34 : C.f, 9, dt);
  } else {
    const k = 5; C.az = ease(C.az, C.T.az, k, dt); C.el = ease(C.el, C.T.el, k, dt); C.d = ease(C.d, C.T.d, k, dt); C.o.lerp(C.T.o, 1 - Math.exp(-k * dt));
    if (mode === 'drive') C.hy += Math.atan2(Math.sin(D.yaw - C.hy), Math.cos(D.yaw - C.hy)) * (1 - Math.exp(-2.6 * dt));
    const yaw = mode === 'drive' ? C.hy : VIEWS[view].w ? 0 : veh.root.rotation.y, a = C.az + (mode === 'drive' ? yaw : view === 'out' || view === 'top' ? 0 : yaw);
    E1.copy(C.o).applyAxisAngle(E2.set(0, 1, 0), mode === 'drive' ? D.yaw : yaw).add(veh.root.position); if (mode === 'drive') E1.y += veh.heave * .8;
    cam.position.set(Math.sin(a) * Math.cos(C.el), Math.sin(C.el), Math.cos(a) * Math.cos(C.el)).multiplyScalar(C.d).add(E1);
    if (mode === 'show') { cam.position.x = clamp(cam.position.x, -19.2, 19.2); cam.position.z = clamp(cam.position.z, -19.2, 19.2); cam.position.y = clamp(cam.position.y, .05, 7.7); } else { const g = Math.max(height(cam.position.x, cam.position.z), 0) + .7; cam.position.y = Math.max(cam.position.y, g); }
    cam.lookAt(E1); cam.fov = ease(cam.fov, (mode === 'show' && innerWidth < 820 ? 62 : VIEWS[view].w && mode === 'show' ? 50 : 38) + (mode === 'drive' ? Math.abs(D.v) / VLAND * 14 + 6 : 0), 4, dt);
  }
  const w = innerWidth, h = innerHeight, wide = w > 820, px = seat() && mode === 'drive' ? 0 : mode === 'drive' ? 0 : wide ? 360 : 0, py = mode === 'show' && !wide ? h * .40 : 0;
  cam.aspect = w / h; cam.setViewOffset(w, h, px / 2, py / 2, w, h);
}

// ------------------------------------------------ controls
const DOORS = [['ramp_open', '尾門'], ['ramp_door', '尾門小門'], ['hatch_driver', '駕駛艙蓋'], ['hatch_commander', '車長艙蓋'], ['hatch_gunner', '射手艙蓋'], ['hatch_troopcmdr', '兵員長艙蓋'], ['cargo_hatch_L', '左貨艙蓋'], ['cargo_hatch_R', '右貨艙蓋'], ['engine_grille', '引擎蓋格柵'], ['bowplane_open', '擋水板'], ['jet_deflector', '噴水導流板'], ['antenna_tilt', '天線放倒']];
function setDoor(k, v) { if (k === 'jet_deflector') S.jet_deflector_L = S.jet_deflector_R = v; else S[k] = v; paint(); }
const getDoor = k => k === 'jet_deflector' ? S.jet_deflector_L : S[k];
const vb = f => Object.entries(VIEWS).filter(f).map(([k, v]) => `<button data-k="${k}">${v.n}</button>`).join(''); $('views').innerHTML = vb(q => !q[1].w); $('gviews').innerHTML = vb(q => q[1].w);
$('doors').innerHTML = DOORS.map(([k, n]) => `<button data-k="${k}" aria-pressed="false">${n}</button>`).join('') + '<button id="d-all">全部開啟</button><button id="d-none">全部關閉</button>';
$('aps').innerHTML = APSD.map((a, i) => `<button data-i="${i}" ${i ? '' : 'class="w"'}>${a[0]}</button>`).join('');
function paint() {
  for (const b of $('doors').querySelectorAll('[data-k]')) b.setAttribute('aria-pressed', getDoor(b.dataset.k) > .5);
  for (const b of $('aps').children) b.setAttribute('aria-pressed', +b.dataset.i === veh.aps); $('apsn').textContent = APSD[veh.aps][1]; $('b-int').disabled = !veh.aps; $('b-int').style.opacity = veh.aps ? 1 : .4;
  $('o-yaw').textContent = Math.round(S.turret_yaw) + '°'; $('o-pit').textContent = Math.round(S.gun_pitch) + '°'; $('o-run').textContent = Math.round(runV * 3.6) + ' km/h'; $('o-bump').textContent = Math.round(bump * 100) + ' 公分'; $('o-cut').textContent = cutV ? Math.round(cutV) + '%' : '關'; $('b-turn').setAttribute('aria-pressed', turning); $('d-aps').textContent = '防護：' + APSD[veh.aps][0]; $('d-cam').textContent = '視角：' + DV[D.cam];
}
let cutV = 0; function setTurn(v) { turning = v; paint(); }
const on = (i, f) => $(i).addEventListener('click', f), inp = (i, f) => $(i).addEventListener('input', e => { f(+e.target.value); paint(); });
for (const i of ['views', 'gviews']) $(i).addEventListener('click', e => { const k = e.target.dataset.k; if (k) { stopTour(); setView(k); } });
for (const [i, k, a, z] of [['b-crane', 'crane', '天車開始吊運動力包', '天車完成這一趟後停止'], ['b-robot', 'robot', '機械手臂開始掃描車身', '機械手臂停止'], ['b-night', 'night', '夜間照明', '工作照明']]) on(i, e => { hall.S[k] = hall.S[k] ? 0 : 1; e.currentTarget.setAttribute('aria-pressed', !!hall.S[k]); say(hall.S[k] ? a : z); });
$('doors').addEventListener('click', e => { const k = e.target.dataset.k; if (k) { stopTour(); setDoor(k, getDoor(k) > .5 ? 0 : 1); } });
on('d-all', () => DOORS.forEach(d => setDoor(d[0], 1))); on('d-none', () => DOORS.forEach(d => setDoor(d[0], 0)));
$('aps').addEventListener('click', e => { if (e.target.dataset.i) pickAPS(+e.target.dataset.i); });
function pickAPS(i) { veh.setAPS(i); S.aps_deploy = 0; veh.c.aps_deploy = 0; setTimeout(() => S.aps_deploy = i === 6 ? 1 : 0, 350); paint(); }
inp('yaw', v => S.turret_yaw = v); inp('pit', v => S.gun_pitch = v); inp('cut', v => cutV = v); inp('run', v => runV = v / 100 * VLAND); inp('bump', v => bump = v / 100);
on('b-turn', () => setTurn(!turning)); on('b-eaak', e => { eaak = !eaak; veh.p.EAAK_L.visible = veh.p.EAAK_R.visible = eaak; e.target.setAttribute('aria-pressed', eaak); });
for (const b of document.querySelectorAll('.snd')) b.addEventListener('click', () => { snd.on ? snd.stop() : snd.start(); for (const q of document.querySelectorAll('.snd')) q.setAttribute('aria-pressed', snd.on); });
const hold = (el, f) => { el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} f(1); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, () => f(0)); el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { f(1); e.preventDefault(); } }); el.addEventListener('keyup', () => f(0)); };
hold($('f-m2'), v => fireM = v); hold($('f-mk'), v => fireG = v); hold($('p-m2'), v => fireM = v); hold($('p-mk'), v => fireG = v);
on('f-smk', smoke); on('b-int', () => intercept()); on('b-tour', () => tour ? stopTour() : startTour());
on('d-cam', nextCam); on('d-aps', () => pickAPS((veh.aps + 1) % 7)); on('d-sea', () => { D.yaw = -Math.PI / 2; D.x = 26; D.v = 6; C.hy = D.yaw; say('前方就是海面，按住 W 前進即可下水'); });
function nextCam() { D.cam = (D.cam + 1) % 4; C.ly = 0; C.lp = D.cam === 2 ? -.2 : -.04; C.f = 68; if (D.cam === 1) S.hatch_driver = 1; paint(); say(DV[D.cam] + '視角'); }

const ptr = new Map(); const cv = $('view');
cv.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch {} });
cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (ptr.size === 1) look(dx, dy); else { const o = [...ptr.entries()].find(q => q[0] !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); if (b > 1) zoom(a / b); } p[0] = e.clientX; p[1] = e.clientY; });
for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => ptr.delete(e.pointerId));
// tap a work area to see what it is
let tapP = null; const ray = new THREE.Raycaster(), M2 = new THREE.Vector2(); cv.addEventListener('pointerdown', e => tapP = [e.clientX, e.clientY]); cv.addEventListener('pointerup', e => { if (mode !== 'show' || seat() || !tapP || Math.hypot(e.clientX - tapP[0], e.clientY - tapP[1]) > 5) return; ray.setFromCamera(M2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const k = hall.pick(ray.ray); if (k) say(ZONES[k][0] + '：' + ZONES[k][1], 5000); });
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0011)); }, { passive: false });
const st = $('stick'); const mv = e => { const r = st.getBoundingClientRect(), x = clamp((e.clientX - r.left - 66) / 48, -1, 1), y = clamp((e.clientY - r.top - 66) / 48, -1, 1); stick.x = x; stick.y = -y; st.firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
st.addEventListener('pointerdown', e => { try { st.setPointerCapture(e.pointerId); } catch {} mv(e); }); st.addEventListener('pointermove', e => { if (e.buttons) mv(e); }); for (const k of ['pointerup', 'pointercancel']) st.addEventListener(k, () => { stick.x = stick.y = 0; st.firstElementChild.style.transform = ''; });
addEventListener('keydown', e => { if (mode !== 'drive' || e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code; if (/^(Arrow|Space)/.test(c)) e.preventDefault(); if (!e.repeat) { if (c === 'KeyC') nextCam(); if (c === 'KeyG') smoke(); if (c === 'KeyB') { S.bowplane_open = S.bowplane_open > .5 ? 0 : 1; D.bowManual = 1; } } keys[c] = 1; });
addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; fireM = fireG = 0; });

// ------------------------------------------------ modes
function setMode(m, push = true) {
  for (const k of ['show', 'drive', 'data']) $('t-' + k).setAttribute('aria-selected', k === m); document.body.classList.toggle('drive', m === 'drive'); document.body.classList.toggle('data', m === 'data');
  if (push) try { location.hash = { show: 'showroom', drive: 'drive', data: 'data' }[m]; } catch {}
  document.activeElement?.blur?.(); if (m === 'data') { mode === 'drive' || (mode = 'show'); $('pan').scrollTop = 0; return; }
  const was = mode; mode = m; stopTour(); fireM = fireG = 0; const dr = m === 'drive';
  if (dr && !coast) { coast = beach(R, low); scene.add(coast.g); }
  hall.g.visible = blob.visible = !dr; if (coast) coast.g.visible = dr; scene.environment = dr ? coast.env : hall.env;  scene.fog = dr ? coast.fog : null; scene.background = dr ? null : new THREE.Color(0x1b1e18);
  sun.intensity = dr ? 4.4 : SUN; R.toneMappingExposure = dr ? 1.12 : .88; for (const c of [c50, l50, c40]) c.clear();
  if (dr) { if (was !== 'drive') { Object.assign(D, { x: 46, z: 0, v: 0, yaw: -Math.PI / 2, yr: 0 }); C.hy = D.yaw; veh.heave = height(46, 0) + .1; veh.pitch = veh.roll = veh.vh = 0; coast.init(D.x, D.z); C.T.az = Math.PI + .35; C.az = C.T.az; C.T.el = .2; C.T.d = innerWidth < 820 ? 21 : 14; C.T.o.set(0, 1.9, 0); D.cam = 0; cutV = 0; $('cut').value = 0; for (const d of DOORS) S[d[0]] = 0; S.jet_deflector_L = S.jet_deflector_R = 0; S.turret_yaw = 0; S.gun_pitch = 2; makeTargets(); say(touch ? '左邊搖桿駕駛，往前開就會下水' : '按 W 前進，前方就是海面', 5000); } }
  else { veh.root.position.set(0, 0, 0); veh.heave = veh.vh = veh.pitch = veh.roll = 0; if (was === 'drive') { S.bowplane_open = 0; S.steer = S.throttle = S.brake = S.gear = 0; S.jet_deflector_L = S.jet_deflector_R = 0; setView('out'); } clearTargets(); marks.count = 0; }
  paint();
}
on('t-show', () => setMode('show')); on('t-drive', () => setMode('drive')); on('t-data', () => setMode('data'));
const fromHash = () => ({ '#drive': 'drive', '#data': 'data' })[location.hash] || 'show';
addEventListener('hashchange', () => { const m = fromHash(); if (m !== mode || document.body.classList.contains('data') !== (m === 'data')) setMode(m, false); });

// ------------------------------------------------ driving
const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(.5, .56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3f3322, transparent: true, opacity: .33, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 900); marks.count = 0; marks.frustumCulled = false; scene.add(marks);
const blob = new THREE.Mesh(new THREE.PlaneGeometry(6, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, map: (() => { const c = document.createElement('canvas'); c.width = 96; c.height = 176; const x = c.getContext('2d'); x.filter = 'blur(9px)'; x.fillStyle = 'rgba(0,0,0,.78)'; x.fillRect(22, 26, 52, 106); return new THREE.CanvasTexture(c); })() })); blob.position.y = .006; veh.root.add(blob); let mi = 0, ml = 0;
const fwd = new V3(), lft = new V3(), Mx = new THREE.Matrix4(), Mq = new THREE.Quaternion(), ONE = new V3(1, 1, 1), N3 = new V3();
function drive(dt) {
  let th = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + stick.y, -1, 1), sr = clamp((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) - stick.x, -1, 1), br = keys.Space ? 1 : 0;
  if (Math.abs(sr) < .12) sr = 0;
  const w = D.wet = veh.wet || 0, afloat = w > .82, max = afloat ? VSEA : VLAND + (VSEA - VLAND) * clamp(w * 1.1, 0, 1), rev = afloat ? 2.3 : 5.4, v0 = D.v;
  fwd.set(Math.sin(D.yaw), 0, Math.cos(D.yaw)); lft.set(Math.cos(D.yaw), 0, -Math.sin(D.yaw));
  const slope = afloat ? 0 : (height(D.x + fwd.x * 2, D.z + fwd.z * 2) - height(D.x - fwd.x * 2, D.z - fwd.z * 2)) / 4;
  let a = 0; const back = th < 0 && D.v < .3, lim = back ? rev : max;
  if (th > 0) a = th * (afloat ? 1.1 : 3.6) * (1 - Math.min(1, Math.max(0, D.v) / lim) ** 3); else if (th < 0) a = D.v > .3 ? th * 7 : th * 1.8 * (1 - Math.min(1, -D.v / rev));
  if (!th) a -= D.v * (afloat ? .16 : .22); if (br) a -= Math.sign(D.v) * Math.min(8.5, Math.abs(D.v) / dt);
  if (!afloat) a -= clamp(slope, -.7, .7) * (th > 0 ? 1.2 : 2.2) * (Math.abs(D.v) > .2 || th ? 1 : 0); if (D.v > max) a -= (D.v - max) * (1.6 + w * 6);
  D.v += a * dt; if (!th && Math.abs(D.v) < .06) D.v = 0; D.v = clamp(D.v, -rev, VLAND);
  const g = Math.abs(D.v) / VLAND, yr = sr * (afloat ? .22 + Math.abs(D.v) * .025 : .95 / (1 + g * 2.6)) * (back && D.v < -.3 ? -1 : 1); D.yr = ease(D.yr, yr, afloat ? 1.6 : 5, dt); D.yaw += D.yr * dt;
  D.x += fwd.x * D.v * dt; D.z += fwd.z * D.v * dt; if (D.x < -900) { D.x = -900; D.yaw += .4 * dt; }
  veh.root.position.set(D.x, 0, D.z); veh.root.rotation.y = D.yaw;
  const wy = wave(D.x, D.z, t);
  veh.ride(dt, (s, i) => { const x = s === 'L' ? 1.305 : -1.305, z = -veh.rig.WY[i]; return height(D.x + lft.x * x + fwd.x * z, D.z + lft.z * x + fwd.z * z); }, { water: wy, wl: WL, pitchAcc: -(D.v - v0) / Math.max(dt, .001) * .055 * (1 - w), rollAcc: D.yr * D.v * .06 * (1 - w), trimP: 0, trimR: 0 }); // afloat the hull stays level; waves only lift it
  const spin = afloat ? 0 : 1; veh.travel.L += (D.v - D.yr * 1.305) * dt * spin; veh.travel.R += (D.v + D.yr * 1.305) * dt * spin;
  S.steer = sr; S.throttle = Math.max(0, th); S.brake = br || (th < 0 && D.v > .5 ? 1 : 0); S.gear = afloat ? 1 : D.v < -.2 ? -.5 : Math.min(1, .25 + g); veh.fanSpeed = 1 + g * 3 + Math.abs(th);
  if (!D.bowManual) S.bowplane_open = w > .25 ? 1 : 0; S.jet_deflector_L = afloat ? clamp(sr, 0, 1) * .8 + (th < 0 ? 1 : 0) : 0; S.jet_deflector_R = afloat ? clamp(-sr, 0, 1) * .8 + (th < 0 ? 1 : 0) : 0;
  S.turret_yaw += ((keys.KeyQ ? 1 : 0) - (keys.KeyE ? 1 : 0)) * 45 * dt; S.gun_pitch = clamp(S.gun_pitch + ((keys.KeyR ? 1 : 0) - (keys.KeyF ? 1 : 0)) * 22 * dt, -8, 45);
  // dust, spray, wake, track prints
  const sp = Math.abs(D.v), nmax = low ? .5 : 1;
  if (!afloat && sp > 2) for (const s of [1, -1]) { if (Math.random() < sp * dt * 2.4 * nmax) { const p = veh.world(null, s * 1.3 + rnd(-.25, .25), 3.0 * Math.sign(D.v), .15, E1), y = height(p.x, p.z), dmp = y < .5; p.y = Math.max(y, 0) + .1; if (y > -.6) fx.emit({ p, v: E2.copy(fwd).multiplyScalar(-D.v * .10).add(N3.set(rnd(-.6, .6), rnd(.5, 1.6) + (dmp ? 1.4 : 0), rnd(-.6, .6))), color: dmp ? [.62, .64, .60] : [.56, .46, .32], a: dmp ? .3 : Math.min(.55, .12 + sp * .018), size: dmp ? .4 : .7, grow: dmp ? .9 : 3.4, life: dmp ? .7 : rnd(1.2, 2.6), drag: 1.4, grav: dmp ? 5 : -.15 }); } }
  if (w > .12) { const n = dt * nmax;
    if (sp > .8) for (const s of [1, -1]) { if (Math.random() < sp * 12 * n) { const p = veh.world(null, s * rnd(.4, 1.7), -3.9 + rnd(-.3, .4), WL + .05, E1); p.y = wave(p.x, p.z, t) + .05; fx.emit({ p, v: E2.copy(lft).multiplyScalar(s * rnd(.5, 1.5) * sp * .22).addScaledVector(fwd, sp * .5).add(N3.set(0, rnd(.4, 1) * sp * .38, 0)), color: [.95, .97, .96], a: .85, size: .22, grow: 1.0, life: rnd(.5, 1), grav: 7 }); } }
    if (afloat && th) for (const s of [1, -1]) if (Math.random() < 60 * n) { const p = veh.world(null, s * 1.45, 4.1, 1.35, E1); p.y = wave(p.x, p.z, t) + .02; fx.emit({ p, v: E2.copy(fwd).multiplyScalar(-th * rnd(2, 5)).add(N3.set(rnd(-.5, .5), rnd(.2, 1.1), rnd(-.5, .5))), color: [.95, .97, .96], a: .85, size: .4, grow: 1.7, life: rnd(.7, 1.6), grav: 2.4, drag: 1.5, floor: 0 }); }
    if (afloat && sp > .6 && Math.random() < 30 * n) { const p = veh.world(null, rnd(-1.4, 1.4), 5, 1.7, E1); p.y = .05; fx.emit({ p, v: N3.set(rnd(-.3, .3), 0, rnd(-.3, .3)), color: [.9, .94, .93], a: .5, size: .9, grow: 3.4, life: rnd(3, 6), floor: 0 }); } }
  ml += sp * dt; while (ml > .54) { ml -= .54; if (afloat) continue; for (const s of [1, -1]) { const p = veh.world(null, s * 1.305, 2.5 * Math.sign(D.v), 0, E1).addScaledVector(fwd, -ml * Math.sign(D.v)), y = height(p.x, p.z); if (y < -.05) continue; N3.set(height(p.x - .4, p.z) - height(p.x + .4, p.z), .8, height(p.x, p.z - .4) - height(p.x, p.z + .4)).normalize(); p.y = y + .025; Mq.setFromUnitVectors(E2.set(0, 1, 0), N3).multiply(Q3.setFromAxisAngle(E2.set(0, 1, 0), D.yaw)); marks.setMatrixAt(mi, Mx.compose(p, Mq, ONE)); mi = (mi + 1) % 900; marks.count = Math.max(marks.count, mi); } marks.instanceMatrix.needsUpdate = true; }
  coast.update(D.x, D.z, t, w, cam.position);
  const km = sp * 3.6, kn = sp / .514444; $('sp').textContent = (afloat ? kn : km).toFixed(afloat ? 1 : 0); $('un').textContent = afloat ? '節' : 'km/h'; $('md').textContent = afloat ? '水上航行，上限 15 節' : w > .12 ? '涉水中' : D.v < -.2 ? '倒車' : '陸上行駛，上限 100 km/h'; $('lim').firstElementChild.style.width = (afloat ? kn / 15 : km / 100) * 100 + '%';
  snd.engine(700 + 1900 * Math.max(sp / max, Math.abs(th) * .55), Math.abs(th));
}
// steel targets on the beach
let targets = []; const tg = new THREE.Group(); scene.add(tg);
function clearTargets() { tg.clear(); targets = []; }
function makeTargets() { clearTargets(); const m = new THREE.MeshStandardMaterial({ color: 0xc9c2ae, roughness: .7 }), r = new THREE.MeshStandardMaterial({ color: 0xb3202a, roughness: .7 }), w = new THREE.MeshStandardMaterial({ color: 0x55493a, roughness: .9 }); for (let i = 0; i < 9; i++) { const x = 64 + (i % 3) * 26, z = -70 + i * 17, g = new THREE.Group(), p = new THREE.Group(); p.add(new THREE.Mesh(new THREE.BoxGeometry(.06, 1.8, 1.8), m)); for (const s of [1, -1]) { const c = new THREE.Mesh(new THREE.CircleGeometry(.6, 32).rotateY(s * Math.PI / 2), r), c2 = new THREE.Mesh(new THREE.CircleGeometry(.3, 32).rotateY(s * Math.PI / 2), m); c.position.x = s * .032; c2.position.x = s * .036; p.add(c, c2); } p.children.forEach(q => q.position.y = 1.4); g.add(p); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.BoxGeometry(.1, 1, .1), w); q.position.set(0, .3, s * .7); g.add(q); } g.position.set(x, height(x, z), z); g.rotation.y = rnd(-.4, .4); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); tg.add(g); targets.push({ g, p, f: 0, down: 0 }); } }

// ------------------------------------------------ weapons
const rate50 = 9, rate40 = 5.5;
function muzzle(kind) {
  const f = kind ? veh.p.Flash_MK19 : veh.p.Flash_M2, p = f.getWorldPosition(new V3()), d = veh.dir('Guns', 0, -1, 0); d.x += rnd(-.0025, .0025); d.y += rnd(-.0025, .0025); d.z += rnd(-.0025, .0025); const room = mode !== 'drive', base = E2.copy(fwd).multiplyScalar(room ? 0 : D.v);
  fl.position.copy(p); fl.intensity = kind ? 5 : 5; fx.puff(p, N3.copy(d).multiplyScalar(kind ? 3 : 5), kind ? 5 : 3, { color: [.42, .41, .39], a: kind ? .22 : .13, size: .12, grow: kind ? .9 : .6, life: .8, spread: .4, drag: 3 });
  for (let i = 0; i < 6; i++) fx.emit({ p: E1.copy(p).addScaledVector(d, .04 + i * (kind ? .05 : .085)), v: N3.copy(d).multiplyScalar(2).add(base), color: i < 3 ? [3, 1.9, .8] : [2, .75, .16], a: .62, add: true, size: (kind ? .30 : .24) * (1 - i * .11) * rnd(.8, 1.25), life: .055 });
  const boom = kind ? (q, h) => { if (h) { fx.boom(q, .8); snd.bang(300, .5, .6); } } : (q, h) => { if (h) fx.puff(q, new V3(0, 1.8, 0), 5, { color: q.y < .3 && mode === 'drive' ? [.8, .84, .82] : [.55, .47, .35], a: .5, size: .12, grow: .7, life: .6, spread: .8, drag: 2 }); };
  if (room) tr.fire(p, d.clone().multiplyScalar(kind ? 26 : 120), { life: kind ? .35 : .1, g: 0, grenade: kind }); else tr.fire(p, d.clone().multiplyScalar(kind ? 120 : 420).add(base), { g: kind ? 9.8 : 4, grenade: kind, end: boom, life: 5, visible: kind || Math.floor(veh.m2) % 2 === 0 });
  const e = veh.world('Turret', ...(kind ? veh.eject40 : veh.eject50).toArray()), v = kind ? [1.3, -1.4, 1.5] : [-1.5, -1.1, 1.7], sp = Math.hypot(...v) * rnd(.8, 1.2), q = veh.dir('Turret', v[0] * rnd(.75, 1.25), v[1] * rnd(.6, 1.4), v[2] * rnd(.8, 1.2)).multiplyScalar(sp).add(base); (kind ? c40 : c50).add(e, q);
  if (!kind) l50.add(e, veh.dir('Turret', -.7 * rnd(.6, 1.4), -1.7 * rnd(.6, 1.4), 1.2).multiplyScalar(2 * rnd(.8, 1.2)).add(base)); veh.vp -= kind ? .006 : .004; snd.bang(kind ? 420 : 1000, kind ? .22 : .14, .7);
}
function weapons(dt) {
  const m = fireM || keys.KeyJ, g = fireG || keys.KeyK;
  for (const [k, on_, r] of [['m2', m, rate50], ['mk', g, rate40]]) { const a = veh[k], n = Math.floor(a); if (on_) veh[k] = a + r * dt; else if (a % 1 > .001) veh[k] = Math.min(n + 1, a + r * dt); if (on_ && (Math.floor(veh[k]) > n || a === 0)) { if (a === 0) veh[k] = 1.02; muzzle(k === 'mk'); } }
  for (const k of ['m2', 'mk']) { const f = veh.flash[k], fr = veh[k] % 1, v = veh[k] > 0 && fr < .34 && (k === 'm2' ? m : g); f.visible = false; if (v) { f.rotation.y = Math.floor(veh[k]) * 1.9; f.scale.setScalar(.75 + .3 * Math.sin(Math.floor(veh[k]) * 2.4)); } }
  fl.intensity = Math.max(0, fl.intensity - dt * 160);
}
let smT = 0; function smoke() { if (t < smT) return; smT = t + 2.2; stopTourKeep(); for (let i = 0; i < 8; i++) setTimeout(() => { const s = i % 2 ? 1 : -1, a = (i >> 1) - 1.5, p = veh.world('Turret', s * .70, -.62, .47), d = veh.dir('Turret', s * (.55 + a * .22), -.70 + Math.abs(a) * .06, .62), room = mode !== 'drive'; snd.bang(260, .25, .6); fx.puff(p, N3.copy(d).multiplyScalar(3), 6, { color: [.7, .7, .68], a: .4, size: .15, grow: .9, life: .9, spread: .5, drag: 3 }); fl.position.copy(p); fl.intensity = 14; tr.fire(p, d.multiplyScalar(room ? 7.2 : 13), { g: 9.8, grenade: 1, life: room ? 1.0 : 1.3, end: q => { const c = q.clone(); snd.bang(500, .3, .5); let k = 0; const h = setInterval(() => { if (++k > 16) return clearInterval(h); fx.puff(c, new V3(0, .15, 0), 3, { color: [.72, .73, .71], a: .5, size: .8, grow: room ? 3 : 5.5, life: room ? 3.4 : 6, spread: 1.1, drag: 1, jit: .4 }); }, 110); } }); }, i * 45); }
const stopTourKeep = () => {};

// ------------------------------------------------ interception (schematic). r = where the threat is defeated, metres from the hull
const KR = [0, .55, 1.2, 9, 11, 3.4, 1.9]; let shot = null; const rk = new THREE.Group(); { const b = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .8, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4e5140, roughness: .5 })), n = new THREE.Mesh(new THREE.ConeGeometry(.062, .3, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a7a45, roughness: .5 })); n.position.z = .5; rk.add(b, n); for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.008, .18, .2), b.material); f.position.set(Math.sin(i * 1.57) * .1, Math.cos(i * 1.57) * .1, -.35); f.rotation.z = -i * 1.57; rk.add(f); } rk.visible = false; scene.add(rk); }
function intercept(done_) {
  if (shot || !veh.aps) return; setTurn(false); if (veh.aps === 6) S.aps_deploy = 1; if (mode === 'show') setView('out'); const s = Math.random() < .5 ? 1 : -1; const side = mode === 'show' ? 1 : s, a = rnd(1.25, 1.75) * side; // bearing in vehicle axes: 0 = ahead, + = left
  const dirL = [Math.sin(a), -Math.cos(a)], hit = [dirL[0] * 1.5, clamp(dirL[1] * 3, -1.2, 1.6), 2.05], room = mode !== 'drive', L = room ? 17 : 80;
  shot = { hit, dirL, L, t: 0, T: room ? 1.5 : 1.7, fired: 0, k: KR[veh.aps] * (room && veh.aps > 2 && veh.aps < 5 ? .62 : 1), left: side > 0, done_ }; const d = THREE.MathUtils.radToDeg(Math.atan2(dirL[0], -dirL[1])); S[side > 0 ? 'aps_yaw_L' : 'aps_yaw_R'] = clamp(d, -170, 170); say('偵測到來襲彈'); if (mode === 'show') { C.T.az = veh.root.rotation.y + .55 * side; C.T.el = .30; C.T.d = innerWidth < 820 ? 19 : 16.5; }
}
function threat(dt) {
  if (!shot) return; const s = shot; s.t += dt; const dist = s.L * (1 - s.t / s.T); if (s.t < .02) return; const at = (r, o) => veh.world(null, s.hit[0] + s.dirL[0] * r, s.hit[1] + s.dirL[1] * r, s.hit[2] + r * .035, o), p = at(dist, E1).clone(); rk.visible = true; rk.position.copy(p); rk.lookAt(at(dist - 1, E2)); fx.puff(p, new V3(), 2, { color: [.75, .73, .7], a: .4, size: .16, grow: .6, life: .9, spread: .2 }); fx.emit({ p, color: [3, 1.1, .3], add: true, size: .32, life: .06 });
  const lead = [0, .02, .02, .16, .2, .28, .05][veh.aps]; if (!s.fired && dist < s.k + s.L / s.T * lead) { s.fired = 1; s.from = launcher(s); snd.bang(700, .3, .8); fx.puff(s.from, new V3(0, .5, 0), 12, { color: [.7, .68, .64], a: .5, size: .2, grow: 1.1, life: .9, spread: 1.5, drag: 3 }); fl.position.copy(s.from); fl.intensity = 18; s.ft = s.t; }
  if (s.fired) { const q = clamp((s.t - s.ft) / Math.max(.02, lead), 0, 1), e = at(s.k, E2), m = E1.copy(s.from).lerp(e, q); if (veh.aps === 5) m.y += Math.sin(q * 3.14) * 1.2; for (let i = 0; i < 4; i++) fx.emit({ p: m, v: N3.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), color: [2.6, 1.3, .4], add: true, size: .12, life: .12 }); }
  if (dist <= s.k) { const e = at(s.k, new V3()); fx.boom(e, 1); fl.position.copy(e); fl.intensity = 60; snd.bang(240, .7, 1); veh.vr += (s.left ? 1 : -1) * .12; rk.visible = false; const d = s.done_; shot = null; say(`${APSD[veh.aps][0]}系統攔截成功，距車身約 ${s.k.toFixed(1)} 公尺`, 3500); setTimeout(() => { S.aps_yaw_L = S.aps_yaw_R = 0; d && d(); }, 1200); }
}
function launcher(s) { const L = s.left ? 'L' : 'R', i = veh.aps, z = s.left ? 1 : -1; if (i === 3 || i === 4) return veh.p[`APS_${i === 3 ? 'IL' : 'EU'}_Launcher_${L}`].localToWorld(new V3(0, -.35, .3)); if (i === 5) return veh.world('Turret', z * .95, .1, .45); if (i === 6) return veh.p[`APS_UA_Tube_${s.hit[1] < .3 ? L + '1' : L + '2'}`].getWorldPosition(new V3()); return veh.world(null, z * 1.62, s.hit[1], i === 1 ? 2.95 : 2.35); }

// ------------------------------------------------ guided tour through every moving part
function startTour() {
  const d = (k, v) => () => setDoor(k, v), sl = (id, v) => () => { $(id).value = v; $(id).dispatchEvent(new Event('input')); };
  const Q = [[0, () => { setView('out'); setTurn(false); DOORS.forEach(x => setDoor(x[0], 0)); say('擋水板與噴水導流板'); }], [.4, d('bowplane_open', 1)], [2.6, () => { setView('rear'); setDoor('ramp_open', 0); }], [.6, d('jet_deflector', 1)], [1.6, () => { say('尾門小門'); setDoor('ramp_door', 1); }], [2, () => { setDoor('ramp_door', 0); setDoor('jet_deflector', 0); }], [1.4, () => { say('尾門'); setDoor('ramp_open', 1); }], [3.6, () => { setView('top'); say('所有艙蓋'); }], ...['hatch_driver', 'hatch_commander', 'hatch_troopcmdr', 'hatch_gunner', 'cargo_hatch_L', 'cargo_hatch_R', 'engine_grille'].map(k => [.45, d(k, 1)]), [2.6, () => { setView('drv'); say('駕駛艙'); S.steer = 1; S.throttle = 1; }], [1.6, () => { S.steer = -1; S.throttle = 0; S.brake = 1; }], [1.8, () => { S.steer = 0; S.brake = 0; setView('cmd'); say('車長席'); }], [2.6, () => { setView('gnr'); say('砲塔內部'); S.turret_yaw = 40; }], [2.8, () => { DOORS.forEach(x => setDoor(x[0], 0)); setView('gun'); say('機槍射擊與拋殼'); S.turret_yaw = 0; }], [2.4, () => fireM = 1], [2.2, () => { fireM = 0; fireG = 1; say('榴彈機槍'); }], [1.8, () => { fireG = 0; setView('out'); say('煙幕彈'); }], [.9, smoke], [4, () => { setView('run'); say('履帶與避震'); sl('run', 26)(); sl('bump', 9)(); }], [5.5, () => { sl('run', 0)(); sl('bump', 0)(); say('主動防護系統'); pickAPS(veh.aps || 3); setView('out'); }], [1.8, () => intercept()], [4.5, () => { stopTour(); setTurn(true); setView('out'); }]];
  tour = { Q, i: 0, w: 0 }; $('b-tour').textContent = '停止自動展示'; $('b-tour').setAttribute('aria-pressed', true);
}
function stopTour() { if (!tour) return; tour = null; fireM = fireG = 0; S.steer = S.throttle = S.brake = 0; $('b-tour').textContent = '自動展示全部動作'; $('b-tour').removeAttribute('aria-pressed'); }
function tourStep(dt) { if (!tour) return; tour.w += dt; while (tour && tour.i < tour.Q.length && tour.w >= tour.Q[tour.i][0]) { tour.w -= tour.Q[tour.i][0]; tour.Q[tour.i++][1](); } }

// ------------------------------------------------ frame
const ENV = 1.0, SUN = 2.2, TW = [[.55, 1.5, [0, .5]], [.45, 2.9, [1.3, 2.6]]]; let rd = 0, rv = 0;
function step(dt) {
  t += dt; tourStep(dt);
  if (mode === 'drive') drive(dt);
  else {
    if (turning) veh.root.rotation.y += dt * .16; hall.disc.rotation.y = veh.root.rotation.y; hall.update(dt); rv = ease(rv, runV, 1.6, dt); rd += rv * dt; veh.travel.L = veh.travel.R = rd; veh.fanSpeed = 1 + rv * .15;
    veh.ride(dt, (s, i) => bump * TW.reduce((a, [A, w, ph]) => a + A * Math.sin(w * (veh.rig.WY[i] - rd) + ph[s === 'L' ? 0 : 1]), 0)); snd.engine(700 + rv * 55, rv / VLAND * .6);
  }
  weapons(dt); veh.update(dt); threat(dt);
  tr.update(dt, (a, b, o) => { if (mode !== 'drive') return b.y < .05 || Math.abs(b.x) > 21.4 || Math.abs(b.z) > 21.4; const n = Math.ceil(a.distanceTo(b) / 1.2); for (let i = 1; i <= n; i++) { E1.lerpVectors(a, b, i / n); for (const q of targets) if (!q.down && Math.hypot(E1.x - q.g.position.x, E1.z - q.g.position.z) < 1.1 && Math.abs(E1.y - q.g.position.y - 1.4) < 1.1) { q.down = 1; o.m.position.copy(E1); const k = targets.filter(z => !z.down).length; say(k ? `命中鋼靶，還有 ${k} 面` : '全部命中，鋼靶重新立起'); if (!k) setTimeout(() => targets.forEach(z => z.down = 0), 2500); return true; } if (E1.y < Math.max(0, height(E1.x, E1.z))) { o.m.position.copy(E1); return true; } } return false; });
  for (const q of targets) { q.f = ease(q.f, q.down, 6, dt); q.p.rotation.z = -q.f * 1.45; }
  for (const c of [c50, l50, c40]) c.update(dt, ground); fx.update(dt); camera(dt);
  const s = seat(); inL.intensity = ease(inL.intensity, s && !s.gun && s.l ? s.l * 1.5 : cutV ? 9 : S.ramp_open > .5 ? 3 : 0, 8, dt); if (s && s.l) { const p = s.part === 'Turret' ? [-.86, -.45, 2.95] : [s.e[0] * .8, s.e[1] - .1, 2.36]; inL.position.set(...p); } else inL.position.set(0, .4, 2.2);
  const inside = s && !s.gun && s.l; scene.environmentIntensity = ease(scene.environmentIntensity, inside ? .16 : mode === 'drive' ? .8 : ENV * hall.S.k + .06, 8, dt); if (mode === 'show') sun.intensity = SUN * hall.S.k;
  // section plane, in world space
  if (cutV) { const x = 1.75 - cutV / 100 * 3.3; N3.set(-1, 0, 0).transformDirection(veh.ch.matrixWorld); cut.setFromNormalAndCoplanarPoint(N3, veh.world(null, x, 0, 1.5, E1)); } else { cut.normal.set(0, 1, 0); cut.constant = 1e5; }
  const P = veh.root.position; if (mode === 'drive') sun.position.copy(coast.sunDir).multiplyScalar(30).add(P).setY(P.y + 20 + veh.heave); else sun.position.set(5, 13, 7); sun.target.position.set(P.x, mode === 'drive' ? veh.heave + 1 : 1, P.z);
  fx.m.uniforms.h.value = R.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360));
}
function size() { R.setSize(innerWidth, innerHeight, false); } addEventListener('resize', size); size();
R.setClearColor(0x1b1e18); setView('out'); setMode(fromHash(), false); if (fromHash() === 'data') { scene.environment = hall.env; scene.background = new THREE.Color(0x1b1e18); } paint(); S.turret_yaw = 0;
step(.016); R.compile(scene, cam); R.render(scene, cam); $('load').classList.add('x'); setTimeout(() => $('load').remove(), 800);
let last = performance.now(), auto = true;
function frame(n) { if (auto) { const dt = Math.min(.05, (n - last) / 1000); last = n; if (dt > 0) step(dt); R.render(scene, cam); } requestAnimationFrame(frame); }
requestAnimationFrame(frame);
self.AAV = { hall, veh, D, S, C, keys, step, setMode, setView, pickAPS, intercept, smoke, setDoor, R, scene, cam, freeze(v) { auto = !v; last = performance.now(); }, fire(a, b) { fireM = a; fireG = b; }, draw() { R.render(scene, cam); }, set(k, v) { $(k).value = v; $(k).dispatchEvent(new Event('input')); } };
