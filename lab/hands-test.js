// Suitability test for the generic-hand models: loading, re-rigging,
// independent posing, orientation and the visual treatments.
import * as THREE from 'three';
import { loadHandSource, createHand, placeHand, applyPose, FINGERS } from '../src/scenes/handshake/handRig.js';
import { halftoneMaterial, uvGridMaterial, createQuadWire, createOccluder } from '../src/scenes/handshake/looks.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 10);
camera.position.set(0, 0.0, 1.25);
camera.lookAt(0, 0, 0);
scene.add(new THREE.AmbientLight(0xffffff, 0.35));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-1, 1.2, 1.4);
scene.add(sun);

const log = document.getElementById('log');
const ui = Object.fromEntries(['curl', 'thumb', 'look', 'axes'].map((id) => [id, document.getElementById(id)]));

const [rightSrc, leftSrc] = await Promise.all([
  loadHandSource('/assets/models/hands/right.glb'),
  loadHandSource('/assets/models/hands/left.glb'),
]);

// Three hands: two independent clones of the right hand plus the left hand.
const hands = [createHand(rightSrc), createHand(rightSrc), createHand(leftSrc)];
const names = ['right A', 'right B', 'left'];
const palmToCamera = new THREE.Vector3(0, 0, 1);
const up = new THREE.Vector3(0, 1, 0);
hands.forEach((h, i) => {
  scene.add(h.holder);
  // Fingers up, palm toward the camera: thumb should land on the right for a
  // right hand and on the left for a left hand.
  placeHand(h, up, palmToCamera, new THREE.Vector3(-0.22 + i * 0.22, -0.09, 0));
  const axes = new THREE.AxesHelper(0.04);
  h.bones.wrist.add(axes);
  h.axes = axes;
  h.solid = h.mesh.material;
  h.halftone = halftoneMaterial({ cell: 5 * renderer.getPixelRatio() });
  h.uv = uvGridMaterial();
  h.occluder = createOccluder(h.mesh);
  h.quad = createQuadWire(h.mesh);
  scene.add(h.quad.lines);
});

function measure(h) {
  const wp = (n) => h.bones[n].getWorldPosition(new THREE.Vector3());
  return {
    length: wp('wrist').distanceTo(wp('middle-finger-tip')).toFixed(4),
    width: wp('index-finger-phalanx-proximal').distanceTo(wp('pinky-finger-phalanx-proximal')).toFixed(4),
    thumbSide: Math.sign(wp('thumb-tip').x - wp('wrist').x) > 0 ? 'right' : 'left',
  };
}

function pose(h, k, curl, thumb) {
  // Give each hand a different pose to prove they are independent.
  const p = { thumb: { base: [0, 0, -0.5 * thumb], curl: [0.6 * thumb, 0.7 * thumb] } };
  FINGERS.slice(1).forEach((f, j) => {
    const c = curl * (k === 1 ? 1 - j * 0.2 : 1);
    p[f] = { curl: [1.2 * c, 1.4 * c, 0.9 * c], spread: (j - 1.5) * 0.06 * (1 - curl) };
  });
  applyPose(h, p);
}

let firstReport = true;
function frame() {
  const curl = +ui.curl.value, thumb = +ui.thumb.value, look = ui.look.value;
  hands.forEach((h, k) => {
    pose(h, k, k === 2 ? curl * 0.5 : curl, thumb);
    h.axes.visible = ui.axes.checked;
    h.mesh.visible = look !== 'quad';
    h.mesh.material = look === 'halftone' ? h.halftone : look === 'uv' ? h.uv : h.solid;
    h.mesh.material.wireframe = look === 'tri';
    h.occluder.visible = look === 'quad';
    h.quad.lines.visible = look === 'quad';
    if (look === 'quad') h.quad.update();
  });
  renderer.render(scene, camera);
  if (firstReport) {
    firstReport = false;
    const report = hands.map((h, i) => ({ hand: names[i], ...measure(h), quad: h.quad.stats }));
    window.__handReport = report;
    log.textContent = JSON.stringify(report, null, 1);
  }
  requestAnimationFrame(frame);
}
frame();

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
