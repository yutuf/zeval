import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* Ölçüler teknik resimden (mm): uyluk bandı 80 genişlik, merkezi patellanın ~150 üstü;
   baldır bandı 60 genişlik, eklemin ~80 altı; elektronik cebi 70×50×15; IMU cebi 45×36×8;
   bantlar arası kablo 350, 6 damar; cırt (dişi) uyluk 230×70, baldır 180×50. */
const MM = .001;

/* ---------- sahne ---------- */
const cv = document.getElementById('stage');
const R = new THREE.WebGLRenderer({ canvas:cv, antialias:true });
R.setPixelRatio(Math.min(devicePixelRatio, 2));
R.toneMapping = THREE.ACESFilmicToneMapping;
R.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const CSSV = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const BG = new THREE.Color(CSSV('--bg') || '#101113');
scene.background = BG;
scene.fog = new THREE.Fog(BG, 8, 18);
const cam = new THREE.PerspectiveCamera(30, 1, .05, 50);

scene.add(new THREE.HemisphereLight(0xdfe6ee, new THREE.Color(CSSV('--floor') || '#1a1b1e'), .9));
const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(-2, 3, 3); scene.add(key);
const fill = new THREE.DirectionalLight(0xffffff, .6); fill.position.set(3, 1, 2); scene.add(fill);
const rim = new THREE.DirectionalLight(0x00C8E0, 3.2); rim.position.set(2.5, 2, -3); scene.add(rim);
const rim2 = new THREE.DirectionalLight(0x5B7EB1, 1.6); rim2.position.set(-3, 1, -2); scene.add(rim2);

