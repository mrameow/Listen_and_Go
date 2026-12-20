/* =========================================================================
   CAPTAIN GO  -  the 3D bus driver mascot.
   He lives in his own little scene, drawn in a corner of the screen.
   Moods: 'idle', 'talk', 'happy' (jumps, arms up), 'confused' (scratches head)
   ========================================================================= */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { $, STAGE } from '../ui/dom.js';

const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...extra });
const SKIN = M('#c68c62'), NAVY = M('#2f5d8a'), DARK = M('#263040'), WHITE = M('#fbf8f2'), GOLD = M('#f2b84b', { roughness: 0.4 }),
  CORAL = M('#e2554f'), BLACK = M('#1c2230', { roughness: 0.3 }), MOUTH = M('#7a2e2e'), CHEEK = M('#e98a7a', { transparent: true, opacity: 0.5 });

function part(geo, mat, x = 0, y = 0, z = 0, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent?.add(m); return m; }

export class Captain {
  constructor(world) {
    this.world = world;
    this.box = $('captainBox'); this.bubble = $('bubble'); this.think = $('think');
    this.scene = new THREE.Scene();
    this.scene.environment = world.env; this.scene.environmentIntensity = 0.4;
    this.camera = new THREE.PerspectiveCamera(26, 200 / 240, 0.1, 50);
    this.camera.position.set(0.6, 1.55, 7.2); this.camera.lookAt(0, 1.2, 0);
    this.scene.add(new THREE.HemisphereLight('#eaf4ff', '#e2cfa8', 1.5));
    const key = new THREE.DirectionalLight('#fff3e2', 2.4); key.position.set(3, 5, 4); this.scene.add(key);
    const rim = new THREE.DirectionalLight('#bfe0ff', 1.2); rim.position.set(-4, 3, -3); this.scene.add(rim);
    this.build();
    this.mood = 'idle'; this.moodEnd = 0; this.talkEnd = 0; this.blinkAt = 2; this.t = 0;
    this.rect = { x: 0, y: 0, w: 200, h: 240 }; this.visible = false;
    world.overlay = { scene: this.scene, camera: this.camera, rect: [0, 0, 1, 1], visible: false };
  }

