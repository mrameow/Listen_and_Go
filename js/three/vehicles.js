// Hand-modelled, code-only low-poly "premium toy" vehicles for Listen and Go!
// Front points to +X. Land/air: lowest point at y=0. Boats: waterline at y=0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const VEHICLE_KEYS = ['bicycle', 'motorbike', 'plane', 'ship', 'coach', 'tram', 'lorry', 'helicopter', 'ferry', 'yacht'];

export const PALETTE = {
  ink: '#2b3240', cream: '#f6f1e7', white: '#fbf8f2', coral: '#e2554f', sun: '#f2b84b',
  teal: '#2a9d8f', navy: '#2f5d8a', glass: '#9fd3e6', orange: '#ee8a3c', sage: '#7fb069',
  tyre: '#2a2d34', metal: '#9aa3ad', wood: '#b98257',
};
const P = PALETTE;

// ---------------------------------------------------------------- materials (shared)
const mk = (color, rough = 0.65, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });

const MAT = {
  ink: mk(P.ink, 0.7), cream: mk(P.cream, 0.7), white: mk(P.white, 0.6), coral: mk(P.coral, 0.6),
  sun: mk(P.sun, 0.6), teal: mk(P.teal, 0.6), navy: mk(P.navy, 0.6), orange: mk(P.orange, 0.6),
  sage: mk(P.sage, 0.65), metal: mk(P.metal, 0.5), tyre: mk(P.tyre, 0.85), wood: mk(P.wood, 0.75),
  glass: mk(P.glass, 0.25, { emissive: P.glass, emissiveIntensity: 0.16 }),
  tint: mk('#6f93a8', 0.25, { emissive: '#6f93a8', emissiveIntensity: 0.1 }),
  sailW: mk(P.white, 0.8, { side: THREE.DoubleSide }),
  sailC: mk(P.cream, 0.8, { side: THREE.DoubleSide }),
  flag: mk(P.coral, 0.7, { side: THREE.DoubleSide }),
  hullVC: mk('#ffffff', 0.6, { vertexColors: true }),
};

// ---------------------------------------------------------------- geometry helpers
const gcache = new Map();
const cached = (key, fn) => { let g = gcache.get(key); if (!g) { g = fn(); gcache.set(key, g); } return g; };

const rbox = (w, h, d, r) => {
  const rr = Math.max(0.002, Math.min(r, Math.min(w, h, d) / 2 * 0.96));
  return cached(`rb${w}|${h}|${d}|${rr}`, () => new RoundedBoxGeometry(w, h, d, 3, rr));
};

// rounded-rect slab facing +Z (windows, panels)
const slab = (w, h, d, r) => cached(`sl${w}|${h}|${d}|${r}`, () => {
  const s = new THREE.Shape(), x = w / 2, y = h / 2, c = Math.min(r, x, y);
  s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.quadraticCurveTo(x, -y, x, -y + c);
  s.lineTo(x, y - c); s.quadraticCurveTo(x, y, x - c, y); s.lineTo(-x + c, y);
  s.quadraticCurveTo(-x, y, -x, y - c); s.lineTo(-x, -y + c); s.quadraticCurveTo(-x, -y, -x + c, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -d / 2);
  return g;
});

function prep(geo, keepColor) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position' || name === 'normal' || name === 'uv') continue;
    if (name === 'color' && keepColor) continue;
    g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// Accumulates geometry per material and merges into one mesh per material.
class Part {
  constructor() { this.map = new Map(); }
  addM(geo, mat, m) {
    const g = prep(geo, mat.vertexColors);
    g.applyMatrix4(m);
    let list = this.map.get(mat);
    if (!list) this.map.set(mat, (list = []));
    list.push(g);
    return this;
  }
  add(geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
    _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e);
    _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(s[0], s[1], s[2]));
    return this.addM(geo, mat, _m);
  }
  box(mat, [w, h, d], r, p, rot, s) { return this.add(rbox(w, h, d, r), mat, p, rot, s); }
  slab(mat, [w, h, d], r, p, rot) { return this.add(slab(w, h, d, r), mat, p, rot); }
  cyl(mat, [rt, rb, h], seg, p, rot, s) {
    return this.add(cached(`cy${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat, p, rot, s);
  }
  sph(mat, [rx, ry, rz], p, rot, seg = 14) {
    return this.add(cached(`sp${seg}`, () => new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.75))), mat, p, rot, [rx, ry, rz]);
  }
  tube(mat, a, b, rad, seg = 8) {
    _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
    const d = _b.clone().sub(_a), len = d.length();
    _q.setFromUnitVectors(Y_AXIS, d.normalize());
    _m.compose(_p.copy(_a).add(_b).multiplyScalar(0.5), _q, _s.set(rad, len, rad));
    return this.addM(cached(`tu${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg)), mat, _m);
  }
  // symmetric pair across z
  pair(fn) { fn(1); fn(-1); return this; }
  build(group) {
    for (const [mat, list] of this.map) {
      const geo = mergeGeometries(list, false);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
    return group;
  }
}

// ---------------------------------------------------------------- vehicle context
class Ctx {
  constructor(key, where) {
    this.g = new THREE.Group();
    this.g.name = key;
    this.key = key; this.where = where;
    this.spinDefs = []; this.flutDefs = [];
  }
  static n = 0;
  name(obj, tag) { obj.name = `${tag}${this.spinDefs.length + this.flutDefs.length}`; return obj.name; }
  spin(obj, axis, speed) { this.spinDefs.push({ name: this.name(obj, 'spin'), axis, speed }); }
  flutter(obj, axis, amp, freq, phase = 0) { this.flutDefs.push({ name: this.name(obj, 'flut'), axis, amp, freq, phase }); }
  part(fn) { const p = new Part(); fn(p); p.build(this.g); return this; }
  // pivot group built from a Part, positioned at pos, added to vehicle
  pivot(pos, fn) {
    const grp = new THREE.Group(); const p = new Part(); fn(p); p.build(grp);
    grp.position.set(pos[0], pos[1], pos[2]); this.g.add(grp); return grp;
  }
}

// ---------------------------------------------------------------- wheels
function mergeList(list) { return mergeGeometries(list.map((g) => prep(g)), false); }

