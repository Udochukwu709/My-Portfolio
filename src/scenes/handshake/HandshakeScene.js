// Visual & Motion Design — handshake (articulated, wireframe).
//
// Two copies of the right-hand model (a handshake is right hand to right hand):
//   A enters from the left, B from the right; palms meet at the centre.
// The grip is not hand-tuned: at load, the palms are brought together until
// they just touch, then every finger and thumb joint bends until it meets the
// other hand (see grip.js). The scroll timeline interpolates the real joint
// angles toward that solved grip.
//
// setProgress(p), driven by scroll (0 → 1):
//   approach (forearms move in) → palms meet and align → fingers wrap →
//   thumbs close → grip settles.
// When the grip completes, two gentle pumps play once (time-based), driven
// from the elbows so the forearms pivot and the wrists flex; then the hands
// rest in a barely-moving idle. Scrolling back reverses everything.

import * as THREE from 'three';
import { loadHandSource, createHand, placeHand, applyPose } from './handRig.js';
import { createQuadWire, surfaceMaterial } from './looks.js';
import { createArm } from './arm.js';
import { vertexRegions, worldPoints, minDistance, solveGrip, fitThumb, clonePose, digitClearance } from './grip.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const seg = (p, a, b) => clamp01((p - a) / (b - a));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const FINGERS4 = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];

// ---- Choreography (metres / radians, model scale) ---------------------------
export const CONFIG = {
  crossAngle: 0.36,        // each hand dips below horizontal; the hands cross
  reach: 0.085,            // wrist → palm centre along the finger direction (webs meet, thumbs clear)
  webOffset: 0.011,        // B sits slightly higher so the thumb webs lock
  contactGap: 0.0012,      // palms stop this far apart (skin contact)
  approach: { distance: 0.13, separation: 0.055, dip: 0.32, elbowFollow: 0.45 },
  arm: { length: 0.28, drop: 0.07, out: 0.045 },
  pump: { count: 2, duration: 1.7, lift: 0.0085, tilt: 0.055 },
  idle: { lift: 0.0015, tilt: 0.004, speed: 0.22 },
  camera: { fov: 27, azimuth: 0.5, elevation: 0.34, distance: 0.56, target: [0.0, 0.006, 0.0] },
};

// Relaxed hand reaching out.
const REACH = {
  thumb: { base: [0.1, 0.0, -0.5], curl: [0.08, 0.1] },
  'index-finger': { curl: [0.14, 0.18, 0.1], spread: -0.05 },
  'middle-finger': { curl: [0.16, 0.2, 0.1], spread: -0.015 },
  'ring-finger': { curl: [0.18, 0.22, 0.12], spread: 0.025 },
  'pinky-finger': { curl: [0.22, 0.26, 0.14], spread: 0.07 },
};
// Palms meeting: fingers nearly straight and together, thumb open wide.
const CONTACT = {
  thumb: { base: [0.15, 0.0, -0.8], curl: [0.05, 0.08] },
  'index-finger': { curl: [0.04, 0.08, 0.05], spread: 0.0 },
  'middle-finger': { curl: [0.04, 0.08, 0.05], spread: 0.0 },
  'ring-finger': { curl: [0.05, 0.09, 0.06], spread: 0.01 },
  'pinky-finger': { curl: [0.06, 0.1, 0.07], spread: 0.03 },
};

function mixPose(a, b, tFingers, tThumb, stagger = 0) {
  const tt = easeInOut(tThumb);
  const out = {
    thumb: {
      base: a.thumb.base.map((v, i) => lerp(v, b.thumb.base[i], tt)),
      curl: a.thumb.curl.map((v, i) => lerp(v, b.thumb.curl[i], tt)),
    },
  };
  FINGERS4.forEach((f, k) => {
    // Index closes first, pinky last; each joint follows the one before it.
    const tk = clamp01((tFingers - k * stagger) / (1 - 3 * stagger));
    out[f] = {
      curl: a[f].curl.map((v, j) => lerp(v, b[f].curl[j], easeInOut(clamp01(tk * 1.25 - j * 0.12)))),
      spread: lerp(a[f].spread, b[f].spread, easeInOut(tk)),
    };
  });
  return out;
}

