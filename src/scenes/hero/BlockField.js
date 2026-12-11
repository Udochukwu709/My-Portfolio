// Hero — interactive field of 3D geometric blocks.
//
// Recreates the hero artwork (a wall of faceted bipyramids and corner-on
// cubes, receding in perspective, lit dark with a lime underglow) as real
// geometry, then makes it respond to the visitor:
//   - a 2D wave simulation over the block grid: moving the cursor injects
//     energy, ripples spread to neighbouring blocks and die out;
//   - a soft "press" under the cursor: nearby blocks sink and turn toward it,
//     then spring back when it leaves;
//   - no autonomous motion: at rest the field is a still, complete image.
//     Frames are rendered only while an interaction is playing out; once
//     the ripples and press have settled, rendering stops.
// Two InstancedMeshes (one per block shape) = two draw calls for the field.

import * as THREE from 'three';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const HERO_CONFIG = {
  pitch: 1,                 // grid spacing (world units)
  blockSize: 1.22,           // block width relative to pitch
  sizeJitter: 0.14,
  tiltJitter: 0.26,         // radians
  cubeShare: 0.28,          // fraction of corner-on cubes (rest are bipyramids)
  colors: { block: 0x575a55, wall: 0x050605, lime: 0xc6ff1a },
  wave: { c2: 0.22, damping: 0.976, inject: 0.9, depth: 0.55, tilt: 0.55 },
  press: { radius: 2.6, depth: 0.42, turn: 0.32, follow: 0.12, release: 0.05 },
  hold: 0.3,                // s after the last pointer movement before the press releases
  settle: 0.0015,           // below this everything snaps to rest and rendering stops
  accent: { strength: 1.6, scale: 0.17, floor: 0.08 },   // floor: every block gets a faint underglow
  desktop: { cols: 60, rows: 28, offsetX: -7, dpr: 1.75, shadows: true },
  // Phones: a denser, smaller-block wall seen from further back, so it keeps
  // the artwork's receding perspective instead of a few giant blocks.
  // Still two draw calls, no shadows, no MSAA; DPR capped at 1.75 (was 1.35,
  // which left the facets soft on 3x phone screens).
  mobile: { cols: 34, rows: 46, offsetX: -3, dpr: 1.75, shadows: false },
};

// Smooth value noise for the (static) lime accent areas.
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Bipyramid (squashed octahedron), flat-shaded, base on the wall. */
function bipyramidGeometry() {
  const g = new THREE.OctahedronGeometry(0.5, 0);
  g.scale(1, 1, 1.05); // tall facets protruding from the wall, as in the artwork
  const n = g.index ? g.toNonIndexed() : g;
  n.computeVertexNormals(); // per-face normals → crisp facets
  return n;
}
/** Cube turned corner-on toward the viewer, like the artwork. */
function cornerCubeGeometry() {
  const g = new THREE.BoxGeometry(0.62, 0.62, 0.62);
  g.rotateX(Math.atan(1 / Math.SQRT2));
  g.rotateY(Math.PI / 4);
  const n = g.index ? g.toNonIndexed() : g;
  n.computeVertexNormals();
  return n;
}