  build() {
    const root = this.root = new THREE.Group(); this.scene.add(root);
    root.rotation.y = 0.42;
    // soft round shadow
    const sc = document.createElement('canvas'); sc.width = sc.height = 64;
    const g = sc.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(20,30,45,.35)'); gr.addColorStop(1, 'rgba(20,30,45,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.scene.add(this.shadow);

    const body = this.body = new THREE.Group(); root.add(body);
    // legs + shoes
    this.legs = [-0.2, 0.2].map(x => {
      const leg = new THREE.Group(); leg.position.set(x, 0.62, 0); body.add(leg);
      part(new THREE.CapsuleGeometry(0.15, 0.3, 4, 10), DARK, 0, -0.25, 0, leg);
      part(new RoundedBoxGeometry(0.3, 0.16, 0.44, 2, 0.07), BLACK, 0, -0.52, 0.07, leg);
      return leg;
    });
    // torso
    const torso = this.torso = new THREE.Group(); torso.position.y = 0.62; body.add(torso);
    part(new THREE.CapsuleGeometry(0.44, 0.42, 6, 16), NAVY, 0, 0.42, 0, torso).scale.set(1, 1, 0.82);
    part(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 20), DARK, 0, 0.14, 0, torso).scale.set(1, 1, 0.82);
    part(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10), GOLD, 0, 0.14, 0.38, torso).rotation.x = Math.PI / 2;
    const collar = part(new THREE.ConeGeometry(0.2, 0.22, 3), WHITE, 0, 0.78, 0.25, torso); collar.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI);
    part(new RoundedBoxGeometry(0.1, 0.32, 0.05, 1, 0.02), CORAL, 0, 0.55, 0.37, torso).rotation.x = -0.25;
    for (const y of [0.5, 0.32]) part(new THREE.SphereGeometry(0.035, 8, 6), GOLD, 0.2, y, 0.33, torso);
    // arms (pivot at the shoulder)
    this.arms = [-1, 1].map(s => {
      const a = new THREE.Group(); a.position.set(0.47 * s, 0.72, 0); torso.add(a);
      part(new THREE.CapsuleGeometry(0.12, 0.38, 4, 10), NAVY, 0, -0.27, 0, a);
      part(new THREE.SphereGeometry(0.14, 14, 10), SKIN, 0, -0.56, 0, a);
      a.userData.side = s; return a;
    });
    // head
    const head = this.head = new THREE.Group(); head.position.y = 1.55; body.add(head);
    part(new THREE.SphereGeometry(0.58, 32, 24), SKIN, 0, 0, 0, head);
    for (const s of [-1, 1]) part(new THREE.SphereGeometry(0.13, 12, 10), SKIN, 0.57 * s, -0.02, 0, head);
    part(new THREE.SphereGeometry(0.09, 12, 8), SKIN, 0, -0.06, 0.58, head);  // nose
    this.eyes = [-0.2, 0.2].map(x => {
      const e = part(new THREE.SphereGeometry(0.075, 14, 10), BLACK, x, 0.06, 0.52, head);
      part(new THREE.SphereGeometry(0.022, 8, 6), WHITE, 0.025, 0.03, 0.06, e);
      return e;
    });
    this.brows = [-0.2, 0.2].map(x => part(new RoundedBoxGeometry(0.17, 0.04, 0.04, 1, 0.015), DARK, x, 0.22, 0.53, head));
    for (const x of [-0.33, 0.33]) part(new THREE.SphereGeometry(0.09, 12, 8), CHEEK, x, -0.12, 0.46, head).scale.set(1, 0.6, 0.4);
    this.smile = part(new THREE.TorusGeometry(0.13, 0.03, 8, 20, Math.PI), MOUTH, 0, -0.17, 0.53, head);
    this.smile.rotation.z = Math.PI;
    this.mouth = part(new THREE.SphereGeometry(0.11, 16, 10), MOUTH, 0, -0.22, 0.5, head);
    this.mouth.scale.set(1, 0.6, 0.4); this.mouth.visible = false;
    // driver's cap
    const cap = new THREE.Group(); cap.position.y = 0.34; head.add(cap);
    part(new THREE.CylinderGeometry(0.6, 0.55, 0.32, 28), NAVY, 0, 0.12, 0, cap);
    part(new THREE.CylinderGeometry(0.565, 0.565, 0.1, 28), DARK, 0, -0.02, 0, cap);
    const brim = part(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 24, 1, false, -Math.PI / 2, Math.PI), DARK, 0, -0.05, 0.36, cap);
    brim.scale.set(1, 1, 0.7); brim.rotation.x = 0.12;
    const badge = part(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18), GOLD, 0, 0.12, 0.6, cap); badge.rotation.x = Math.PI / 2 - 0.1;
  }

  /* Place Captain in stage units (1280x720). side: 'right' or 'top' = where the bubble goes. */
  place(x, y, side = 'top', w = 200, h = 240) {
    this.rect = { x, y, w, h }; this.visible = true;
    Object.assign(this.box.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    this.box.className = side;
    // Turn toward the middle of the screen: +1 = look right, -1 = look left.
    this.face = x + w / 2 < 640 ? 1 : -1;
  }
  hide() { this.visible = false; this.box.className = 'hidden'; this.bubble.classList.remove('on'); }
  say(html, mood) {
    this.bubble.innerHTML = html;
    this.bubble.classList.remove('on'); void this.bubble.offsetWidth; this.bubble.classList.add('on');
    this.talkEnd = this.t + Math.min(2.4, 0.6 + html.replace(/<[^>]+>/g, '').length * 0.04);
    if (mood) this.react(mood);
  }
  quiet() { this.bubble.classList.remove('on'); }
  react(m) { this.mood = m; this.moodEnd = this.t + (m === 'happy' ? 1.6 : 2); this.think.classList.toggle('on', m === 'confused'); }

  update(dt) {
    this.t += dt;
    const o = this.world.overlay;
    o.visible = this.visible;
    if (!this.visible) return;
    o.rect = [STAGE.left + this.rect.x * STAGE.scale, STAGE.top + this.rect.y * STAGE.scale, this.rect.w * STAGE.scale, this.rect.h * STAGE.scale];
    this.camera.aspect = this.rect.w / this.rect.h; this.camera.updateProjectionMatrix();
    if (this.mood !== 'idle' && this.t > this.moodEnd) { this.mood = 'idle'; this.think.classList.remove('on'); }

    const t = this.t, happy = this.mood === 'happy', conf = this.mood === 'confused', talking = t < this.talkEnd;
    const jump = happy ? Math.abs(Math.sin(t * 7.5)) * 0.45 : 0;
    this.body.position.y = jump + Math.sin(t * 2.2) * 0.02;
    this.torso.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
    this.shadow.scale.setScalar(1 - jump * 0.6);
    const face = this.face || 1;
    this.root.rotation.y += (face * (conf ? 0.12 : 0.42) - this.root.rotation.y) * Math.min(1, dt * 4);
    this.head.rotation.y += (face * (conf ? 0.05 : 0.16) - this.head.rotation.y) * Math.min(1, dt * 4);

    const [L, Rt] = this.arms;
    const ease = (obj, x, z) => { obj.rotation.x += (x - obj.rotation.x) * Math.min(1, dt * 10); obj.rotation.z += (z - obj.rotation.z) * Math.min(1, dt * 10); };
    if (happy) { const w = Math.sin(t * 14) * 0.25; ease(L, 0, -2.6 + w); ease(Rt, 0, 2.6 - w); }
    else if (conf) { ease(L, 0, -0.15); ease(Rt, -0.4, 2.55 + Math.sin(t * 18) * 0.12); }
    else if (talking) { ease(L, 0, -0.18); ease(Rt, -0.9 + Math.sin(t * 6) * 0.15, 0.55); }
    else { ease(L, Math.sin(t * 2.2) * 0.05, -0.12); ease(Rt, -Math.sin(t * 2.2) * 0.05, 0.12); }

    this.head.rotation.z += ((conf ? 0.2 + Math.sin(t * 3) * 0.04 : Math.sin(t * 1.3) * 0.03) - this.head.rotation.z) * Math.min(1, dt * 5);
    this.head.rotation.x = talking ? Math.sin(t * 9) * 0.03 : 0;
    // face
    if (t > this.blinkAt + 0.13) this.blinkAt = t + 2 + Math.random() * 3;
    const blink = t > this.blinkAt;
    this.eyes.forEach(e => { e.scale.y = blink ? 0.12 : happy ? 0.45 : 1; });
    this.brows[0].position.y = 0.22 + (happy ? 0.04 : 0); this.brows[1].position.y = 0.22 + (conf ? 0.08 : happy ? 0.04 : 0);
    this.brows[1].rotation.z = conf ? -0.3 : 0;
    const open = talking || happy;
    this.mouth.visible = open; this.smile.visible = !open;
    if (open) this.mouth.scale.y = happy ? 0.75 : 0.25 + Math.abs(Math.sin(t * 16)) * 0.5;
    this.smile.scale.x = conf ? 0.6 : 1; this.smile.rotation.z = conf ? Math.PI + 0.35 : Math.PI;
    this.legs.forEach((l, i) => { l.rotation.x = happy ? (i ? 0.25 : -0.25) * Math.sin(t * 7.5) : 0; });
  }
}