// ---- Scene ------------------------------------------------------------------
export async function createHandshake({
  canvas,
  modelUrl = '/assets/models/hands/right.glb',
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches,
  maxPixelRatio = 2,
} = {}) {
  const cfg = CONFIG;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  const pixelRatio = Math.min(devicePixelRatio, maxPixelRatio);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(cfg.camera.fov, 1, 0.01, 5);

  scene.add(new THREE.AmbientLight(0xffffff, 0.12));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-0.6, 1.0, 0.8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe6ff, 1.1);
  rim.position.set(0.7, 0.5, -1.0);
  scene.add(rim);

  const source = await loadHandSource(modelUrl);
  const A = createHand(source); // from the left
  const B = createHand(source); // from the right
  const hands = [[A, 'A'], [B, 'B']];
  scene.add(A.holder, B.holder);
  const regions = vertexRegions(A.mesh);

  // Look: subtle surface + fine quad wireframe + faint triangle diagonals.
  const wires = [];
  for (const [h, side] of hands) {
    h.mesh.material = surfaceMaterial();
    const wire = createQuadWire(h.mesh, {
      color: side === 'A' ? 0xd2d5da : 0xf2f2f2,
      opacity: 0.62,
      diagonalOpacity: 0.13,
    });
    wire.lines.material.depthWrite = false;
    wire.lines.renderOrder = 2;
    scene.add(wire.lines);
    wires.push(wire);
    h.arm = createArm({ color: side === 'A' ? 0xd2d5da : 0xf2f2f2, opacity: 0.5 });
    scene.add(h.arm.group);
  }

  // ---- Placement ----
  let palmGap = 0.016;
  const _F = new THREE.Vector3(), _N = new THREE.Vector3();
  const zAxis = V(0, 0, 1);

  /** Wrist placement for a hand. approach: 1 → 0; tilt/lift: pump & idle. */
  function frameFor(side, approach, tilt = 0, lift = 0) {
    const sgn = side === 'A' ? 1 : -1;
    const d = cfg.crossAngle;
    const F0 = V(sgn * Math.cos(d), -Math.sin(d), 0);
    // Pump/idle rotate the joined hands as one unit about the clasp.
    _F.copy(F0).applyAxisAngle(zAxis, -tilt);
    _N.set(0, 0, -sgn).lerp(V(0, -1, 0), cfg.approach.dip * approach).normalize();
    const anchor = V(0, side === 'B' ? cfg.webOffset : 0, sgn * palmGap)
      .addScaledVector(F0, -cfg.reach)
      .applyAxisAngle(zAxis, -tilt)
      .add(V(0, lift, 0))
      .addScaledVector(F0, -cfg.approach.distance * approach)
      .add(V(0, 0, sgn * cfg.approach.separation * approach * approach));
    return { finger: _F.clone(), palm: _N.clone(), anchor };
  }
  function place(hand, side, approach, tilt, lift) {
    const f = frameFor(side, approach, tilt, lift);
    placeHand(hand, f.finger, f.palm, f.anchor);
  }

  // ---- Solve the grip (once) ----
  // 1. Palms: bring the open hands together until they just touch
  //    (palms and straight fingers; thumbs are placed separately).
  const palmCloud = (h) => worldPoints(h.mesh, regions, (r) => r === 'palm');
  const bodyCloud = (h) => worldPoints(h.mesh, regions, (r) => r !== 'thumb');
  const setGap = (g) => {
    palmGap = g;
    for (const [h, side] of hands) { place(h, side, 0); applyPose(h, CONTACT); h.holder.updateMatrixWorld(true); }
    return minDistance(bodyCloud(A), bodyCloud(B));
  };
  let lo = 0.0, hi = 0.06;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (setGap(mid) < cfg.contactGap) lo = mid; else hi = mid;
  }
  setGap(hi);

  // 2. Thumbs open out of the way as the webs slide together (nearest
  //    thumb pose that clears the other hand), so nothing passes through
  //    while the palms meet.
  const whole = (h) => worldPoints(h.mesh, regions, () => true);
  const notThumb = (h) => worldPoints(h.mesh, regions, (r) => r !== 'thumb');
  const OPEN = { A: clonePose(CONTACT), B: clonePose(CONTACT) };
  const fitOpen = (h, side, other) => fitThumb(h, OPEN[side], notThumb(other), { margin: 0.003 });
  applyPose(A, OPEN.A); applyPose(B, OPEN.B);
  const openA = fitOpen(A, 'A', B);
  const openB = fitOpen(B, 'B', A);
  // Thumbs also clear each other.
  fitThumb(A, OPEN.A, whole(B), { margin: 0.002 });

  // 3. Fingers wrap until they meet the other hand (palm + open thumb).
  const handCloud = (h) => worldPoints(h.mesh, regions, (r) => r === 'palm' || r === 'thumb');
  applyPose(A, OPEN.A); applyPose(B, OPEN.B);
  A.holder.updateMatrixWorld(true); B.holder.updateMatrixWorld(true);
  const cloudB = handCloud(B), cloudA = handCloud(A);
  const solvedA = solveGrip(A, OPEN.A, cloudB, { thumbCloud: new Float32Array(0) });
  const solvedB = solveGrip(B, OPEN.B, cloudA, { thumbCloud: new Float32Array(0) });
  const GRIP = { A: solvedA.pose, B: solvedB.pose };

  // 4. Thumbs close over the back of the other hand, above its index
  //    knuckle, without entering it (alternating so they settle together).
  const dorsal = (h) => V(0, 1, 0).applyQuaternion(h.bones.wrist.getWorldQuaternion(new THREE.Quaternion()));
  const thumbTarget = (other) => {
    const knuckle = other.bones['index-finger-phalanx-proximal'].getWorldPosition(new THREE.Vector3());
    const wrist = other.bones.wrist.getWorldPosition(new THREE.Vector3());
    return knuckle.lerp(wrist, 0.18).addScaledVector(dorsal(other), 0.016);
  };
  applyPose(A, GRIP.A); applyPose(B, GRIP.B);
  A.holder.updateMatrixWorld(true); B.holder.updateMatrixWorld(true);
  const tgtA = thumbTarget(B), tgtB = thumbTarget(A);
  let thumbA, thumbB;
  for (let round = 0; round < 2; round++) {
    applyPose(B, GRIP.B); B.holder.updateMatrixWorld(true);
    thumbA = fitThumb(A, GRIP.A, whole(B), { target: tgtA });
    applyPose(A, GRIP.A); A.holder.updateMatrixWorld(true);
    thumbB = fitThumb(B, GRIP.B, whole(A), { target: tgtB });
  }
  const report = {
    palmGap: +palmGap.toFixed(4),
    A: { ...solvedA.report, open: openA, thumbFit: thumbA },
    B: { ...solvedB.report, open: openB, thumbFit: thumbB },
  };

  // Elbows (final positions) for the forearms.
  const elbowFinal = {};
  for (const [h, side] of hands) {
    const sgn = side === 'A' ? 1 : -1;
    const f = frameFor(side, 0);
    elbowFinal[side] = f.anchor.clone()
      .addScaledVector(f.finger, -cfg.arm.length)
      .add(V(0, -cfg.arm.drop, sgn * cfg.arm.out));
    h.wristFinal = f.anchor.clone();
  }

  // ---- Camera: three-quarter view, framed to the aspect ratio ----
  function frameCamera(aspect) {
    const c = cfg.camera;
    const dist = c.distance * Math.max(1, Math.pow(1.35 / aspect, 0.9));
    const t = V(...c.target);
    camera.position.set(
      t.x + dist * Math.sin(c.azimuth) * Math.cos(c.elevation),
      t.y + dist * Math.sin(c.elevation),
      t.z + dist * Math.cos(c.azimuth) * Math.cos(c.elevation)
    );
    camera.lookAt(t);
  }

  // ---- State ----
  let target = 0, shown = 0;
  let pumpStart = -1, pumpDone = false;
  let visible = true, raf = 0;
  const clock = new THREE.Clock();

  function update(time) {
    shown += (target - shown) * (reducedMotion ? 1 : 0.1);
    if (Math.abs(target - shown) < 1e-4) shown = target;
    const p = shown;

    // Timeline (scroll):
    const approach = 1 - easeInOut(seg(p, 0.0, 0.55));   // 1. 2. forearms move in
    const meet = seg(p, 0.3, 0.6);                          // 3. palms align, thumbs open
    const wrap = seg(p, 0.56, 0.86);                        // 4. fingers curl around
    const thumbs = seg(p, 0.72, 0.94);                      // 5. thumbs close
    const firm = Math.sin(Math.PI * seg(p, 0.86, 1.0));     // 6. grip tightens, then eases

    // 7. Pumps, once the grip is complete (time-based, gentle).
    if (!reducedMotion) {
      if (p > 0.985 && !pumpDone && pumpStart < 0) pumpStart = time;
      if (p < 0.85) { pumpDone = false; pumpStart = -1; }
    }
    let tilt = 0, lift = 0, pumpSqueeze = 0, settled = 1;
    if (pumpStart >= 0) {
      const { count, duration, lift: L, tilt: T } = cfg.pump;
      const s = (time - pumpStart) / duration;
      if (s >= 1) { pumpStart = -1; pumpDone = true; }
      else {
        const env = Math.sin(Math.PI * s) ** 0.8;        // ease in and out
        const wave = Math.sin(s * count * Math.PI * 2);
        tilt = wave * T * env;
        lift = wave * L * env;
        pumpSqueeze = 0.03 * env;
        settled = s;
      }
    }
    // 8. Barely-moving idle once settled.
    const idle = reducedMotion ? 0 : easeOut(seg(p, 0.95, 1)) * settled;
    const w = time * cfg.idle.speed * Math.PI * 2;
    tilt += Math.sin(w) * cfg.idle.tilt * idle;
    lift += Math.sin(w + 0.8) * cfg.idle.lift * idle;

    for (const [h, side] of hands) {
      place(h, side, approach, tilt, lift);
      const base = mixPose(REACH, OPEN[side], easeInOut(meet), easeInOut(meet), 0);
      const pose = mixPose(base, GRIP[side], wrap, thumbs, 0.1);
      const squeeze = 0.02 * firm * wrap + pumpSqueeze;
      for (const f of FINGERS4) pose[f].curl = pose[f].curl.map((v) => v + squeeze);
      applyPose(h, pose);
      h.holder.updateMatrixWorld(true);

      // Forearm: elbow follows the approach; stays put during the pump so
      // the wrist does the flexing.
      const baseWrist = frameFor(side, approach).anchor;
      const elbow = elbowFinal[side].clone().addScaledVector(baseWrist.sub(h.wristFinal), cfg.approach.elbowFollow);
      h.arm.aim(h.bones.wrist, elbow);
    }
    for (const w of wires) w.update();
  }

  function render() {
    raf = 0;
    if (!visible) return;
    update(clock.getElapsedTime());
    renderer.render(scene, camera);
    const busy = Math.abs(target - shown) > 1e-4 || pumpStart >= 0;
    if (!reducedMotion || busy) raf = requestAnimationFrame(render);
  }
  const kick = () => { if (!raf && visible) raf = requestAnimationFrame(render); };

  function resize(width, height) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    frameCamera(camera.aspect);
    camera.updateProjectionMatrix();
    kick();
  }

  return {
    setProgress(p) { target = clamp01(p); kick(); },
    setVisible(v) { visible = v; if (v) kick(); },
    resize,
    renderOnce() { update(clock.getElapsedTime()); renderer.render(scene, camera); },
    get progress() { return shown; },
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
    _debug: {
      A, B, camera, cfg, scene, report, frameCamera,
      /** Pose the scene at progress p (no smoothing) and measure digit clearance. */
      probe(p) {
        target = shown = clamp01(p);
        update(0);
        const body = (h) => worldPoints(h.mesh, regions, (r) => r === 'palm' || r === 'thumb');
        return { A: digitClearance(A, body(B)), B: digitClearance(B, body(A)) };
      },
    },
  };
}
