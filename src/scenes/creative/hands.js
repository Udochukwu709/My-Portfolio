// Creative Technology hands: solid matte-grey, smoothed, rigged.
//
// Uses the same WebXR generic-hand models and rig helpers as the handshake
// (src/scenes/handshake/handRig.js — imported, not modified). The meshes are
// subdivided (smoothHand.js) and given a matte grey skin; each hand gets a
// forearm, and the left wrist wears the smartwatch from the artwork.
//
// Left hand  — typing: hovers over the keys; each finger press is a real
//              articulation, solved so the fingertip meets the key top.
// Right hand — stylus: a tripod grip. The stylus is placed from the finger
//              joints themselves (between the thumb and index pads, resting
//              in the web of the thumb), then the hand is positioned so the
//              stylus tip lands exactly on the target point.

import * as THREE from 'three';
import { loadHandSource, createHand, placeHand, applyPose } from '../handshake/handRig.js';
import { smoothSkinnedMesh } from './smoothHand.js';

export const SCALE = 10; // model metres → scene decimetres
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;
const FINGERS4 = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];

export function skinMaterial({ color = 0x858585 } = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.6, metalness: 0,
    sheen: 0.5, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xb4b4b4),
    clearcoat: 0.04, clearcoatRoughness: 0.7,
  });
  // A soft wrap term so the shadow side doesn't fall to black (skin scatters).
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
       float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
       gl_FragColor.rgb += vec3(0.07) * fres;`
    );
  };
  mat.customProgramCacheKey = () => 'ct-skin-v1';
  return mat;
}

/**
 * Forearm continuing from the end of the hand mesh (wrist-bone space,
 * metres; +Z runs from the wrist toward the elbow). The mesh is capped at
 * the wrist, so the forearm is fitted to the vertices nearest that end and
 * starts just inside it.
 */
function forearmGeometry(points, length = 0.27) {
  const zMax = Math.max(...points.map((p) => p.z));
  const band = points.filter((p) => p.z > zMax - 0.014 && p.z < zMax - 0.004);
  const cx = band.reduce((s, p) => s + p.x, 0) / band.length;
  const cy = band.reduce((s, p) => s + p.y, 0) / band.length;
  const z0 = zMax - 0.011;
  const rx = Math.max(...band.map((p) => Math.abs(p.x - cx))) * 0.97;
  const ry = Math.max(...band.map((p) => Math.abs(p.y - cy))) * 0.97;
  const rings = 28, sides = 36;
  // The wrist's own outline, angle by angle (lightly smoothed), so the tube
  // leaves the hand without a visible step; it eases into an ellipse higher up.
  const prof = new Array(sides + 1).fill(0);
  for (const p of band) {
    const a = Math.atan2((p.y - cy) / ry, (p.x - cx) / rx);
    const i = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * sides) % sides;
    prof[i] = Math.max(prof[i], Math.hypot((p.x - cx) / rx, (p.y - cy) / ry));
  }
  for (let i = 0; i < sides; i++) if (!prof[i]) prof[i] = 1;
  const smooth = prof.slice(0, sides).map((_, i) => (prof[(i + sides - 1) % sides] + 2 * prof[i] + prof[(i + 1) % sides]) / 4);
  smooth.push(smooth[0]);
  const pos = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const z = z0 + t * length;
    // narrowest just above the wrist, then the muscle swell toward the elbow
    const swell = 1 + 0.16 * THREE.MathUtils.smoothstep(t, 0.2, 0.85) - 0.06 * Math.exp(-Math.pow((t - 0.1) / 0.08, 2));
    const flat = 1 + 0.12 * THREE.MathUtils.smoothstep(t, 0.2, 1); // rounder toward the elbow
    const toEllipse = THREE.MathUtils.smoothstep(t, 0.02, 0.3);
    // the first ring sits inside the wrist cap, slightly smaller, then opens out
    const tuck = 0.93 + 0.07 * THREE.MathUtils.smoothstep(t, 0, 0.06);
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const k = THREE.MathUtils.lerp(smooth[s] * 0.97, 1, toEllipse) * tuck;
      pos.push(cx + Math.cos(a) * rx * swell * k, cy + Math.sin(a) * ry * swell * flat * k, z);
    }
  }
  const cols = sides + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * cols + s, b = a + cols;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geometry: g, center: V(cx, cy, z0), rx, ry };
}

function watch(fit) {
  const g = new THREE.Group();
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x1a1a1c, roughness: 0.45, metalness: 0.3, clearcoat: 0.3 });
  const band = new THREE.MeshPhysicalMaterial({ color: 0x141415, roughness: 0.8 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 });
  const z = fit.center.z + 0.034;
  // band: an elliptical ring hugging the forearm
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 10, 48), band);
  ring.scale.set(fit.rx * 1.08, fit.ry * 1.12, 0.14);
  ring.position.set(fit.center.x, fit.center.y, z);
  // case on the back of the wrist (+Y is the back of the hand)
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.011, 0.04, 2, 2, 2), dark);
  box.position.set(fit.center.x, fit.center.y + fit.ry * 1.1 + 0.004, z);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.035), glass);
  face.rotation.x = -Math.PI / 2;
  face.position.set(box.position.x, box.position.y + 0.0056, z);
  for (const o of [ring, box, face]) { o.castShadow = true; g.add(o); }
  return g;
}

async function loadSide(side, skin) {
  const source = await loadHandSource(`/assets/models/hands/${side}.glb`);
  let mesh = null;
  source.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  const stats = smoothSkinnedMesh(mesh, 1);
  const hand = createHand(source);
  hand.side = side;
  hand.mesh.material = skin;
  hand.mesh.castShadow = true;
  hand.mesh.receiveShadow = true;

  // Forearm in wrist-bone space, attached to the holder (so wrist flexion
  // bends the hand against it).
  hand.holder.updateMatrixWorld(true);
  const wristInv = hand.bones.wrist.matrixWorld.clone().invert();
  hand.mesh.skeleton.update();
  const posAttr = hand.mesh.geometry.attributes.position;
  const pts = [];
  for (let i = 0; i < posAttr.count; i++) {
    pts.push(hand.mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(hand.mesh.matrixWorld).applyMatrix4(wristInv));
  }
  const fit = forearmGeometry(pts);
  const forearm = new THREE.Mesh(fit.geometry, skin);
  forearm.castShadow = forearm.receiveShadow = true;
  const mount = new THREE.Group();
  mount.matrixAutoUpdate = false;
  mount.matrix.copy(hand.bones.wrist.matrixWorld); // holder is identity here
  mount.add(forearm);
  if (side === 'left') mount.add(watch(fit));
  hand.holder.add(mount);
  hand.holder.scale.setScalar(SCALE);
  hand.stats = stats;
  return hand;
}

export async function loadHands() {
  const skin = skinMaterial();
  const [left, right] = await Promise.all([loadSide('left', skin), loadSide('right', skin)]);
  return { left, right, skin };
}

// ---- Poses --------------------------------------------------------------------
const clone = (p) => JSON.parse(JSON.stringify(p));
export function mixPose(a, b, t) {
  const out = { wrist: (a.wrist || [0, 0, 0]).map((v, i) => lerp(v, (b.wrist || [0, 0, 0])[i], t)) };
  out.thumb = {
    base: a.thumb.base.map((v, i) => lerp(v, b.thumb.base[i], t)),
    curl: a.thumb.curl.map((v, i) => lerp(v, b.thumb.curl[i], t)),
  };
  for (const f of FINGERS4) {
    out[f] = { curl: a[f].curl.map((v, i) => lerp(v, b[f].curl[i], t)), spread: lerp(a[f].spread, b[f].spread, t) };
  }
  return out;
}

export const POSES = {
  relaxed: {
    wrist: [0, 0, 0],
    thumb: { base: [0.15, 0, -0.35], curl: [0.15, 0.15] },
    'index-finger': { curl: [0.2, 0.25, 0.12], spread: -0.04 },
    'middle-finger': { curl: [0.24, 0.3, 0.14], spread: 0 },
    'ring-finger': { curl: [0.28, 0.34, 0.16], spread: 0.04 },
    'pinky-finger': { curl: [0.32, 0.38, 0.18], spread: 0.08 },
  },
  // Typing: arched fingers over the home row, thumb toward the space bar.
  typing: {
    wrist: [0.12, 0, 0],
    thumb: { base: [0.2, 0.05, -0.15], curl: [0.25, 0.25] },
    'index-finger': { curl: [0.55, 0.65, 0.3], spread: -0.05 },
    'middle-finger': { curl: [0.55, 0.7, 0.32], spread: 0 },
    'ring-finger': { curl: [0.58, 0.72, 0.34], spread: 0.05 },
    'pinky-finger': { curl: [0.62, 0.72, 0.34], spread: 0.11 },
  },
  // Tripod stylus grip: thumb and index pads pinch the barrel, which rests
  // on the side of the middle finger; ring and pinky tuck in.
  // Thumb and index come from a search over the rig: the pads' joints about
  // 2.2 cm apart (a 9 mm barrel plus the flesh of both pads), thumb clear of
  // the index; then the barrel line was fitted against the skin (see
  // STYLUS_FIT) — pads pressed ≈ 2.5 mm, barrel resting on the web.
  grip: {
    wrist: [0.05, 0, 0],
    thumb: { base: [-0.2, 0.3, 0.6], curl: [0.6, 0.1] },
    'index-finger': { curl: [0.8, 1.1, 0.5], spread: 0.02 },
    'middle-finger': { curl: [0.95, 0.85, 0.35], spread: 0.06 },
    'ring-finger': { curl: [1.2, 1.05, 0.5], spread: 0.1 },
    'pinky-finger': { curl: [1.3, 1.1, 0.55], spread: 0.16 },
  },
};

// ---- Placement helpers --------------------------------------------------------
const _q = new THREE.Quaternion();
/** Place a hand: fingers point along F, palm faces N, wrist at anchor (scene units). */
export function placeWrist(hand, F, N, anchor) {
  placeHand(hand, F.clone().normalize(), N.clone().normalize(), anchor);
}

/** World position of a bone (scene units). */
export const bonePos = (hand, name, out = new THREE.Vector3()) => hand.bones[name].getWorldPosition(out);

// ---- Typing (left hand) ---------------------------------------------------------
/**
 * Solve, for each finger, how much extra flexion brings its tip down to a
 * height (scene units). Returns the per-finger flexion value.
 */
export function solveFingerToHeight(hand, basePose, finger, targetY) {
  const pose = clone(basePose);
  const tip = hand.bones[`${finger}-tip`];
  const base = pose[finger].curl.slice();
  const tipY = (k) => {
    pose[finger].curl = [base[0] + k, base[1] + k * 0.6, base[2] + k * 0.3];
    applyPose(hand, pose);
    hand.holder.updateMatrixWorld(true);
    return tip.getWorldPosition(new THREE.Vector3()).y;
  };
  // Tip height is not monotonic in flexion (a fully curled finger lifts its
  // tip again), so only search the descending side, up to the lowest point.
  let lo = -0.6, hi = lo, minY = Infinity;
  for (let k = -0.6; k <= 0.9001; k += 0.05) { const y = tipY(k); if (y < minY) { minY = y; hi = k; } }
  if (tipY(lo) < targetY) return lo;
  if (tipY(hi) > targetY) return hi;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (tipY(mid) > targetY) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export function withFlex(pose, finger, k) {
  const p = clone(pose);
  const c = p[finger].curl;
  p[finger].curl = [c[0] + k, c[1] + k * 0.6, c[2] + k * 0.3];
  return p;
}

// ---- Stylus (right hand) -----------------------------------------------------------
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
/**
 * Stylus line from the current finger joints (scene units):
 *   grip — between the index pad and the thumb pad,
 *   rest — in the web between thumb and index, just above the knuckle,
 *   tip  — beyond the grip along rest → grip.
 */
// Barrel fit against the skin, in wrist-bone axes (scene units).
export const STYLUS_FIT = { grip: [0.002, -0.026, -0.049], rest: [-0.079, -0.085, -0.139] };

export function stylusFromHand(hand, { tipReach = 0.3, restLift = 0.14, fit = STYLUS_FIT } = {}) {
  const b = hand.bones;
  const wq = b.wrist.getWorldQuaternion(_q);
  const back = V(0, 1, 0).applyQuaternion(wq);           // back of the hand
  // index pad (just past the last knuckle) and thumb pad pinch the barrel
  const iPad = bonePos(hand, 'index-finger-phalanx-distal', _a).lerp(bonePos(hand, 'index-finger-tip', _c), 0.35).clone();
  const tPad = bonePos(hand, 'thumb-phalanx-distal', _b).lerp(bonePos(hand, 'thumb-tip', _d), 0.6).clone();
  const grip = iPad.clone().lerp(tPad, 0.5);
  if (fit) grip.add(V(...fit.grip).applyQuaternion(wq));
  const rest = bonePos(hand, 'index-finger-phalanx-proximal', new THREE.Vector3())
    .lerp(bonePos(hand, 'thumb-phalanx-proximal', new THREE.Vector3()), 0.45)
    .addScaledVector(back, restLift);
  if (fit) rest.add(V(...fit.rest).applyQuaternion(wq));
  const axis = grip.clone().sub(rest).normalize();       // toward the tip
  const tip = grip.clone().addScaledVector(axis, tipReach);
  return { tip, axis, grip, rest, iPad, tPad };
}

/** Orient a stylus mesh (built tip at y = 0 along +y) from tip & axis. */
export function aimStylus(stylus, tip, axis) {
  const up = axis.clone().negate(); // mesh +y runs from the tip toward the end
  stylus.group.quaternion.setFromUnitVectors(V(0, 1, 0), up);
  stylus.group.position.copy(tip);
}

/**
 * Lowest point of a hand (sampled skinned vertices, scene units) above the
 * surface beneath it: the tablet glass where it is over the tablet, the
 * desk elsewhere. Negative = it would sink in.
 */
const _v = new THREE.Vector3(), _inv = new THREE.Matrix4();
export function surfaceClearance(hand, tablet, step = 4) {
  const m = hand.mesh;
  m.skeleton.update();
  tablet.group.updateMatrixWorld();
  _inv.copy(tablet.group.matrixWorld).invert();
  const { W, H, T } = tablet.dims;
  let min = Infinity;
  const n = m.geometry.attributes.position.count;
  for (let i = 0; i < n; i += step) {
    m.getVertexPosition(i, _v).applyMatrix4(m.matrixWorld);
    const worldY = _v.y;
    _v.applyMatrix4(_inv);
    const over = Math.abs(_v.x) < W / 2 && Math.abs(_v.z) < H / 2;
    const c = over ? _v.y - (T + 0.0012) : worldY;
    if (c < min) min = c;
  }
  return min;
}

export { applyPose };