const tyreGeo = (r, w) => cached(`ty${r}|${w}`, () => {
  const rin = r * 0.5, c = Math.min(w * 0.42, r * 0.3), hw = w / 2, pts = [];
  pts.push(new THREE.Vector2(rin, -hw), new THREE.Vector2(r - c, -hw));
  for (let i = 1; i <= 5; i++) { const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(r - c + c * Math.cos(a), -hw + c + c * Math.sin(a))); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(r - c + c * Math.cos(a), hw - c + c * Math.sin(a))); }
  pts.push(new THREE.Vector2(rin, hw));
  const g = new THREE.LatheGeometry(pts, 22);
  g.rotateX(Math.PI / 2);
  return g;
});

const hubGeo = (rad, w) => cached(`hb${rad}|${w}`, () => {
  const list = [];
  const disc = new THREE.CylinderGeometry(rad, rad, w * 0.92, 18); disc.rotateX(Math.PI / 2); list.push(disc);
  for (const s of [-1, 1]) {
    const cap = new THREE.CylinderGeometry(rad * 0.4, rad * 0.4, w * 0.12, 12); cap.rotateX(Math.PI / 2); cap.translate(0, 0, s * w * 0.5); list.push(cap);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const lug = new THREE.CylinderGeometry(rad * 0.1, rad * 0.1, w * 0.14, 6); lug.rotateX(Math.PI / 2);
      lug.translate(Math.cos(a) * rad * 0.68, Math.sin(a) * rad * 0.68, s * w * 0.5); list.push(lug);
    }
  }
  return mergeList(list);
});

// A solid axle pair of wheels spinning about Z, centred on x, resting on y=0.
function axle(V, x, r, halfTrack, w, hubMat = MAT.metal, single = false) {
  const grp = V.pivot([x, r, 0], (p) => {
    for (const s of single ? [0] : [-1, 1]) {
      p.add(tyreGeo(r, w), MAT.tyre, [0, 0, s * halfTrack]);
      p.add(hubGeo(r * 0.56, w), hubMat, [0, 0, s * halfTrack]);
    }
  });
  V.spin(grp, 'z', -4.2 / r);
  return grp;
}

// ---------------------------------------------------------------- hull loft (boats)
function loftHull({ L, B, deckY, keelY, sheer = 0.1, bowStart = 0.7, bowPow = 2, sternW = 0.7, colorAt, N = 36, M = 26, sec = 0.5, deckInset = 0 }) {
  const beam = (u) => {
    let w;
    if (u < bowStart) { const s = (bowStart - u) / bowStart; w = 1 - (1 - sternW) * s * s; }
    else { const s = (u - bowStart) / (1 - bowStart); w = 1 - Math.pow(s, bowPow); }
    return (B / 2) * Math.max(w, 0.03);
  };
  const deckAtU = (u) => deckY + sheer * Math.pow(u, 3);
  const depthAtU = (u) => {
    const s = u > bowStart ? (u - bowStart) / (1 - bowStart) : 0;
    return (deckAtU(u) - keelY) * (1 - 0.7 * s * s) * (0.88 + 0.12 * Math.min(1, u * 3));
  };
  const pos = [], col = [], idx = [], c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = -L / 2 + u * L, hb = beam(u), dY = deckAtU(u), dp = depthAtU(u);
    for (let k = 0; k <= M; k++) {
      const phi = (k / M) * Math.PI;
      const z = -hb * Math.cos(phi), y = dY - dp * Math.pow(Math.sin(phi), sec);
      pos.push(x, y, z);
      c.set(colorAt(y, u)); col.push(c.r, c.g, c.b);
    }
  }
  const row = M + 1;
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) {
    const a = i * row + k, b = (i + 1) * row + k, cc = a + 1, d = b + 1;
    idx.push(a, b, cc, b, d, cc);
  }
  // stern transom cap (fan)
  const centre = (N + 1) * row;
  { const u = 0, dY = deckAtU(u); pos.push(-L / 2, dY - depthAtU(u) * 0.35, 0); c.set(colorAt(dY, u)); col.push(c.r, c.g, c.b);
    for (let k = 0; k < M; k++) idx.push(centre, k + 1, k); }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  hull.setIndex(idx); hull.computeVertexNormals();

  const dp2 = [], di = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = -L / 2 + u * L, hb = beam(u) * (1 - deckInset), dY = deckAtU(u);
    dp2.push(x, dY, -hb, x, dY, hb);
  }
  for (let i = 0; i < N; i++) { const a = i * 2, b = a + 2, cc = a + 1, d = b + 1; di.push(a, cc, b, b, cc, d); }
  const deck = new THREE.BufferGeometry();
  deck.setAttribute('position', new THREE.Float32BufferAttribute(dp2, 3));
  deck.setIndex(di); deck.computeVertexNormals();
  return { hull, deck, beamAt: (x) => beam((x + L / 2) / L), deckAt: (x) => deckAtU((x + L / 2) / L) };
}

const sideWin = (p, mat, x, y, len, h, zOut, r = 0.05) => { for (const s of [-1, 1]) p.slab(mat, [len, h, 0.04], r, [x, y, s * zOut], [0, s > 0 ? 0 : Math.PI, 0]); };