/* ---------- kumaş dokuları (prosedürel) ---------- */
function heightTex(draw, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, size, size); draw(x, size);
  const h = x.getImageData(0, 0, size, size).data, n = x.createImageData(size, size), H = (i, j) => h[(((j + size) % size) * size + ((i + size) % size)) * 4] / 255;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * 2.2, dy = (H(i, j + 1) - H(i, j - 1)) * 2.2, l = Math.hypot(dx, dy, 1), k = (j * size + i) * 4;
    n.data[k] = (-dx / l * .5 + .5) * 255; n.data[k + 1] = (dy / l * .5 + .5) * 255; n.data[k + 2] = (1 / l * .5 + .5) * 255; n.data[k + 3] = 255;
  }
  const c2 = document.createElement('canvas'); c2.width = c2.height = size; c2.getContext('2d').putImageData(n, 0, 0);
  const t = new THREE.CanvasTexture(c2); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const knitN = heightTex((x, S) => {                        // örme: V ilmekleri, 16 sütun × 24 sıra
  const cw = S / 16, rh = S / 24;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 25; j++) for (const sg of [-1, 1]) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, cw * .5);
    g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.save(); x.translate(i * cw + cw / 2 + sg * cw * .2, j * rh); x.rotate(sg * .55); x.scale(.55, 1.25);
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, cw * .5, 0, 7); x.fill(); x.restore();
  }
});
const neoN = heightTex((x, S) => {                         // neopren yüz kumaşı: ince çapraz örgü
  for (let i = -S; i < S * 2; i += 4) { x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke(); }
});
const loopN = heightTex((x, S) => {                        // cırt (dişi): rastgele halka dokusu
  for (let k = 0; k < 2600; k++) { x.fillStyle = `rgba(255,255,255,${.25 + Math.random() * .6})`; x.beginPath(); x.arc(Math.random() * S, Math.random() * S, 1 + Math.random() * 2.2, 0, 7); x.fill(); }
});
function denimTex() {                                      // yıkanmış kot: alacalı çivit, dikey iplik izleri, dimi
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#2a4877'; x.fillRect(0, 0, S, S);
  const blob = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(150,175,210,${a})`); g.addColorStop(1, 'rgba(150,175,210,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
  for (let k = 0; k < 60; k++) { const cx = Math.random() * S, cy = Math.random() * S, r = 30 + Math.random() * 90, a = Math.random() * .22;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) blob(cx + dx, cy + dy, r, a); }   // yıkama alacası, kenarsız tekrar
  for (let k = 0; k < 520; k++) { const xx = Math.random() * S, y = Math.random() * S, h = 20 + Math.random() * 120;
    x.fillStyle = Math.random() < .55 ? `rgba(205,220,240,${.08 + Math.random() * .2})` : `rgba(10,25,60,${.1 + Math.random() * .2})`;
    x.fillRect(xx, y, 1 + Math.random() * 1.5, h); if (y + h > S) x.fillRect(xx, y - S, 1.5, h); }   // dikey iplik izleri (slub)
  x.lineWidth = 1.6;
  for (let i = -S; i < S * 2; i += 6) { x.strokeStyle = 'rgba(200,214,236,.2)'; x.beginPath(); x.moveTo(i, S); x.lineTo(i + S * .35, 0); x.stroke(); }   // dimi
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const denimN = heightTex((x, S) => { x.lineWidth = 2.2; for (let i = -S; i < S * 2; i += 5) { x.strokeStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.moveTo(i, S); x.lineTo(i + S * .5, 0); x.stroke(); } });
const rep = (t, m) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(1 / m, 1 / m); return c; };
const fabricMat = (color, nrm, tile, ns = .9) => new THREE.MeshPhysicalMaterial({ color, roughness:.92, sheen:1, sheenRoughness:.75, sheenColor:new THREE.Color(0x7d8590), normalMap:rep(nrm, tile), normalScale:new THREE.Vector2(ns, ns), side:THREE.DoubleSide });

/* ---------- malzemeler ---------- */
const skin = new THREE.MeshStandardMaterial({ color:0xb9bcc1, roughness:.5, metalness:.05 });
const knit = fabricMat(0x2b2d31, knitN, .024, 1.1);       // 24 mm'de 16 ilmek sütunu
const velcro_ = fabricMat(0x3b3d42, loopN, .02, 1.3); velcro_.polygonOffset = true; velcro_.polygonOffsetFactor = -2;
const neo = fabricMat(0x202124, neoN, .012, .5);
const stitch = new THREE.MeshStandardMaterial({ color:0x00C8E0, emissive:0x00C8E0, emissiveIntensity:.5, roughness:.5 });
const led = new THREE.MeshStandardMaterial({ color:0x00C8E0, emissive:0x00C8E0, emissiveIntensity:1 });
const elecMat = new THREE.MeshBasicMaterial({ color:0x00C8E0, transparent:true, opacity:0, depthTest:false, depthWrite:false, side:THREE.DoubleSide });
const cableM = new THREE.MeshStandardMaterial({ color:0x111214, roughness:.45 });
const cloth = new THREE.MeshPhysicalMaterial({ vertexColors:true, roughness:.88, sheen:.8, sheenRoughness:.6, sheenColor:new THREE.Color(0x6a7079) });
const tee = new THREE.MeshPhysicalMaterial({ color:0xE6E7E9, roughness:.92, sheen:.6, sheenRoughness:.7, sheenColor:new THREE.Color(0xffffff) });
const denim = new THREE.MeshPhysicalMaterial({ vertexColors:true, map:rep(denimTex(), .12), normalMap:rep(denimN, .02), normalScale:new THREE.Vector2(.6, .6), roughness:.95, sheen:.7, sheenRoughness:.55, sheenColor:new THREE.Color(0x9fb6d6) });
const shoeUp = new THREE.MeshPhysicalMaterial({ side:THREE.DoubleSide, color:0x2b2d31, roughness:.78, sheen:.6, sheenRoughness:.6, sheenColor:new THREE.Color(0x6a7079) });
const shoeSole = new THREE.MeshStandardMaterial({ color:0xF4F4F4, roughness:.55 });
const shoeCam = new THREE.MeshStandardMaterial({ color:0x00C8E0, roughness:.5 });
const shoeTread = new THREE.MeshStandardMaterial({ color:0x3a3c40, roughness:.9 });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Z = V(0, 0, 1);


/* ---------- yardımcılar ---------- */
const stage = new THREE.Group(); scene.add(stage);
const wpos = o => o.getWorldPosition(new THREE.Vector3());
const wq = o => o.getWorldQuaternion(new THREE.Quaternion());
const inv = o => o.matrixWorld.clone().invert();
function aim(A, b, c, target) {
  A.g.updateMatrixWorld(true);
  const cur = wpos(c).sub(wpos(b)).normalize();
  const d = new THREE.Quaternion().setFromUnitVectors(cur, target.clone().normalize());
  b.quaternion.copy(wq(b.parent).invert().multiply(d).multiply(wq(b)));
  A.g.updateMatrixWorld(true);
}
const toW = (A, v) => v.clone().applyQuaternion(A.g.quaternion);
function toBone(A, geo, bone) { A.g.updateMatrixWorld(true); geo.applyMatrix4(inv(bone)); return geo; }
function attach(A, obj, bone) { A.g.updateMatrixWorld(true); obj.applyMatrix4(inv(bone)); bone.add(obj); return obj; }

let dom, boneIdx = {}, garmentGeos, shoeGeos, logoDecal, logoMat;

/* uzuv yüzey profili: kemik ekseni boyunca, açıya göre deri yarıçapı (gergin bant) */
function profile(A, a, b, from, to, rowsN = 24, N = 128) {
  const Ap = wpos(A.bones[a]), ax = wpos(A.bones[b]).sub(Ap); ax.normalize();
  const u = V(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), v = new THREE.Vector3().crossVectors(ax, u);
  const r = new Float32Array(rowsN * N), step = (to - from) / (rowsN - 1), ids = new Set([boneIdx[a], boneIdx[b]]);
  // gerçek deri yüzeyi: kemik ekseninden dışarı ışın, uzvun o anki üçgenlerine
  const idx = A.mesh.geometry.index.array, pos = [], P = new THREE.Vector3(), Q = new THREE.Vector3();
  for (let f = 0; f < idx.length; f += 3) {
    if (!ids.has(dom[idx[f]])) continue;
    let ok = false; const tri = [];
    for (let k = 0; k < 3; k++) { A.mesh.getVertexPosition(idx[f + k], P); tri.push(P.x, P.y, P.z); const al = Q.copy(P).sub(Ap).dot(ax); if (al > from - .03 && al < to + .03) ok = true; }
    if (ok) pos.push(...tri);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const limb = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ side:THREE.DoubleSide })), rc = new THREE.Raycaster();
  for (let k = 0; k < rowsN; k++) for (let j = 0; j < N; j++) {
    const ang = (j + .5) / N * Math.PI * 2, o = Ap.clone().addScaledVector(ax, from + k * step);
    rc.set(o, u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(v, Math.sin(ang))); rc.far = .15;
    const h = rc.intersectObject(limb, false); if (h.length) r[k * N + j] = h[0].distance;
  }
  lg.dispose();
  for (let k = 0; k < rowsN; k++) {
    const row = r.subarray(k * N, k * N + N);
    for (let pass = 0; pass < N; pass++) { let any = false; for (let j = 0; j < N; j++) if (!row[j]) { const l = row[(j + N - 1) % N], q = row[(j + 1) % N]; if (l || q) row[j] = l && q ? (l + q) / 2 : l || q; else any = true; } if (!any) break; }
    for (let pass = 0; pass < 2; pass++) { const c = row.slice(); for (let j = 0; j < N; j++) row[j] = Math.max(c[j], (c[(j + N - 1) % N] + 2 * c[j] + c[(j + 1) % N]) / 4); }
  }
  // boş satırlar: komşu dolu satırlardan doğrusal ara değer
  const full = []; for (let k = 0; k < rowsN; k++) if (r[k * N] > 0) full.push(k);
  for (let k = 0; k < rowsN; k++) {
    if (r[k * N] > 0 || !full.length) continue;
    let a = full.filter(q => q < k).pop(), b = full.find(q => q > k); if (a === undefined) a = b; if (b === undefined) b = a;
    const t = a === b ? 0 : (k - a) / (b - a);
    for (let j = 0; j < N; j++) r[k * N + j] = r[a * N + j] * (1 - t) + r[b * N + j] * t;
  }
  // eksen boyunca: ±1 satır en büyük (deri asla dışarı taşmaz) + yumuşatma, sonra hiçbir yerde ham değerin altına inme
  const raw = r.slice();
  for (let j = 0; j < N; j++) for (let k = 0; k < rowsN; k++) r[k * N + j] = Math.max(raw[Math.max(0, k - 1) * N + j], raw[k * N + j], raw[Math.min(rowsN - 1, k + 1) * N + j]);
  for (let pass = 0; pass < 2; pass++) for (let j = 0; j < N; j++) {
    const c = []; for (let k = 0; k < rowsN; k++) c.push(r[k * N + j]);
    for (let k = 0; k < rowsN; k++) r[k * N + j] = Math.max(raw[k * N + j], (c[Math.max(0, k - 1)] + 2 * c[k] + c[Math.min(rowsN - 1, k + 1)]) / 4);
  }
  const at = (al, ang) => {
    const fk = Math.min(rowsN - 1.001, Math.max(0, (al - from) / step)), k = Math.floor(fk), tk = fk - k;
    ang = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const fj = ang / (Math.PI * 2) * N, j = Math.floor(fj) % N, tj = fj - Math.floor(fj), j2 = (j + 1) % N;
    const r0 = r[k * N + j] * (1 - tj) + r[k * N + j2] * tj, r1 = r[(k + 1) * N + j] * (1 - tj) + r[(k + 1) * N + j2] * tj;
    return r0 * (1 - tk) + r1 * tk;
  };
  const point = (al, ang, off) => { const rr = at(al, ang) + off; return Ap.clone().addScaledVector(ax, al).addScaledVector(u, Math.cos(ang) * rr).addScaledVector(v, Math.sin(ang) * rr); };
  const dir = ang => u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(v, Math.sin(ang));
  return { at, point, dir };
}
function surface(pr, al0, al1, ang0, ang1, off, nr = 10, na = 96) {
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
    const s = i / nr, t = j / na, al = al0 + (al1 - al0) * s, ang = ang0 + (ang1 - ang0) * t, p = pr.point(al, ang, off(s, t));
    pos.push(p.x, p.y, p.z); uv.push((ang - ang0) * pr.at(al, ang), al - al0);
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function seam(pr, al, off) {
  const pts = []; for (let j = 0; j < 160; j++) pts.push(pr.point(al, Math.PI * 2 * j / 160, off));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 200, .0008, 6, true);
}
// dikdörtgen cep: düz üst yüz, 5 mm yarıçaplı yuvarlak kenar
const pocketOff = (W, H, T) => (s, t) => { const d = Math.min(s * H, (1 - s) * H, t * W, (1 - t) * W), e = Math.min(5 * MM, T), x = Math.min(1, d / e); return .003 + T * Math.sqrt(1 - (1 - x) * (1 - x)); };

/* deriye yapıştır: her köşe en yakın deri noktalarının ağırlıklarını alır, kasla birlikte deforme olur */
function skinify(A, geo, region, allow) {
  const mesh = A.mesh, bones = mesh.skeleton.bones, inv0 = mesh.skeleton.boneInverses;
  const SI = mesh.geometry.attributes.skinIndex, SW = mesh.geometry.attributes.skinWeight;
  const cand = [], cp = [], P = new THREE.Vector3();
  for (let i = 0; i < dom.length; i++) { if (!region(i)) continue; mesh.getVertexPosition(i, P); cand.push(i); cp.push(P.x, P.y, P.z); }
  const pos = geo.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const bm = bones.map((b, k) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, inv0[k]));
  const M = new THREE.Matrix4(), T = new THREE.Matrix4(), v = new THREE.Vector3();
  for (let q = 0; q < n; q++) {
    v.fromBufferAttribute(pos, q);
    const best = [[1e9, -1], [1e9, -1], [1e9, -1], [1e9, -1]];
    for (let c = 0; c < cand.length; c++) {
      const dx = cp[c * 3] - v.x, dy = cp[c * 3 + 1] - v.y, dz = cp[c * 3 + 2] - v.z, d = dx * dx + dy * dy + dz * dz;
      if (d < best[3][0]) { best[3] = [d, cand[c]]; best.sort((a, b) => a[0] - b[0]); }
    }
    const acc = new Map();
    for (const [d, vi] of best) { if (vi < 0) continue; const f = 1 / (Math.sqrt(d) + 1e-3); for (let k = 0; k < 4; k++) { const w = SW.getComponent(vi, k) * f; const b = SI.getComponent(vi, k); if (w && (!allow || allow.has(b))) acc.set(b, (acc.get(b) || 0) + w); } }
    if (!acc.size) acc.set([...allow][0], 1);
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), tot = top.reduce((a, b) => a + b[1], 0);
    M.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    top.forEach(([b, w], k) => { si[q * 4 + k] = b; sw[q * 4 + k] = w / tot; T.copy(bm[b]).multiplyScalar(w / tot); for (let e = 0; e < 16; e++) M.elements[e] += T.elements[e]; });
    v.applyMatrix4(M.invert()); pos.setXYZ(q, v.x, v.y, v.z);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.computeVertexNormals();
  return geo;
}
function skinned(A, geo, mat, region, allow) {
  const m = new THREE.SkinnedMesh(skinify(A, geo, region, allow), mat); m.frustumCulled = false;
  A.mesh.parent.add(m); m.bind(A.mesh.skeleton, new THREE.Matrix4()); return m;
}

/* bant: kumaş halka + iki sıra dikiş + cırt (dişi) + cep.  w, pocket, velcro mm cinsinden */
function makeBand(A, { top, bottom, center, w, ang, pocket, velcro, led: hasLed }) {
  const len = wpos(A.bones[bottom]).distanceTo(wpos(A.bones[top])), W = w * MM;
  const al = typeof center === 'function' ? center(len) : len * center;
  const pr = profile(A, top, bottom, al - W / 2 - .01, al + W / 2 + .01), bone = A.bones[top];
  const ids = new Set([boneIdx[top], boneIdx[bottom]]), Ap = wpos(A.bones[top]), ax = wpos(A.bones[bottom]).sub(Ap).normalize(), P = new THREE.Vector3();
  const region = i => { if (!ids.has(dom[i])) return false; A.mesh.getVertexPosition(i, P); return Math.abs(P.sub(Ap).dot(ax) - al) < W / 2 + .03; };
  const geos = [[surface(pr, al - W / 2, al + W / 2, 0, Math.PI * 2, () => .0028, 8, 160), knit]];
  for (const e of [-1, 1]) for (const d of [1.5, 3.5]) geos.push([seam(pr, al + e * (W / 2 - d * MM), .0035), stitch]);
  const rM = pr.at(al, ang), [pw, ph, pt] = pocket.map(x => x * MM), half = pw / 2 / rM;
  if (velcro) {                                            // cırt dişi: bantla aynı hizada, dikişlerin içinde
    const [vw, vh] = velcro.map(x => x * MM), a2 = vw / 2 / rM, c2 = ang + half + 12 * MM / rM + a2;
    geos.push([surface(pr, al - vh / 2, al + vh / 2, c2 - a2, c2 + a2, () => .0038, 6, 60), velcro_]);
  }
  geos.push([surface(pr, al - ph / 2, al + ph / 2, ang - half, ang + half, pocketOff(pw, ph, pt), 40, 70), neo]);
  for (const [g, m] of geos) skinned(A, g, m, region, bottom.startsWith('foot') ? new Set([boneIdx[top]]) : ids);
  const top3 = pr.point(al + ph * .2, ang, .003 + pt + .0004), n = pr.dir(ang);
  let rings = [], pk = null, ledM = null;
  if (hasLed) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(.012, .003, .0015), led); l.position.copy(top3); l.quaternion.setFromUnitVectors(Z, n); attach(A, l, bone); ledM = l;
    const rg = new THREE.Group(); rg.position.copy(top3); rg.quaternion.setFromUnitVectors(Z, n); attach(A, rg, bone); pk = rg;
    rings = [0, 1, 2].map(() => { const r = new THREE.Mesh(new THREE.RingGeometry(.04, .043, 64), new THREE.MeshBasicMaterial({ color:0x00C8E0, transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false })); rg.add(r); return r; });
  }
  const mk = p => { const o = new THREE.Object3D(); o.position.copy(p); return attach(A, o, bone); };
  const focus = mk(pr.point(al, ang, .006)), out = mk(pr.point(al, ang, .3));
  const mod = mk(pr.point(al, ang, .003 + pt * .5)); mod.quaternion.setFromUnitVectors(Z, pr.dir(ang));
  if (hasLed) {                                            // bandın iç yüzündeki iki elektrot (x-ışını görünümü)
    for (const off of [22, 52]) {                         // cebin yanında, 30 mm arayla
      const eA = ang + half + off * MM / rM, n = pr.dir(eA), d = new THREE.Group(); d.position.copy(pr.point(al, eA, .0016)); d.quaternion.setFromUnitVectors(Z, n);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(.01, 48), elecMat), ring = new THREE.Mesh(new THREE.RingGeometry(.0115, .0128, 48), elecMat);
      disc.renderOrder = ring.renderOrder = 6; d.add(disc, ring); attach(A, d, bone);
    }
  }
  return { pr, al, ang, pk, rings, ph, focus, out, mod, ledM };
}

/* ---------- kıyafet geometrisi: bir kez, bağlanma pozunda ---------- */
function garmentGeo(mesh, test, off, colorOf, snap, reshape) {
  const geo = mesh.geometry, P = geo.attributes.position, N = geo.attributes.normal, idx = geo.index.array, sel = new Uint8Array(P.count);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); sel[i] = test(i, p) ? 1 : 0; }
  const keep = [], moved = new Map();
  for (let f = 0; f < idx.length; f += 3) {
    const t = [idx[f], idx[f + 1], idx[f + 2]], n = t.filter(i => sel[i]).length;
    if (n === 3) { keep.push(...t); continue; }
    if (!n || !snap) continue;
    const sn = t.filter(i => !sel[i]).map(i => [i, snap(i, p.fromBufferAttribute(P, i).clone())]);
    if (sn.every(([, q]) => q)) { sn.forEach(([i, q]) => moved.set(i, q)); keep.push(...t); }   // düz kesim: kenar köşeleri çizgiye taşınır
  }
  const pos = new Float32Array(P.count * 3), col = new Float32Array(P.count * 3), uvs = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); if (moved.has(i)) p.copy(moved.get(i)); n.fromBufferAttribute(N, i); if (reshape) reshape(i, p, n); p.addScaledVector(n, typeof off === 'function' ? off(i, p) : off); pos.set([p.x, p.y, p.z], i * 3);
    c.set(colorOf(i, p, n)); col.set([c.r, c.g, c.b], i * 3);
    const lx = p.x > 0 ? .09 : -.09; uvs[i * 2] = Math.atan2(p.z, p.x - lx) * .07; uvs[i * 2 + 1] = p.y;   // bacak etrafında silindirik
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', N.clone());
  g.setAttribute('skinIndex', geo.attributes.skinIndex); g.setAttribute('skinWeight', geo.attributes.skinWeight);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); g.setIndex(keep); g.computeVertexNormals();
  return g;
}
function logoTex() {                                      // yalnız ikon, beyaz tişört üstünde
  const cvs = document.createElement('canvas'); cvs.width = 1024; cvs.height = 934;
  const x = cvs.getContext('2d'), tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const img = new Image(); img.onload = () => { x.drawImage(img, 0, 0, 1024, 934); tex.needsUpdate = true; };
  img.src = 'logo.svg'; return tex;
}

/* ---------- egzersizler ---------- */
// hip: gövde eğiminin ne kadarı kalçadan (menteşe), kalanı omurgadan
const EX = {
  squat: { calf:.62, thigh:1.2, lean:.6,  hip:.45, arms:'forward' },
  rdl:   { calf:.12, thigh:.2,  lean:1.2, hip:.92, arms:'down' },
  curl:  {},
};
function restore(A) { for (const [b, q] of A.base) b.quaternion.copy(q); A.bones.pelvis.position.copy(A.pelvisBase); A.g.updateMatrixWorld(true); }
function rotW(A, b, axisW, ang) { b.quaternion.copy(wq(b.parent).invert().multiply(new THREE.Quaternion().setFromAxisAngle(axisW, ang)).multiply(wq(b))); A.g.updateMatrixWorld(true); }
function legPose(A, s, cfg) {
  const B = A.bones, a = s * cfg.calf, h = s * cfg.thigh, lat = toW(A, V(1, 0, 0));
  rotW(A, B.pelvis, lat, s * cfg.lean * cfg.hip);           // kalça menteşesi
  const plan = A.legs.map(L => {
    const T = L.knee.distanceTo(L.hip), C = L.ank.distanceTo(L.knee);
    const td = V((L.knee.x - L.hip.x) / T, -Math.cos(h), Math.sin(h)).normalize();
    const cd = V((L.ank.x - L.knee.x) / C, -Math.cos(a), -Math.sin(a)).normalize();
    const now = A.g.worldToLocal(wpos(B['thigh_' + L.s]));
    return { L, td, cd, d: L.ank.clone().addScaledVector(cd, -C).addScaledVector(td, -T).sub(now) };
  });
  const d = plan[0].d.clone().add(plan[1].d).multiplyScalar(.5);
  B.pelvis.position.add(toW(A, d).applyQuaternion(wq(B.pelvis.parent).invert()));
  A.g.updateMatrixWorld(true);
  rotW(A, B.spine_01, lat, s * cfg.lean * (1 - cfg.hip));   // kalan eğim omurgadan
  for (const { L, td, cd } of plan) {
    aim(A, B['thigh_' + L.s], B['calf_' + L.s], toW(A, td));
    aim(A, B['calf_' + L.s], B['foot_' + L.s], toW(A, cd));
    const f = B['foot_' + L.s];
    f.quaternion.copy(wq(f.parent).invert().multiply(A.g.quaternion.clone().multiply(L.foot)));   // topuk yerde
  }
  if (cfg.arms === 'forward') {
    const fw = Math.min(1, s * 1.15) * 1.4;
    aim(A, B.upperarm_l, B.lowerarm_l, toW(A, V(.3 - s * .18, -Math.cos(fw), Math.sin(fw))));
    aim(A, B.upperarm_r, B.lowerarm_r, toW(A, V(-.3 + s * .18, -Math.cos(fw), Math.sin(fw))));
  } else {                                                   // dambıllar yere dik sarkar
    for (const sd of ['l', 'r']) {
      aim(A, B['upperarm_' + sd], B['lowerarm_' + sd], toW(A, V(sd == 'l' ? .1 : -.1, -1, .04)));
      aim(A, B['lowerarm_' + sd], B['hand_' + sd], toW(A, V(sd == 'l' ? .03 : -.03, -1, .02)));
    }
  }
}
function pose(A, s, t) {
  restore(A);
  const B = A.bones;
  if (A.ex === 'curl') {
    const e = s * .28;                                       // tepe noktada dirsek hafif öne
    for (const sd of ['l', 'r']) {
      const x = sd == 'l' ? 1 : -1;
      aim(A, B['upperarm_' + sd], B['lowerarm_' + sd], toW(A, V(x * .1, -Math.cos(e), Math.sin(e))));
      B['lowerarm_' + sd].quaternion.slerpQuaternions(A.qDown[sd], A.qUp[sd], s);
    }
    rotW(A, B.spine_01, toW(A, V(1, 0, 0)), -s * .05);       // hafif geriye yaslanma
  } else legPose(A, s, EX[A.ex]);
  rotW(A, B.spine_02, toW(A, V(1, 0, 0)), Math.sin(t * 1.7) * .012);   // nefes
  A.g.updateMatrixWorld(true);
  if (A.cableMarks) {
    const curve = new THREE.CatmullRomCurve3(A.cableMarks.map(wpos), false, 'centripetal');
    if (A.cable) { A.cable.geometry.dispose(); A.cable.geometry = new THREE.TubeGeometry(curve, 48, .0021, 8); }
    else { A.cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, .0021, 8), cableM); scene.add(A.cable); }
  }
}

/* ---------- sporcu ---------- */
/* avuç kavrama: parmaklar bara sarılır, bar avucun içinde */
function grip(A, sd) {
  const B = A.bones, hand = B['hand_' + sd];
  A.g.updateMatrixWorld(true);
  const hp = wpos(hand), mid = wpos(B['middle_01_' + sd]), iw = wpos(B['index_01_' + sd]), pw = wpos(B['pinky_01_' + sd]);
  const ax = mid.clone().sub(hp).normalize(), lat = iw.clone().sub(pw);
  lat.addScaledVector(ax, -lat.dot(ax)).normalize();
  const pn = new THREE.Vector3().crossVectors(ax, lat).normalize();
  if (wpos(B['thumb_03_' + sd]).sub(hp).dot(pn) < 0) pn.negate();      // avuç tarafı = başparmağın olduğu taraf
  // bükülme yönü: işaret parmağı ucu avuca yaklaşmalı
  const i1 = B['index_01_' + sd], i2 = B['index_02_' + sd], q0 = i1.quaternion.clone(), p0 = wpos(i2);
  rotW(A, i1, lat, .4); const sgn = wpos(i2).sub(p0).dot(pn) > 0 ? 1 : -1; i1.quaternion.copy(q0); A.g.updateMatrixWorld(true);
  const lens = { index:[1.15, 1.45, 1.0], middle:[1.2, 1.5, 1.0], ring:[1.25, 1.5, 1.0], pinky:[1.3, 1.45, 1.0] };
  for (const f in lens) ['01', '02', '03'].forEach((k, n) => { const b = B[`${f}_${k}_${sd}`]; if (b) rotW(A, b, lat, sgn * lens[f][n]); });
  for (const [k, a] of [['02', .45], ['03', .6]]) { const b = B[`thumb_${k}_${sd}`]; if (b) rotW(A, b, ax, (sd == 'l' ? -1 : 1) * sgn * a); }
  // dambıl: bar avuç ortasında, parmakların içinde
  const c = hp.clone().addScaledVector(ax, mid.distanceTo(hp) * 1.02).addScaledVector(pn, .024);
  const db = new THREE.Group(); db.position.copy(c); db.quaternion.setFromUnitVectors(V(0, 1, 0), lat);
  db.add(new THREE.Mesh(new THREE.CylinderGeometry(.0135, .0135, .21, 20), iron));
  for (const k of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.048, .048, .045, 32), iron); p.position.y = k * .08; db.add(p); }
  attach(A, db, hand);
}
function makeAthlete(root, d) {
  const A = { ex: d.ex, g: new THREE.Group(), bones: {}, main: d.main };
  stage.add(A.g); A.g.add(root);
  root.traverse(c => { if (c.isBone && !A.bones[c.name]) A.bones[c.name] = c; if (c.isSkinnedMesh && c.visible) A.mesh = c; });
  const B = A.bones; A.g.updateMatrixWorld(true);

  // kıyafet: beyaz Zeval tişört (büyük logo), mavi kot, ayakkabı
  const wear = (geo, mat) => { const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; A.mesh.parent.add(m); m.bind(A.mesh.skeleton, new THREE.Matrix4()); };
  wear(garmentGeos.shirt, tee); wear(d.ex === 'curl' ? garmentGeos.jeans : garmentGeos.jorts, denim);
  for (const sd of ['l', 'r']) { const sg = new THREE.Group(); shoeGeos[sd].forEach(([g, m]) => sg.add(new THREE.Mesh(g, m))); attach(A, sg, B['foot_' + sd]); }
  const chest = new Set(['spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'neck_01'].map(n => boneIdx[n]));
  const dm = skinned(A, new THREE.BufferGeometry().copy(logoDecal), logoMat, i => chest.has(dom[i])); dm.renderOrder = 2;

  // duruş
  const armOut = A.ex === 'curl' ? .1 : .34;
  aim(A, B.upperarm_r, B.lowerarm_r, V(-armOut, -1, .02)); aim(A, B.upperarm_l, B.lowerarm_l, V(armOut, -1, .02));
  aim(A, B.lowerarm_r, B.hand_r, V(-.2, -1, .3)); aim(A, B.lowerarm_l, B.hand_l, V(.2, -1, .3));
  for (const s of ['l', 'r']) aim(A, B['thigh_' + s], B['calf_' + s], V(s == 'l' ? .05 : -.05, -1, 0));
  if (A.ex === 'curl') {
    A.qDown = {}; A.qUp = {};
    for (const sd of ['l', 'r']) {
      const x = sd == 'l' ? 1 : -1, fa = B['lowerarm_' + sd], hd = B['hand_' + sd];
      aim(A, fa, hd, V(x * .04, -1, .12)); A.qDown[sd] = fa.quaternion.clone();
      aim(A, fa, hd, V(x * .02, .62, .78)); A.qUp[sd] = fa.quaternion.clone();
      fa.quaternion.copy(A.qDown[sd]);
    }
    A.g.updateMatrixWorld(true);
  }
  if (A.ex !== 'squat') { grip(A, 'l'); grip(A, 'r'); }

  // Zeval bantları
  A.bands = d.bands.map(bd => makeBand(A, bd));
  A.rings = A.bands.flatMap(b => b.rings);
  A.pod = A.bands[0].pk;
  if (d.cable) {
    const [t, c] = A.bands;
    const mk = (bone, p) => { const o = new THREE.Object3D(); o.position.copy(p); return attach(A, o, B[bone]); };
    A.cableMarks = [
      mk('thigh_l', t.pr.point(t.al + t.ph / 2 + 3 * MM, t.ang, .004)),
      mk('thigh_l', t.pr.point(t.al + 75 * MM, .15, .006)),
      mk('calf_l', c.pr.point(c.al - 70 * MM, .1, .008)),
      mk('calf_l', c.pr.point(c.al - c.ph / 2 - 3 * MM, c.ang, .004)),
    ];
  }

  // temel poz
  A.g.updateMatrixWorld(true);
  A.base = new Map(); root.traverse(c => { if (c.isBone) A.base.set(c, c.quaternion.clone()); });
  A.pelvisBase = B.pelvis.position.clone();
  A.legs = ['l', 'r'].map(s => ({ s, hip: wpos(B['thigh_' + s]), knee: wpos(B['calf_' + s]), ank: wpos(B['foot_' + s]), foot: wq(B['foot_' + s]) }));
  A.g.position.fromArray(d.pos); A.home = A.g.position.clone(); A.rot = d.rot;
  return A;
}

/* ---------- yükleme ---------- */
const athletes = [];
const iron = new THREE.MeshStandardMaterial({ color:0x2a2c30, roughness:.4, metalness:.7 });
new FBXLoader().load('model/zeval_atlet.fbx', async o => {
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  let mesh;
  o.traverse(c => { if (c.isSkinnedMesh && (!mesh || c.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = c; });
  o.traverse(c => { if (c.isSkinnedMesh && c !== mesh) c.visible = false; });
  const g0 = mesh.geometry; g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  mesh.geometry = mergeVertices(g0, 1e-5); mesh.geometry.computeVertexNormals();
  mesh.material = skin; mesh.frustumCulled = false;
  scene.add(o); o.updateMatrixWorld(true);
  mesh.skeleton.pose(); mesh.bind(mesh.skeleton, new THREE.Matrix4());   // FBX'in Z-yukarı bağlama matrisi
  o.updateMatrixWorld(true);
  mesh.skeleton.bones.forEach((b, i) => { if (boneIdx[b.name] === undefined) boneIdx[b.name] = i; });
  const SI = mesh.geometry.attributes.skinIndex, SW = mesh.geometry.attributes.skinWeight;
  dom = new Int16Array(SI.count);
  for (let i = 0; i < SI.count; i++) { let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > bw) { bw = w; bi = SI.getComponent(i, k); } } dom[i] = bi; }
  const bn = {}; o.traverse(c => { if (c.isBone && !bn[c.name]) bn[c.name] = c; });
  const nameOf = i => mesh.skeleton.bones[dom[i]].name;
  const tAlong = (p, a, b) => { const P0 = wpos(bn[a]), ab = wpos(bn[b]).sub(P0); return p.clone().sub(P0).dot(ab) / ab.lengthSq(); };
  const pelY = wpos(bn.pelvis).y;
  // kumaş bacağa yapışmaz: kemik ekseni etrafında düz bir boru gibi durur
  const legTube = (Rt) => (i, p, nrm) => { const n = nameOf(i), m = /^(thigh|calf)_(l|r)$/.exec(n); if (!m) return;
    const a = wpos(bn[n]), b = wpos(bn[m[1] === 'thigh' ? 'calf_' + m[2] : 'foot_' + m[2]]), ab = b.clone().sub(a);
    const t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq())), ax = a.clone().addScaledVector(ab, t), rv = p.clone().sub(ax), r = rv.length();
    const R = Rt(m[1], t); if (!R || r < 1e-4) return;
    const w = m[1] === 'thigh' ? Math.min(1, t / .25) : 1, rr = Math.max(r, r + (R - r) * w);
    p.copy(ax).addScaledVector(rv, rr / r); nrm.copy(rv).normalize(); };

  const hem = pelY + .045;
  const shirtTest = (i, p) => { const n = nameOf(i);
    if (/spine|clavicle|pelvis/.test(n)) return p.y > hem;
    if (/upperarm/.test(n)) return tAlong(p, n, n.replace('upper', 'lower')) < .34;
    return false; };
  garmentGeos = {
    shirt: garmentGeo(mesh, shirtTest, (i, p) => .0085 + .0035 * Math.min(1, Math.max(0, (pelY + .17 - p.y) / .07)), () => 0xffffff, (i, p) => /spine|pelvis|thigh/.test(nameOf(i)) && p.y > hem - .05 ? (p.y = hem, p) : null),
    jorts: garmentGeo(mesh, (i, p) => { const n = nameOf(i);   // bacak bantlı sporcular: bol kot şort (bant çıplak deriye)
      if (n === 'pelvis' || /spine_01/.test(n)) return p.y < pelY + .1;
      if (/thigh/.test(n)) return tAlong(p, n, n.replace('thigh', 'calf')) < .4;
      return false; }, .008, (i, p, n) => { const k = .7 + .38 * Math.max(0, n.z) * Math.min(1, Math.max(0, (p.y - .3) / .35)); return new THREE.Color(Math.min(1, k), Math.min(1, k), Math.min(1, k)).getHex(); }, null,
      legTube((seg, t) => seg === 'thigh' ? .092 - .01 * t : 0)),
    jeans: garmentGeo(mesh, (i, p) => { const n = nameOf(i);
      if (n === 'pelvis' || /spine_01/.test(n)) return p.y < pelY + .1;
      return /thigh/.test(n) || (/calf/.test(n) && p.y > .07); }, .008, (i, p, n) => { const k = .7 + .38 * Math.max(0, n.z) * Math.min(1, Math.max(0, (p.y - .3) / .35)); return new THREE.Color(Math.min(1, k), Math.min(1, k), Math.min(1, k)).getHex(); }, null,
      legTube((seg, t) => seg === 'thigh' ? .088 - .02 * t : .066 - .004 * t)),
    shoes: garmentGeo(mesh, (i, p) => { const n = nameOf(i); return /foot|ball/.test(n) || (/calf/.test(n) && p.y < .115); },
      (i, p) => p.y < .03 ? .016 : .011,
      (i, p) => p.y < .026 ? 0xF4F4F4 : (p.y < .031 ? 0x00C8E0 : (p.y > .095 ? 0xF4F4F4 : 0x2b2d31)), null,
      (i, p) => { if (p.y < .012) p.y = Math.min(p.y, -.004); }),
  };
  // ayakkabı: ayağın izinden çıkarılmış taban + üst; ayak kemiğine sabit
  shoeGeos = {};
  for (const sd of ['l', 'r']) {
    const fb = wpos(bn['foot_' + sd]), bb = wpos(bn['ball_' + sd]), fwd = bb.clone().sub(fb).setY(0).normalize(), up = V(0, 1, 0), lat = new THREE.Vector3().crossVectors(up, fwd);
    const P = mesh.geometry.attributes.position, q = new THREE.Vector3(), pts = [];
    for (let i = 0; i < P.count; i++) { const n = nameOf(i); if (n !== 'foot_' + sd && n !== 'ball_' + sd && !(n === 'calf_' + sd && q.fromBufferAttribute(P, i).y < .11)) continue;
      q.fromBufferAttribute(P, i).sub(fb); pts.push([q.dot(fwd), q.dot(lat), q.y + fb.y]); }
    const g0 = Math.min(...pts.map(p => p[2])), u0 = Math.min(...pts.map(p => p[0])), u1 = Math.max(...pts.map(p => p[0])), NB = 16;
    const bins = [...Array(NB)].map(() => ({ a:1, b:-1, h:0 }));
    for (const [u, w, y] of pts) { const k = Math.min(NB - 1, Math.floor((u - u0) / (u1 - u0) * NB)), B = bins[k]; B.a = Math.min(B.a, w); B.b = Math.max(B.b, w); B.h = Math.max(B.h, y - g0); }
    const sm = (k, f) => { const v = [k - 1, k, k + 1].filter(j => j >= 0 && j < NB).map(j => bins[j][f]); return f === 'a' ? Math.min(...v) : Math.max(...v); };
    const uc = k => u0 + (k + .5) / NB * (u1 - u0), M = .006, sh = new THREE.Shape();
    sh.moveTo(u0 - M, (sm(0, 'a') + sm(0, 'b')) / 2);
    for (let k = 0; k < NB; k++) sh.lineTo(uc(k), sm(k, 'a') - M);
    sh.lineTo(u1 + M, (sm(NB - 1, 'a') + sm(NB - 1, 'b')) / 2);
    for (let k = NB - 1; k >= 0; k--) sh.lineTo(uc(k), sm(k, 'b') + M);
    const toW = new THREE.Matrix4().makeBasis(fwd, lat, up).setPosition(fb.clone().setY(g0));
    const sole = new THREE.ExtrudeGeometry(sh, { depth:.014, bevelEnabled:true, bevelThickness:.003, bevelSize:.0065, bevelSegments:3, curveSegments:6 }); sole.translate(0, 0, .0075);
    const tread = new THREE.ExtrudeGeometry(sh, { depth:.003, bevelEnabled:true, bevelThickness:.001, bevelSize:.006, bevelSegments:1 }); tread.translate(0, 0, .001);
    const stripe = new THREE.ExtrudeGeometry(sh, { depth:.002, bevelEnabled:true, bevelThickness:.0004, bevelSize:.0072, bevelSegments:1 }); stripe.translate(0, 0, .0215);
    // üst: ayak boyunca kemer kesitlerden örülmüş kubbe, yuvarlak burun ve topuk
    const hs = [...Array(NB)].map((_, k) => Math.max(.042, ([k - 1, k, k + 1].filter(j => j >= 0 && j < NB).reduce((m, j) => m + bins[j].h, 0) / [k - 1, k, k + 1].filter(j => j >= 0 && j < NB).length) + .01));
    const rows = bins.map((B, k) => ({ u:uc(k), c:(sm(k, 'a') + sm(k, 'b')) / 2, r:(sm(k, 'b') - sm(k, 'a')) / 2 + M, h:hs[k] }));
    const capR = (e, L, dir) => [.3, .55, .75, .9, 1].map(t => { const f = Math.sqrt(1 - t * t); return { u:e.u + dir * L * t, c:e.c, r:e.r * f, h:.018 + (e.h - .018) * Math.pow(f, .45) }; });
    const R = [...capR(rows[0], .022, -1).reverse(), ...rows, ...capR(rows[NB - 1], .03, 1)], NA = 18, base = .017;
    const pos = [], idx = [];
    for (const w of R) for (let j = 0; j <= NA; j++) { const th = Math.PI * j / NA; pos.push(w.u, w.c - w.r * Math.cos(th), base + (w.h - base) * Math.pow(Math.sin(th), .55)); }
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < NA; j++) { const a0 = i * (NA + 1) + j, b0 = a0 + NA + 1; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    const upper = new THREE.BufferGeometry(); upper.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); upper.setIndex(idx); upper.computeVertexNormals();
    const hAt = u => { const f = Math.min(NB - 1.001, Math.max(0, (u - u0) / (u1 - u0) * NB - .5)), k = Math.floor(f), t = f - k; return hs[k] * (1 - t) + hs[Math.min(NB - 1, k + 1)] * t; };
    const parts = [[tread, shoeTread], [sole, shoeSole], [stripe, shoeCam], [upper, shoeUp]];
    for (let k = 0; k < 5; k++) { const u = .015 + k * .018, b = new THREE.BoxGeometry(.006, .02, .003); b.translate(u, 0, hAt(u) + .0005); parts.push([b, shoeSole]); }   // bağcık
    const tab = new THREE.BoxGeometry(.004, .018, .03); tab.translate(u0 - M - .008, 0, hAt(u0) - .012); parts.push([tab, shoeCam]);   // topuk şeridi
    parts.forEach(([g]) => g.applyMatrix4(toW));
    shoeGeos[sd] = parts;
  }
  { // göğüs ortasında büyük logo: tişörte yansıtılmış çıkartma
    const { DecalGeometry } = await import('three/addons/geometries/DecalGeometry.js');
    const P = garmentGeos.shirt.attributes.position, p = new THREE.Vector3(); let c = null;
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); if (Math.abs(p.x) < .012 && Math.abs(p.y - 1.29) < .015 && p.z > 0 && (!c || p.z > c.z)) c = p.clone(); }
    const tmp = new THREE.Mesh(garmentGeos.shirt); tmp.updateMatrixWorld(true);
    logoDecal = new DecalGeometry(tmp, c, new THREE.Euler(0, 0, 0), V(.19, .19 * 934 / 1024, .16));
    const pa = logoDecal.attributes.position, na = logoDecal.attributes.normal;
    for (let i = 0; i < pa.count; i++) pa.setXYZ(i, pa.getX(i) + na.getX(i) * .0006, pa.getY(i) + na.getY(i) * .0006, pa.getZ(i) + na.getZ(i) * .0006);
    logoMat = new THREE.MeshStandardMaterial({ map:logoTex(), transparent:true, roughness:.75, polygonOffset:true, polygonOffsetFactor:-4, depthWrite:false });
  }
  scene.remove(o);

  /* sporcular: aynı sistem, farklı kas */
  const defs = [
    { ex:'squat', main:true, pos:[0, 0, 0], rot:-.75, cable:true, bands:[
      { top:'thigh_l', bottom:'calf_l', center: len => len - 150 * MM, w:80, ang:.5, pocket:[70, 50, 15], velcro:[230, 70], led:true },   // ön uyluk
      { top:'calf_l', bottom:'foot_l', center: () => 120 * MM, w:60, ang:.45, pocket:[45, 36, 8], velcro:[180, 50] } ] },
    { ex:'curl', pos:[1.05, 0, -.35], rot:-.35, bands:[
      { top:'upperarm_l', bottom:'lowerarm_l', center:.55, w:60, ang:Math.PI / 2 + .25, pocket:[45, 36, 10], velcro:[150, 50], led:true } ] },   // biseps
    { ex:'rdl', pos:[-1.05, 0, -.35], rot:2.55, bands:[
      { top:'thigh_l', bottom:'calf_l', center:.5, w:80, ang:-Math.PI / 2 - .35, pocket:[70, 50, 15], velcro:[230, 70], led:true } ] },     // arka uyluk
  ];
  stage.position.set(0, 0, 0); stage.updateMatrixWorld(true);
  for (const d of defs) athletes.push(makeAthlete(clone(o), d));
});

/* ---------- kamera / boyut ---------- */
let mobile = false;
function size() {
  const w = cv.clientWidth, h = cv.clientHeight;
  R.setSize(w, h, false); cam.aspect = w / h;
  mobile = w < 820;
  cam.fov = mobile ? 40 : 30;
  cam.updateProjectionMatrix();
}
addEventListener('resize', size); size();

const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 96), new THREE.MeshStandardMaterial({ color:new THREE.Color(CSSV('--floor') || '#141518'), roughness:1 }));
floor.rotation.x = -Math.PI / 2; floor.position.z = -.7; stage.add(floor);
const grid = new THREE.PolarGridHelper(3.2, 16, 8, 96, 0x22252a, 0x1b1d21); grid.position.z = -.7; stage.add(grid);

/* ---------- canlandırma: herkes aynı tekrarda, aynı yorgunlukta ---------- */
const $ = id => document.getElementById(id);
const st = $('st'), pct = $('pct'), barEl = $('bar'), wave = $('wave'), root = document.documentElement;
let mx = 0, my = 0, last = performance.now();
const ease0 = 0;
const buf = new Array(120).fill(0);
addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
const Q = new URLSearchParams(location.search), FIX = Q.has('s') ? +Q.get('s') : null, CLOSE = Q.get('cam');
const WORK = 12, REST = 2.6;                              // ortak saat: yorgunluk ve uyarı herkes için aynı anda
const G = { fat:.35, rest:0, buzz:false };
const TEMPO = { squat:{ P:3.0, u:0 }, curl:{ P:2.3, u:.4 }, rdl:{ P:3.6, u:.75 } };   // her sporcu kendi ritminde
const ease = x => x * x * (3 - 2 * x);
function tempo(u) {                                        // iniş · alt bekleme · kalkış · üstte nefes
  if (u < .45) return { s: ease(u / .45), act: .55 };
  if (u < .52) return { s: 1, act: .3 };
  if (u < .82) return { s: 1 - ease((u - .52) / .3), act: 1 };
  return { s: 0, act: .12 };
}
function update(dt, t, mode, q) {
  if (mode === 'rise') { G.rest = 0; G.fat += ((.12 + .86 * q) - G.fat) * Math.min(1, dt * 4); }
  else if (mode === 'alarm') { G.fat = 1; G.bt = (G.bt || 0) + dt; G.rest = (G.bt % 3.2) < 2 ? 1 : 0; }
  else if (G.rest > 0) { G.rest -= dt; G.fat = Math.max(0, G.fat - dt / REST); if (G.rest <= 0) G.fat = 0; }
  else { G.fat = Math.min(1, G.fat + dt / WORK); if (G.fat >= 1) G.rest = REST; }
  for (const A of athletes) {
    const T = TEMPO[A.ex];
    if (A.u === undefined) { A.u = T.u; A.s = 0; A.act = 0; }
    if (G.rest > 0) { A.s += (0 - A.s) * Math.min(1, dt * 5); A.act = .05; A.u = T.u; continue; }   // uyarıda herkes bırakır
    A.u = (A.u + dt / (T.P * (1 + G.fat * .45))) % 1;     // yoruldukça yavaşlar
    const k = tempo(A.u); A.s = k.s; A.act = k.act;
    if (G.fat > .6 && k.act === 1) A.s += Math.sin(t * 38 + T.u * 9) * .006 * G.fat;   // yorgun kalkışta titreme
  }
}


/* ---------- modül: cepten çıkar, katmanlarına ayrılır ----------
   ölçüler mm; Y ekseni modülün kalınlığı (bacakta deriden dışarı) */
const Mod = (() => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const shell = new THREE.MeshPhysicalMaterial({ color:0x2b2d31, roughness:.55, clearcoat:.3 });
  const pcbM = new THREE.MeshStandardMaterial({ color:0x123a36, roughness:.6 });
  const chip = new THREE.MeshStandardMaterial({ color:0x111214, roughness:.4 });
  const can = new THREE.MeshStandardMaterial({ color:0xb9bcc2, roughness:.3, metalness:.9 });
  const foil = new THREE.MeshStandardMaterial({ color:0xc8ccd3, roughness:.35, metalness:.6 });
  const gold = new THREE.MeshStandardMaterial({ color:0xc9a54a, roughness:.35, metalness:.9 });
  const box = (w, h, d, m, r = 0) => new THREE.Mesh(r ? new RoundedBoxGeometry(w * MM, h * MM, d * MM, 4, r * MM) : new THREE.BoxGeometry(w * MM, h * MM, d * MM), m);
  const cyl = (r, h, m) => new THREE.Mesh(new THREE.CylinderGeometry(r * MM, r * MM, h * MM, 40), m);
  const at = (o, x, y, z) => (o.position.set(x * MM, y * MM, z * MM), o);
  const part = (name, y0, y1, ...kids) => { const p = new THREE.Group(); kids.forEach(k => p.add(k)); g.add(p); return { p, name, y0:y0 * MM, y1:y1 * MM, ax:0 }; };
  const parts = [
    part('Alt kapak · çıtçıtlı', -5, -36,
      box(70, 5, 50, shell, 2.4), at(cyl(4, 3, can), -18, -4, 0), at(cyl(4, 3, can), 18, -4, 0)),
    part('sEMG · işlemci · IMU', -1.2, -14,
      box(64, 1.6, 44, pcbM), at(box(18, 3, 24, can), -14, 2.3, 0), at(box(7, 1.2, 7, chip), 8, 1.4, -8),
      at(box(3.5, 1, 3.5, chip), 8, 1.3, 9), at(box(10, .4, 3, gold), 24, 1, 14), at(box(10, .4, 3, gold), 24, 1, -14)),
    part('LiPo pil', 3, 8, box(44, 4.5, 32, foil, 1.5)),
    part('Titreşim motoru', 3, 24, at(cyl(5, 3, can), 25, 0, 10)),
    part('Üst kapak', 6.5, 40, box(70, 6, 50, shell, 2.6), at(box(12, .8, 2.2, led), 0, 3.1, 18)),
  ];
  parts.forEach(q => q.p.position.y = q.y0);
  return { g, parts };
})();
const tagsEl = document.getElementById('parts'), tagEls = Mod.parts.map(q => { const d = document.createElement('div'); d.className = 'tag'; d.textContent = q.name; tagsEl && tagsEl.append(d); return d; });
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), pA = new THREE.Vector3(), pB = new THREE.Vector3(), tmpV = new THREE.Vector3();
const toY = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);   // modül Y = cep normali (Z)
function updateModule(t) {
  const el = chapters.find(c => c.dataset.shot === 'module'), main = athletes.find(A => A.main);
  if (!el || !main) return;
  const p = (scrollY + innerHeight / 2 - el.offsetTop) / el.offsetHeight;
  const out = sm(.0, .32, p) * (1 - sm(.82, 1.05, p)), ex = sm(.3, .52, p) * (1 - sm(.68, .86, p));
  Mod.g.visible = out > .001;
  main.bands[0].pk.visible = main.bands[0].ledM.visible = out < .02;
  tagsEl && tagsEl.classList.toggle('on', ex > .6);
  if (!Mod.g.visible) return;
  const mk = main.bands[0].mod; mk.getWorldPosition(pA); mk.getWorldQuaternion(qA).multiply(toY);
  // vitrin: kameraya bağlı, masaüstünde sağda, telefonda metnin altında
  const fwd = cam.getWorldDirection(new THREE.Vector3()), up = V(0, 1, 0).applyQuaternion(cam.quaternion), right = new THREE.Vector3().crossVectors(fwd, up);
  const D = .7, S = mobile ? 1.8 : 2.0;
  pB.copy(cam.position).addScaledVector(fwd, D).addScaledVector(right, mobile ? -.038 : .035).addScaledVector(up, mobile ? -.06 : -.005);
  qB.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.62, (mobile ? -.3 : -.55) + Math.sin(t * .5) * .1, 0)));
  Mod.g.position.lerpVectors(pA, pB, out); Mod.g.quaternion.slerpQuaternions(qA, qB, out); Mod.g.scale.setScalar(1 + (S - 1) * out);
  const r = cv.getBoundingClientRect();
  Mod.parts.forEach((q, i) => {
    q.p.position.y = q.y0 + (q.y1 - q.y0) * ex;
    tmpV.set(38 * MM, 0, 0); q.p.localToWorld(tmpV); tmpV.project(cam);
    tagEls[i].style.transform = `translate(${((tmpV.x * .5 + .5) * r.width + r.left).toFixed(1)}px, ${((-tmpV.y * .5 + .5) * r.height + r.top).toFixed(1)}px)`;
  });
}

/* ---------- kaydırma hikâyesi: her bölümün bir kamera çekimi var ---------- */
const chapters = [...document.querySelectorAll('[data-shot]')];
if (Q.has('dbg')) Object.assign(window, { __elec: elecMat, __ath: athletes, __cam: cam, __R: R, __scene: scene });
const PICK = [['squat', 0, .8, -.05], ['squat', 1, .75, -.05], ['curl', 0, .8, .06, [-.75, 0, 1], .12], ['rdl', 0, .9, .1, [.35, 0, -1]]];
let pick = 0, picked = false, pickT = 0;
document.querySelectorAll('.pick button').forEach(b => b.addEventListener('click', () => { picked = true; setPick(+b.dataset.m); }));
function setPick(k) { pick = k; pickT = 0; document.querySelectorAll('.pick button').forEach(b => b.classList.toggle('on', +b.dataset.m === k)); }
function scrollState() {
  const c = scrollY + innerHeight / 2, mids = chapters.map(el => el.offsetTop + el.offsetHeight / 2);
  let i = 0; while (i < mids.length - 1 && c > mids[i + 1]) i++;
  const raw = i < mids.length - 1 ? Math.min(1, Math.max(0, (c - mids[i]) / (mids[i + 1] - mids[i]))) : 0;
  const t = ease(Math.min(1, Math.max(0, (raw - .2) / .6)));             // ortada bir süre sabit kalır
  const near = raw > .5 ? Math.min(i + 1, mids.length - 1) : i;
  const el = chapters[near], q = Math.min(1, Math.max(0, (scrollY + innerHeight * .75 - el.offsetTop) / el.offsetHeight));
  return { i, t, near, q };
}
const V0 = new THREE.Vector3(), UP = V(0, 1, 0);
const camNow = { pos: null, look: null };
function wideShot() {
  const tx = stage.position.x;
  return mobile ? { pos: V(tx + mx * .1, 1.55, 6.3), look: V(tx, 1.3, -.5) }
                : { pos: V(tx - .65 + mx * .15, 1.3 - my * .1, 7.6), look: V(tx - 1.5, .88, -.3) };
}
function bandShot(ex, bi, dist, lift = .06, local = null, off = .36) {
  const A = athletes.find(a => a.ex === ex); if (!A) return wideShot();
  if (mobile) dist *= 1.75;                                // dar ekran: daha geriden
  const b = A.bands[bi], c = (b.smC || b.focus.getWorldPosition(new THREE.Vector3())).clone(), o = (b.smO || b.out.getWorldPosition(new THREE.Vector3())).clone();   // yavaş ortalama: kamera squat'la zıplamaz
  const dir = local ? V(...local).applyQuaternion(A.g.getWorldQuaternion(new THREE.Quaternion())) : o.sub(c); dir.y *= .3; dir.normalize();
  const pos = c.clone().addScaledVector(dir, dist).add(V(0, lift, 0));
  const look = c.clone();
  if (mobile) look.y += dist * .16;                        // metin üstte, bant altta
  else { const right = new THREE.Vector3().crossVectors(c.clone().sub(pos), UP).normalize(); look.addScaledVector(right, -dist * off); }   // metin solda, bant sağda
  return { pos, look };
}
function shotOf(name) {
  if (name === 'band') return bandShot('squat', 0, .55, -.12);
  if (name === 'signal') return bandShot('squat', 0, 1.25, .15);
  if (name === 'module') return bandShot('squat', 0, 1.25, .15);
  if (name === 'buzz') return bandShot('squat', 0, .85, -.05);
  if (name === 'muscle') { const [ex, bi, d, l, loc, o] = PICK[pick]; return bandShot(ex, bi, d, l, loc, o); }
  return wideShot();
}

const ledPos = new THREE.Vector3();
function tick(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
  const S = scrollState(), shotA = chapters[S.i] ? chapters[S.i].dataset.shot : 'wide', shotB = chapters[Math.min(S.i + 1, chapters.length - 1)].dataset.shot;
  const nearShot = chapters[S.near] ? chapters[S.near].dataset.shot : 'wide';
  update(dt, t, nearShot === 'signal' ? 'rise' : nearShot === 'module' ? 'rise' : nearShot === 'buzz' ? 'alarm' : 'auto', nearShot === 'module' ? .7 : S.q);
  chapters.forEach((el, k) => el.classList.toggle('act', k === S.near));
  root.classList.toggle('hud-on', nearShot === 'signal' || nearShot === 'buzz');
  if (nearShot === 'muscle' && !picked) { pickT += dt; if (pickT > 4.5) setPick((pick + 1) % PICK.length); }
  elecMat.opacity = nearShot === 'band' ? .55 + Math.sin(t * 4) * .3 : Math.max(0, elecMat.opacity - dt * 3);
  stage.position.x = mobile ? .1 : 1.0;
  stage.updateMatrixWorld(true);
  const buzz = G.rest > .5;
  for (const A of athletes) {
    A.g.rotation.y = A.rot + (nearShot === 'wide' ? mx * .2 : 0);
    A.g.position.set(A.home.x * (mobile ? .62 : 1), 0, A.home.z * (mobile ? 3 : 1));
    pose(A, FIX !== null ? FIX : A.s, t);
    const k = t * 1.6;
    const ks = 1 - Math.exp(-dt * .45);
    for (const b of A.bands) { const c = b.focus.getWorldPosition(new THREE.Vector3()), o = b.out.getWorldPosition(new THREE.Vector3());
      if (!b.smC) { b.smC = c; b.smO = o; } else { b.smC.lerp(c, ks); b.smO.lerp(o, ks); } }
    A.rings.forEach((r, i) => { const q = (k + i * .33) % 1; r.scale.setScalar(1 + q * 2.2); r.material.opacity = buzz ? .9 * (1 - q) : 0; });
  }
  // HUD
  for (let i = 0; i < 3; i++) {
    const M0 = athletes.find(A => A.main), amp = (.2 + G.fat * .6) * (M0 ? M0.act : 0);
    buf.push((Math.random() * 2 - 1) * amp * (Math.sin(now * (.06 - G.fat * .03) + i) * .3 + .7)); buf.shift();
  }
  wave.setAttribute('d', buf.map((v, i) => (i ? 'L' : 'M') + (i * 300 / 119).toFixed(1) + ' ' + (27 - v * 24).toFixed(1)).join(''));
  const p = Math.round(G.fat * 100);
  pct.textContent = '%' + p; barEl.style.width = p + '%';
  const label = G.rest > 0 ? 'Dinlen' : G.fat > .6 ? 'Yoruluyor' : 'Dinç';
  if (st.textContent !== label) { st.textContent = label; st.classList.toggle('warn', label === 'Dinlen'); }
  led.emissiveIntensity = buzz ? 2.5 + Math.sin(now * .03) * 1.5 : .9;

  // tüm ekran titreşimi: dalga ana sporcunun modülünden çıkar
  if (buzz !== G.buzz) {
    G.buzz = buzz; root.classList.toggle('buzz', buzz);
    if (buzz && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate([90, 60, 90, 60, 90, 60, 220]);
  }
  const main = athletes.find(A => A.main);
  if (main && buzz) {
    main.pod.getWorldPosition(ledPos); ledPos.project(cam);
    const r = cv.getBoundingClientRect();
    root.style.setProperty('--bx', ((ledPos.x * .5 + .5) * r.width + r.left) + 'px');
    root.style.setProperty('--by', ((-ledPos.y * .5 + .5) * r.height + r.top) + 'px');
  }

  if (CLOSE) {
    const A = athletes[+CLOSE] || athletes[0];
    if (A) { const pp = A.g.getWorldPosition(new THREE.Vector3()), y = +(Q.get('y') || .6), d = +(Q.get('d') || .8), sx = +(Q.get('x') || .35);
      cam.position.set(pp.x + d * sx, y + .05, pp.z + d); cam.lookAt(pp.x + +(Q.get('ox') || 0), y, pp.z); }
  } else if (athletes.length) {
    const a = shotOf(shotA), b = shotOf(shotB);
    const pos = a.pos.lerp(b.pos, S.t), look = a.look.lerp(b.look, S.t);
    if (!camNow.pos) { camNow.pos = pos.clone(); camNow.look = look.clone(); }
    const k = 1 - Math.exp(-dt * 5);
    camNow.pos.lerp(pos, k); camNow.look.lerp(look, k);
    cam.position.copy(camNow.pos); cam.lookAt(camNow.look);
  } else { const w = wideShot(); cam.position.copy(w.pos); cam.lookAt(w.look); }
  updateModule(t);
  R.render(scene, cam);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

/* ---------- reveal ---------- */
const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold:.15 });
document.querySelectorAll('.rv').forEach(el => io.observe(el));
