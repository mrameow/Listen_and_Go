/* =========================================================================
   THE 3D WORLD  (three.js)
   An island town in the sea: roads, tram line, airfield, helipad, harbour,
   lighthouse, trees and clouds. Vehicles park, drive, sail and fly here.
   ========================================================================= */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildVehicle, animateVehicle } from './vehicles.js';
import { WORDS } from '../content.js';

const V3 = THREE.Vector3;
const SEA_Y = -0.6;
// Level 1: small vehicles are shown a little bigger so they are easy to tap.
const PARK_SCALE = { bicycle: 1.9, motorbike: 1.7, helicopter: 1.25, yacht: 1.3 };
const COL = {
  grass: '#a3cf83', cliff: '#d2b98f', sand: '#eedcb0', road: '#59616e', kerb: '#e9e2d3', line: '#f7f3ea',
  seaDeep: '#2f8fb3', seaShallow: '#7fd6cf', trunk: '#a07150', leaf: ['#7fb069', '#6aa35c', '#8dbd74', '#5d9a55'],
  rail: '#8d95a1', sleeper: '#9b7a5b', wood: '#b98257', glass: '#a9d6e8'
};
const BUILD_COLS = ['#f6f1e7', '#e8b89a', '#efd59c', '#b9d3b0', '#a9c9dc', '#f2c9b8', '#e3dccd', '#d98f7a'];