// ---------------------------------------------------------------- builders
function buildBicycle(V) {
  const wr = 0.33, tube = 0.035, cy = wr + tube; // wheel centre height
  const fx = 0.53;
  const rear = [-fx, cy, 0], front = [fx, cy, 0];
  const bb = [-0.04, 0.36, 0], seatTop = [-0.3, 0.86, 0], seatJoin = [-0.27, 0.8, 0];
  const headTop = [0.4, 0.88, 0], headBot = [0.45, 0.7, 0];
  V.part((p) => {
    const T = (a, b, r = 0.03) => p.tube(MAT.coral, a, b, r);
    T(bb, seatJoin); T(seatJoin, headTop); T(bb, headBot, 0.034); T(bb, rear, 0.022); T(seatJoin, rear, 0.022); T(headTop, headBot, 0.036);
    p.pair((s) => { p.tube(MAT.metal, [0.45, 0.72, s * 0.055], [fx, cy, s * 0.055], 0.021); p.tube(MAT.metal, [-0.07, 0.36, s * 0.05], rear.map((v, i) => (i === 2 ? s * 0.055 : v)), 0.018); });
    p.tube(MAT.metal, [0.44, 0.88, 0], [0.38, 1.0, 0], 0.028);               // stem
    p.tube(MAT.metal, [0.38, 1.0, -0.3], [0.38, 1.0, 0.3], 0.02);            // bar
    p.pair((s) => p.cyl(MAT.ink, [0.032, 0.032, 0.14], 8, [0.38, 1.0, s * 0.3], [Math.PI / 2, 0, 0]));
    p.tube(MAT.metal, seatJoin, [-0.3, 0.93, 0], 0.022);                    // seat post
    p.box(MAT.ink, [0.34, 0.07, 0.15], 0.034, [-0.28, 0.95, 0]);             // saddle
    p.box(MAT.ink, [0.15, 0.05, 0.1], 0.02, [-0.4, 0.97, 0]);
    p.add(cached('chainring', () => new THREE.TorusGeometry(0.09, 0.012, 6, 18)), MAT.metal, [bb[0], bb[1], 0.07]);
    p.sph(MAT.sun, [0.07, 0.07, 0.04], [0.4, 1.03, 0]);                      // little bell/light
    p.box(MAT.cream, [0.4, 0.025, 0.14], 0.012, [-0.62, cy + 0.38, 0]);      // rear rack hint
    p.tube(MAT.metal, [-0.27, 0.78, 0], [-0.62, cy + 0.37, 0], 0.012);
  });
  // wheels
  const tireG = cached('bikeTyre', () => new THREE.TorusGeometry(wr, tube, 8, 36));
  const rimG = cached('bikeRim', () => new THREE.TorusGeometry(wr - 0.02, 0.012, 6, 36));
  const spokesG = cached('bikeSpokes', () => {
    const list = [];
    for (let i = 0; i < 6; i++) { const t = new THREE.CylinderGeometry(0.006, 0.006, (wr - 0.02) * 2, 4); t.rotateZ((i / 6) * Math.PI); list.push(t); }
    const hub = new THREE.CylinderGeometry(0.035, 0.035, 0.09, 10); hub.rotateX(Math.PI / 2); list.push(hub);
    return mergeList(list);
  });
  for (const x of [-fx, fx]) {
    const w = V.pivot([x, cy, 0], (p) => { p.add(tireG, MAT.tyre); p.add(rimG, MAT.metal); p.add(spokesG, MAT.cream); });
    V.spin(w, 'z', -4.2 / wr);
  }
  const crank = V.pivot([bb[0], bb[1], 0.09], (p) => {
    p.tube(MAT.metal, [0, 0.12, 0], [0, -0.12, 0], 0.016);
    p.box(MAT.ink, [0.1, 0.03, 0.07], 0.012, [0.0, 0.12, 0.045]);
    p.box(MAT.ink, [0.1, 0.03, 0.07], 0.012, [0.0, -0.12, -0.15]);
  });
  V.spin(crank, 'z', -4.2 / wr);
}

function buildMotorbike(V) {
  const wr = 0.37, x = 0.74;
  V.part((p) => {
    p.box(MAT.metal, [0.5, 0.36, 0.3], 0.1, [0.02, 0.5, 0]);                   // engine
    p.cyl(MAT.ink, [0.12, 0.12, 0.34], 12, [0.14, 0.5, 0], [Math.PI / 2, 0, 0]);
    p.box(MAT.coral, [0.66, 0.3, 0.36], 0.13, [0.18, 0.88, 0]);                 // tank
    p.box(MAT.ink, [0.72, 0.13, 0.3], 0.06, [-0.46, 0.84, 0], [0, 0, 0.05]);   // seat
    p.box(MAT.coral, [0.5, 0.1, 0.24], 0.05, [-0.78, 0.8, 0], [0, 0, 0.18]);   // tail
    p.box(MAT.coral, [0.34, 0.05, 0.2], 0.025, [-0.86, 0.54, 0], [0, 0, -0.15]); // rear fender hint
    p.tube(MAT.metal, [0.5, 1.0, 0], [0.5, 0.78, 0], 0.03);
    p.pair((s) => {
      p.tube(MAT.metal, [0.56, 1.02, s * 0.12], [x, wr, s * 0.14], 0.035);                       // fork
      p.tube(MAT.metal, [-0.12, 0.48, s * 0.15], [-x, wr, s * 0.14], 0.04);                    // swingarm
      p.tube(MAT.ink, [-0.2, 0.74, s * 0.12], [-0.5, 0.44, s * 0.16], 0.025);                   // shock
      p.cyl(MAT.ink, [0.04, 0.04, 0.16], 8, [0.5, 1.07, s * 0.28], [Math.PI / 2, 0, 0]);
    });
    p.tube(MAT.metal, [0.5, 1.07, -0.3], [0.5, 1.07, 0.3], 0.025);              // bars
    p.sph(MAT.sun, [0.12, 0.12, 0.13], [0.7, 0.98, 0]);                          // headlight
    p.cyl(MAT.metal, [0.1, 0.1, 0.06], 12, [0.8, 0.98, 0], [0, 0, Math.PI / 2]);
    p.box(MAT.coral, [0.5, 0.05, 0.22], 0.024, [x + 0.04, wr + 0.42, 0], [0, 0, -0.12]); // front fender
    p.cyl(MAT.metal, [0.07, 0.06, 0.8], 10, [-0.62, 0.38, 0.22], [0, 0, Math.PI / 2 + 0.06]);       // exhaust
    p.cyl(MAT.ink, [0.08, 0.08, 0.1], 10, [-1.0, 0.36, 0.22], [0, 0, Math.PI / 2]);
    p.tube(MAT.metal, [-0.1, 0.4, 0.2], [-0.45, 0.4, 0.22], 0.05);
    p.box(MAT.coral, [0.04, 0.06, 0.16], 0.02, [-1.02, 0.84, 0]);
    p.box(MAT.cream, [0.04, 0.12, 0.26], 0.02, [0.82, 1.17, 0], [0, 0, 0.3]);       // little screen
  });
  axle(V, x, wr, 0, 0.22, MAT.metal, true);
  axle(V, -x, wr, 0, 0.26, MAT.metal, true);
}

