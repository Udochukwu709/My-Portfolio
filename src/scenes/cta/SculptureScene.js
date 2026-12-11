// "Have an Idea?" — the organic electric-lime particle sculpture.
//
// A closed surface sampled as a fine regular grid of points (a cube-sphere,
// so the dot rows run in different directions across patches, as in the
// artwork), then deformed on the GPU by a few layers of 3D noise: broad
// lobes and dents for the irregular silhouette, sharp ridged creases for the
// folds. Each point is lit from its own surface normal (worked out from the
// same deformation), so folds catch the light in lime, the underside turns
// silver-grey, and the far side shows dimly through the gaps.
//
// Motion:
//   idle    the noise drifts slowly through time — the creases travel and
//           the lobes swell and settle (breathing), with a slow turn; the
//           silhouette stays recognisable
//   cursor  the pointer is projected onto the sculpture; points near it are
//           pushed along their normals with a soft ripple spreading out, in
//           proportion to how the pointer moves; the whole form leans
//           towards it. Everything eases back when the pointer rests.
//   scroll  reveal: the points gather in from a looser cloud and grow in;
//           recede: the sculpture shrinks back and dims
// All per-point work happens in the vertex shader; the CPU only updates a
// few uniforms per frame. The loop runs only while visible.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Points, BufferGeometry, BufferAttribute,
  ShaderMaterial, Vector2, Vector3, Plane, Raycaster, Group, Matrix4, MathUtils,
} from 'three';

export const SCULPTURE_CONFIG = {
  grid: 92,              // points per cube face edge (desktop): 6·92² ≈ 50.8k
  gridMobile: 60,        // ≈ 21.6k
  pointSize: 2.9,        // CSS px at the reference distance
  lime: [0.776, 1.0, 0.102],
  silver: [0.8, 0.82, 0.82],
  // deformation
  lobes: 0.24,           // broad bulges and dents
  detail: 0.035,
  creases: 0.15,         // a few deep, sharp folds
  drift: 0.055,          // how fast the noise travels (idle evolution)
  breathe: 0.018,
  turn: 0.07,            // rad/s, slow idle rotation
  // cursor
  pushRadius: 0.42,
  pushDepth: 0.12,
  lean: { x: 0.22, y: 0.34 },
  camera: { fov: 30, distance: 5.4 },
};

const NOISE = /* glsl */ `
  // 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT)
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }
`;

