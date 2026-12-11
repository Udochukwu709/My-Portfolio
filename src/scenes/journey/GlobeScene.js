// The Journey So Far — wireframe globe.
//
// A background element: fine latitude / longitude lines on a dark sphere,
// with a sparse outer cage of arcs (after the original artwork). Charcoal and
// soft silver, front face brighter than the back, very low contrast.
//
// Motion:
//   * Slow, continuous rotation while the globe is on screen — a living
//     background, deliberately unlike the hero (the user asked for it to keep
//     turning when nobody interacts). Paused offscreen; off under reduced motion.
//   * Scroll progress (setProgress 0 → 1): the grid draws itself in electric
//     lime — Creative Technology's connection paths reorganising into a
//     sphere — then cools to silver as the section settles.
//   * Cursor: a small eased tilt; returns to rest when the cursor leaves.
//
// One renderer, a handful of draw calls, no textures.

import * as THREE from 'three';

export const GLOBE_CONFIG = {
  radius: 1,
  latStep: 10,            // degrees between parallels
  lonStep: 10,            // degrees between meridians
  segDeg: 2,              // sampling along each line
  tilt: 0.41,             // axial tilt (rad, ≈ 23.5°)
  spin: 0.055,            // rad / s — about two minutes per turn
  silver: 0xb9bbbf,
  charcoal: 0x121313,
  lime: 0xc6ff1a,
  lineAlpha: 0.52,        // front-face line opacity (a background, but legible)
  backAlpha: 0.07,        // back-face line opacity
  cage: { arcs: 16, radius: 1.13, alpha: 0.2 },
  pointer: { tiltX: 0.1, tiltY: 0.16, shift: 0.035, follow: 0.05 },
  camera: { fov: 28, dist: 5.2 },
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const seg = (p, a, b) => clamp01((p - a) / (b - a));

const LINE_VERT = /* glsl */ `
  attribute float aT;       // 0 → 1 along its line
  attribute float aDelay;   // when the line starts drawing (0 → 1)
  varying float vFacing;
  varying float vT;
  varying float vDelay;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * position);   // sphere: normal = position
    vFacing = dot(n, normalize(-mv.xyz));
    vT = aT;
    vDelay = aDelay;
    gl_Position = projectionMatrix * mv;
  }
`;
const LINE_FRAG = /* glsl */ `
  uniform vec3 uSilver;
  uniform vec3 uLime;
  uniform float uReveal;    // 0 → 1 draw progress of the whole grid
  uniform float uLimeMix;   // 1 = lime paths, 0 = settled silver
  uniform float uAlpha;     // front-face opacity
  uniform float uBack;      // back-face opacity
  uniform float uFade;      // global (entrance / exit)
  varying float vFacing;
  varying float vT;
  varying float vDelay;
  void main() {
    // each line draws from its start, staggered by its delay
    float prog = clamp((uReveal - vDelay * 0.55) / 0.45, 0.0, 1.0);
    if (vT > prog) discard;
    float head = smoothstep(prog - 0.06, prog, vT) * (1.0 - step(1.0, prog));
    float front = smoothstep(-0.15, 0.55, vFacing);
    float a = mix(uBack, uAlpha, front) * uFade;
    vec3 col = mix(uSilver, uLime, clamp(uLimeMix + head * 0.8, 0.0, 1.0));
    a *= 1.0 + head * 1.4;
    gl_FragColor = vec4(col, a);
  }
`;

const SPHERE_VERT = /* glsl */ `
  varying float vFacing;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFacing = dot(normalize(normalMatrix * normal), normalize(-mv.xyz));
    gl_Position = projectionMatrix * mv;
  }
`;
const SPHERE_FRAG = /* glsl */ `
  uniform vec3 uCharcoal;
  uniform vec3 uSilver;
  uniform float uFade;
  varying float vFacing;
  void main() {
    float rim = pow(1.0 - clamp(vFacing, 0.0, 1.0), 3.0);
    // soft key from the upper left
    vec3 col = uCharcoal + uSilver * rim * 0.12;
    gl_FragColor = vec4(col, (0.55 + rim * 0.25) * uFade);
  }
`;

/** Polylines → LineSegments geometry with per-vertex aT / aDelay. */
function linesGeometry(lines) {
  const pos = [], ts = [], ds = [];
  for (const { pts, delay } of lines) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      ts.push(i / (pts.length - 1), (i + 1) / (pts.length - 1));
      ds.push(delay, delay);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(ts, 1));
  g.setAttribute('aDelay', new THREE.Float32BufferAttribute(ds, 1));
  return g;
}

