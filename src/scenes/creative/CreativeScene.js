// Creative Technology — laptop, tablet and two working hands, in 3D.
//
// Rebuilt from the original (flattened) artwork: a MacBook-style laptop on
// the left with the "< >" code mark on its screen, a portrait tablet on the
// right showing the lime pen-tool path, the left hand typing (watch on the
// wrist) and the right hand drawing the path with a stylus.
//
// One progress value (scroll, 0 → 1) drives everything, so it reverses
// exactly when scrolling back up:
//   1. entrance   — devices emerge from the dark and settle; the lid opens
//   2. hands      — both hands come in; the left settles over the keys,
//                   the right brings the stylus over the tablet
//   3. activation — the stylus touches down and traces the path (the line
//                   appears behind the tip, anchors flash, handles pull out,
//                   the "+" appears) while the left hand types; each
//                   keystroke tints the laptop's "< >" lime
//   4. settled    — stylus resting on the "+", fingers resting on the keys
// Cursor: restrained parallax by depth (the devices carry their hands, so
// contact is kept), easing back when the cursor stops. Frames are drawn only
// when something changes.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildLaptop, buildTablet, buildStylus } from './devices.js';
import { createLaptopScreen, createTabletScreen } from './screens.js';
import {
  loadHands, POSES, mixPose, placeWrist, applyPose, solveFingerToHeight, withFlex,
  stylusFromHand, aimStylus, bonePos, surfaceClearance,
} from './hands.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const seg = (p, a, b) => clamp01((p - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const bump = (p, a, b) => Math.sin(Math.PI * seg(p, a, b)); // 0 → 1 → 0

export const CREATIVE_CONFIG = {
  colors: { aluminium: 0x9c9da1, keys: 0x0d0d0f, tabletBody: 0x3b3c40 },
  laptop: { pos: [-1.32, 0, 0.02], rotY: 0.0, lid: 116 },
  tablet: { pos: [1.3, 0, 0.12], rotY: 0.0 },
  camera: { fov: 24, elevation: 1.13, azimuth: 0.0, target: [0.2, 0.2, -0.1], halfW: 2.9, halfH: 2.35 },
  // Phones / portrait tablets: frame the two devices edge to edge; the
  // forearms enter from off-screen instead of shrinking the whole scene.
  cameraCompact: { target: [-0.3, 0.2, -0.45], halfW: 2.72, halfH: 2.1 },
  // Left hand over the keys (laptop space).
  typing: {
    anchor: [-1.5, 0.5, 0.78], finger: [0.4, 0.05, -1], palm: [0.08, -1, 0.2],
    hover: 0.035, // fingertip height above the key tops (decimetres = 3.5 mm)
  },
  // Right hand holding the stylus (scene space).
  stylus: {
    finger: [-1, -0.55, -0.35], palm: [-0.35, -1, 0.55],
    // Stylus direction (tail → tip) as in the artwork: the barrel runs out to
    // the lower right, about 38° above the glass. roll turns the hand about
    // the barrel (radians).
    heading: [0.96, 0, 0.28], elevation: 34, maxElevation: 66, roll: -0.85, turn: 1.0,
    clearance: 0.01,       // the side of the hand rests 1 mm above the glass / desk
    hover: 0.16,           // tip height above the glass between touches
    reachGain: 0.32,       // finger extension as the tip moves away from the palm
    yawGain: 0.18,         // small wrist turn following the tip across the screen
  },
  // Timeline (0 → 1).
  t: {
    light: [0.0, 0.18], laptopIn: [0.02, 0.26], tabletIn: [0.07, 0.3], lid: [0.1, 0.3], chevrons: [0.22, 0.32],
    leftIn: [0.22, 0.4], rightIn: [0.27, 0.44],
    touch: [0.44, 0.47], toP1: [0.47, 0.6], handles: [0.6, 0.67], toP2: [0.67, 0.8], plus: [0.79, 0.85],
    typing: [0.42, 0.84],
    lines: [0.0, 0.2],
  },
  pointer: { rotY: 0.07, rotX: 0.05, laptop: 0.03, tablet: 0.055, follow: 0.08, hold: 650 },
};