function buildCoach(V) {
  V.part((p) => {
    p.box(MAT.white, [6, 1.3, 1.4], 0.16, [0, 1.1, 0]);
    p.box(MAT.teal, [6.02, 0.4, 1.42], 0.12, [0, 0.72, 0]);
    p.box(MAT.ink, [5.7, 0.12, 1.1], 0.04, [0, 0.45, 0]);
    p.box(MAT.cream, [5.8, 0.09, 1.2], 0.04, [0, 1.76, 0]);
    p.box(MAT.white, [1.5, 0.15, 0.8], 0.06, [-1.2, 1.88, 0]);
    p.box(MAT.glass, [4.9, 0.46, 1.43], 0.1, [-0.3, 1.34, 0]);          // window band
    for (let i = 0; i < 6; i++) p.box(MAT.cream, [0.07, 0.48, 1.45], 0.02, [-2.45 + i * 0.92, 1.34, 0]);
    p.box(MAT.tint, [0.1, 0.68, 1.2], 0.06, [2.97, 1.34, 0]);            // windscreen
    p.box(MAT.ink, [0.05, 0.12, 0.8], 0.02, [3.01, 1.7, 0]);             // destination sign
    p.box(MAT.ink, [0.14, 0.2, 1.42], 0.06, [3.0, 0.52, 0]);
    p.box(MAT.ink, [0.12, 0.2, 1.4], 0.05, [-3.0, 0.52, 0]);
    p.pair((s) => { p.box(MAT.sun, [0.07, 0.14, 0.26], 0.04, [3.0, 0.82, s * 0.5]); p.box(MAT.coral, [0.06, 0.14, 0.24], 0.03, [-3.0, 0.82, s * 0.52]); });
    for (const s of [-1, 1]) {
      for (const dx of [-0.6, 0.55]) {
        p.slab(MAT.navy, [0.85, 0.34, 0.03], 0.05, [dx, 0.72, s * 0.716]);
        p.box(MAT.cream, [0.12, 0.03, 0.04], 0.012, [dx + 0.28, 0.72, s * 0.74]);
      }
      for (const wx of [2.0, -1.7]) p.slab(MAT.ink, [0.98, 0.42, 0.03], 0.08, [wx, 0.63, s * 0.716]);
      p.slab(MAT.glass, [0.7, 1.0, 0.03], 0.07, [2.2, 1.12, s * 0.716]);   // door
    }
  });
  axle(V, 2.0, 0.36, 0.63, 0.26, MAT.cream);
  axle(V, -1.7, 0.36, 0.63, 0.26, MAT.cream);
}

function buildTram(V) {
  V.part((p) => {
    p.box(MAT.teal, [6.5, 0.7, 1.2], 0.22, [0, 0.66, 0]);
    p.box(MAT.cream, [6.5, 1.0, 1.2], 0.32, [0, 1.38, 0]);
    p.box(MAT.sun, [6.54, 0.07, 1.24], 0.03, [0, 0.99, 0]);
    p.box(MAT.cream, [6.2, 0.1, 0.92], 0.05, [0, 1.96, 0]);
    p.box(MAT.ink, [5.3, 0.12, 0.9], 0.04, [0, 0.3, 0]);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) p.slab(MAT.glass, [0.66, 0.5, 0.04], 0.1, [-2.35 + i * 0.94, 1.5, s * 0.605], [0, s > 0 ? 0 : Math.PI, 0]);
    }
    for (const e of [-1, 1]) {
      p.box(MAT.tint, [0.1, 0.62, 0.9], 0.08, [e * 3.2, 1.5, 0]);
      p.pair((s) => p.box(MAT.sun, [0.07, 0.13, 0.2], 0.04, [e * 3.25, 0.7, s * 0.4]));
      p.box(MAT.ink, [0.1, 0.12, 1.0], 0.04, [e * 3.2, 0.34, 0]);
    }
    // pantograph
    p.box(MAT.ink, [0.6, 0.08, 0.5], 0.03, [-0.4, 2.05, 0]);
    p.tube(MAT.ink, [-0.55, 2.07, 0.12], [0.0, 2.55, 0.1], 0.026);
    p.tube(MAT.ink, [-0.25, 2.07, -0.12], [0.0, 2.55, -0.1], 0.026);
    p.tube(MAT.ink, [-0.25, 2.07, 0.12], [-0.55, 2.4, 0.0], 0.02);
    p.box(MAT.ink, [0.12, 0.05, 0.9], 0.02, [0.0, 2.58, 0]);
    p.box(MAT.white, [0.9, 0.12, 0.6], 0.05, [1.4, 2.04, 0]);
  });
  for (const x of [-2.1, -1.35, 1.35, 2.1]) axle(V, x, 0.22, 0.56, 0.12, MAT.cream);
}

function buildLorry(V) {
  V.part((p) => {
    p.box(MAT.ink, [5.4, 0.22, 1.0], 0.05, [-0.05, 0.56, 0]);
    // cargo box
    p.box(MAT.cream, [3.7, 1.6, 1.4], 0.1, [-0.85, 1.55, 0]);
    for (let i = 0; i < 7; i++) p.box(MAT.metal, [0.08, 1.64, 1.46], 0.03, [-2.55 + i * 0.6, 1.55, 0]);
    p.box(MAT.metal, [3.76, 0.08, 1.46], 0.03, [-0.85, 0.78, 0]);
    p.box(MAT.metal, [3.76, 0.08, 1.46], 0.03, [-0.85, 2.3, 0]);
    for (const s of [-1, 1]) p.slab(MAT.teal, [3.4, 0.2, 0.03], 0.04, [-0.85, 1.1, s * 0.72], [0, s > 0 ? 0 : Math.PI, 0]);
    p.box(MAT.ink, [0.12, 0.22, 1.3], 0.05, [-2.78, 0.58, 0]);
    p.pair((s) => p.box(MAT.coral, [0.05, 0.14, 0.2], 0.03, [-2.72, 0.85, s * 0.55]));
    // cab
    p.box(MAT.orange, [1.55, 1.35, 1.3], 0.2, [1.88, 1.33, 0]);
    p.box(MAT.orange, [0.5, 0.18, 1.3], 0.07, [1.35, 2.1, 0]);
    p.box(MAT.tint, [0.07, 0.6, 1.08], 0.05, [2.64, 1.65, 0]);
    p.box(MAT.ink, [0.05, 0.4, 0.84], 0.03, [2.66, 0.98, 0]);
    p.box(MAT.ink, [0.14, 0.22, 1.3], 0.05, [2.7, 0.58, 0]);
    p.pair((s) => {
      p.box(MAT.sun, [0.06, 0.16, 0.22], 0.04, [2.66, 0.95, s * 0.5]);
      p.slab(MAT.glass, [0.78, 0.55, 0.03], 0.07, [1.95, 1.67, s * 0.655], [0, s > 0 ? 0 : Math.PI, 0]);
      p.cyl(MAT.metal, [0.2, 0.2, 0.9], 12, [0.4, 0.62, s * 0.66], [0, 0, Math.PI / 2]);
      p.box(MAT.ink, [0.12, 0.12, 0.05], 0.02, [2.4, 1.72, s * 0.7]); // mirror
    });
    p.cyl(MAT.metal, [0.055, 0.055, 1.4], 8, [1.0, 1.55, 0.5]);
    p.cyl(MAT.ink, [0.07, 0.07, 0.05], 8, [1.0, 2.27, 0.5]);
  });
  axle(V, 2.0, 0.4, 0.63, 0.3);
  axle(V, -0.95, 0.4, 0.63, 0.3);
  axle(V, -1.8, 0.4, 0.63, 0.3);
}