const onSphere = (r, lat, lon) => new THREE.Vector3(
  r * Math.cos(lat) * Math.cos(lon), r * Math.sin(lat), -r * Math.cos(lat) * Math.sin(lon));

function gridLines(cfg) {
  const R = cfg.radius, d2r = Math.PI / 180, lines = [];
  // parallels (drawn from the equator outwards)
  for (let lat = -90 + cfg.latStep; lat < 90; lat += cfg.latStep) {
    const pts = [];
    for (let lon = 0; lon <= 360; lon += cfg.segDeg) pts.push(onSphere(R, lat * d2r, lon * d2r));
    lines.push({ pts, delay: 0.35 + 0.5 * (Math.abs(lat) / 90) });
  }
  // meridians, pole to pole (they lead: the "paths" that wrap into a sphere)
  for (let lon = 0; lon < 360; lon += cfg.lonStep) {
    const pts = [];
    for (let lat = -90; lat <= 90; lat += cfg.segDeg) pts.push(onSphere(R, lat * d2r, lon * d2r));
    lines.push({ pts, delay: ((lon / cfg.lonStep) % 6) / 6 * 0.45 });
  }
  return lines;
}

/** Outer cage: partial great-circle arcs, slightly off the sphere. */
function cageLines(cfg) {
  const { arcs, radius } = cfg.cage;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const lines = [];
  for (let i = 0; i < arcs; i++) {
    const axis = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
    const u = new THREE.Vector3(1, 0, 0).cross(axis);
    if (u.lengthSq() < 1e-4) u.set(0, 1, 0).cross(axis);
    u.normalize();
    const v = axis.clone().cross(u);
    const a0 = rnd() * Math.PI * 2, span = (0.55 + rnd() * 0.75) * Math.PI;
    const r = radius * (0.985 + rnd() * 0.03);
    const pts = [];
    const n = Math.ceil(span / (Math.PI / 90));
    for (let k = 0; k <= n; k++) {
      const a = a0 + (k / n) * span;
      pts.push(u.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r));
    }
    lines.push({ pts, delay: rnd() });
  }
  return lines;
}

