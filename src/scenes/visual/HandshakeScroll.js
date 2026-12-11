// Visual & Motion Design — scroll-driven handshake.
//
// Reuses the approved handshake experiment (src/scenes/handshake): the same
// right-hand model, rig, contact-solved grip, quad wireframe and forearms.
// Those files are imported, never modified. The choreography below is ported
// from HandshakeScene.js with these changes for the portfolio section:
//   • everything is driven by one progress value (scroll), including the two
//     pumps, so the whole sequence reverses when scrolling back up;
//   • no idle motion and no render loop: a frame is drawn only when the
//     progress changes (or on resize);
//   • the hands emerge from darkness, joined by fine lines that come down
//     from the section above and dock on the wireframe;
//   • the camera can be framed on a stage smaller than the canvas (bleed).

import * as THREE from 'three';
import { loadHandSource, createHand, placeHand, applyPose } from '../handshake/handRig.js';
import { createQuadWire, surfaceMaterial } from '../handshake/looks.js';
import { createArm } from '../handshake/arm.js';
import { vertexRegions, worldPoints, minDistance, solveGrip, fitThumb, clonePose, digitClearance } from '../handshake/grip.js';
import { CONFIG as HANDSHAKE_CONFIG } from '../handshake/HandshakeScene.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const seg = (p, a, b) => clamp01((p - a) / (b - a));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const FINGERS4 = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];

// ---- Configuration -----------------------------------------------------------
export const VISUAL_CONFIG = {
  ...HANDSHAKE_CONFIG,
  // Closer than the experiment: the hands fill the left of the section.
  camera: { ...HANDSHAKE_CONFIG.camera, distance: 0.37 },
  // Scroll timeline (0 → 1). Each phase overlaps the next slightly.
  phases: {
    lines: [0.0, 0.26],     // lines travel down and dock on the wireframe
    emerge: [0.06, 0.3],    // wireframe and surface come out of the dark
    grip: [0.16, 0.86],     // approach → palms → fingers → thumbs (original timeline)
    pumps: [0.86, 0.97],    // two gentle pumps
    // 0.97 → 1: settled, still
  },
  pump: { count: 2, lift: 0.0085, tilt: 0.055 },
  // The camera eases in as the hands emerge (slightly wider and turned).
  cameraIntro: { distance: 1.14, azimuth: 0.14 },
  // Cursor: the view turns a little toward it; over the clasp the joined
  // hands lean toward it, the grip tightens and the wireframe brightens.
  // Everything eases back to rest when the cursor leaves.
  pointer: { rotY: 0.3, rotX: 0.14, radius: 0.45, lean: 0.06, lift: 0.012, squeeze: 0.03, glow: 0.6, follow: 0.085 },
  lines: { count: 36, countMobile: 22, lime: 0xc6ff1a, white: 0xf3f1ea, opacity: 0.55 },
  wire: { colorA: 0xd2d5da, colorB: 0xf2f2f2, opacity: 0.62, diagonals: 0.13, arm: 0.5 },
};

// Relaxed hand reaching out (from HandshakeScene.js).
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