function buildPlane(V) {
  const R = 0.55, cy = 1.05;
  // fuselage lathe (profile along y -> rotated onto x)
  const fus = cached('fus', () => {
    const pts = [new THREE.Vector2(0, -4.0)];
    for (let i = 0; i <= 44; i++) {
      const x = -3.95 + (i / 44) * 7.95;
      let r = R;
      if (x > 2.6) { const t = (x - 2.6) / 1.4; r = R * Math.sqrt(Math.max(0, 1 - t * t)); }
      else if (x < -1.6) { const s = (-1.6 - x) / 2.4; r = R * (1 - 0.82 * Math.pow(s, 1.5)); }
      pts.push(new THREE.Vector2(Math.max(r, 0.001), x));
    }
    const g = new THREE.LatheGeometry(pts, 26);
    g.rotateZ(-Math.PI / 2);
    return g;
  });
  const wingG = cached('wing', () => {
    const s = new THREE.Shape();
    const pts = [[0.9, 0], [-0.35, 4.0], [-0.95, 4.0], [-0.9, 0], [-0.95, -4.0], [-0.35, -4.0]];
    s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.04, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2); return g;
  });
  const stabG = cached('stab', () => {
    const s = new THREE.Shape();
    const pts = [[0.45, 0], [-0.2, 1.25], [-0.6, 1.25], [-0.58, 0], [-0.6, -1.25], [-0.2, -1.25]];
    s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2); return g;
  });
  const finG = cached('fin', () => {
    const s = new THREE.Shape();
    s.moveTo(0.75, 0); s.lineTo(-0.3, 1.35); s.lineTo(-0.82, 1.35); s.lineTo(-0.72, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 2 });
    g.translate(0, 0, -0.04); return g;
  });
  V.part((p) => {
    p.add(fus, MAT.white, [0, cy, 0]);
    p.add(wingG, MAT.cream, [0.35, 0.72, 0]);
    p.add(stabG, MAT.teal, [-3.35, 1.16, 0]);
    p.add(finG, MAT.coral, [-3.3, 1.08, 0]);
    p.box(MAT.coral, [0.5, 0.18, 0.12], 0.04, [-3.78, 1.24, 0]);
    p.add(cached('nose', () => new THREE.SphereGeometry(1, 14, 10)), MAT.cream, [3.78, cy - 0.02, 0], [0, 0, 0], [0.24, 0.24, 0.24]);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 19; i++) p.slab(MAT.glass, [0.17, 0.2, 0.04], 0.05, [-2.5 + i * 0.27, cy + 0.14, s * 0.532], [0, s > 0 ? 0 : Math.PI, 0]);
      p.slab(MAT.teal, [6.4, 0.07, 0.04], 0.02, [-0.2, cy - 0.2, s * 0.51], [0, s > 0 ? 0 : Math.PI, 0]);
      p.slab(MAT.tint, [0.3, 0.17, 0.04], 0.05, [3.0, cy + 0.2, s * 0.5], [0, s * 0.45, 0]);
      // engine
      p.cyl(MAT.metal, [0.22, 0.25, 1.05], 16, [0.95, 0.5, s * 1.75], [0, 0, Math.PI / 2]);
      p.cyl(MAT.teal, [0.26, 0.26, 0.2], 16, [0.7, 0.5, s * 1.75], [0, 0, Math.PI / 2]);
      p.cyl(MAT.ink, [0.18, 0.18, 0.06], 14, [1.48, 0.5, s * 1.75], [0, 0, Math.PI / 2]);
      p.cyl(MAT.ink, [0.12, 0.1, 0.3], 12, [0.4, 0.5, s * 1.75], [0, 0, Math.PI / 2]);
      p.box(MAT.metal, [0.5, 0.2, 0.08], 0.03, [0.9, 0.7, s * 1.75]);
      // landing gear
      p.tube(MAT.metal, [-0.15, 0.7, s * 0.8], [-0.15, 0.24, s * 0.8], 0.04);
    }
    p.tube(MAT.metal, [2.35, 0.5, 0], [2.35, 0.22, 0], 0.04);
    p.add(cached('wtl', () => new THREE.SphereGeometry(1, 8, 6)), MAT.coral, [-0.5, 0.8, 4.0], [0, 0, 0], [0.12, 0.05, 0.12]);
    p.add(cached('wtl', () => new THREE.SphereGeometry(1, 8, 6)), MAT.sage, [-0.5, 0.8, -4.0], [0, 0, 0], [0.12, 0.05, 0.12]);
  });
  axle(V, 2.35, 0.22, 0.1, 0.12, MAT.cream);
  axle(V, -0.15, 0.22, 0.8, 0.14, MAT.cream);
  for (const s of [-1, 1]) {
    const fan = V.pivot([1.47, 0.5, s * 1.75], (p) => {
      for (let i = 0; i < 4; i++) p.box(MAT.metal, [0.02, 0.34, 0.07], 0.01, [0, 0, 0], [(i * Math.PI) / 4, 0, 0]);
      p.cyl(MAT.metal, [0.045, 0.045, 0.06], 8, [0, 0, 0], [0, 0, Math.PI / 2]);
    });
    V.spin(fan, 'x', 26 * s);
  }
}

