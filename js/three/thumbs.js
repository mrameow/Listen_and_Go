// Picture cards: render each 3D vehicle once into a small transparent image.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildVehicle, animateVehicle } from './vehicles.js';

export const THUMBS = {};   // key -> data URL

export function makeThumbs(keys, w = 480, h = 300) {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(w, h, false);
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
  scene.add(new THREE.HemisphereLight('#eef6ff', '#e8d8b8', 1.1));
  const sun = new THREE.DirectionalLight('#fff3e2', 2.4); sun.position.set(4, 10, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 40 });
  sun.shadow.normalBias = 0.02; sun.shadow.radius = 6;
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.16 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 200);
  const dir = new THREE.Vector3(0.95, 0.55, 1.35).normalize();

  for (const key of keys) {
    const g = buildVehicle(key);
    animateVehicle(g, 0.37, 1);              // rotor blades/wheels at a nice angle
    scene.add(g);
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    ground.position.y = Math.max(box.min.y, g.userData.where === 'sea' ? -0.02 : box.min.y);
    sun.target = g;
    const rad = Math.max(sz.x, sz.y * 1.4, sz.z * 0.9) * 0.45;
    const dist = rad / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * 0.98;
    cam.position.copy(c).addScaledVector(dir, dist);
    cam.lookAt(c);
    r.render(scene, cam);
    THUMBS[key] = canvas.toDataURL('image/png');
    scene.remove(g);
  }
  pm.dispose(); r.dispose(); r.forceContextLoss();
  return THUMBS;
}
