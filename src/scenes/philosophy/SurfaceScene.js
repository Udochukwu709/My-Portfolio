// Design Philosophy — the dark flowing surface behind the statement.
//
// One full-screen shader: a height field of long, warped folds (like black
// silk or a slow dark liquid), lit by a soft key light with a broad satin
// sheen. Monochrome obsidian/charcoal, fading to darkness above the folds,
// dithered so the deep gradients never band.
//
// Nothing moves on its own. Scroll drives everything through setProgress():
//   reveal  0→1  the folds rise out of the dark (arriving from the Journey)
//   flow    0→1  the folds travel and the highlights shift as you scroll
//   settle  0→1  leaving: the folds flatten and sink, a faint lime catches
//                the crests — a hint of the closing call to action
// Frames are drawn only when the progress changes and the canvas is visible.

import {
  WebGLRenderer, Scene, OrthographicCamera, Mesh, BufferGeometry,
  BufferAttribute, RawShaderMaterial, Vector2, Vector3, Sphere,
} from 'three';

export const SURFACE_CONFIG = {
  bg: [0.043, 0.047, 0.043],     // matches the section background (#0b0c0b)
  base: [0.028, 0.03, 0.028],    // fabric in shadow
  lit: [0.31, 0.315, 0.305],      // fabric facing the light
  sheen: [0.52, 0.53, 0.51],     // satin highlight
  lime: [0.776, 1.0, 0.102],     // #c6ff1a
  limeAmount: 0.22,              // at full settle, on the crests only
  renderScale: 0.75,             // the surface is soft: render below CSS resolution
  maxDpr: 1.5,
};