function buildHelicopter(V) {
  const cyc = 1.35;
  V.part((p) => {
    p.sph(MAT.white, [1.3, 0.82, 0.78], [0.2, cyc, 0], [0, 0, 0], 22);
    p.sph(MAT.coral, [1.18, 0.34, 0.74], [0.2, cyc - 0.55, 0], [0, 0, 0], 18);
    p.sph(MAT.glass, [0.85, 0.66, 0.7], [1.0, cyc + 0.04, 0], [0, 0, 0], 20);              // bubble
    p.sph(MAT.white, [0.2, 0.06, 0.26], [0.2, cyc + 0.83, 0], [0, 0, 0], 8);
    // tail boom
    p.add(cached('boom', () => new THREE.CylinderGeometry(0.1, 0.36, 2.4, 14).rotateZ(Math.PI / 2)), MAT.white, [-1.65, cyc + 0.15, 0]);
    p.cyl(MAT.coral, [0.12, 0.12, 0.3], 14, [-2.7, cyc + 0.2, 0], [0, 0, Math.PI / 2]);
    p.box(MAT.coral, [0.34, 0.95, 0.08], 0.04, [-2.75, cyc + 0.65, 0], [0, 0, 0.4]);            // fin
    p.box(MAT.teal, [0.5, 0.06, 1.0], 0.03, [-2.4, cyc + 0.2, 0]);                          // stabiliser
    p.sph(MAT.ink, [0.07, 0.07, 0.07], [-2.9, cyc + 0.78, 0.07]);
    // mast + engine hump
    p.box(MAT.white, [0.9, 0.38, 0.8], 0.16, [-0.15, cyc + 0.85, 0]);
    p.cyl(MAT.metal, [0.07, 0.09, 0.3], 10, [0.1, cyc + 1.1, 0]);
    // medical panel + red cross
    for (const s of [-1, 1]) {
      const rot = [0, s > 0 ? 0 : Math.PI, 0];
      p.slab(MAT.white, [0.62, 0.62, 0.08], 0.08, [0.0, cyc + 0.02, s * 0.72], rot);
      p.slab(MAT.coral, [0.5, 0.15, 0.02], 0.02, [0.0, cyc + 0.02, s * 0.77], rot);
      p.slab(MAT.coral, [0.15, 0.5, 0.02], 0.02, [0.0, cyc + 0.02, s * 0.77], rot);
      p.slab(MAT.glass, [0.5, 0.36, 0.03], 0.1, [-0.7, cyc + 0.18, s * 0.66], [0, s * 0.35 + (s > 0 ? 0 : Math.PI), 0]);
      // skids
      p.tube(MAT.ink, [-1.1, 0.055, s * 0.62], [1.2, 0.055, s * 0.62], 0.055);
      p.tube(MAT.ink, [1.2, 0.055, s * 0.62], [1.45, 0.3, s * 0.62], 0.055);
      p.tube(MAT.ink, [0.55, 0.055, s * 0.62], [0.45, 0.78, s * 0.45], 0.04);
      p.tube(MAT.ink, [-0.55, 0.055, s * 0.62], [-0.45, 0.78, s * 0.45], 0.04);
    }
    p.box(MAT.sun, [0.06, 0.1, 0.2], 0.03, [1.5, cyc - 0.45, 0]);
  });
  const rotor = V.pivot([0.1, cyc + 1.27, 0], (p) => {
    p.cyl(MAT.ink, [0.14, 0.14, 0.1], 12, [0, 0, 0]);
    for (let i = 0; i < 4; i++) {
      p.box(MAT.ink, [2.4, 0.035, 0.2], 0.016, [Math.cos((i * Math.PI) / 2) * 1.3, 0, -Math.sin((i * Math.PI) / 2) * 1.3], [0, (i * Math.PI) / 2, 0]);
      p.box(MAT.sun, [0.3, 0.04, 0.205], 0.016, [Math.cos((i * Math.PI) / 2) * 2.35, 0.001, -Math.sin((i * Math.PI) / 2) * 2.35], [0, (i * Math.PI) / 2, 0]);
    }
  });
  V.spin(rotor, 'y', 24);
  const tail = V.pivot([-2.7, cyc + 0.82, 0.13], (p) => {
    p.box(MAT.ink, [0.07, 0.8, 0.04], 0.015);
    p.box(MAT.ink, [0.8, 0.07, 0.04], 0.015);
    p.cyl(MAT.metal, [0.05, 0.05, 0.08], 8, [0, 0, 0], [Math.PI / 2, 0, 0]);
  });
  V.spin(tail, 'z', 34);
  V.g.children.forEach((c) => { c.position.x += 0.25; });
}

function buildShip(V) {
  const deckY = 0.85, L = 9, B = 2.5;
  const colorAt = (y) => (y < 0.03 ? P.coral : y > 0.72 ? P.cream : P.navy);
  const H = loftHull({ L, B, deckY, keelY: -0.42, sheer: 0.22, bowStart: 0.68, bowPow: 2, sternW: 0.62, colorAt, M: 30 });
  V.part((p) => {
    p.add(H.hull, MAT.hullVC);
    p.add(H.deck, MAT.wood);
    // superstructure
    p.box(MAT.cream, [3.7, 0.55, 1.7], 0.12, [-1.3, deckY + 0.27, 0]);
    p.box(MAT.cream, [3.0, 0.5, 1.5], 0.12, [-1.1, deckY + 0.78, 0]);
    p.box(MAT.cream, [2.1, 0.45, 1.25], 0.12, [-0.9, deckY + 1.25, 0]);
    sideWin(p, MAT.glass, -1.3, deckY + 0.3, 3.3, 0.17, 0.86);
    sideWin(p, MAT.glass, -1.1, deckY + 0.8, 2.6, 0.16, 0.76);
    sideWin(p, MAT.glass, -0.9, deckY + 1.25, 1.7, 0.15, 0.635);
    p.box(MAT.coral, [3.72, 0.06, 1.72], 0.02, [-1.3, deckY + 0.56, 0]);
    // bridge
    p.box(MAT.cream, [1.0, 0.6, 1.6], 0.12, [1.5, deckY + 0.3, 0]);
    p.box(MAT.cream, [0.75, 0.4, 1.7], 0.1, [1.55, deckY + 0.8, 0]);
    p.box(MAT.tint, [0.06, 0.2, 1.4], 0.04, [1.93, deckY + 0.84, 0]);
    sideWin(p, MAT.glass, 1.55, deckY + 0.85, 0.5, 0.17, 0.855);
    sideWin(p, MAT.glass, 1.5, deckY + 0.3, 0.6, 0.15, 0.805);
    p.box(MAT.coral, [0.85, 0.05, 1.8], 0.02, [1.55, deckY + 1.02, 0]);
    // funnels
    for (const fx of [-0.45, -1.4]) {
      p.cyl(MAT.coral, [0.27, 0.32, 1.05], 18, [fx, deckY + 1.9, 0], [0, 0, 0.07], [1, 1, 0.78]);
      p.cyl(MAT.sun, [0.335, 0.335, 0.13], 18, [fx - 0.015, deckY + 2.12, 0], [0, 0, 0.07], [1, 1, 0.78]);
      p.cyl(MAT.ink, [0.285, 0.285, 0.12], 18, [fx - 0.045, deckY + 2.45, 0], [0, 0, 0.07], [1, 1, 0.78]);
    }
    // lifeboats
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      p.sph(MAT.orange, [0.33, 0.12, 0.13], [-2.4 + i * 0.85, deckY + 0.7, s * 0.9]);
      p.cyl(MAT.white, [0.02, 0.02, 0.16], 6, [-2.55 + i * 0.85, deckY + 0.56, s * 0.9]);
    }
    // foredeck containers + mast
    const fd = H.deckAt(2.9) - deckY;
    for (const [dx, dz, c, lv] of [[0, -0.35, MAT.teal, 0], [0, 0.35, MAT.coral, 0], [0, -0.35, MAT.sun, 1], [-0.95, 0.35, MAT.sage, 0], [-0.95, -0.35, MAT.orange, 0]]) {
      p.box(c, [0.85, 0.34, 0.6], 0.04, [2.75 + dx + (dx < -0.5 ? -0.05 : 0), deckY + fd + 0.17 + lv * 0.35, dz]);
    }
    p.cyl(MAT.ink, [0.03, 0.04, 1.2], 8, [3.55, deckY + H.deckAt(3.55) - deckY + 0.6, 0]);
    p.box(MAT.metal, [0.35, 0.18, 0.5], 0.05, [3.9, deckY + H.deckAt(3.9) - deckY + 0.09, 0]);
    p.cyl(MAT.ink, [0.025, 0.025, 0.7], 6, [-0.95, deckY + 1.8, 0]);
  });
}