const vertexShader = /* glsl */ `
  attribute vec3 aDir;
  attribute float aRand;
  uniform float uTime, uDrift, uLobes, uDetail, uCreases, uBreathe;
  uniform float uReveal, uRecede, uSize, uPixel;
  uniform vec3 uCursor;          // pointer on the sculpture, object space
  uniform float uPush, uPushRadius, uPushDepth;
  uniform vec3 uLime, uSilver;
  varying vec3 vColor;
  varying float vSoft;
  ${NOISE}

  float field(vec3 d) {
    float t = uTime * uDrift;
    float lobes = snoise(d * 0.8 + vec3(0.0, t * 0.9, t * 0.6));
    float detail = snoise(d * 1.9 + vec3(t * 1.3, 2.7, -t));
    float ridge = 1.0 - abs(snoise(d * 1.1 + vec3(-t * 0.8, t * 1.1, 5.2)));
    ridge = pow(ridge, 4.0);
    return uLobes * lobes + uDetail * detail + uCreases * (ridge - 0.25);
  }
  vec3 surf(vec3 d) {
    // slightly flattened, wider than tall — like the artwork's form
    vec3 s = d * vec3(1.06, 0.9, 1.0);
    return s * (1.0 + field(d) + uBreathe * sin(uTime * 0.55));
  }

  void main() {
    vec3 d = normalize(aDir);
    vec3 p = surf(d);
    // surface normal from two nearby points on the same deformed surface
    vec3 up = abs(d.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 t1 = normalize(cross(d, up));
    vec3 t2 = cross(d, t1);
    float e = 0.012;
    vec3 n = normalize(cross(surf(normalize(d + t1 * e)) - p, surf(normalize(d + t2 * e)) - p));
    if (dot(n, p) < 0.0) n = -n;

    // the pointer disturbs the surface: a soft push with a ripple spreading out
    float dist = length(p - uCursor);
    float w = exp(-(dist * dist) / (uPushRadius * uPushRadius));
    float ripple = sin(dist * 15.0 - uTime * 5.0) * exp(-dist * 2.4);
    p += n * uPush * (uPushDepth * w + 0.025 * ripple);

    // reveal: points gather in from a looser cloud
    float r = 1.0 - uReveal;
    p *= 1.0 + r * r * (0.35 + aRand * 0.9);
    p *= 1.0 - 0.12 * uRecede;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    // lighting, in view space
    vec3 nv = normalize(normalMatrix * n);
    vec3 V = normalize(-mv.xyz);
    vec3 L = normalize(vec3(0.35, 0.6, 0.72));
    float facing = dot(nv, V);
    float diff = max(dot(nv, L), 0.0);
    float spec = pow(max(dot(reflect(-L, nv), V), 0.0), 14.0);
    // lime on the lit upper folds, silver-grey underneath
    vec3 base = mix(uSilver * 0.75, uLime, smoothstep(-0.6, 0.05, nv.y + 0.25 * nv.x));
    vec3 col = base * (0.3 + 0.95 * diff) + vec3(0.9, 1.0, 0.75) * spec * 0.4;
    col *= facing < 0.0 ? 0.2 : 0.7 + 0.3 * facing;   // far side, dimly
    col *= 1.0 - 0.35 * uRecede;
    vColor = col;
    vSoft = facing;

    float grow = smoothstep(aRand * 0.55, aRand * 0.55 + 0.45, uReveal);
    gl_PointSize = uSize * uPixel * (5.4 / -mv.z) * (0.85 + 0.3 * aRand) * grow * (facing < 0.0 ? 0.8 : 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vSoft;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    if (dot(c, c) > 0.25) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }
`;

// cube-sphere grid: six faces of N×N points, pushed out onto the sphere
function cubeSphere(N) {
  const count = 6 * N * N;
  const dirs = new Float32Array(count * 3);
  const rand = new Float32Array(count);
  const faces = [
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  let k = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [n, u, v] of faces) {
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        // equal-angle spacing keeps the rows even across each face
        const a = Math.tan(((i + 0.5) / N * 2 - 1) * Math.PI / 4);
        const b = Math.tan(((j + 0.5) / N * 2 - 1) * Math.PI / 4);
        const x = n[0] + a * u[0] + b * v[0];
        const y = n[1] + a * u[1] + b * v[1];
        const z = n[2] + a * u[2] + b * v[2];
        const l = Math.hypot(x, y, z);
        dirs[k * 3] = x / l; dirs[k * 3 + 1] = y / l; dirs[k * 3 + 2] = z / l;
        rand[k] = rnd();
        k++;
      }
    }
  }
  return { dirs, rand, count };
}