// Keystrokes during activation: finger and start (within the typing window).
const STROKES = [
  ['index-finger', 0.0], ['middle-finger', 0.09], ['index-finger', 0.17], ['ring-finger', 0.27],
  ['middle-finger', 0.36], ['index-finger', 0.47], ['middle-finger', 0.58], ['ring-finger', 0.67],
  ['index-finger', 0.78], ['middle-finger', 0.88],
];
const STROKE_LEN = 0.075; // of the typing window

export async function createCreativeScene({ canvas, mobile = false, reducedMotion = false }) {
  const cfg = CREATIVE_CONFIG;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(cfg.camera.fov, 1, 0.5, 60);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x1a1a1a, 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  // a little lower than overhead, so the hands' shadows reach just past them
  key.position.set(-3.4, 5.2, 3.4);
  key.target.position.set(0.2, 0, 0.1);
  key.castShadow = true;
  key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  key.shadow.camera.left = -4; key.shadow.camera.right = 4;
  key.shadow.camera.top = 3.6; key.shadow.camera.bottom = -3.6;
  key.shadow.camera.near = 2; key.shadow.camera.far = 14;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 5;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xdfe6ff, 0.6);
  rim.position.set(3, 2.5, -3);
  scene.add(rim);
  const baseLight = { hemi: hemi.intensity, key: key.intensity, rim: rim.intensity, env: scene.environmentIntensity };

  // Invisible floor that only receives shadows (the "desk").
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), new THREE.ShadowMaterial({ opacity: 0.38 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.001;
  floor.receiveShadow = true;
  scene.add(floor);

  // ---- Devices ----
  const laptopScreen = createLaptopScreen(mobile ? 1200 : 1600);
  const tabletScreen = createTabletScreen(mobile ? 900 : 1200);
  const laptop = buildLaptop({ renderer, screenCanvas: laptopScreen.canvas, colors: cfg.colors });
  const tablet = buildTablet({ renderer, screenCanvas: tabletScreen.canvas, aspect: tabletScreen.aspect, colors: cfg.colors });
  const stylus = buildStylus();

  // Rigs: each device carries the hand that works on it, so parallax never
  // breaks contact.
  const laptopRig = new THREE.Group();
  const tabletRig = new THREE.Group();
  scene.add(laptopRig, tabletRig);
  laptopRig.add(laptop.group);
  tabletRig.add(tablet.group, stylus.group);

  const hands = await loadHands();
  const L = hands.left, R = hands.right;
  laptopRig.add(L.holder);
  tabletRig.add(R.holder);

  // ---- Rest placements ----
  const laptopRest = { pos: V(...cfg.laptop.pos), rotY: cfg.laptop.rotY };
  const tabletRest = { pos: V(...cfg.tablet.pos), rotY: cfg.tablet.rotY };
  function setDevice(group, rest, dx = 0, dy = 0, dz = 0, ry = 0, rx = 0) {
    group.position.set(rest.pos.x + dx, rest.pos.y + dy, rest.pos.z + dz);
    group.rotation.set(rx, rest.rotY + ry, 0);
  }

  // Typing: solve hover and press flexion per finger, once, in laptop space.
  setDevice(laptop.group, laptopRest);
  setDevice(tablet.group, tabletRest);
  scene.updateMatrixWorld(true);
  const laptopM = laptop.group.matrixWorld;
  const typ = cfg.typing;
  let wristLift = 0;   // solved below: wrist height that puts the fingers on the keys
  const typeFrame = () => ({
    anchor: V(...typ.anchor).applyMatrix4(laptopM).add(V(0, wristLift, 0)),
    F: V(...typ.finger).transformDirection(laptopM),
    N: V(...typ.palm).transformDirection(laptopM),
  });
  const keyTop = laptop.dims.top + laptop.group.position.y;
  {
    // Raise/lower the wrist until the relaxed middle fingertip hovers over its key.
    const midTipY = (lift) => {
      wristLift = lift;
      const f = typeFrame();
      applyPose(L, POSES.typing);
      placeWrist(L, f.F, f.N, f.anchor);
      L.holder.updateMatrixWorld(true);
      return bonePos(L, 'middle-finger-tip').y;
    };
    let lo = -1, hi = 2;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (midTipY(mid) > keyTop + typ.hover) hi = mid; else lo = mid; }
    wristLift = (lo + hi) / 2;
  }
  let tf = typeFrame();
  placeWrist(L, tf.F, tf.N, tf.anchor);
  const typing = {};
  for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) {
    const hover = solveFingerToHeight(L, POSES.typing, f, keyTop + typ.hover);
    const press = solveFingerToHeight(L, POSES.typing, f, keyTop - laptop.dims.travel * 0.8);
    const tip = bonePos(L, `${f}-tip`).applyMatrix4(laptopM.clone().invert());
    typing[f] = { hover, press, key: laptop.keyAt(tip.x, tip.z) };
  }
  let typePose = POSES.typing;
  for (const f of Object.keys(typing)) typePose = withFlex(typePose, f, typing[f].hover);

  // ---- Camera ----
  const view = { cw: 1, ch: 1, fx: 0, fy: 0, fw: 1, fh: 1 };
  let stageAspect = 1, compact = false;
  const cam = () => (compact ? { ...cfg.camera, ...cfg.cameraCompact } : cfg.camera);
  function placeCamera(intro, px = 0, py = 0) {
    const c = cam();
    const fovV = THREE.MathUtils.degToRad(c.fov);
    const halfH = Math.max(c.halfH, c.halfW / stageAspect);
    const dist = (halfH / Math.tan(fovV / 2)) * (1 + 0.18 * intro);
    const el = c.elevation - 0.32 * intro + py * cfg.pointer.rotX;
    const az = c.azimuth + 0.22 * intro + px * cfg.pointer.rotY;
    const t = V(...c.target);
    camera.position.set(
      t.x + dist * Math.sin(az) * Math.cos(el),
      t.y + dist * Math.sin(el),
      t.z + dist * Math.cos(az) * Math.cos(el)
    );
    camera.lookAt(t);
  }

  // ---- Cursor state ----
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, lastMove: 0 };
  let lastT = 0;
  function stepPointer(now) {
    if (ptr.lastMove && now - ptr.lastMove > cfg.pointer.hold) { ptr.tx = 0; ptr.ty = 0; }
    const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 1 / 60;
    lastT = now;
    const k = 1 - Math.pow(1 - cfg.pointer.follow, dt * 60);
    let moving = false;
    for (const a of ['x', 'y']) {
      const t = ptr['t' + a];
      ptr[a] += (t - ptr[a]) * k;
      if (Math.abs(t - ptr[a]) < 1e-4) ptr[a] = t; else moving = true;
    }
    // keep ticking while waiting for the hold to expire
    if (ptr.tx !== 0 || ptr.ty !== 0) moving = true;
    return moving;
  }

  // ---- Lines in from the section above (white → lime), docking on the devices ----
  const nLines = mobile ? 18 : 30;
  const lPos = new Float32Array(nLines * 6), lCol = new Float32Array(nLines * 8);
  const lGeo = new THREE.BufferGeometry();
  lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3).setUsage(THREE.DynamicDrawUsage));
  lGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 4).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(lGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false }));
  lines.frustumCulled = false;
  lines.renderOrder = 5;
  scene.add(lines);
  const hash = (n) => { const s = Math.sin(n * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };
  // Docks: points on the outlines of the laptop base and the tablet (local).
  const docks = [];
  for (let i = 0; i < nLines; i++) {
    const onTablet = i % 2 === 1;
    const d = onTablet ? tablet.dims : laptop.dims;
    const w = onTablet ? d.W : d.W, h = onTablet ? d.H : d.D;
    const t = hash(i + 1) * 4;
    const side = Math.floor(t), f = t - side;
    const x = side === 0 ? lerp(-w / 2, w / 2, f) : side === 1 ? w / 2 : side === 2 ? lerp(w / 2, -w / 2, f) : -w / 2;
    const z = side === 0 ? -h / 2 : side === 1 ? lerp(-h / 2, h / 2, f) : side === 2 ? h / 2 : lerp(h / 2, -h / 2, f);
    docks.push({ group: onTablet ? tablet.group : laptop.group, local: V(x, onTablet ? d.T : d.T, z), u: hash(i + 7) });
  }
  const lime = new THREE.Color(0xc6ff1a), white = new THREE.Color(0xf3f1ea), _c = new THREE.Color();
  const _s = new THREE.Vector3(), _t = new THREE.Vector3(), _h = new THREE.Vector3(), _p = new THREE.Vector3();
  function updateLines(p) {
    const [l0, l1] = cfg.t.lines;
    lines.visible = !reducedMotion && p > l0 && p < l1;
    if (!lines.visible) return;
    camera.updateMatrixWorld();
    const zN = _p.copy(V(...cam().target)).project(camera).z;
    const span = l1 - l0;
    docks.forEach((d, i) => {
      d.group.updateMatrixWorld();
      _t.copy(d.local).applyMatrix4(d.group.matrixWorld);
      const sx = lerp(stageNdc.x0, stageNdc.x1, d.u);
      _s.set(sx, 0.99, zN).unproject(camera);
      const delay = l0 + span * 0.35 * hash(i + 3);
      const a = ease(seg(p, delay, delay + span * 0.45));
      const b = ease(seg(p, delay + span * 0.2, delay + span * 0.62));
      _h.lerpVectors(_s, _t, a);
      _p.lerpVectors(_s, _t, b);
      lPos.set([_p.x, _p.y, _p.z, _h.x, _h.y, _h.z], i * 6);
      _c.copy(white).lerp(lime, a);
      const alpha = 0.6 * Math.min(1, a * 5) * (1 - b * b);
      lCol.set([_c.r, _c.g, _c.b, alpha * 0.3, _c.r, _c.g, _c.b, alpha], i * 8);
    });
    lGeo.attributes.position.needsUpdate = true;
    lGeo.attributes.color.needsUpdate = true;
  }
  const stageNdc = { x0: -0.6, x1: 0.6 };

  // ---- Frame ----
  let progress = 0;
  let visible = true, raf = 0, frames = 0;
  const _tip = new THREE.Vector3(), _tl = new THREE.Vector3();
  let lastElevation = 0;
  const sCfg = cfg.stylus;

  function poseRightAt(targetWorld, reach, yaw, wristFlex = 0, rest = true) {
    // Start from the artwork's low stylus angle; tilt up only as much as
    // needed for the hand to rest on the surface rather than sink into it.
    // (Bisection on the angle, so it changes smoothly as the tip moves.)
    const ok = (el) => { placeGrip(targetWorld, reach, yaw, wristFlex, el); return surfaceClearance(R, tablet) >= sCfg.clearance; };
    let el = sCfg.elevation;
    if (rest && !ok(el)) {
      let lo = el, hi = sCfg.maxElevation;
      if (ok(hi)) {
        for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
      }
      el = hi;
    }
    const s = placeGrip(targetWorld, reach, yaw, wristFlex, el);
    aimStylus(stylus, s.tip, s.axis);
    lastElevation = el;
    return s;
  }

  function placeGrip(targetWorld, reach, yaw, wristFlex, elevationDeg) {
    // Grip pose + writing articulation: fingers extend as the tip reaches
    // away from the palm, flex as it comes back.
    const pose = mixPose(POSES.grip, POSES.grip, 0);
    const r = reach * sCfg.reachGain;
    pose['index-finger'].curl = pose['index-finger'].curl.map((v, j) => v - r * [0.55, 0.45, 0.2][j]);
    pose.thumb.curl = pose.thumb.curl.map((v, j) => v - r * [0.45, 0.35][j]);
    pose.thumb.base[0] -= r * 0.25;
    pose['middle-finger'].curl = pose['middle-finger'].curl.map((v, j) => v - r * [0.4, 0.3, 0.12][j]);
    pose.wrist = [POSES.grip.wrist[0] + wristFlex, 0, 0];
    applyPose(R, pose);
    // Orientation, then translate so the stylus tip lands on the target.
    placeWrist(R, V(...sCfg.finger), V(...sCfg.palm), V(0, 0, 0));
    R.holder.updateMatrixWorld(true);
    // Turn the whole grip so the barrel lies along the wanted direction…
    const el = THREE.MathUtils.degToRad(elevationDeg);
    const h = V(...sCfg.heading).normalize();
    const D = h.multiplyScalar(-Math.cos(el)).add(V(0, -Math.sin(el), 0)).normalize(); // tail → tip
    let s = stylusFromHand(R);
    R.holder.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(s.axis, D))
      .premultiply(new THREE.Quaternion().setFromAxisAngle(D, sCfg.roll))
      // …and swing the hand + stylus together about the vertical, so the
      // forearm comes in from the lower right without changing the grip.
      .premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -(sCfg.turn + yaw)));
    R.holder.updateMatrixWorld(true);
    // …then move it so the tip lands on the target.
    s = stylusFromHand(R);
    R.holder.position.add(targetWorld.clone().sub(s.tip));
    R.holder.updateMatrixWorld(true);
    return stylusFromHand(R);
  }

  function update(p) {
    const T = cfg.t;
    const rm = reducedMotion;
    const P = (r) => (rm ? 1 : seg(p, ...r));

    // Rigs at identity while posing (placement math is in scene space).
    laptopRig.position.set(0, 0, 0); laptopRig.rotation.set(0, 0, 0);
    tabletRig.position.set(0, 0, 0); tabletRig.rotation.set(0, 0, 0);

    // 1. Entrance
    const light = rm ? 1 : easeOut(seg(p, ...T.light));
    hemi.intensity = baseLight.hemi * light;
    key.intensity = baseLight.key * light;
    rim.intensity = baseLight.rim * light;
    scene.environmentIntensity = baseLight.env * light;
    laptop.screenMat.emissiveIntensity = light;
    tablet.screenMat.emissiveIntensity = 0.94 * light;

    const li = 1 - ease(P(T.laptopIn));
    setDevice(laptop.group, laptopRest, -0.7 * li, 0, 0.5 * li, 0.32 * li);
    const ti = 1 - ease(P(T.tabletIn));
    setDevice(tablet.group, tabletRest, 0.9 * ti, 0.55 * ti, 0.3 * ti, -0.28 * ti, 0.45 * ti);
    const lid = lerp(14, cfg.laptop.lid, ease(P(T.lid)));
    laptop.lidPivot.rotation.x = THREE.MathUtils.degToRad(90 - lid);
    scene.updateMatrixWorld(true);

    // Camera eases from a lower, turned view into the top-down composition.
    placeCamera(rm ? 0 : 1 - ease(seg(p, 0, 0.34)), ptr.x, ptr.y);

    // 2./3. Left hand: in, then typing.
    tf = typeFrame();
    const lIn = rm ? 1 : ease(seg(p, ...T.leftIn));
    const lOff = V(-0.9, 0.9, 1.6).multiplyScalar(1 - lIn);
    let lpose = mixPose(POSES.relaxed, typePose, lIn);
    const tw = rm ? 1 : seg(p, ...T.typing);
    let strike = 0;
    if (tw > 0 && tw < 1) {
      for (const [f, s0] of STROKES) {
        const k = bump(tw, s0, s0 + STROKE_LEN);
        if (k <= 0) continue;
        const ty = typing[f];
        lpose = withFlex(lpose, f, (ty.press - ty.hover) * k);
        strike = Math.max(strike, k);
      }
    }
    // keys under the fingers follow the presses
    for (const f of Object.keys(typing)) {
      let k = 0;
      if (tw > 0 && tw < 1) for (const [g, s0] of STROKES) if (g === f) k = Math.max(k, bump(tw, s0, s0 + STROKE_LEN));
      laptop.setKey(typing[f].key, Math.max(0, (k - 0.55) / 0.45));
    }
    // a little wrist lift between strokes, settling at the end
    lpose.wrist = [lpose.wrist[0] - 0.04 * strike, 0, 0];
    applyPose(L, lpose);
    placeWrist(L, tf.F, tf.N, tf.anchor.clone().add(lOff));

    // laptop screen: chevrons draw in, each keystroke tints them lime
    if (laptopScreen.draw(rm ? 1 : seg(p, ...T.chevrons), rm ? 0 : strike * 0.85)) laptop.screenTex.needsUpdate = true;

    // Right hand + stylus: in, touch down at P0, trace, settle on the "+".
    const path = tabletScreen.path;
    const sAt = (() => {
      if (rm) return 1;
      if (p < T.toP1[0]) return 0;
      if (p < T.toP1[1]) return path.s1 * ease(seg(p, ...T.toP1));
      if (p < T.toP2[0]) return path.s1;
      return lerp(path.s1, 1, ease(seg(p, ...T.toP2)));
    })();
    const uv = path.at(sAt);
    tablet.uvToLocal(uv[0], uv[1], _tl).applyMatrix4(tablet.group.matrixWorld);
    const touch = rm ? 1 : ease(seg(p, ...T.touch));
    const rIn = rm ? 1 : ease(seg(p, ...T.rightIn));
    // pressing at the anchors: a slight extra press (tip stays on the glass)
    const hoverH = sCfg.hover * (1 - touch);
    _tip.copy(_tl).add(V(0, 0.004 + hoverH, 0)).add(V(2.2, 1.6, 0.9).multiplyScalar(1 - rIn));
    const reach = (0.42 - uv[1]) * 1.6 + (0.5 - uv[0]) * 0.4;
    const yaw = (uv[0] - 0.6) * sCfg.yawGain;
    poseRightAt(_tip, rIn * reach, rIn * yaw, -0.08 * (1 - rIn), rIn > 0.5);

    // tablet screen
    const flash = rm ? [0, 0, 0] : [
      bump(p, T.touch[1] - 0.01, T.toP1[0] + 0.04),
      bump(p, T.toP1[1] - 0.005, T.handles[0] + 0.05),
      bump(p, T.plus[0], T.plus[1] + 0.06),
    ];
    const st = {
      s: rm ? 1 : (touch >= 1 ? sAt : 0),
      handles: rm ? 1 : ease(seg(p, ...T.handles)),
      flash: flash.map((v) => +v.toFixed(3)),
      plus: rm ? 1 : seg(p, ...T.plus),
      contact: rm ? 0 : touch * rIn * 0.8,
      tip: touch > 0 ? uv : null,
    };
    // the first anchor appears at touch-down
    if (!rm && touch >= 1 && st.s === 0) st.s = 1e-4;
    if (tabletScreen.draw(st)) tablet.screenTex.needsUpdate = true;

    // Cursor parallax by depth, applied last (rigs move as a whole, so the
    // hands keep their contact with the devices).
    if (!rm) {
      laptopRig.position.set(ptr.x * cfg.pointer.laptop, 0, -ptr.y * cfg.pointer.laptop);
      laptopRig.rotation.set(-ptr.y * 0.02, ptr.x * 0.03, 0);
      tabletRig.position.set(ptr.x * cfg.pointer.tablet, ptr.y * 0.02, -ptr.y * cfg.pointer.tablet);
      tabletRig.rotation.set(-ptr.y * 0.035, ptr.x * 0.05, 0);
    }
    scene.updateMatrixWorld(true);
    updateLines(p);
  }

  function draw(now) {
    raf = 0;
    if (!visible) return;
    const moving = reducedMotion ? false : stepPointer(now);
    update(progress);
    renderer.render(scene, camera);
    frames++;
    if (moving) raf = requestAnimationFrame(draw);
    else lastT = 0;
  }
  const kick = () => { if (!raf && visible) raf = requestAnimationFrame(draw); };

  function setCompact(on) {
    if (compact === !!on) return;
    compact = !!on;
    kick();
  }

  function resize(cw, ch, fx = 0, fy = 0, fw = cw, fh = ch) {
    Object.assign(view, { cw, ch, fx, fy, fw, fh });
    renderer.setSize(cw, ch, false);
    stageAspect = fw / fh;
    camera.aspect = stageAspect;
    camera.setViewOffset(fw, fh, -fx, -fy, cw, ch);
    camera.updateProjectionMatrix();
    stageNdc.x0 = ((fx + fw * 0.1) / cw) * 2 - 1;
    stageNdc.x1 = ((fx + fw * 0.9) / cw) * 2 - 1;
    kick();
  }

  return {
    setProgress(v) { v = clamp01(v); if (v === progress) return; progress = v; kick(); },
    get progress() { return progress; },
    setVisible(v) { visible = v; if (v) kick(); },
    setReducedMotion(v) { reducedMotion = v; if (v) { ptr.tx = ptr.ty = ptr.x = ptr.y = 0; } kick(); },
    /** Cursor relative to the stage centre, -1 … 1. */
    pointerMove(nx, ny) {
      if (reducedMotion) return;
      ptr.tx = Math.max(-1, Math.min(1, nx));
      ptr.ty = Math.max(-1, Math.min(1, ny));
      ptr.lastMove = performance.now();
      kick();
    },
    pointerLeave() { ptr.tx = ptr.ty = 0; ptr.lastMove = 0; kick(); },
    resize,
    /** Stacked layout (phones, portrait tablets): its own framing. */
    setCompact,
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
    _debug: {
      scene, camera, renderer, cfg, laptop, tablet, stylus, L, R, typing, ptr, POSES, tabletScreen,
      get wristLift() { return wristLift; },
      get frames() { return frames; },
      render() { update(progress); renderer.render(scene, camera); },
      stylusFromHand: () => stylusFromHand(R),
      get elevation() { return lastElevation; },
      clearance: () => surfaceClearance(R, tablet),
    },
  };
}