const vertexShader = /* glsl */ `
  precision highp float;
  attribute vec2 position;
  varying vec2 vUv;
  void main() { vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uRes;
  uniform float uReveal, uFlow, uSettle, uLimeAmt, uCompact;
  uniform vec3 uBg, uBase, uLit, uSheen, uLime;

  // long folds: a vertical coordinate warped by slow horizontal waves, then
  // banded by a few sines of different widths
  float fold(vec2 p, float f) {
    float w = sin(p.x * 0.85 + f * 1.4) * 0.32 + sin(p.x * 0.41 - 1.3 + f * 0.6) * 0.62
            + sin(p.x * 1.9 + 0.8 - f * 0.9) * 0.07;
    float y = p.y + w * 0.55;
    return sin(y * 4.2 + p.x * 0.4 + f * 2.0) * 0.5
         + sin(y * 7.4 - p.x * 0.7 - f * 1.25 + 1.7) * 0.16
         + sin(y * 2.3 + p.x * 0.18 + 0.4 + f * 0.5) * 0.8;
  }

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main() {
    float aspect = uRes.x / uRes.y;
    // p.y: -1 bottom … 1 top; x scaled by aspect (narrow screens see a
    // wider slice of the cloth, so the folds don't become stripes)
    vec2 p = vec2((vUv.x - 0.5) * 2.0 * mix(aspect, max(aspect, 1.1), uCompact), vUv.y * 2.0 - 1.0);
    p.x *= 0.9;

    float f = uFlow * 1.6;
    // the cloth rises in from below and sinks away when leaving
    p.y += (1.0 - uReveal) * -0.55 + uSettle * 0.35;

    float amp = 0.42 * (0.55 + 0.45 * uReveal) * (1.0 - 0.55 * uSettle);
    float e = 0.0035;
    float h  = fold(p, f);
    float hx = fold(p + vec2(e, 0.0), f);
    float hy = fold(p + vec2(0.0, e), f);
    vec3 n = normalize(vec3(-(hx - h) / e * amp, -(hy - h) / e * amp, 1.0));

    // soft key from the upper left; it swings a little with the scroll
    vec3 L = normalize(vec3(-0.45 + uFlow * 0.5, 0.8, 0.55));
    float diff = dot(n, L) * 0.5 + 0.5;           // wrapped: no hard terminator
    diff = diff * diff;
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float nh = max(dot(n, H), 0.0);
    float sheen = pow(nh, 14.0) * 0.32 + pow(nh, 70.0) * 0.35;

    vec3 col = mix(uBase, uLit, diff) + uSheen * sheen;

    // where the cloth is: the lower part of the frame, dark above and at the
    // very bottom edge (like the artwork)
    float top = mix(0.62, 0.3, uSettle);
    float mask = smoothstep(top, -0.25, p.y) * smoothstep(-1.7, -0.85, p.y);
    mask *= uReveal * (1.0 - 0.85 * uSettle);
    // always dark at the stage's lower edge, so it never shows as a line
    // against the next section
    mask *= smoothstep(0.0, 0.16, vUv.y);
    // keep the centre of the statement readable: a soft dark pool behind it
    float pool = smoothstep(0.75, 0.0, length(vec2(p.x / max(aspect, 1.0) * 1.2, (p.y - 0.15) * 1.6)));
    mask *= 1.0 - 0.3 * pool;

    // a faint lime on the crests as the section hands over to the CTA
    col += uLime * pow(nh, 40.0) * uLimeAmt * uSettle * smoothstep(0.2, -0.8, p.y);

    // side vignette on the cloth only: the background stays exactly the
    // section colour, so the stage's edges never show
    col *= 1.0 - 0.35 * pow(abs(vUv.x - 0.5) * 2.0, 2.5);
    col = mix(uBg, col, mask);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * 1.6;   // dither
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSurfaceScene({ canvas, reducedMotion = false, config = SURFACE_CONFIG }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
  // 2D positions: give three.js the bounds instead of letting it measure
  geo.boundingSphere = new Sphere(new Vector3(), 4);
  const uniforms = {
    uRes: { value: new Vector2(1, 1) },
    uReveal: { value: 0 }, uFlow: { value: 0 }, uSettle: { value: 0 },
    uLimeAmt: { value: config.limeAmount }, uCompact: { value: 0 },
    uBg: { value: config.bg }, uBase: { value: config.base }, uLit: { value: config.lit },
    uSheen: { value: config.sheen }, uLime: { value: config.lime },
  };
  const material = new RawShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const mesh = new Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let visible = false;
  let reduced = reducedMotion;
  let progress = 0;
  let frames = 0;
  let queued = 0;

  const seg = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const smooth = (x) => x * x * (3 - 2 * x);
  // progress is the section's whole scroll range (entering → leaving); the
  // section script passes in where the hold begins and ends
  let marks = { hold: 0.36, leave: 0.64 };
  function apply() {
    const p = reduced ? marks.hold + 0.05 : progress;
    uniforms.uReveal.value = reduced ? 1 : smooth(seg(p, 0.02, marks.hold));
    uniforms.uFlow.value = p;
    uniforms.uSettle.value = reduced ? 0 : smooth(seg(p, marks.leave, 1));
  }
  function render() {
    queued = 0;
    apply();
    renderer.render(scene, camera);
    frames++;
  }
  const request = () => { if (visible && !queued) queued = requestAnimationFrame(render); };

  return {
    setProgress(p) { if (p !== progress) { progress = p; request(); } },
    get progress() { return progress; },
    setMarks(m) { marks = { ...marks, ...m }; request(); },
    setVisible(v) { visible = v; if (v) request(); else if (queued) { cancelAnimationFrame(queued); queued = 0; } },
    setReducedMotion(v) { reduced = v; request(); },
    setCompact(v) { uniforms.uCompact.value = v ? 1 : 0; request(); },
    resize(w, h) {
      const dpr = Math.min(devicePixelRatio || 1, config.maxDpr) * config.renderScale;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      uniforms.uRes.value.set(w, h);
      if (visible) render(); else request();
    },
    dispose() { if (queued) cancelAnimationFrame(queued); geo.dispose(); material.dispose(); renderer.dispose(); },
    _debug: { uniforms, render, get frames() { return frames; } },
  };
}