const hash1 = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---- Scene --------------------------------------------------------------------
export async function createHandshakeScroll({
  canvas,
  modelUrl = '/assets/models/hands/right.glb',
  reducedMotion = false,
  mobile = false,
} = {}) {
  const cfg = VISUAL_CONFIG;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));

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
  const surfaces = [];
  const rimShaders = [];
  for (const [h, side] of hands) {
    const mat = surfaceMaterial();
    const compile = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, r) => { compile(shader, r); rimShaders.push(shader); };
    mat.transparent = true; // fades in from the dark; still writes depth
    h.mesh.material = mat;
    surfaces.push(mat);
    const color = side === 'A' ? cfg.wire.colorA : cfg.wire.colorB;
    const wire = createQuadWire(h.mesh, { color, opacity: cfg.wire.opacity, diagonalOpacity: cfg.wire.diagonals });
    wire.lines.material.depthWrite = false;
    wire.lines.renderOrder = 2;
    scene.add(wire.lines);
    wires.push(wire);
    h.arm = createArm({ color, opacity: cfg.wire.arm });
    scene.add(h.arm.group);
  }
  const armLineMats = hands.map(([h]) => h.arm.group.children[1].material);

  // ---- Placement ----
  let palmGap = 0.016;
  const _F = new THREE.Vector3(), _N = new THREE.Vector3();
  const zAxis = V(0, 0, 1);

  function frameFor(side, approach, tilt = 0, lift = 0) {
    const sgn = side === 'A' ? 1 : -1;
    const d = cfg.crossAngle;
    const F0 = V(sgn * Math.cos(d), -Math.sin(d), 0);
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

  // ---- Solve the grip once (same procedure as the approved experiment) ----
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

  const whole = (h) => worldPoints(h.mesh, regions, () => true);
  const notThumb = (h) => worldPoints(h.mesh, regions, (r) => r !== 'thumb');
  const OPEN = { A: clonePose(CONTACT), B: clonePose(CONTACT) };
  applyPose(A, OPEN.A); applyPose(B, OPEN.B);
  fitThumb(A, OPEN.A, notThumb(B), { margin: 0.003 });
  fitThumb(B, OPEN.B, notThumb(A), { margin: 0.003 });
  fitThumb(A, OPEN.A, whole(B), { margin: 0.002 });

  const handCloud = (h) => worldPoints(h.mesh, regions, (r) => r === 'palm' || r === 'thumb');
  applyPose(A, OPEN.A); applyPose(B, OPEN.B);
  A.holder.updateMatrixWorld(true); B.holder.updateMatrixWorld(true);
  const cloudB = handCloud(B), cloudA = handCloud(A);
  const GRIP = {
    A: solveGrip(A, OPEN.A, cloudB, { thumbCloud: new Float32Array(0) }).pose,
    B: solveGrip(B, OPEN.B, cloudA, { thumbCloud: new Float32Array(0) }).pose,
  };

  const dorsal = (h) => V(0, 1, 0).applyQuaternion(h.bones.wrist.getWorldQuaternion(new THREE.Quaternion()));
  const thumbTarget = (other) => {
    const knuckle = other.bones['index-finger-phalanx-proximal'].getWorldPosition(new THREE.Vector3());
    const wrist = other.bones.wrist.getWorldPosition(new THREE.Vector3());
    return knuckle.lerp(wrist, 0.18).addScaledVector(dorsal(other), 0.016);
  };
  applyPose(A, GRIP.A); applyPose(B, GRIP.B);
  A.holder.updateMatrixWorld(true); B.holder.updateMatrixWorld(true);
  const tgtA = thumbTarget(B), tgtB = thumbTarget(A);
  for (let round = 0; round < 2; round++) {
    applyPose(B, GRIP.B); B.holder.updateMatrixWorld(true);
    fitThumb(A, GRIP.A, whole(B), { target: tgtA });
    applyPose(A, GRIP.A); A.holder.updateMatrixWorld(true);
    fitThumb(B, GRIP.B, whole(A), { target: tgtB });
  }

  const elbowFinal = {};
  for (const [h, side] of hands) {
    const sgn = side === 'A' ? 1 : -1;
    const f = frameFor(side, 0);
    elbowFinal[side] = f.anchor.clone()
      .addScaledVector(f.finger, -cfg.arm.length)
      .add(V(0, -cfg.arm.drop, sgn * cfg.arm.out));
    h.wristFinal = f.anchor.clone();
  }

  // ---- Transition lines: fall from above and dock on the wireframe ----
  const nLines = mobile ? cfg.lines.countMobile : cfg.lines.count;
  const linePos = new Float32Array(nLines * 6);
  const lineCol = new Float32Array(nLines * 8);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3).setUsage(THREE.DynamicDrawUsage));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 4).setUsage(THREE.DynamicDrawUsage));
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false });
  const lineMesh = new THREE.LineSegments(lineGeo, lineMat);
  lineMesh.frustumCulled = false;
  lineMesh.renderOrder = 3;
  scene.add(lineMesh);

  // Docking points: wireframe vertices spread over both hands and forearms'
  // ends (sampled once; read live each frame so they follow the hands).
  const docks = [];
  for (let i = 0; i < nLines; i++) {
    const w = wires[i % 2];
    const count = w.lines.geometry.attributes.position.count;
    docks.push({ wire: w, index: Math.floor(hash1(i + 1) * count), delay: 0, order: i });
  }
  let docksSorted = false;
  const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _h = new THREE.Vector3(), _t = new THREE.Vector3();
  const lime = new THREE.Color(cfg.lines.lime), white = new THREE.Color(cfg.lines.white), _c = new THREE.Color();
  const dockWorld = (d, out) => {
    const a = d.wire.lines.geometry.attributes.position;
    return out.fromBufferAttribute(a, d.index).applyMatrix4(d.wire.lines.matrixWorld);
  };

  function updateLines(p) {
    const [l0, l1] = cfg.phases.lines;
    const visible = p > l0 && p < l1 && !reducedMotion;
    lineMesh.visible = visible;
    if (!visible) return;
    // Lines start along the top edge of the canvas (which reaches up into
    // the section above), at the depth of the clasp.
    camera.updateMatrixWorld();
    const zNdc = _p.set(0, 0, 0).project(camera).z;
    if (!docksSorted) {
      // Assign start positions left → right in the order the docks appear,
      // so lines never cross.
      docks.forEach((d) => { d.sx = dockWorld(d, _p).project(camera).x; });
      [...docks].sort((a, b) => a.sx - b.sx).forEach((d, k) => { d.order = k; });
      docksSorted = true;
    }
    const span = l1 - l0;
    for (let i = 0; i < nLines; i++) {
      const d = docks[i];
      const u = d.order / Math.max(1, nLines - 1);
      // Start x: across the stage, slightly jittered.
      const sx = lerp(stageNdc.x0, stageNdc.x1, u) + (hash1(i + 9) - 0.5) * 0.04;
      _s.set(sx, 0.985, zNdc).unproject(camera);
      dockWorld(d, _t);
      // Sweep from the centre outwards; each line travels then shrinks into its dock.
      const delay = l0 + span * (0.3 * Math.abs(u - 0.5) * 2 + 0.08 * hash1(i + 3));
      const a = easeInOut(seg(p, delay, delay + span * 0.5));
      const b = easeInOut(seg(p, delay + span * 0.18, delay + span * 0.62));
      _h.lerpVectors(_s, _t, a);
      _p.lerpVectors(_s, _t, b);
      linePos.set([_p.x, _p.y, _p.z, _h.x, _h.y, _h.z], i * 6);
      _c.copy(lime).lerp(white, a);
      const alpha = cfg.lines.opacity * Math.min(1, a * 6) * (1 - b * b);
      lineCol.set([_c.r, _c.g, _c.b, alpha * 0.35, _c.r, _c.g, _c.b, alpha], i * 8);
    }
    lineGeo.attributes.position.needsUpdate = true;
    lineGeo.attributes.color.needsUpdate = true;
  }

  // ---- Camera: three-quarter view, framed to the stage ----
  let stageAspect = 1.3;
  const stageNdc = { x0: -0.6, x1: 0.6 };
  function placeCamera(intro) {
    const c = cfg.camera;
    const dist = c.distance * Math.max(1, Math.pow(1.35 / stageAspect, 0.9)) * lerp(1, cfg.cameraIntro.distance, intro);
    const az = c.azimuth + cfg.cameraIntro.azimuth * intro - ptr.x * cfg.pointer.rotY;
    const el = c.elevation + ptr.y * cfg.pointer.rotX;
    const t = V(...c.target);
    camera.position.set(
      t.x + dist * Math.sin(az) * Math.cos(el),
      t.y + dist * Math.sin(el),
      t.z + dist * Math.cos(az) * Math.cos(el)
    );
    camera.lookAt(t);
  }

  // ---- Cursor state (target → eased current) ----
  // x, y: cursor relative to the stage centre (-1 … 1). h: how close the
  // cursor is to the clasp (0 … 1).
  const ptr = { x: 0, y: 0, h: 0, tx: 0, ty: 0, th: 0, active: false };
  const view = { cw: 1, ch: 1, fx: 0, fy: 0, fw: 1, fh: 1 };
  const _clasp = new THREE.Vector3();
  let lastT = 0;
  function stepPointer(now) {
    const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 1 / 60;
    lastT = now;
    const k = 1 - Math.pow(1 - cfg.pointer.follow, dt * 60);
    let moving = false;
    for (const key of ['x', 'y', 'h']) {
      const t = ptr['t' + key];
      ptr[key] += (t - ptr[key]) * k;
      if (Math.abs(t - ptr[key]) < 1e-4) ptr[key] = t; else moving = true;
    }
    return moving;
  }

  // ---- State ----
  let progress = 0;
  let visible = true, raf = 0, dirty = true;
  let frames = 0;

  function update(p) {
    const ph = cfg.phases;
    const emerge = reducedMotion ? 1 : easeOut(seg(p, ...ph.emerge));
    const gp = reducedMotion ? 1 : seg(p, ...ph.grip);

    // Grip timeline (as in the approved experiment, on its own 0 → 1).
    const approach = 1 - easeInOut(seg(gp, 0.0, 0.55));
    const meet = seg(gp, 0.3, 0.6);
    const wrap = seg(gp, 0.56, 0.86);
    const thumbs = seg(gp, 0.72, 0.94);
    const firm = Math.sin(Math.PI * seg(gp, 0.86, 1.0));

    // Pumps: scroll-driven, eased in and out; nothing moves after them.
    let tilt = 0, lift = 0, pumpSqueeze = 0;
    if (!reducedMotion) {
      const s = seg(p, ...ph.pumps);
      if (s > 0 && s < 1) {
        const env = Math.sin(Math.PI * s) ** 0.8;
        const wave = Math.sin(s * cfg.pump.count * Math.PI * 2);
        tilt = wave * cfg.pump.tilt * env;
        lift = wave * cfg.pump.lift * env;
        pumpSqueeze = 0.03 * env;
      }
    }

    placeCamera(1 - emerge);

    // Cursor over the clasp: the joined hands lean toward it (the forearms
    // pivot at the elbows), and once gripping, the grip tightens.
    const hover = ptr.h * emerge;
    tilt += ptr.x * cfg.pointer.lean * hover;
    lift += ptr.y * cfg.pointer.lift * hover;

    for (const [h, side] of hands) {
      place(h, side, approach, tilt, lift);
      const base = mixPose(REACH, OPEN[side], easeInOut(meet), easeInOut(meet), 0);
      const pose = mixPose(base, GRIP[side], wrap, thumbs, 0.1);
      const squeeze = 0.02 * firm * wrap + pumpSqueeze + cfg.pointer.squeeze * hover * wrap;
      for (const f of FINGERS4) pose[f].curl = pose[f].curl.map((v) => v + squeeze);
      applyPose(h, pose);
      h.holder.updateMatrixWorld(true);
      const baseWrist = frameFor(side, approach).anchor;
      const elbow = elbowFinal[side].clone().addScaledVector(baseWrist.sub(h.wristFinal), cfg.approach.elbowFollow);
      h.arm.aim(h.bones.wrist, elbow);
    }
    for (const w of wires) w.update();

    // Emergence: lines and surface rise out of the dark.
    wires.forEach((w) => {
      w.lines.material.opacity = Math.min(1, cfg.wire.opacity * (1 + cfg.pointer.glow * hover)) * emerge;
      if (w.diagonals) w.diagonals.material.opacity = cfg.wire.diagonals * emerge;
    });
    armLineMats.forEach((m) => { m.opacity = emerge; });
    surfaces.forEach((m) => { m.opacity = emerge; });
    rimShaders.forEach((s) => s.uniforms.uRim.value.setHex(0x8d9096).multiplyScalar(emerge));
    const hide = emerge <= 0.001;
    for (const [h] of hands) { h.holder.visible = !hide; h.arm.group.visible = !hide; }
    wires.forEach((w) => { w.lines.visible = !hide; });

    updateLines(p);
  }

  function draw(now) {
    raf = 0;
    if (!visible) return;
    const moving = stepPointer(now);
    update(progress);
    renderer.render(scene, camera);
    dirty = false;
    frames++;
    // Keep drawing only while the cursor response is still easing.
    if (moving) raf = requestAnimationFrame(draw);
    else lastT = 0;
  }
  const kick = () => {
    dirty = true;
    if (!raf && visible) raf = requestAnimationFrame(draw);
  };

  /**
   * cw, ch: canvas size. fx, fy, fw, fh: the stage rectangle inside the
   * canvas — the camera is framed on the stage, the canvas only adds bleed.
   */
  function resize(cw, ch, fx = 0, fy = 0, fw = cw, fh = ch) {
    renderer.setSize(cw, ch, false);
    stageAspect = fw / fh;
    camera.aspect = stageAspect;
    camera.setViewOffset(fw, fh, -fx, -fy, cw, ch);
    camera.updateProjectionMatrix();
    Object.assign(view, { cw, ch, fx, fy, fw, fh });
    stageNdc.x0 = ((fx + fw * 0.12) / cw) * 2 - 1;
    stageNdc.x1 = ((fx + fw * 0.88) / cw) * 2 - 1;
    docksSorted = false;
    kick();
  }

  return {
    /** Scroll progress 0 → 1; draws one frame. */
    setProgress(p) {
      const v = clamp01(p);
      if (v === progress && !dirty) return;
      progress = v;
      kick();
    },
    get progress() { return progress; },
    setVisible(v) {
      visible = v;
      if (v) kick();
    },
    setReducedMotion(v) {
      reducedMotion = v;
      if (v) this.pointerLeave();
      kick();
    },
    /** Cursor position in canvas pixels (from the canvas's top-left). */
    pointerMove(px, py) {
      if (reducedMotion) return;
      const cx = view.fx + view.fw / 2, cy = view.fy + view.fh / 2;
      ptr.tx = Math.max(-1, Math.min(1, (px - cx) / (view.fw / 2)));
      ptr.ty = Math.max(-1, Math.min(1, -(py - cy) / (view.fh / 2)));
      // Distance to where the hands meet, on screen.
      _clasp.set(...cfg.camera.target).project(camera);
      const sx = (_clasp.x + 1) / 2 * view.cw, sy = (1 - _clasp.y) / 2 * view.ch;
      const d = Math.hypot(px - sx, py - sy) / (view.fw * cfg.pointer.radius);
      ptr.th = 1 - THREE.MathUtils.smoothstep(d, 0.35, 1);
      kick();
    },
    pointerLeave() {
      ptr.tx = ptr.ty = ptr.th = 0;
      kick();
    },
    resize,
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
    _debug: {
      A, B, scene, camera, renderer, cfg, wires, lineMesh, ptr,
      get frames() { return frames; },
      render() { update(progress); renderer.render(scene, camera); },
      probe(p) {
        update(clamp01(p));
        const body = (h) => worldPoints(h.mesh, regions, (r) => r === 'palm' || r === 'thumb');
        return { A: digitClearance(A, body(B)), B: digitClearance(B, body(A)) };
      },
    },
  };
}