function buildFerry(V) {
  const deckY = 0.6, L = 7.5, B = 2.7;
  const colorAt = (y) => (y < 0.2 ? P.teal : P.white);
  const H = loftHull({ L, B, deckY, keelY: -0.28, sheer: 0.1, bowStart: 0.84, bowPow: 1.7, sternW: 0.88, colorAt, sec: 0.42, M: 28 });
  V.part((p) => {
    p.add(H.hull, MAT.hullVC);
    p.add(H.deck, MAT.metal);
  });
  V.part((p) => {
    // car-deck bulwarks
    p.pair((s) => {
      p.box(MAT.white, [3.5, 0.3, 0.07], 0.03, [0.85, deckY + 0.15, s * 1.27]);
      p.box(MAT.teal, [3.5, 0.06, 0.09], 0.03, [0.85, deckY + 0.32, s * 1.27]);
    });
    p.box(MAT.white, [0.07, 0.3, 2.54], 0.03, [-0.9, deckY + 0.15, 0]);
    // lane marking
    p.box(MAT.cream, [3.2, 0.012, 0.05], 0.005, [1.0, deckY + 0.006, 0]);
    // cars
    const car = (x, z, mat) => {
      p.box(mat, [0.85, 0.23, 0.48], 0.09, [x, deckY + 0.2, z]);
      p.box(MAT.glass, [0.44, 0.19, 0.42], 0.08, [x - 0.06, deckY + 0.41, z]);
      p.box(mat, [0.4, 0.04, 0.4], 0.02, [x - 0.06, deckY + 0.52, z]);
      for (const dx of [-0.26, 0.26]) for (const s of [-1, 1]) p.cyl(MAT.tyre, [0.09, 0.09, 0.07], 10, [x + dx, deckY + 0.09, z + s * 0.25], [Math.PI / 2, 0, 0]);
    };
    car(0.15, 0.58, MAT.coral); car(1.35, -0.58, MAT.sun); car(1.25, 0.58, MAT.sage);
    // passenger block
    p.box(MAT.white, [2.4, 0.55, 2.2], 0.14, [-2.4, deckY + 0.27, 0]);
    p.box(MAT.white, [1.8, 0.5, 1.9], 0.14, [-2.5, deckY + 0.78, 0]);
    p.box(MAT.teal, [2.42, 0.06, 2.2], 0.02, [-2.4, deckY + 0.55, 0]);
    sideWin(p, MAT.glass, -2.4, deckY + 0.3, 2.0, 0.2, 1.11);
    sideWin(p, MAT.glass, -2.5, deckY + 0.8, 1.45, 0.18, 0.96);
    p.box(MAT.tint, [0.05, 0.2, 2.0], 0.04, [-1.6, deckY + 0.3, 0]);
    // bridge
    p.box(MAT.white, [0.85, 0.42, 1.7], 0.12, [-2.1, deckY + 1.24, 0]);
    p.box(MAT.tint, [0.05, 0.2, 1.5], 0.04, [-1.67, deckY + 1.27, 0]);
    sideWin(p, MAT.glass, -2.1, deckY + 1.27, 0.55, 0.17, 0.855);
    p.box(MAT.sun, [0.9, 0.05, 1.72], 0.02, [-2.1, deckY + 1.47, 0]);
    // funnel
    p.cyl(MAT.teal, [0.26, 0.3, 0.7], 16, [-3.2, deckY + 1.15, 0], [0, 0, 0.08], [1, 1, 0.8]);
    p.cyl(MAT.coral, [0.27, 0.27, 0.16], 16, [-3.23, deckY + 1.5, 0], [0, 0, 0.08], [1, 1, 0.8]);
    // bow ramp (lowered, sloping to the bow tip)
    p.box(MAT.teal, [1.15, 0.07, 1.3], 0.03, [3.2, deckY + 0.02, 0], [0, 0, -0.2]);
    p.box(MAT.sun, [0.05, 0.02, 1.2], 0.01, [3.45, deckY + 0.04, 0], [0, 0, -0.2]);
    p.pair((s) => p.tube(MAT.metal, [2.7, deckY + 0.3, s * 0.65], [3.5, deckY - 0.02, s * 0.65], 0.025));
    // mast
    p.cyl(MAT.ink, [0.03, 0.04, 0.8], 8, [-2.1, deckY + 1.9, 0]);
    p.box(MAT.white, [0.35, 0.04, 0.04], 0.015, [-2.1, deckY + 2.05, 0]);
  });
}