/** Dark faceted material with a lime underglow on downward faces. */
function blockMaterial(cfg) {
  const m = new THREE.MeshStandardMaterial({
    color: cfg.colors.block, roughness: 0.62, metalness: 0.08, flatShading: true,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLime = { value: new THREE.Color(cfg.colors.lime) };
    shader.uniforms.uAccent = { value: cfg.accent.strength };
    m.userData.shader = shader; // scroll exit dims the lime through this
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAccent;\nvarying float vAccent;\nvarying vec3 vWorldN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAccent = aAccent;
        vWorldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLime;\nuniform float uAccent;\nvarying float vAccent;\nvarying vec3 vWorldN;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Lime light catching faces that look down and sideways (underglow).
        float under = smoothstep(0.15, 0.9, -vWorldN.y);
        totalEmissiveRadiance += uLime * vAccent * uAccent * under * 0.035;`);
  };
  return m;
}

export function createBlockField({ canvas, reducedMotion = false, mobile = false, config = HERO_CONFIG } = {}) {
  const cfg = config;
  const tier = mobile ? cfg.mobile : cfg.desktop;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, tier.dpr));
  renderer.setClearColor(cfg.colors.wall, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  if (tier.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(cfg.colors.wall, 18, 70);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 80);

  // ---- Lights: dark and atmospheric ----
  scene.add(new THREE.HemisphereLight(0x9aa29a, 0x0a0c08, 0.3));
  const key = new THREE.DirectionalLight(0xf3f1ea, 2.6); // warm white, upper left, like the artwork
  key.position.set(-9, 9, 10);
  const rim = new THREE.DirectionalLight(0xc9d1c6, 0.7); // cool fill from the right
  rim.position.set(12, -4, 8);
  scene.add(rim);
  scene.add(key, key.target);
  if (tier.shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const s = key.shadow.camera;
    s.left = -26; s.right = 26; s.top = 18; s.bottom = -18; s.near = 1; s.far = 50;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 5;
  }
  const limeFill = new THREE.PointLight(cfg.colors.lime, 0, 30, 1.6); // follows the cursor softly
  limeFill.position.set(0, -2, 4);
  scene.add(limeFill);

  // ---- Wall ----
  const { cols, rows, offsetX } = tier;
  const P = cfg.pitch;
  const W = cols * P, H = rows * P * 0.92;
  // Lime light spilling onto the wall between blocks: a low-res glow map over
  // the grid (accent areas + cursor press + ripples), linearly filtered.
  const glowK = { value: 1 }; // lime spill strength, lowered by the scroll exit
  const glowData = new Uint8Array(cols * rows);
  const glowTex = new THREE.DataTexture(glowData, cols, rows, THREE.RedFormat, THREE.UnsignedByteType);
  glowTex.magFilter = glowTex.minFilter = THREE.NearestFilter; // one value per block
  glowTex.needsUpdate = true;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0e0f0e, roughness: 0.95, metalness: 0 });
  wallMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = { value: glowTex };
    shader.uniforms.uGlowK = glowK;
    shader.uniforms.uLime = { value: new THREE.Color(cfg.colors.lime) };
    shader.uniforms.uGrid = { value: new THREE.Vector4(offsetX, cols, rows, P) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWallXY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWallXY = (modelMatrix * vec4(position, 1.0)).xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGlow;\nuniform vec3 uLime;\nuniform vec4 uGrid;\nuniform float uGlowK;\nvarying vec2 vWallXY;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Each block spills a soft lime halo onto the wall, strongest just
        // below it (the underglow in the artwork). Sum the nearby blocks.
        float offX = uGrid.x, cols = uGrid.y, rows = uGrid.z, P = uGrid.w;
        float rowH = P * 0.92;
        float r0 = floor(vWallXY.y / rowH + (rows - 1.0) * 0.5);
        float glow = 0.0;
        for (int k = -1; k <= 2; k++) {
          float r = r0 + float(k);
          if (r < 0.0 || r > rows - 1.0) continue;
          float stag = mod(r, 2.0) * 0.5;
          for (int j = -1; j <= 1; j++) {
            float c = floor((vWallXY.x - offX) / P + (cols - 1.0) * 0.5 - stag + 0.5) + float(j);
            if (c < 0.0 || c > cols - 1.0) continue;
            vec2 centre = vec2(offX + (c - (cols - 1.0) * 0.5 + stag) * P, (r - (rows - 1.0) * 0.5) * rowH);
            vec2 d = vWallXY - centre - vec2(-0.08, -0.3) * P;
            float I = texture2D(uGlow, (vec2(c, r) + 0.5) / vec2(cols, rows)).r;
            glow += I * exp(-dot(d, d) / (0.2 * P * P));
          }
        }
        totalEmissiveRadiance += uLime * glow * 0.22 * uGlowK;`);
  };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(W + 40, H + 30), wallMat);
  wall.position.x = offsetX;
  wall.receiveShadow = tier.shadows;
  scene.add(wall);

  // ---- Blocks ----
  const N = cols * rows;
  const shapes = [bipyramidGeometry(), cornerCubeGeometry()];
  const material = blockMaterial(cfg);
  const kind = new Uint8Array(N), slot = new Uint32Array(N);
  const counts = [0, 0];
  const base = []; // per block: x, y, size, rx, ry, rz
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const x = offsetX + (c - (cols - 1) / 2 + (r % 2 ? 0.5 : 0)) * P;
      const y = (r - (rows - 1) / 2) * P * 0.92;
      const h1 = hash(c * 1.7, r * 2.3), h2 = hash(c + 9.1, r - 4.2), h3 = hash(c - 3.3, r + 7.7);
      kind[i] = h1 < cfg.cubeShare ? 1 : 0;
      slot[i] = counts[kind[i]]++;
      const size = cfg.blockSize * P * (1 + (h2 - 0.5) * 2 * cfg.sizeJitter);
      base.push({
        x, y, size,
        rx: (h3 - 0.5) * cfg.tiltJitter,
        ry: (h2 - 0.5) * cfg.tiltJitter,
        // Mixed orientations, like the artwork: diamonds, square-on and in between.
        rz: (hash(c * 3.1, r * 1.3) < 0.55 ? Math.PI / 4 : 0) + (h1 - 0.5) * 0.7,
        phase: h3 * 6.283,
        drift: 0.35 + hash(c * 0.37, r * 0.71) * 0.65, // per-block depth change on scroll exit
      });
    }
  }
  const meshes = shapes.map((g, k) => {
    const accent = new Float32Array(counts[k]);
    g.setAttribute('aAccent', new THREE.InstancedBufferAttribute(accent, 1));
    const m = new THREE.InstancedMesh(g, material, counts[k]);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = tier.shadows;
    m.receiveShadow = tier.shadows;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  });
  const accentAttr = meshes.map((m) => m.geometry.getAttribute('aAccent'));

  // Selected lime areas: a slow-moving noise field, only its peaks glow.
  const accentBase = new Float32Array(N);
  function computeAccent(t) {
    const s = cfg.accent.scale;
    for (let i = 0; i < N; i++) {
      const b = base[i];
      const n = noise2(b.x * s + t * 0.02 + 3.1, b.y * s * 1.3 - t * 0.015);
      accentBase[i] = THREE.MathUtils.smoothstep(n, 0.6, 0.9);
    }
  }
  computeAccent(0);

  // ---- Simulation state ----
  const h = new Float32Array(N), hPrev = new Float32Array(N), hNext = new Float32Array(N);
  const press = new Float32Array(N); // smoothed press amount per block
  const pointer = { x: 0, y: 0, active: 0, target: 0, lastX: null, lastY: null, speed: 0, inside: false };

  // ---- Camera: oblique, so the field recedes to the left like the artwork ----
  const look = new THREE.Vector3();
  function frameCamera(aspect) {
    if (aspect >= 1) {
      camera.fov = 42;
      camera.position.set(4.6, -0.5, 9.2);
      look.set(-2.4, 0.5, 0);
    } else {
      // Portrait: further back and narrower, so the wall still recedes to
      // the left in perspective (a close, wide camera made each block fill
      // a quarter of a phone screen).
      camera.fov = 42;
      camera.position.set(9, -1, 12);
      look.set(-3, 0.3, 0);
    }
    camera.aspect = aspect;
    restCam.copy(camera.position);
    applyExit();
  }

  // ---- Scroll exit (0 = hero in view, 1 = scrolled away) ----
  // Only ever set by scrolling: the wall recedes into the fog, blocks drift
  // back by different amounts and the lime dims. Nothing moves on its own.
  const restCam = new THREE.Vector3();
  let exit = 0;
  function applyExit() {
    const e = exit, k = e * e * (3 - 2 * e); // smoothstep
    camera.position.set(restCam.x - k * 1.2, restCam.y + k * 1.6, restCam.z + k * 7);
    camera.lookAt(look.x, look.y + k * 0.6, look.z);
    camera.updateProjectionMatrix();
    scene.fog.near = 18 - k * 12;
    scene.fog.far = 70 - k * 46;
    glowK.value = 1 - k * 0.85;
    if (material.userData.shader) material.userData.shader.uniforms.uAccent.value = cfg.accent.strength * (1 - k * 0.85);
  }

  // ---- Pointer → wall coordinates ----
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const wallPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  function pointerAt(nx, ny) {
    ndc.set(nx, ny);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(wallPlane, hit) ? hit : null;
  }
  function inject(x, y, amount) {
    // Add energy into the wave field around (x, y).
    const R = 1.6;
    const c0 = Math.floor((x - offsetX) / P + (cols - 1) / 2) - 3, r0 = Math.floor(y / (P * 0.92) + (rows - 1) / 2) - 3;
    for (let r = Math.max(0, r0); r < Math.min(rows, r0 + 7); r++) {
      for (let c = Math.max(0, c0); c < Math.min(cols, c0 + 7); c++) {
        const i = r * cols + c, b = base[i];
        const d2 = (b.x - x) ** 2 + (b.y - y) ** 2;
        // Capped so bursts of input between frames can't exaggerate the effect.
        h[i] = Math.max(-0.9, h[i] - amount * Math.exp(-d2 / (R * R)));
      }
    }
  }

  // ---- Update ----
  const dummy = new THREE.Object3D();
  const STEP = 1 / 60;
  let acc = 0, lastT = 0, lastMove = -Infinity;

  function stepWave() {
    const { c2, damping } = cfg.wave;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const L = c > 0 ? h[i - 1] : h[i], R = c < cols - 1 ? h[i + 1] : h[i];
        const D = r > 0 ? h[i - cols] : h[i], U = r < rows - 1 ? h[i + cols] : h[i];
        hNext[i] = (2 * h[i] - hPrev[i] + c2 * (L + R + U + D - 4 * h[i])) * damping;
      }
    }
    hPrev.set(h);
    h.set(hNext);
  }

  function update(t) {
    const dt = Math.min(0.25, Math.max(0, t - lastT)); // catch up after slow frames, but not after long pauses
    lastT = t;
    const pc = cfg.press;
    // Easing factors are tuned per 60 fps frame; scale them by elapsed time so
    // settling takes the same time at any frame rate (60/120 Hz, throttled).
    const f60 = dt * 60;
    const ease = (k) => 1 - Math.pow(1 - k, f60);

    // The press holds only while the pointer is moving; once it pauses the
    // blocks ease back (the pointer itself may still be over the hero).
    if (pointer.target && t - lastMove > cfg.hold) pointer.target = 0;
    // Pointer presence eases in/out so the surface settles gradually.
    pointer.active += (pointer.target - pointer.active) * ease(pointer.target ? 0.08 : 0.03);

    if (!reducedMotion) {
      acc += dt;
      while (acc >= STEP) { stepWave(); acc -= STEP; }
    }
    let hMax = 0, pMax = 0;
    const easeFollow = ease(pc.follow), easeRelease = ease(pc.release);
    for (let i = 0; i < N; i++) {
      const b = base[i];
      // Press under the cursor (smoothed per block: quick in, slow release).
      let target = 0;
      if (pointer.active > 0.001) {
        const d2 = (b.x - pointer.x) ** 2 + (b.y - pointer.y) ** 2;
        target = Math.exp(-d2 / (pc.radius * pc.radius)) * pointer.active;
      }
      press[i] += (target - press[i]) * (target > press[i] ? easeFollow : easeRelease);
      if (press[i] > pMax) pMax = press[i];
      const ah = Math.abs(h[i]);
      if (ah > hMax) hMax = ah;

      // Wave height and slope.
      const r = (i / cols) | 0, c = i - r * cols;
      const gx = (c < cols - 1 ? h[i + 1] : h[i]) - (c > 0 ? h[i - 1] : h[i]);
      const gy = (r < rows - 1 ? h[i + cols] : h[i]) - (r > 0 ? h[i - cols] : h[i]);

      const z = h[i] * cfg.wave.depth - press[i] * pc.depth;
      // Turn toward the cursor while pressed; tilt with the ripple slope.
      const dx = b.x - pointer.x, dy = b.y - pointer.y;
      const dl = Math.hypot(dx, dy) || 1;
      const rx = b.rx + gy * cfg.wave.tilt + (dy / dl) * press[i] * pc.turn;
      const ry = b.ry - gx * cfg.wave.tilt - (dx / dl) * press[i] * pc.turn;

      dummy.position.set(b.x, b.y - exit * b.drift * 0.6, b.size * 0.32 + z - exit * b.drift * 2.2);
      dummy.rotation.set(rx, ry, b.rz);
      dummy.scale.setScalar(b.size);
      dummy.updateMatrix();
      meshes[kind[i]].setMatrixAt(slot[i], dummy.matrix);
      // Ripples brighten the lime a touch where they pass.
      const energy = Math.min(0.6, Math.abs(h[i]) * 0.9) + press[i] * 0.35;
      accentAttr[kind[i]].array[slot[i]] = accentBase[i] + energy;
      glowData[i] = Math.min(255, (cfg.accent.floor + accentBase[i] * 0.7 + energy * 0.45) * 255);
    }
    glowTex.needsUpdate = true;
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    for (const a of accentAttr) a.needsUpdate = true;

    // Lime fill light trails the cursor, very faint.
    limeFill.intensity += ((pointer.active * 3.5) - limeFill.intensity) * ease(0.06);
    limeFill.position.x += (pointer.x - limeFill.position.x) * ease(0.08);
    limeFill.position.y += (pointer.y - 1.2 - limeFill.position.y) * ease(0.08);

    // Settled? Snap the last tiny residue to the exact rest pose so the final
    // frame is identical to the initial one, and report that nothing moves.
    const s = cfg.settle;
    if (!pointer.target && pointer.active < s && pMax < s && hMax < s && limeFill.intensity < 0.01) {
      if (pointer.active || pMax || hMax || limeFill.intensity) {
        h.fill(0); hPrev.fill(0); press.fill(0);
        pointer.active = 0; limeFill.intensity = 0; acc = 0;
        return update(t), true; // one more pass to write the exact rest pose
      }
      return true;
    }
    return false;
  }

  // ---- Loop ----
  // Render on demand: a frame is scheduled by load/resize/visibility and by
  // pointer input, and the loop keeps going only until the field settles.
  let raf = 0, visible = true;
  const clock = new THREE.Clock();
  function frame() {
    raf = 0;
    if (!visible) return;
    const settled = update(clock.getElapsedTime());
    renderer.render(scene, camera);
    if (!settled && !reducedMotion) raf = requestAnimationFrame(frame);
  }
  const kick = () => {
    if (raf || !visible) return;
    lastT = clock.getElapsedTime(); // resume without a time jump after resting
    raf = requestAnimationFrame(frame);
  };

  return {
    /** nx, ny: normalised device coords (-1..1). kind: 'mouse' | 'touch' */
    pointerMove(nx, ny, kind = 'mouse') {
      if (reducedMotion) return;
      const p = pointerAt(nx, ny);
      if (!p) return;
      // Only real movement counts. Browsers also send pointer events when a
      // page loads or re-lays out under a resting cursor; the first event just
      // records where the cursor is, and events with no movement are ignored.
      if (pointer.lastX === null) { pointer.lastX = p.x; pointer.lastY = p.y; return; }
      const v = Math.hypot(p.x - pointer.lastX, p.y - pointer.lastY);
      if (v < 1e-3) return;
      pointer.x = p.x; pointer.y = p.y;
      pointer.target = kind === 'touch' ? 0.6 : 1;
      const strength = clamp(v * cfg.wave.inject, 0, kind === 'touch' ? 0.35 : 0.6);
      if (strength > 0.002) inject(p.x, p.y, strength);
      pointer.lastX = p.x; pointer.lastY = p.y;
      lastMove = clock.getElapsedTime();
      kick();
    },
    /** A tap: a single gentle ripple. */
    pulse(nx, ny) {
      if (reducedMotion) return;
      const p = pointerAt(nx, ny);
      if (p) { inject(p.x, p.y, 0.5); kick(); }
    },
    pointerLeave() { pointer.target = 0; pointer.lastX = pointer.lastY = null; },
    resize(width, height) {
      renderer.setSize(width, height, false);
      frameCamera(width / height);
      kick();
    },
    setVisible(v) { visible = v; if (v) kick(); },
    /** Scroll-driven exit, 0..1. Redraws once per change; no motion of its own. */
    setExit(p) {
      const v = clamp(p, 0, 1);
      if (Math.abs(v - exit) < 1e-4) return;
      exit = v;
      applyExit();
      kick();
    },
    get exit() { return exit; },
    /**
     * Reduced motion: the field holds its rest pose (no ripples, no press,
     * no cursor light) and is only drawn on load and resize. Can be switched at runtime when the OS setting changes.
     */
    setReducedMotion(v) {
      if (v === reducedMotion) return;
      reducedMotion = v;
      if (v) {
        h.fill(0); hPrev.fill(0); press.fill(0);
        pointer.target = pointer.active = 0;
        pointer.lastX = pointer.lastY = null;
        limeFill.intensity = 0;
      }
      kick();
    },
    get reducedMotion() { return reducedMotion; },
    /** True while frames are being rendered (interaction playing out). */
    get animating() { return raf !== 0; },
    start: kick,
    dispose() {
      cancelAnimationFrame(raf);
      for (const m of meshes) m.geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
    _debug: { scene, camera, renderer, cfg, h, press, pointer, meshes, N, update, frameCamera, clock },
  };
}
