// Copies third-party files from node_modules into the app, so the game works offline
// with no build step. Run: npm run vendor   (after npm install)
import { mkdirSync, copyFileSync } from 'node:fs';
import { dirname } from 'node:path';
const files = [
  ['node_modules/three/build/three.module.min.js', 'vendor/three/three.module.min.js'],
  ['node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js', 'vendor/three/addons/geometries/RoundedBoxGeometry.js'],
  ['node_modules/three/examples/jsm/environments/RoomEnvironment.js', 'vendor/three/addons/environments/RoomEnvironment.js'],
  ['node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'vendor/three/addons/utils/BufferGeometryUtils.js'],
  ['node_modules/three/examples/jsm/controls/OrbitControls.js', 'vendor/three/addons/controls/OrbitControls.js'],
  ['node_modules/three/LICENSE', 'vendor/three/LICENSE'],
  ['node_modules/@fontsource/nunito/files/nunito-latin-600-normal.woff2', 'fonts/nunito-600.woff2'],
  ['node_modules/@fontsource/nunito/files/nunito-latin-700-normal.woff2', 'fonts/nunito-700.woff2'],
  ['node_modules/@fontsource/nunito/files/nunito-latin-800-normal.woff2', 'fonts/nunito-800.woff2'],
  ['node_modules/@fontsource/nunito/files/nunito-latin-900-normal.woff2', 'fonts/nunito-900.woff2'],
  ['node_modules/@fontsource/nunito/LICENSE', 'fonts/LICENSE-Nunito.txt']
];
for (const [from, to] of files) { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); console.log('copied', to); }