function buildYacht(V) {
  const deckY = 0.38, L = 3.6, B = 1.15;
  const colorAt = (y) => (y < 0.0 ? P.navy : y > 0.13 && y < 0.2 ? P.teal : P.white);
  const H = loftHull({ L, B, deckY, keelY: -0.2, sheer: 0.1, bowStart: 0.42, bowPow: 1.6, sternW: 0.62, colorAt, sec: 0.55, N: 36, M: 26 });
  const mx = 0.35;
  V.part((p) => {
    p.add(H.hull, MAT.hullVC);
    p.add(H.deck, MAT.wood);
    p.box(MAT.white, [1.0, 0.26, 0.66], 0.1, [-0.55, deckY + 0.13, 0]);
    sideWin(p, MAT.glass, -0.55, deckY + 0.15, 0.7, 0.1, 0.335, 0.03);
    p.box(MAT.tint, [0.05, 0.12, 0.5], 0.03, [0.0, deckY + 0.17, 0]);
    p.cyl(MAT.metal, [0.035, 0.05, 4.2], 10, [mx, deckY + 2.1, 0]);
    p.cyl(MAT.metal, [0.07, 0.07, 0.06], 10, [mx, deckY + 0.03, 0]);
    p.tube(MAT.metal, [mx, deckY + 4.0, 0], [1.75, deckY + 0.08, 0], 0.012);      // forestay
    p.tube(MAT.metal, [mx, deckY + 4.0, 0], [-1.7, deckY + 0.08, 0], 0.012);      // backstay
    p.pair((s) => { p.tube(MAT.metal, [mx, deckY + 3.2, 0], [mx - 0.1, deckY + 0.05, s * 0.5], 0.01); });
    p.box(MAT.sun, [0.3, 0.07, 0.1], 0.03, [-1.45, deckY + 0.05, 0.3]);
    p.box(MAT.wood, [0.8, 0.04, 0.5], 0.02, [-1.15, deckY + 0.02, 0]);
    p.sph(MAT.coral, [0.05, 0.05, 0.05], [1.5, deckY + 0.08, 0]);
  });
  // mainsail + boom (sways)
  const sailG = cached('mainsail', () => sailGeo([0, 3.85, 0], [0, 0.55, 0], [-1.65, 0.55, 0], 0.16, 8));
  const jibG = cached('jib', () => sailGeo([0.12, 3.6, 0.0], [1.55, 0.35, 0.0], [0.12, 0.5, 0.0], 0.13, 8));
  const main = V.pivot([mx, deckY, 0], (p) => {
    p.add(sailG, MAT.sailW);
    p.cyl(MAT.metal, [0.03, 0.03, 1.8], 8, [-0.8, 0.55, 0], [0, 0, Math.PI / 2]);
    p.box(MAT.sun, [0.18, 0.18, 0.02], 0.02, [-0.5, 3.4, 0.0]);                 // sail emblem
    p.add(cached('stripe', () => sailGeo([-0.03, 2.2, 0.02], [-0.03, 1.5, 0.02], [-0.45, 1.5, 0.02], 0.01, 2)), MAT.sailC);
  });
  V.flutter(main, 'y', 0.05, 1.3);
  const jib = V.pivot([mx, deckY, 0], (p) => p.add(jibG, MAT.sailC));
  V.flutter(jib, 'y', 0.04, 1.7, 1.2);
  const flag = V.pivot([mx, deckY + 4.2, 0], (p) => p.add(cached('flagG', () => sailGeo([0, 0.1, 0], [0, -0.12, 0], [-0.42, 0, 0], 0.02, 4)), MAT.flag));
  V.flutter(flag, 'y', 0.35, 5.5);
}

// triangular sail with a soft belly; bulges toward +z
function sailGeo(A, B, C, bulge, n) {
  const pos = [], idx = [];
  const at = (i, j) => i * (n + 1) - ((i * (i - 1)) / 2) + j;
  const ids = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const u = i / n, v = j / n, w = 1 - u - v;
    pos.push(A[0] + (B[0] - A[0]) * u + (C[0] - A[0]) * v, A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * v, A[2] + 27 * u * v * w * bulge);
    ids.push([i, j]);
  }
  const map = new Map(); ids.forEach(([i, j], k) => map.set(`${i},${j}`, k));
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    idx.push(map.get(`${i},${j}`), map.get(`${i + 1},${j}`), map.get(`${i},${j + 1}`));
    if (j < n - i - 1) idx.push(map.get(`${i + 1},${j}`), map.get(`${i + 1},${j + 1}`), map.get(`${i},${j + 1}`));
  }
  void at;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- public API
const BUILDERS = {
  bicycle: [buildBicycle, 'land'], motorbike: [buildMotorbike, 'land'], plane: [buildPlane, 'air'],
  ship: [buildShip, 'sea'], coach: [buildCoach, 'land'], tram: [buildTram, 'land'], lorry: [buildLorry, 'land'],
  helicopter: [buildHelicopter, 'air'], ferry: [buildFerry, 'sea'], yacht: [buildYacht, 'sea'],
};
const templates = new Map();

function template(key) {
  let t = templates.get(key);
  if (t) return t;
  const entry = BUILDERS[key];
  if (!entry) throw new Error(`Unknown vehicle "${key}"`);
  const V = new Ctx(key, entry[1]);
  entry[0](V);
  const box = new THREE.Box3().setFromObject(V.g);
  const size = box.getSize(new THREE.Vector3());
  t = { group: V.g, where: entry[1], length: +size.x.toFixed(3), height: +box.max.y.toFixed(3), minY: box.min.y, spins: V.spinDefs, fluts: V.flutDefs };
  templates.set(key, t);
  return t;
}

export function buildVehicle(key) {
  const t = template(key);
  const g = t.group.clone(true);
  g.userData = {
    key, where: t.where, length: t.length, height: t.height,
    spinners: t.spins.map((d) => ({ obj: g.getObjectByName(d.name), axis: d.axis, speed: d.speed })),
    flutter: t.fluts.map((d) => ({ obj: g.getObjectByName(d.name), axis: d.axis, amp: d.amp, freq: d.freq, phase: d.phase })),
    time: 0,
  };
  return g;
}

export function animateVehicle(group, dt, speedFactor = 1) {
  const u = group.userData;
  if (!u || !u.spinners) return;
  const k = dt * speedFactor;
  for (const s of u.spinners) s.obj.rotation[s.axis] += s.speed * k;
  if (u.flutter && u.flutter.length) {
    u.time += k;
    for (const f of u.flutter) f.obj.rotation[f.axis] = Math.sin(u.time * f.freq + f.phase) * f.amp;
  }
}
