// the beach for the test drive (the garage is in garage.js)
import * as THREE from 'three';
const V3 = THREE.Vector3, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
function canvasTex(w, h, f, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

// ---------------------------------------------------------------- beach
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b - .5; };
// land for x > 0, sea for x < 0; the coast wanders along z
export function height(x, z) {
  const s = x + vn(z * .006, 3.3) * 90 + vn(z * .025, 9.1) * 16, land = sm(-6, 130, s);
  let y = s < 0 ? s * .062 : s * .045 * (1 - sm(20, 120, s)) + sm(10, 120, s) * 4.2;
  y = Math.max(y, -9 + vn(x * .02, z * .02) * 3);
  y += land * (vn(x * .011, z * .011) * 9 + vn(x * .035, z * .035) * 2.4) + sm(-20, 30, s) * (vn(x * .13, z * .13) * .34 + vn(x * .42, z * .42) * .10);
  return y;
}
export function wave(x, z, t) { return Math.sin(x * .09 + z * .035 + t * .9) * .20 + Math.sin(x * .21 - z * .14 + t * 1.5) * .09 + Math.sin(z * .33 + x * .05 - t * 1.9) * .05; }
export function beach(renderer, low) {
  const g = new THREE.Group(), sunDir = new V3(-.55, .62, .45).normalize();
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: sunDir } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: 'varying vec3 d;uniform vec3 s;float h(vec2 p){return fract(sin(dot(p,vec2(41.,289.)))*45758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){vec3 q=normalize(d);float y=max(q.y,0.);vec3 c=mix(vec3(.80,.80,.74),vec3(.24,.42,.60),pow(y,.42));float k=max(dot(q,s),0.);c+=vec3(1.,.8,.5)*(pow(k,900.)*18.+pow(k,8.)*.22);if(q.y>.02){vec2 u=q.xz/(q.y+.12)*1.3;float f=0.,a=.5;for(int i=0;i<5;i++){f+=a*n(u);u=u*2.1+3.;a*=.5;}c=mix(c,vec3(1.,.97,.92),smoothstep(.46,.78,f)*.75*smoothstep(.02,.22,q.y));}if(q.y<0.)c=mix(c,vec3(.42,.40,.34),min(1.,-q.y*4.));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), skyM); sky.frustumCulled = false; sky.renderOrder = -10; g.add(sky);
  const es = new THREE.Scene(); es.add(new THREE.Mesh(sky.geometry, skyM)); const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(es, 0, .1, 100).texture; pm.dispose();
  // ground: three nested grids that follow the vehicle
  const grain = canvasTex(512, 512, (x, w, h) => { const d = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = 200 + Math.random() * 55; d.data.set([v, v, v, 255], i * 4); } x.putImageData(d, 0, 0); x.globalAlpha = .05; for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() < .5 ? '#000' : '#fff'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, Math.random() * 14 + 2, 0, 7); x.fill(); } });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: .95 }), N = low ? 72 : 104, rings = [1, 4, 18].map((s, k) => {
    const geo = new THREE.PlaneGeometry(1, 1, N, N).rotateX(-Math.PI / 2); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.frustumCulled = false; g.add(m); return { s, k, m, cx: 1e9, cz: 1e9 };
  });
  const sand = new THREE.Color(0xc3a878), wet = new THREE.Color(0x7d6a4c), grass = new THREE.Color(0x74784a), dirt = new THREE.Color(0x8d7850), C = new THREE.Color();
  function fill(r, X, Z) {
    const snap = r.s * 6, cx = Math.round(X / snap) * snap, cz = Math.round(Z / snap) * snap; if (cx === r.cx && cz === r.cz) return false; r.cx = cx; r.cz = cz;
    const P = r.m.geometry.attributes.position, U = r.m.geometry.attributes.uv, K = r.m.geometry.attributes.color, Nn = r.m.geometry.attributes.normal, n = N + 1, inner = r.k ? rings[r.k - 1].s * (N / 2 - 7) : 0, H = new Float32Array(n * n);
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) H[i] = height(cx + (k - N / 2) * r.s, cz + (j - N / 2) * r.s);
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) {
      const x = cx + (k - N / 2) * r.s, z = cz + (j - N / 2) * r.s, y = H[i], hid = r.k && Math.abs(x - cx) < inner - r.s * 2 && Math.abs(z - cz) < inner - r.s * 2;
      P.setXYZ(i, x, y - (hid ? 3 + r.s * .4 : r.k * .05), z); U.setXY(i, x * .23, z * .23);
      const dx = (H[j * n + Math.min(k + 1, N)] - H[j * n + Math.max(k - 1, 0)]) / (2 * r.s), dz = (H[Math.min(j + 1, N) * n + k] - H[Math.max(j - 1, 0) * n + k]) / (2 * r.s), l = 1 / Math.hypot(dx, 1, dz); Nn.setXYZ(i, -dx * l, l, -dz * l);
      C.copy(wet).lerp(sand, sm(-.1, .9, y)).lerp(dirt, sm(2, 5, y) * .8).lerp(grass, sm(2.6, 6, y + vn(x * .08, z * .08) * 5) * .85).multiplyScalar(.88 + vn(x * .3, z * .3) * .3); K.setXYZ(i, C.r, C.g, C.b);
    }
    P.needsUpdate = U.needsUpdate = K.needsUpdate = Nn.needsUpdate = true; return true;
  }
  // sea
  const seaU = { t: { value: 0 }, sun: { value: sunDir }, fogC: { value: new THREE.Color(.74, .76, .72) }, veh: { value: new THREE.Vector4() } };
  const seaG = new THREE.PlaneGeometry(1, 1, 150, 150).rotateX(-Math.PI / 2), sp = seaG.attributes.position; for (let i = 0; i < sp.count; i++) { const x = sp.getX(i) * 2, z = sp.getZ(i) * 2, w = v => Math.sign(v) * (Math.abs(v) * 60 + Math.abs(v) ** 5 * 840); sp.setXYZ(i, w(x), 0, w(z)); }
  const shore = canvasTex(4, 4, x => x.fillRect(0, 0, 4, 4)), depthN = 128, depthD = new Uint8Array(depthN * depthN * 4), depthT = new THREE.DataTexture(depthD, depthN, depthN); depthT.magFilter = depthT.minFilter = THREE.LinearFilter; shore.dispose();
  Object.assign(seaU, { dep: { value: depthT }, dc: { value: new THREE.Vector3(0, 0, 256) } });
  const sea = new THREE.Mesh(seaG, new THREE.ShaderMaterial({ transparent: true, uniforms: seaU,
    vertexShader: 'uniform float t;varying vec3 w;float wv(vec2 p){return sin(p.x*.09+p.y*.035+t*.9)*.20+sin(p.x*.21-p.y*.14+t*1.5)*.09+sin(p.y*.33+p.x*.05-t*1.9)*.05;}void main(){vec4 q=modelMatrix*vec4(position,1.);q.y+=wv(q.xz);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: 'uniform float t;uniform vec3 sun,fogC,dc;uniform sampler2D dep;uniform vec4 veh;varying vec3 w;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float r(vec2 p){float a=n(p*.55+t*vec2(.35,.2))*1.+n(p*1.4-t*vec2(.5,-.3))*.5+n(p*3.7+t*vec2(.2,.9))*.22;return a;}void main(){vec3 V=cameraPosition-w;float D=length(V);V/=D;float e=.12+D*.004;float a=r(w.xz);float k=.42/(1.+D*.02);vec3 N=normalize(vec3((a-r(w.xz+vec2(e,0)))/e*k+cos(w.x*.09+w.z*.035+t*.9)*-.018,1.,(a-r(w.xz+vec2(0,e)))/e*k));float F=.03+.97*pow(1.-max(dot(N,V),0.),5.);vec2 u=(w.xz-dc.xy)/dc.z+.5;float dp=(u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.)?texture2D(dep,u).r*8.:8.;vec3 deep=mix(vec3(.13,.36,.36),vec3(.018,.10,.13),smoothstep(0.,6.,dp));vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 sk=mix(vec3(.80,.80,.74),vec3(.24,.42,.60),pow(R.y,.42));vec3 c=mix(deep,sk,F);c+=vec3(1.,.85,.6)*pow(max(dot(R,sun),0.),260.)*3.;float fo=smoothstep(.75,.0,dp+(n(w.xz*.9+t*.4)-.5)*.7+sin(t*.8+w.z*.05)*.18);vec2 q=w.xz-veh.xy;float sd=length(q*vec2(1.,1.));fo=max(fo,veh.w*smoothstep(5.2,2.6,sd)*n(w.xz*3.+t));fo*=.35+.65*n(w.xz*2.3+t*.6);c=mix(c,vec3(.93,.94,.9),clamp(fo,0.,.92));float fg=1.-exp(-pow(D*.0024,1.6));c=mix(c,fogC,fg);float al=mix(clamp(.28+dp*.5,0.,.96),1.,fo);gl_FragColor=vec4(c,max(al,fg));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); sea.frustumCulled = false; sea.renderOrder = 1; g.add(sea);
  let dcx = 1e9, dcz = 1e9;
  function depth(X, Z) { const cx = Math.round(X / 32) * 32, cz = Math.round(Z / 32) * 32; if (cx === dcx && cz === dcz) return; dcx = cx; dcz = cz; for (let j = 0, i = 0; j < depthN; j++) for (let k = 0; k < depthN; k++, i += 4) { const d = -height(cx + (k / (depthN - 1) - .5) * 256, cz + (j / (depthN - 1) - .5) * 256); depthD[i] = Math.max(0, Math.min(255, d / 8 * 255)); depthD[i + 3] = 255; } depthT.needsUpdate = true; seaU.dc.value.set(cx, cz, 256); }
  // scattered things, one deterministic item per cell
  const kinds = [], std = (c, r = .9, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide });
  const kind = (geo, m, n, cell, f) => { const im = new THREE.InstancedMesh(geo, m, n); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; g.add(im); kinds.push({ im, n, cell, f, cx: 1e9, cz: 1e9 }); };
  const merge = L => { const P = [], Nn = [], K = []; for (const [geo, c] of L) { const q = geo.index ? geo.toNonIndexed() : geo; P.push(...q.attributes.position.array); Nn.push(...q.attributes.normal.array); const col = new THREE.Color(c); for (let i = 0; i < q.attributes.position.count; i++) K.push(col.r, col.g, col.b); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); return o; };
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide });
  const blade = (a, l, w, b) => { const s = new THREE.PlaneGeometry(w, l, 1, 4); s.translate(0, l / 2, 0); const p = s.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / l; p.setX(i, p.getX(i) * (1 - y * .92)); p.setZ(i, y * y * b); p.setY(i, y * l * (1 - y * .18)); } s.rotateY(a); s.computeVertexNormals(); return s; };
  const tuft = []; for (let i = 0; i < 16; i++) { const b = blade(i * 2.4, .45 + (i % 5) * .11, .035, .30 + (i % 3) * .1); b.translate(Math.sin(i * 5) * .14, 0, Math.cos(i * 7) * .14); tuft.push([b, i % 3 ? 0x7c8048 : 0xa39a5c]); }
  kind(merge(tuft), vc, low ? 420 : 1100, 3.1, (x, z, r, y) => y > 1.5 && r < .22 + sm(2, 6, y) * .5 ? [.7 + r * 1.6, 0] : null);
  const rock = new THREE.IcosahedronGeometry(1, 2), rp = rock.attributes.position; for (let i = 0; i < rp.count; i++) { const v = new V3().fromBufferAttribute(rp, i), k = .78 + vn(v.x * 1.7 + 4, v.y * 1.7 + v.z * 2.3) * .7; rp.setXYZ(i, v.x * k, v.y * k * .62, v.z * k); } rock.computeVertexNormals();
  kind(rock, std(0x8a8274, .95), 160, 13, (x, z, r, y) => y > -3 && r < .16 ? [.12 + r * 2.2, -.05] : null);
  const palm = []; { const pts = []; for (let i = 0; i <= 8; i++) pts.push(new V3(Math.sin(i / 8 * 1.1) * .9, i * .82, 0)); palm.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, .15, 8), 0x7b6a51]); for (let i = 0; i < 13; i++) { const s = new THREE.PlaneGeometry(.75, 3.1, 2, 8); s.translate(0, 1.55, 0); const p = s.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k) / 3.1, x = p.getX(k) * Math.sin(Math.PI * Math.min(1, y * .93 + .07)); p.setXYZ(k, x, Math.sin(y * 2.3) * .8 - y * y * 1.1 - Math.abs(x) * .55, y * 2.6); } s.rotateY(i * 2.399 + .3); s.translate(.8, 6.55, 0); s.computeVertexNormals(); palm.push([s, i % 2 ? 0x55662f : 0x6a7638]); } }
  kind(merge(palm), vc, 90, 23, (x, z, r, y) => y > 2.4 && y < 9 && r < .30 ? [.8 + r * 1.6, -.1] : null);
  const beam = (rx, ry, rz) => { const b = merge([[new THREE.BoxGeometry(.05, 2.3, .24).translate(.1, 0, 0), 0x5e4638], [new THREE.BoxGeometry(.05, 2.3, .24).translate(-.1, 0, 0), 0x553f33], [new THREE.BoxGeometry(.2, 2.3, .04), 0x4c382e]]); b.rotateX(rx); b.rotateY(ry); b.rotateZ(rz); return b; };
  const hh = [beam(.95, 0, 0), beam(.95, 2.09, 0), beam(.95, 4.19, 0)], hg = merge(hh.map(b => [b, 0x5b4437])); hg.translate(0, .62, 0);
  kind(hg, vc, 60, 17, (x, z, r, y) => y > -.9 && y < .9 && r < .16 ? [1, 0] : null);
  const Mx = new THREE.Matrix4(), Qt = new THREE.Quaternion(), S = new V3(), Pp = new V3(), UPV = new V3(0, 1, 0);
  function scatter(k, X, Z) {
    const cx = Math.round(X / k.cell / 3) * 3, cz = Math.round(Z / k.cell / 3) * 3; if (cx === k.cx && cz === k.cz) return; k.cx = cx; k.cz = cz; let n = 0; const R = Math.ceil(Math.sqrt(k.n) / 2) + 8;
    for (let d = 0; d <= R && n < k.n; d++) for (let a = -d; a <= d && n < k.n; a++) for (let b = -d; b <= d && n < k.n; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== d) continue; const i = cx + a, j = cz + b, x = (i + h2(i + 7, j) * .8) * k.cell, z = (j + h2(i, j + 31) * .8) * k.cell, r = h2(i * 3 + 1, j * 5 + 2 + k.cell | 0); if (Math.hypot(x - 46, z) < 9) continue; const y = height(x, z), q = k.f(x, z, r, y); if (!q) continue; k.im.setMatrixAt(n++, Mx.compose(Pp.set(x, y + q[1], z), Qt.setFromAxisAngle(UPV, r * 91), S.setScalar(q[0]))); }
    k.im.count = n; k.im.instanceMatrix.needsUpdate = true;
  }
  let turn = 0;
  function update(X, Z, t, wetness, cam) { seaU.t.value = t; sky.position.copy(cam); sea.position.set(Math.round(X), 0, Math.round(Z)); seaU.veh.value.set(X, Z, 0, wetness); for (const r of rings) if (fill(r, X, Z) && r.k === 0) break; depth(X, Z); scatter(kinds[turn++ % kinds.length], X, Z); }
  function init(X, Z) { for (const r of rings) fill(r, X, Z); depth(X, Z); for (const k of kinds) scatter(k, X, Z); }
  return { g, env, sunDir, ground: height, update, init, fog: new THREE.FogExp2(new THREE.Color(.74, .76, .72), .0021) };
}
