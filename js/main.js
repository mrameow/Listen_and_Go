/* =========================================================================
   LISTEN AND GO!  -  start-up
   Builds the 3D world, Captain Go and the picture cards, then runs the game loop.
   (Teachers: edit js/content.js, not this file.)
   ========================================================================= */
import { World } from './three/world.js';
import { Captain } from './three/captain.js';
import { makeThumbs } from './three/thumbs.js';
import { VEHICLE_KEYS } from './three/vehicles.js';
import { FX } from './fx.js';
import { PWA } from './pwa.js';
import { Voice } from './audio/voice.js';
import { $, fitStage } from './ui/dom.js';
import { initScreens, show, pick, updateAnchors } from './ui/screens.js';

PWA.register();
Voice.load();

let world;
try {
  world = new World($('scene'));
} catch (e) {
  $('loader').innerHTML = '<p style="max-width:520px;text-align:center">Sorry, this device cannot show 3D graphics (WebGL). Please try Chrome, Edge or Safari.</p>';
  throw e;
}
const captain = new Captain(world);
makeThumbs(VEHICLE_KEYS);

function resize() { fitStage(); world.resize(); FX.resize(); }
addEventListener('resize', resize);
resize();

// Taps on the 3D world (used in Level 1 to tap parked vehicles).
$('scene').addEventListener('pointerdown', e => pick(e.clientX, e.clientY));
document.addEventListener('visibilitychange', () => { if (document.hidden) Voice.stop(); });
document.addEventListener('contextmenu', e => e.preventDefault());

initScreens({ world, captain });
show('title');

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  world.update(dt);
  captain.update(dt);
  world.render();
  updateAnchors();
  FX.update(dt); FX.draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
document.fonts?.ready.then(() => setTimeout(() => $('loader').classList.add('out'), 250));