// Small seeded random, so the town looks the same every time.
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function std(color, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra }); }
function paint(geo, color) {            // give a geometry one vertex colour (so many parts can be merged)
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
function clean(geo) { // make geometries mergeable (same attributes)
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
function mesh(geo, mat, { cast = true, receive = true } = {}) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; return m; }

export class World {
  constructor(canvas) {
    this.mobile = matchMedia('(pointer: coarse)').matches;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, this.mobile ? 1.5 : 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = false;

    const scene = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 900);
    this.camPos = new V3(0, 40, 70); this.camLook = new V3(0, 0, 4);
    this.shot = { pos: this.camPos.clone(), look: this.camLook.clone(), orbit: null };
    this.t = 0;

    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = this.env; scene.environmentIntensity = 0.32;
    scene.fog = new THREE.Fog('#d4e9f2', 140, 420);

    this.buildSky(); this.buildLights(); this.buildSea(); this.buildIsland();
    this.buildRoad(); this.buildTram(); this.buildAirfield(); this.buildHelipad(); this.buildHarbour();
    this.buildTown(); this.buildTrees(); this.buildLighthouse(); this.buildFarIslands(); this.buildClouds();
    this.buildStops();

    this.parked = new Map();        // key -> { group, base, hop }
    this.actors = [];               // moving vehicles
    this.ambient = true; this.ambientTimer = 1;
    this.bus = null;
    this.overlay = null;            // { scene, camera, rect:[x,y,w,h] } drawn on top (Captain Go)
    this.raycaster = new THREE.Raycaster();
    this.resize();
  }

  /* ---------------- building the world ---------------- */
  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#6fb3e4') }, mid: { value: new THREE.Color('#cfe8f4') }, low: { value: new THREE.Color('#f4e6cf') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(mid, top, smoothstep(0.02, 0.6, h)); c = mix(c, low, smoothstep(0.12, -0.05, h) * 0.6); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}'
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), mat);
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#e3f1ff', '#e6d3ae', 1.15));
    const sun = this.sun = new THREE.DirectionalLight('#fff0dc', 2.7);
    sun.position.set(40, 62, 30); sun.castShadow = true;
    const s = this.mobile ? 1024 : 2048;
    sun.shadow.mapSize.set(s, s);
    Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 10, far: 170 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
    this.scene.add(sun, sun.target);
  }

  buildSea() {
    const geo = new THREE.PlaneGeometry(1000, 1000, 110, 110); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: COL.seaDeep, roughness: 0.3, metalness: 0, flatShading: true });
    this.seaUniforms = { uTime: { value: 0 }, uShallow: { value: new THREE.Color(COL.seaShallow) } };
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.seaUniforms);
      sh.vertexShader = 'uniform float uTime; varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `vec3 transformed = vec3(position);
         float fall = smoothstep(500.0, 120.0, length(position.xz));
         transformed.y += (sin(position.x * 0.13 + uTime * 0.9) * 0.2 + cos(position.z * 0.17 + uTime * 1.15) * 0.16) * fall;
         vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = 'uniform float uTime; uniform vec3 uShallow; varying vec3 vW;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        `#include <color_fragment>
         float d = length(vec2(vW.x / 33.0, vW.z / 24.5));
         diffuseColor.rgb = mix(uShallow, diffuseColor.rgb, smoothstep(0.98, 1.55, d));
         float ang = atan(vW.z, vW.x);
         float foam = smoothstep(0.035, 0.0, abs(d - 1.0 - 0.012 * sin(uTime * 1.6 + ang * 9.0)));
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam * 0.75);`);
    };
    const sea = mesh(geo, mat, { cast: false, receive: true });
    sea.position.y = SEA_Y;
    this.scene.add(sea);
  }

  outline(sx = 30, sz = 22, n = 96) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, k = 1 + 0.05 * Math.sin(3 * a + 1) + 0.035 * Math.sin(5 * a + 2) + 0.02 * Math.sin(9 * a);
      pts.push(new THREE.Vector2(Math.cos(a) * sx * k, -Math.sin(a) * sz * k));   // shape y = -world z
    }
    return new THREE.Shape(pts);
  }
  insideIsland(x, z, margin = 0) {
    const a = Math.atan2(z, x), k = 1 + 0.05 * Math.sin(3 * a + 1) + 0.035 * Math.sin(5 * a + 2) + 0.02 * Math.sin(9 * a);
    return (x * x) / ((30 * k - margin) ** 2) + (z * z) / ((22 * k - margin) ** 2) < 1;
  }

  buildIsland() {
    const land = new THREE.ExtrudeGeometry(this.outline(), { depth: 4, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.7, bevelSegments: 3, curveSegments: 4 });
    land.rotateX(-Math.PI / 2); land.computeBoundingBox(); land.translate(0, -land.boundingBox.max.y, 0);
    this.scene.add(mesh(land, [std(COL.grass, { roughness: 1 }), std(COL.cliff, { roughness: 1 })], { cast: false }));
    const beach = new THREE.ExtrudeGeometry(this.outline(33, 24.5), { depth: 3, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 1.2, bevelSegments: 3, curveSegments: 4 });
    beach.rotateX(-Math.PI / 2); beach.computeBoundingBox(); beach.translate(0, -0.32 - beach.boundingBox.max.y, 0);
    this.scene.add(mesh(beach, std(COL.sand, { roughness: 1 }), { cast: false }));
  }

  // A flat strip that follows a curve (used for roads).
  ribbon(curve, width, y, segs, closed = true) {
    const pos = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = curve.getPointAt(closed ? t % 1 : t), tg = curve.getTangentAt(closed ? t % 1 : t);
      const sd = new V3(-tg.z, 0, tg.x).normalize().multiplyScalar(width / 2);
      pos.push(p.x + sd.x, y, p.z + sd.z, p.x - sd.x, y, p.z - sd.z);
      if (i < segs) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  buildRoad() {
    const P = [[-21, 10], [-8, 14.6], [8, 14.6], [21, 10], [24.5, -2], [15, -11.5], [0, -13.8], [-15, -11.5], [-24.5, -2]];
    this.road = new THREE.CatmullRomCurve3(P.map(([x, z]) => new V3(x, 0, z)), true, 'centripetal');
    this.roadLen = this.road.getLength();
    this.scene.add(mesh(this.ribbon(this.road, 4.6, 0.02, 320), std(COL.kerb), { cast: false }));
    this.scene.add(mesh(this.ribbon(this.road, 3.6, 0.05, 320), std(COL.road, { roughness: 0.95 }), { cast: false }));
    const dashes = [], n = Math.floor(this.roadLen / 2.2);
    for (let i = 0; i < n; i++) {
      const t = i / n, p = this.road.getPointAt(t), tg = this.road.getTangentAt(t);
      const g = new THREE.PlaneGeometry(1.1, 0.16); g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(-tg.z, tg.x)); g.translate(p.x, 0.07, p.z);
      dashes.push(g);
    }
    this.scene.add(mesh(mergeGeometries(dashes), std(COL.line), { cast: false }));
  }
  roadPoint(t, lane = 0) {           // lane: sideways offset from the centre line
    t = ((t % 1) + 1) % 1;
    const p = this.road.getPointAt(t), tg = this.road.getTangentAt(t);
    const sd = new V3(-tg.z, 0, tg.x).normalize();
    return { p: p.add(sd.multiplyScalar(lane)), tg, yaw: Math.atan2(-tg.z, tg.x) };
  }

  buildTram() {
    const parts = [];
    for (const z of [0.35, 1.65]) { const g = new THREE.BoxGeometry(46, 0.14, 0.16); g.translate(0, 0.1, z); parts.push(paint(clean(g), COL.rail)); }
    for (let x = -22.5; x <= 22.5; x += 1.1) { const g = new THREE.BoxGeometry(0.35, 0.08, 2.1); g.translate(x, 0.05, 1); parts.push(paint(clean(g), COL.sleeper)); }
    const plat = new RoundedBoxGeometry(7, 0.35, 1.6, 2, 0.12); plat.translate(-6, 0.17, 3.2); parts.push(paint(clean(plat), '#e3dccd'));
    const m = mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { cast: false });
    this.scene.add(m);
  }

  buildAirfield() {
    const parts = [];
    const rw = new THREE.BoxGeometry(24, 0.1, 4.2); rw.translate(-4, 0.05, -18.2); parts.push(paint(clean(rw), '#6a717d'));
    for (let x = -14; x <= 6; x += 2.6) { const g = new THREE.BoxGeometry(1.3, 0.04, 0.22); g.translate(x, 0.12, -18.2); parts.push(paint(clean(g), COL.line)); }
    for (const x of [-16.2, 8.2]) for (let k = -1.5; k <= 1.5; k += 0.6) { const g = new THREE.BoxGeometry(0.9, 0.04, 0.25); g.translate(x, 0.12, -18.2 + k); parts.push(paint(clean(g), COL.line)); }
    const tower = new THREE.CylinderGeometry(0.6, 0.8, 4.2, 10); tower.translate(10.5, 2.1, -17); parts.push(paint(clean(tower), '#f6f1e7'));
    const cab = new THREE.CylinderGeometry(1.25, 1.0, 1.2, 10); cab.translate(10.5, 4.6, -17); parts.push(paint(clean(cab), COL.glass));
    const roof = new THREE.CylinderGeometry(0.3, 1.45, 0.6, 10); roof.translate(10.5, 5.5, -17); parts.push(paint(clean(roof), '#e2554f'));
    this.scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
  }

  buildHelipad() {
    const parts = [];
    const pad = new THREE.CylinderGeometry(2.7, 2.7, 0.14, 40); pad.translate(-15, 0.07, -5.2); parts.push(paint(clean(pad), '#5f6673'));
    const ring = new THREE.TorusGeometry(2.25, 0.09, 6, 40); ring.rotateX(Math.PI / 2); ring.translate(-15, 0.16, -5.2); parts.push(paint(clean(ring), '#f2b84b'));
    for (const [w, d, x, z] of [[0.28, 1.9, -0.6, 0], [0.28, 1.9, 0.6, 0], [1.2, 0.28, 0, 0]]) { const g = new THREE.BoxGeometry(w, 0.04, d); g.translate(-15 + x, 0.17, -5.2 + z); parts.push(paint(clean(g), COL.line)); }
    this.scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { cast: false }));
  }

  buildHarbour() {
    const parts = [];
    const deck = new THREE.BoxGeometry(3.2, 0.3, 13); deck.translate(16, -0.05, 24); parts.push(paint(clean(deck), COL.wood));
    for (let z = 18.5; z <= 30; z += 2.3) for (const x of [14.6, 17.4]) { const g = new THREE.CylinderGeometry(0.17, 0.17, 1.6, 8); g.translate(x, -0.7, z); parts.push(paint(clean(g), '#8a5f3f')); }
    for (let z = 19; z <= 30; z += 1.1) { const g = new THREE.BoxGeometry(3.2, 0.04, 0.08); g.translate(16, 0.12, z); parts.push(paint(clean(g), '#a6744d')); }
    this.scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
  }

  buildTown() {
    const R = rng(7), bodies = [], glass = [];
    const spots = [];
    for (let x = -18; x <= 19; x += 4.6) { spots.push([x, -8.4, 1.3]); spots.push([x, -4.6, 0.85]); }
    for (let x = -13; x <= 14; x += 4.6) spots.push([x, 7.6, 0.6]);
    spots.forEach(([x, z, hk], i) => {
      x += (R() - 0.5) * 0.8;
      if (x > -19 && x < -10.5 && z > -9 && z < -2) return;       // helipad
      if (!this.insideIsland(x, z, 4)) return;
      if (this.distToRoad(x, z) < 4.2) return;
      const w = 2.6 + R() * 1.2, d = 2.4 + R() * 0.9, h = (2.2 + R() * 4.6) * hk + 1.4;
      const col = BUILD_COLS[Math.floor(R() * BUILD_COLS.length)];
      const b = new RoundedBoxGeometry(w, h, d, 2, 0.22); b.translate(x, h / 2, z); bodies.push(paint(clean(b), col));
      const base = new THREE.BoxGeometry(w + 0.08, 0.5, d + 0.08); base.translate(x, 0.25, z); bodies.push(paint(clean(base), new THREE.Color(col).multiplyScalar(0.82)));
      const roof = new RoundedBoxGeometry(w * 0.45, 0.5, d * 0.4, 1, 0.1); roof.translate(x + (R() - 0.5) * w * 0.3, h + 0.2, z); bodies.push(paint(clean(roof), '#c9c2b4'));
      // windows on the front (+z) and the right side (+x)
      const rows = Math.max(1, Math.floor((h - 1.2) / 1.35)), colsF = Math.max(1, Math.floor(w / 1.15)), colsS = Math.max(1, Math.floor(d / 1.15));
      for (let r = 0; r < rows; r++) {
        const y = 1.35 + r * 1.35;
        for (let c = 0; c < colsF; c++) { const g = new THREE.BoxGeometry(0.55, 0.7, 0.08); g.translate(x - w / 2 + (c + 0.5) * w / colsF, y, z + d / 2 + 0.01); glass.push(clean(g)); }
        for (let c = 0; c < colsS; c++) { const g = new THREE.BoxGeometry(0.08, 0.7, 0.55); g.translate(x + w / 2 + 0.01, y, z - d / 2 + (c + 0.5) * d / colsS); glass.push(clean(g)); }
      }
    });
    this.scene.add(mesh(mergeGeometries(bodies), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
    this.scene.add(mesh(mergeGeometries(glass), std(COL.glass, { roughness: 0.25, emissive: '#3c6f86', emissiveIntensity: 0.25 }), { cast: false }));
  }
  distToRoad(x, z) {
    if (!this._roadPts) this._roadPts = this.road.getSpacedPoints(200);
    let m = 1e9; for (const p of this._roadPts) m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2);
    return Math.sqrt(m);
  }

  buildTrees() {
    const R = rng(21), trunks = [], tops = [];
    const blocked = (x, z) => this.distToRoad(x, z) < 3 || (Math.abs(z - 1) < 2.2 && Math.abs(x) < 23) || (z < -15.5 && x > -17 && x < 12.5)
      || (x > -18.5 && x < -11.5 && z > -8.7 && z < -1.7) || (x > 13 && x < 19 && z > 16) || (Math.abs(x) < 7 && z > 15.5 && z < 20);
    let placed = 0, tries = 0;
    while (placed < 46 && tries < 900) {
      tries++;
      const x = (R() - 0.5) * 58, z = (R() - 0.5) * 42;
      if (!this.insideIsland(x, z, 1.6) || blocked(x, z)) continue;
      if (Math.abs(x) < 19 && z > -10 && z < 10 && R() < 0.75) continue;   // fewer trees in the town centre
      const s = 0.8 + R() * 0.6;
      const t = new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 1.2 * s, 6); t.translate(x, 0.6 * s, z); trunks.push(paint(clean(t), COL.trunk));
      const kind = R();
      const top = kind < 0.6 ? new THREE.IcosahedronGeometry(0.95 * s, 0) : new THREE.ConeGeometry(0.9 * s, 2.2 * s, 7);
      top.translate(x, (kind < 0.6 ? 1.75 : 2.1) * s, z);
      tops.push(paint(clean(top), COL.leaf[Math.floor(R() * COL.leaf.length)]));
      placed++;
    }
    // palm trees along the front beach
    for (const [x, z, lean] of [[-22, 15.5, 0.3], [-12, 19.2, -0.2], [9, 19.5, 0.25], [23, 13.5, -0.3], [-27, 6, 0.2]]) {
      for (let i = 0; i < 5; i++) { const g = new THREE.CylinderGeometry(0.13, 0.17, 0.75, 6); g.translate(x + lean * i * 0.32, 0.38 + i * 0.72, z); trunks.push(paint(clean(g), '#b08560')); }
      for (let k = 0; k < 6; k++) {
        const leaf = new THREE.ConeGeometry(0.32, 2.2, 4); leaf.rotateZ(Math.PI / 2 + 0.5); leaf.translate(1.0, 0, 0); leaf.rotateY(k * Math.PI / 3);
        leaf.translate(x + lean * 1.6, 3.75, z); tops.push(paint(clean(leaf), '#6aa35c'));
      }
    }
    this.scene.add(mesh(mergeGeometries(trunks), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
    this.scene.add(mesh(mergeGeometries(tops), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })));
  }

  buildLighthouse() {
    const parts = [], x = 23.5, z = -13.5;
    const rock = new THREE.IcosahedronGeometry(2.2, 0); rock.scale(1.3, 0.55, 1.1); rock.translate(x, 0.1, z); parts.push(paint(clean(rock), '#c4b49a'));
    for (let i = 0; i < 4; i++) { const g = new THREE.CylinderGeometry(0.95 - i * 0.1 - 0.1, 0.95 - i * 0.1, 1.5, 14); g.translate(x, 1.2 + i * 1.5, z); parts.push(paint(clean(g), i % 2 ? '#e2554f' : '#fbf8f2')); }
    const lamp = new THREE.CylinderGeometry(0.62, 0.62, 0.9, 12); lamp.translate(x, 7.1, z); parts.push(paint(clean(lamp), '#fff0b8'));
    const cap = new THREE.ConeGeometry(0.85, 0.9, 12); cap.translate(x, 8, z); parts.push(paint(clean(cap), '#2b3240'));
    this.scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true })));
  }

  buildFarIslands() {
    for (const [x, z, s] of [[78, -70, 1], [-96, -60, 0.8], [118, 10, 0.6]]) {
      const g = new THREE.Group();
      const sand = new THREE.CylinderGeometry(9 * s, 10 * s, 1.2, 18); const top = new THREE.SphereGeometry(8 * s, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); top.scale(1, 0.45, 1);
      g.add(mesh(sand, std(COL.sand, { flatShading: true }), { cast: false })); const t = mesh(top, std('#8dbd74', { flatShading: true }), { cast: false }); t.position.y = 0.5; g.add(t);
      g.position.set(x, SEA_Y + 0.2, z); this.scene.add(g);
    }
  }

  buildClouds() {
    const R = rng(3), mat = std('#ffffff', { roughness: 1, flatShading: true, emissive: '#ffffff', emissiveIntensity: 0.25 });
    this.clouds = [];
    for (let i = 0; i < 11; i++) {
      const parts = [], n = 3 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) { const g = new THREE.IcosahedronGeometry(1.6 + R() * 1.6, 1); g.translate(k * 2.2 - n, R() * 0.9, (R() - 0.5) * 1.6); parts.push(clean(g)); }
      const c = new THREE.Mesh(mergeGeometries(parts), mat);
      c.scale.setScalar(0.9 + R() * 0.8); c.scale.y *= 0.7;
      c.position.set((R() - 0.5) * 220, 24 + R() * 9, -70 + R() * 110);
      c.userData.v = 1.2 + R() * 1.6;
      this.scene.add(c); this.clouds.push(c);
    }
  }

  /* ---------------- bus stops (level map) ---------------- */
  buildStops() {
    this.stopT = [0.02, 0.27, 0.6];
    this.stops = this.stopT.map(t => {
      const { p, tg, yaw } = this.roadPoint(t, 0);
      const out = new V3(-tg.z, 0, tg.x).normalize();
      if (out.dot(p) < 0) out.negate();                     // put the shelter on the outer side of the road
      const at = p.clone().add(out.clone().multiplyScalar(3.4));
      const g = new THREE.Group();
      const parts = [];
      const roof = new RoundedBoxGeometry(2.8, 0.16, 1.4, 1, 0.06); roof.translate(0, 2.25, 0); parts.push(paint(clean(roof), '#2f5d8a'));
      const back = new THREE.BoxGeometry(2.6, 1.7, 0.08); back.translate(0, 1.2, -0.6); parts.push(paint(clean(back), '#cfe8f2'));
      for (const x of [-1.25, 1.25]) { const post = new THREE.CylinderGeometry(0.06, 0.06, 2.25, 6); post.translate(x, 1.12, -0.55); parts.push(paint(clean(post), '#5b6576')); }
      const bench = new RoundedBoxGeometry(2, 0.14, 0.45, 1, 0.05); bench.translate(0, 0.5, -0.3); parts.push(paint(clean(bench), COL.wood));
      const pole = new THREE.CylinderGeometry(0.07, 0.07, 3, 6); pole.translate(1.8, 1.5, 0.3); parts.push(paint(clean(pole), '#5b6576'));
      const sign = new THREE.CylinderGeometry(0.42, 0.42, 0.08, 20); sign.rotateX(Math.PI / 2); sign.translate(1.8, 3, 0.3); parts.push(paint(clean(sign), '#2a9d8f'));
      g.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })));
      g.position.copy(at); g.rotation.y = Math.atan2(out.x, out.z);
      this.scene.add(g);
      return { t, pos: at, anchor: at.clone().add(new V3(0, 3.4, 0)) };
    });
  }

  /* ---------------- vehicles ---------------- */
  // Where each vehicle is parked in Level 1.
  parkSpots() {
    const r1 = this.roadPoint(0.93, -0.95), r2 = this.roadPoint(0.305, -0.95);
    return {
      bicycle: { pos: new V3(-8.5, 0, 18.0), yaw: 0.35 },
      motorbike: { pos: new V3(3.2, 0, 18.4), yaw: -0.25 },
      coach: { pos: r1.p, yaw: r1.yaw },
      lorry: { pos: r2.p, yaw: r2.yaw },
      tram: { pos: new V3(-7, 0, 1), yaw: 0 },
      helicopter: { pos: new V3(-15, 0.15, -5.2), yaw: 0.6 },
      plane: { pos: new V3(-11.5, 0.1, -18.2), yaw: 0 },
      ship: { pos: new V3(-15, SEA_Y, 29), yaw: 0.12 },
      ferry: { pos: new V3(11.6, SEA_Y, 25.5), yaw: Math.PI / 2 },
      yacht: { pos: new V3(1.5, SEA_Y, 26.5), yaw: -0.3 }
    };
  }
  showParked(on) {
    if (on && !this.parked.size) {
      const spots = this.parkSpots();
      WORDS.forEach(w => {
        const s = spots[w.key]; if (!s) return;
        const g = buildVehicle(w.key);
        g.position.copy(s.pos); g.rotation.y = s.yaw;
        g.scale.setScalar(PARK_SCALE[w.key] || 1.15);
        g.traverse(o => { o.userData.parkKey = w.key; });
        this.scene.add(g);
        this.parked.set(w.key, { group: g, base: s, hop: 1 });
      });
    }
    this.parked.forEach(p => { p.group.visible = on; });
  }
  hop(key) { const p = this.parked.get(key); if (p) p.hop = 0; }
  parkedAnchor(key) {
    const p = this.parked.get(key); if (!p) return null;
    const h = (p.group.userData.height || 2) * p.group.scale.y;
    return p.base.pos.clone().add(new V3(0, h + 0.9, 0));
  }
  /* ---------------- free roam (drag / pinch to fly around) ---------------- */
  setFree(on) {
    if (on && !this.controls) {
      const c = this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      c.target.copy(this.camLook);
      Object.assign(c, {
        enableDamping: true, dampingFactor: 0.08, rotateSpeed: 0.6, zoomSpeed: 0.9, panSpeed: 0.9,
        minDistance: 10, maxDistance: 100, minPolarAngle: 0.15, maxPolarAngle: 1.36, screenSpacePanning: false
      });
      c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
      c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    } else if (!on && this.controls) {
      this.controls.dispose(); this.controls = null;
      this.renderer.domElement.style.touchAction = '';
    }
  }
  // Buttons: zoom in/out (factor < 1 = closer), or go back to the starting view.
  freeZoom(f) {
    const c = this.controls; if (!c) return;
    const off = this.camera.position.clone().sub(c.target);
    const d = THREE.MathUtils.clamp(off.length() * f, c.minDistance, c.maxDistance);
    this.freeGoal = { pos: c.target.clone().add(off.setLength(d)), look: c.target.clone() };
  }
  freeReset(pos, look) { if (this.controls) this.freeGoal = { pos: pos.clone(), look: look.clone() }; }

  // Tap any vehicle: parked ones and moving ones. Returns { key, anchor() } or null.
  pickAny(clientX, clientY) {
    const ndc = new THREE.Vector2(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const list = [];
    this.parked.forEach((p, k) => { if (p.group.visible) list.push({ key: k, g: p.group, hop: () => this.hop(k), anchor: () => this.parkedAnchor(k) }); });
    this.actors.forEach(a => { if (a.scale > 0.5) list.push({ key: a.key, g: a.g, hop: () => { a.hop = 0; }, anchor: () => a.g.position.clone().add(new V3(0, (a.g.userData.height || 2) + 0.9, 0)) }); });
    const hits = this.raycaster.intersectObjects(list.map(i => i.g), true);
    if (hits.length) {
      let o = hits[0].object; while (o && !list.some(i => i.g === o)) o = o.parent;
      const it = list.find(i => i.g === o); if (it) return it;
    }
    let best = null, bd = 56 * 56;     // generous tap area for small or far vehicles
    for (const it of list) {
      const s = this.project(it.g.position.clone().add(new V3(0, (it.g.userData.height || 1) / 2, 0)));
      if (!s.front) continue;
      const d = (s.x - clientX) ** 2 + (s.y - clientY) ** 2; if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  pick(clientX, clientY) {
    if (!this.parked.size) return null;
    const ndc = new THREE.Vector2(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([...this.parked.values()].filter(p => p.group.visible).map(p => p.group), true);
    if (hits.length) return hits[0].object.userData.parkKey || null;
    // generous tap area for small vehicles: nearest vehicle on screen within 60px
    let best = null, bd = 60 * 60;
    this.parked.forEach((p, k) => {
      const s = this.project(p.base.pos.clone().add(new V3(0, (p.group.userData.height || 1) / 2, 0)));
      const d = (s.x - clientX) ** 2 + (s.y - clientY) ** 2; if (d < bd) { bd = d; best = k; }
    });
    return best;
  }

  // Paths for moving vehicles: u in [0,1) -> position
  pathFor(where, key) {
    if (where === 'land') { const lane = Math.random() < 0.5 ? 0.95 : -0.95; return { len: this.roadLen, at: u => this.roadPoint(u, lane).p }; }
    if (where === 'sea') { const rx = 44 + Math.random() * 6, rz = 37 + Math.random() * 4; return { len: Math.PI * (rx + rz), at: u => new V3(Math.cos(u * 6.2832) * rx, SEA_Y, Math.sin(u * 6.2832) * rz) }; }
    const heli = key === 'helicopter', rx = heli ? 26 : 62, rz = heli ? 20 : 46, y = heli ? 10 : 17;
    return { len: Math.PI * (rx + rz), at: u => new V3(Math.cos(u * 6.2832) * rx, y + Math.sin(u * 12.566) * 0.8, Math.sin(u * 6.2832) * rz) };
  }
  // Start a vehicle moving. front = start on the side facing the camera (for "correct answer" moments).
  launch(key, { front = false, laps = 0.55, speed = 1 } = {}) {
    const w = WORDS.find(x => x.key === key); if (!w) return;
    const path = this.pathFor(w.where, key);
    const g = buildVehicle(key); this.scene.add(g);
    const base = w.where === 'air' ? 9 : w.where === 'sea' ? 4.2 : key === 'bicycle' ? 3.2 : 6.5;
    let dir = Math.random() < 0.5 ? 1 : -1, u = Math.random();
    if (front) {
      let best = 0, bz = -1e9; for (let i = 0; i < 64; i++) { const z = path.at(i / 64).z; if (z > bz) { bz = z; best = i / 64; } }
      dir = path.at(best + 0.01).x > path.at(best).x ? 1 : -1;
      u = best - dir * 0.16;
    }
    this.actors.push({ g, key, where: w.where, path, u, dir, v: base * speed / path.len, left: laps, fade: 0, scale: 0 });
  }

  /* ---------------- Free roam fleet: one of each vehicle, always moving ---------------- */
  // Fixed routes so nothing drives through anything else.
  setFleet(on) {
    const clear = () => { this.actors.forEach(a => this.scene.remove(a.g)); this.actors = []; };
    if (!on) { if (this.fleet) { clear(); this.fleet = false; } return; }
    if (this.fleet) return;
    clear(); this.ambient = false; this.fleet = true;
    const wrap = u => ((u % 1) + 1) % 1, TAU = Math.PI * 2;
    const road = lane => ({ len: this.roadLen, at: u => this.roadPoint(u, lane).p });
    const ring = (rx, rz, y = SEA_Y) => ({ len: Math.PI * (rx + rz), at: u => new V3(Math.cos(wrap(u) * TAU) * rx, y, Math.sin(wrap(u) * TAU) * rz) });
    const sky = (rx, rz, y) => ({ len: Math.PI * (rx + rz), at: u => new V3(Math.cos(wrap(u) * TAU) * rx, y + Math.sin(wrap(u) * TAU * 2) * 0.8, Math.sin(wrap(u) * TAU) * rz) });
    // the tram goes back and forth on its rails (slowing down at each end)
    const rails = { len: 76, at: u => new V3(-19 + 38 * (0.5 - 0.5 * Math.cos(wrap(u) * TAU)), 0, 1) };
    const plan = {
      bicycle:    { path: road(0.95), u: 0.10, dir: 1, speed: 2.6 },
      motorbike:  { path: road(-0.95), u: 0.05, dir: -1, speed: 5 },
      coach:      { path: road(-0.95), u: 0.38, dir: -1, speed: 5 },
      lorry:      { path: road(-0.95), u: 0.72, dir: -1, speed: 5 },
      tram:       { path: rails, u: 0.25, dir: 1, speed: 4.5, yaw: 0 },
      yacht:      { path: ring(40, 34), u: 0.30, dir: 1, speed: 3.2 },
      ferry:      { path: ring(47, 39), u: 0.65, dir: 1, speed: 3.8 },
      ship:       { path: ring(55, 46), u: 0.95, dir: 1, speed: 4.2 },
      helicopter: { path: sky(26, 20, 10), u: 0.5, dir: -1, speed: 6 },
      plane:      { path: sky(62, 46, 17), u: 0.1, dir: 1, speed: 10 }
    };
    for (const w of WORDS) {
      const r = plan[w.key]; if (!r) continue;
      const g = buildVehicle(w.key); this.scene.add(g);
      this.actors.push({ g, key: w.key, where: w.where, path: r.path, u: r.u, dir: r.dir, v: r.speed / r.path.len,
        left: Infinity, fade: 0, scale: 0, yaw: r.yaw });
    }
  }
  fleetAnchor(key) {
    const a = this.actors.find(x => x.key === key); if (!a) return null;
    return a.g.position.clone().add(new V3(0, (a.g.userData.height || 2) + 0.9, 0));
  }

  /* ---------------- Captain's bus on the level map ---------------- */
  showBus(on, stopIndex = 0) {
    if (!this.bus) { this.bus = { g: buildVehicle('coach'), t: this.stopT[stopIndex], target: null }; this.scene.add(this.bus.g); }
    this.bus.g.visible = on;
    if (on) { this.bus.t = this.stopT[stopIndex]; this.bus.target = null; this.placeBus(); }
  }
  placeBus() { const r = this.roadPoint(this.bus.t, -0.95); this.bus.g.position.copy(r.p); this.bus.g.rotation.y = r.yaw; }
  driveBusTo(i) {
    return new Promise(res => {
      const to = this.stopT[i]; let d = to - this.bus.t; if (d <= 0.001) d += 1;
      if (Math.abs(to - this.bus.t) < 0.001) { res(); return; }
      const dur = Math.min(2.2, 0.8 + d * 3);
      let done = false; const finish = () => { if (!done) { done = true; res(); } };
      this.bus.target = { from: this.bus.t, dist: d, k: 0, dur, res: finish };
      // Safety: carry on even if animation frames are slow (e.g. a busy or hidden tab).
      setTimeout(() => { if (!done) { this.bus.t = to; this.bus.target = null; this.placeBus(); finish(); } }, dur * 1000 + 1200);
    });
  }

  /* ---------------- camera ---------------- */
  // Named camera shots for each screen. The camera glides between them.
  setShot(name) {
    const S = {
      title: { orbit: { r: 82, h: 21, look: new V3(0, 7, 0), speed: 0.04 } },
      map: { pos: new V3(0, 66, 56), look: new V3(0, 0, -2.5) },
      learn: { pos: new V3(0, 78, 58), look: new V3(0, 0, 9) },
      roam: { pos: new V3(0, 46, 60), look: new V3(0, 0, 6) },
      quiz: { pos: new V3(-30, 14, 52), look: new V3(-8, 1, 16) },
      pair: { pos: new V3(34, 18, 46), look: new V3(10, 1, 14) },
      results: { pos: new V3(-14, 30, 62), look: new V3(-4, 0, 12) }
    }[name] || {};
    this.shot = { pos: S.pos || this.camPos.clone(), look: S.look || this.camLook.clone(), orbit: S.orbit || null, a: this.shot.a || 0.6 };
  }

  resize() {
    const w = innerWidth, h = innerHeight, aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = aspect;
    // keep the same width in view on narrow screens (e.g. 4:3 tablets)
    const base = 32 * Math.PI / 180;
    this.camera.fov = aspect < 16 / 9 ? 2 * Math.atan(Math.tan(base / 2) * (16 / 9) / aspect) * 180 / Math.PI : 32;
    this.camera.updateProjectionMatrix();
  }

  project(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, front: p.z < 1 };
  }

  /* ---------------- every frame ---------------- */
  update(dt) {
    this.t += dt;
    this.seaUniforms.uTime.value = this.t;
    if (this.controls) {            // free roam: the player drives the camera
      const c = this.controls;
      if (this.freeGoal) {
        const k = 1 - Math.exp(-dt * 4);
        this.camera.position.lerp(this.freeGoal.pos, k); c.target.lerp(this.freeGoal.look, k);
        if (this.camera.position.distanceTo(this.freeGoal.pos) < 0.2) this.freeGoal = null;
      }
      c.update();
      // keep the view over the island
      const tg = c.target, r = Math.hypot(tg.x, tg.z), R = 34;
      if (r > R) { const f = R / r, dx = tg.x * (f - 1), dz = tg.z * (f - 1); tg.x += dx; tg.z += dz; this.camera.position.x += dx; this.camera.position.z += dz; }
      tg.y = THREE.MathUtils.clamp(tg.y, 0, 8);
      if (this.camera.position.y < 2) this.camera.position.y = 2;
      this.camPos.copy(this.camera.position); this.camLook.copy(tg);
      this.shot = { pos: this.camPos.clone(), look: this.camLook.clone(), orbit: null, a: 0.6 };
    } else {
    // camera glide
    const sh = this.shot;
    if (sh.orbit) {
      sh.a += dt * sh.orbit.speed;
      sh.pos = new V3(Math.sin(sh.a) * sh.orbit.r, sh.orbit.h, Math.cos(sh.a) * sh.orbit.r).add(sh.orbit.look);
      sh.look = sh.orbit.look;
    }
    const k = 1 - Math.exp(-dt * 1.8);
    this.camPos.lerp(sh.pos, k); this.camLook.lerp(sh.look, k);
    this.camera.position.copy(this.camPos);
    // a gentle "breathing" drift makes still shots feel alive
    this.camera.position.x += Math.sin(this.t * 0.25) * 0.4; this.camera.position.y += Math.sin(this.t * 0.32) * 0.25;
    this.camera.lookAt(this.camLook);
    }
    this.sky.position.copy(this.camera.position);

    for (const c of this.clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 130) c.position.x = -130; }

    // parked vehicles: idle + hop when tapped
    this.parked.forEach(p => {
      if (!p.group.visible) return;
      const g = p.group, sea = g.userData.where === 'sea';
      g.position.copy(p.base.pos);
      if (sea) { g.position.y += Math.sin(this.t * 1.6 + p.base.pos.x) * 0.08; g.rotation.z = Math.sin(this.t * 1.2 + p.base.pos.z) * 0.025; }
      if (p.hop < 1) {
        p.hop = Math.min(1, p.hop + dt / 0.75);
        const e = Math.sin(p.hop * Math.PI);
        g.position.y += e * (sea ? 0.5 : 0.9);
        g.rotation.z = Math.sin(p.hop * Math.PI * 3) * 0.08 * (1 - p.hop);
        g.position.x += Math.sin(p.hop * Math.PI * 2) * 0.25 * Math.cos(p.base.yaw);
        g.position.z -= Math.sin(p.hop * Math.PI * 2) * 0.25 * Math.sin(p.base.yaw);
        animateVehicle(g, dt, 4);
      } else if (g.userData.where === 'air' || g.userData.key === 'yacht') animateVehicle(g, dt, g.userData.key === 'helicopter' ? 0.15 : 0.5);
    });

    // moving vehicles
    if (this.ambient) {
      this.ambientTimer -= dt;
      if (this.ambientTimer <= 0 && this.actors.length < 5) {
        const pool = WORDS.map(w => w.key);
        this.launch(pool[Math.floor(Math.random() * pool.length)], { laps: 0.35 + Math.random() * 0.4 });
        this.ambientTimer = 2.5 + Math.random() * 3;
      }
    }
    for (const a of this.actors) {
      const du = a.v * dt;
      a.u += du * a.dir; a.left -= du;
      a.scale = a.left < 0.03 ? Math.max(0, a.scale - dt * 3) : Math.min(1, a.scale + dt * 3);
      const p = a.path.at(a.u), q = a.path.at(a.u + 0.004 * a.dir);
      a.g.position.copy(p);
      if (a.where === 'sea') a.g.position.y += Math.sin(this.t * 1.6 + a.u * 40) * 0.08;
      a.g.rotation.set(0, a.yaw != null ? a.yaw : Math.atan2(-(q.z - p.z), q.x - p.x), a.where === 'air' && a.key === 'plane' ? -0.12 * a.dir : 0);
      a.g.scale.setScalar(a.scale);
      if (a.hop != null) { a.hop += dt; a.g.position.y += Math.max(0, Math.sin(Math.min(1, a.hop / 0.5) * Math.PI)) * 1.2; if (a.hop > 0.5) a.hop = null; }
      animateVehicle(a.g, dt, 1.6);
    }
    this.actors = this.actors.filter(a => { if (a.left < 0 && a.scale <= 0) { this.scene.remove(a.g); return false; } return true; });

    // Captain's bus
    if (this.bus && this.bus.g.visible && this.bus.target) {
      const tg = this.bus.target; tg.k = Math.min(1, tg.k + dt / tg.dur);
      const e = tg.k < 0.5 ? 2 * tg.k * tg.k : 1 - (-2 * tg.k + 2) ** 2 / 2;
      this.bus.t = (tg.from + tg.dist * e) % 1; this.placeBus(); animateVehicle(this.bus.g, dt, 3);
      if (tg.k >= 1) { this.bus.target = null; tg.res(); }
    }
  }

  render() {
    const r = this.renderer, w = innerWidth, h = innerHeight;
    r.setScissorTest(false); r.setViewport(0, 0, w, h); r.clear();
    r.render(this.scene, this.camera);
    const o = this.overlay;
    if (o && o.visible) {
      const [x, y, ow, oh] = o.rect;
      r.setScissorTest(true); r.setScissor(x, h - y - oh, ow, oh); r.setViewport(x, h - y - oh, ow, oh);
      r.clearDepth(); r.render(o.scene, o.camera);
      r.setScissorTest(false); r.setViewport(0, 0, w, h);
    }
  }
}