export function createSculptureScene({ canvas, mobile = false, reducedMotion = false, config = SCULPTURE_CONFIG }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(config.camera.fov, 1, 0.1, 50);
  camera.position.set(0, 0, config.camera.distance);

  const { dirs, rand, count } = cubeSphere(mobile ? config.gridMobile : config.grid);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(dirs, 3)); // also the bounds
  geo.setAttribute('aDir', new BufferAttribute(dirs, 3));
  geo.setAttribute('aRand', new BufferAttribute(rand, 1));
  geo.computeBoundingSphere();
  geo.boundingSphere.radius = 2.2; // deformed + revealed extent

  const uniforms = {
    uTime: { value: 0 }, uDrift: { value: config.drift },
    uLobes: { value: config.lobes }, uDetail: { value: config.detail }, uCreases: { value: config.creases },
    uBreathe: { value: config.breathe },
    uReveal: { value: 0 }, uRecede: { value: 0 },
    uSize: { value: config.pointSize }, uPixel: { value: 1 },
    uCursor: { value: new Vector3(0, 0, 9) }, uPush: { value: 0 },
    uPushRadius: { value: config.pushRadius }, uPushDepth: { value: config.pushDepth },
    uLime: { value: new Vector3(...config.lime) }, uSilver: { value: new Vector3(...config.silver) },
  };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: false, depthWrite: true });
  const points = new Points(geo, material);

  // pivot: leans towards the pointer; body: idle turn
  const pivot = new Group();
  const body = new Group();
  body.rotation.set(0.32, 0.6, -0.12);
  pivot.add(body);
  body.add(points);
  scene.add(pivot);

  let visible = false;
  let reduced = reducedMotion;
  let raf = 0;
  let last = 0;
  let time = 12; // start mid-evolution: a settled, characterful shape
  let frames = 0;
  let spin = 0;

  // pointer state
  const ndc = new Vector2();
  const ray = new Raycaster();
  const plane = new Plane(new Vector3(0, 0, 1), 0);
  const hit = new Vector3();
  const inv = new Matrix4();
  let pointerIn = false;
  let energy = 0;          // how much the pointer is disturbing the surface
  let lastNdc = null;
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };
  const cursorLocal = new Vector3(0, 0, 9);

  const progress = { reveal: 0, recede: 0 };

  function step(dt) {
    if (!reduced) {
      time += dt;
      spin += dt * config.turn;
    }
    body.rotation.y = 0.6 + spin;
    // lean (spring-smoothed), eases back when the pointer leaves
    const k = 1 - Math.exp(-dt * 3.2);
    lean.x += ((pointerIn ? lean.tx : 0) - lean.x) * k;
    lean.y += ((pointerIn ? lean.ty : 0) - lean.y) * k;
    pivot.rotation.x = -lean.y * config.lean.x;
    pivot.rotation.y = lean.x * config.lean.y;
    // the disturbance settles gradually
    energy *= Math.exp(-dt * 1.6);
    uniforms.uPush.value += (Math.min(energy, 1) - uniforms.uPush.value) * (1 - Math.exp(-dt * 6));
    // pointer into object space (after this frame's rotation)
    if (pointerIn) {
      pivot.updateMatrixWorld(true);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) {
        inv.copy(points.matrixWorld).invert();
        cursorLocal.copy(hit).applyMatrix4(inv);
        // bring it onto the front surface (the plane cuts through the middle)
        cursorLocal.add(new Vector3(0, 0, 0.85).transformDirection(inv));
      }
    }
    uniforms.uCursor.value.copy(cursorLocal);
    uniforms.uTime.value = time;
    uniforms.uReveal.value = progress.reveal;
    uniforms.uRecede.value = progress.recede;
  }

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    last = now;
    step(dt);
    renderer.render(scene, camera);
    frames++;
    if (visible && !reduced) raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  const renderOnce = () => { if (visible && !raf) raf = requestAnimationFrame(frame); };

  return {
    setProgress({ reveal = progress.reveal, recede = progress.recede } = {}) {
      progress.reveal = reveal;
      progress.recede = recede;
      if (reduced) renderOnce();
    },
    setVisible(v) {
      visible = v;
      if (!v) stop();
      else if (reduced) renderOnce();
      else start();
    },
    setReducedMotion(v) {
      reduced = v;
      if (v) { stop(); energy = 0; uniforms.uPush.value = 0; pointerIn = false; renderOnce(); } else if (visible) start();
    },
    // x, y in -1…1 over the canvas
    pointerMove(x, y) {
      if (reduced) return;
      ndc.set(x, y);
      if (lastNdc) energy = Math.min(energy + Math.min(Math.hypot(x - lastNdc.x, y - lastNdc.y) * 4.5, 0.35), 1.15);
      lastNdc = { x, y };
      lean.tx = MathUtils.clamp(x, -1, 1);
      lean.ty = MathUtils.clamp(y, -1, 1);
      pointerIn = true;
    },
    pointerLeave() { pointerIn = false; lastNdc = null; },
    resize(w, h) {
      const dpr = Math.min(devicePixelRatio || 1, mobile ? 1.75 : 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      uniforms.uPixel.value = dpr * (h / 900);
      if (reduced) renderOnce();
    },
    dispose() { stop(); geo.dispose(); material.dispose(); renderer.dispose(); },
    _debug: { uniforms, pivot, body, camera, count, get frames() { return frames; }, get energy() { return energy; }, render: () => frame(performance.now()) },
  };
}