export function createGlobeScene({ canvas, mobile = false, reducedMotion = false, config = GLOBE_CONFIG }) {
  const cfg = config;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(cfg.camera.fov, 1, 0.1, 30);
  camera.position.set(0, 0, cfg.camera.dist);

  // pivot: cursor tilt; tilt: axial tilt; globe: the spin
  const pivot = new THREE.Group();
  const tilt = new THREE.Group();
  const globe = new THREE.Group();
  tilt.rotation.z = cfg.tilt;
  tilt.rotation.x = 0.18;
  scene.add(pivot);
  pivot.add(tilt);
  tilt.add(globe);

  const uniforms = {
    uSilver: { value: new THREE.Color(cfg.silver) },
    uLime: { value: new THREE.Color(cfg.lime) },
    uCharcoal: { value: new THREE.Color(cfg.charcoal) },
    uReveal: { value: 0 },
    uLimeMix: { value: 1 },
    uAlpha: { value: cfg.lineAlpha },
    uBack: { value: cfg.backAlpha },
    uFade: { value: 0 },
  };

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(cfg.radius * 0.995, 64, 48),
    new THREE.ShaderMaterial({
      vertexShader: SPHERE_VERT, fragmentShader: SPHERE_FRAG, uniforms,
      transparent: true, depthWrite: false,
    }),
  );
  body.renderOrder = 0;
  globe.add(body);

  const lineMat = (alpha, back) => new THREE.ShaderMaterial({
    vertexShader: LINE_VERT, fragmentShader: LINE_FRAG,
    uniforms: { ...uniforms, uAlpha: { value: alpha }, uBack: { value: back } },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
  });
  const grid = new THREE.LineSegments(linesGeometry(gridLines(cfg)), lineMat(cfg.lineAlpha, cfg.backAlpha));
  grid.renderOrder = 1;
  globe.add(grid);
  const cage = new THREE.LineSegments(linesGeometry(cageLines(cfg)), lineMat(cfg.cage.alpha, cfg.cage.alpha * 0.35));
  cage.renderOrder = 2;
  globe.add(cage);
  // the line materials share the animated uniforms with the body
  for (const m of [grid.material, cage.material]) {
    for (const k of ['uReveal', 'uLimeMix', 'uFade', 'uSilver', 'uLime']) m.uniforms[k] = uniforms[k];
  }

  // ---- state ----
  let progress = 0, visible = true, raf = 0, last = 0, frames = 0;
  let spin = 0;
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };

  function apply() {
    const p = reducedMotion ? 1 : progress;
    uniforms.uFade.value = reducedMotion ? 1 : 0.15 + 0.85 * seg(p, 0.05, 0.4);
    uniforms.uReveal.value = reducedMotion ? 1 : seg(p, 0.14, 0.8);
    uniforms.uLimeMix.value = reducedMotion ? 0 : 1 - seg(p, 0.58, 1);
    // emerges from the dark: a slight rise and settle in scale
    const e = reducedMotion ? 1 : 1 - Math.pow(1 - seg(p, 0, 0.8), 3);
    globe.scale.setScalar(0.9 + 0.1 * e);
    pivot.position.y = -0.12 * (1 - e) + ptr.y * cfg.pointer.shift;
    pivot.position.x = ptr.x * cfg.pointer.shift;
    pivot.rotation.x = -ptr.y * cfg.pointer.tiltX;
    pivot.rotation.y = ptr.x * cfg.pointer.tiltY;
    globe.rotation.y = spin;
  }

  function frame(now) {
    raf = 0;
    if (!visible) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const k = 1 - Math.pow(1 - cfg.pointer.follow, dt * 60);
    ptr.x += (ptr.tx - ptr.x) * k;
    ptr.y += (ptr.ty - ptr.y) * k;
    if (!reducedMotion) spin += cfg.spin * dt;
    apply();
    renderer.render(scene, camera);
    frames++;
    const settling = Math.abs(ptr.tx - ptr.x) > 1e-4 || Math.abs(ptr.ty - ptr.y) > 1e-4;
    // Living background: keeps turning while on screen (not under reduced motion).
    if (!reducedMotion || settling) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  const kick = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  function resize(cw, ch, fx = 0, fy = 0, fw = cw, fh = ch) {
    renderer.setSize(cw, ch, false);
    camera.aspect = fw / fh;
    camera.setViewOffset(fw, fh, -fx, -fy, cw, ch);
    camera.updateProjectionMatrix();
    kick();
  }

  return {
    setProgress(v) { v = clamp01(v); if (v === progress) return; progress = v; kick(); },
    get progress() { return progress; },
    setVisible(v) { visible = v; if (v) { last = 0; kick(); } else { cancelAnimationFrame(raf); raf = 0; } },
    setReducedMotion(v) { reducedMotion = v; if (v) ptr.tx = ptr.ty = ptr.x = ptr.y = 0; last = 0; kick(); },
    /** Cursor relative to the globe's frame, -1 … 1. */
    pointerMove(nx, ny) {
      if (reducedMotion) return;
      ptr.tx = Math.max(-1, Math.min(1, nx));
      ptr.ty = Math.max(-1, Math.min(1, ny));
      kick();
    },
    pointerLeave() { ptr.tx = ptr.ty = 0; kick(); },
    resize,
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
    _debug: { scene, camera, renderer, uniforms, globe, pivot, cfg, ptr, get frames() { return frames; }, render() { apply(); renderer.render(scene, camera); } },
  };
}
