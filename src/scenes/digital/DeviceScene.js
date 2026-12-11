// Digital Experience scene: a procedural laptop, phone and three floating
// interface cards, each a separate 3D object with its own pose.
//
// Motion model (render on demand, nothing moves on its own):
//   final pose = rest pose + entrance offset (GSAP) + parallax + scroll tilt
// Frames are drawn only while an entrance tween, a parallax ease or a scroll
// update is in progress; at rest the scene costs nothing.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { drawLaptopScreen, drawPhoneScreen, drawCard } from './interfaces.js';

export const DIGITAL_CONFIG = {
  colors: { aluminium: 0x76787c, keys: 0x0e0e10, titanium: 0x3a3b3e, lime: 0xc6ff1a },
  // Rest poses in stage space: [position], [rotation], depth (parallax weight)
  poses: {
    laptop: { p: [0.25, -1.0, -0.3], r: [0.1, -0.5, 0.06], depth: 0.5 },
    phone: { p: [-0.82, 0.05, 1.35], r: [0.1, 0.34, 0.1], depth: 0.9 },
    order: { p: [-1.72, 0.72, 1.15], r: [0.1, 0.38, 0.05], depth: 1.25 },
    message: { p: [1.5, 1.42, 0.55], r: [0.12, -0.34, -0.09], depth: 1.1 },
    sales: { p: [1.68, 0.12, 1.05], r: [0.08, -0.4, -0.07], depth: 1.4 },
  },
  lidAngle: 106, // degrees open
  camera: { fov: 30, elevation: 0.2, target: [0.05, 0.3, 0.35], halfW: 2.75, halfH: 1.75, halfWMobile: 2.95 },
  parallax: { rotY: 0.2, rotX: 0.13, shift: 0.14, follow: 0.09, hold: 700 },
  scroll: { rotY: 0.2, lift: 0.28 },
  desktop: { dpr: 1.75, shadows: true, tex: 2560 },
  mobile: { dpr: 1.5, shadows: false, tex: 2048 },
};

const DEG = Math.PI / 180;

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Flat rounded rectangle with UVs spanning 0..1 (for textured faces). */
function roundedPlane(w, h, r, segments = 10) {
  const g = new THREE.ShapeGeometry(roundedRectShape(w, h, r), segments);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  return g;
}

/** Thin rounded slab (phone body, card body), centred, front face at +z. */
function roundedSlab(w, h, r, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(roundedRectShape(w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel)), {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12,
  });
  g.center();
  g.computeBoundingBox();
  return g;
}

function canvasTexture(canvas, renderer) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

/**
 * Points around a rounded rectangle (closed loop), for the transition's line
 * outlines. plane 'xy' faces +z; 'xz' lies flat (shape y runs toward -z).
 */
function rectLoop(w, h, r, plane, [cx, cy, cz], step = 0.24) {
  const pts = [];
  const hw = w / 2 - r, hh = h / 2 - r;
  const corners = [[hw, hh, 0], [-hw, hh, Math.PI / 2], [-hw, -hh, Math.PI], [hw, -hh, Math.PI * 1.5]];
  corners.forEach(([x, y, a0], k) => {
    for (let j = 0; j <= 3; j++) {
      const a = a0 + (j / 3) * (Math.PI / 2);
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    // straight edge to the next corner, subdivided
    const [nx, ny, na] = corners[(k + 1) % 4];
    const ex = [x + Math.cos(a0 + Math.PI / 2) * r, y + Math.sin(a0 + Math.PI / 2) * r];
    const sx = [nx + Math.cos(na) * r, ny + Math.sin(na) * r];
    const n = Math.max(1, Math.round(Math.hypot(sx[0] - ex[0], sx[1] - ex[1]) / step));
    for (let j = 1; j < n; j++) pts.push([ex[0] + ((sx[0] - ex[0]) * j) / n, ex[1] + ((sx[1] - ex[1]) * j) / n]);
  });
  return pts.map(([x, y]) => (plane === 'xy' ? new THREE.Vector3(cx + x, cy + y, cz) : new THREE.Vector3(cx + x, cy, cz - y)));
}

const hash1 = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

// ---- MacBook-style laptop (generic: no logo or branding) ----

// Keyboard rows as key widths in units; every row totals 14.5u.
// Labels are drawn on a legend overlay aligned to the caps.
const KEY_ROWS = [
  { h: 0.55, keys: [['esc', 1.5], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, 1]), ['', 1]] },
  { h: 1, keys: [['`', 1], ...'1234567890'.split('').map((c) => [c, 1]), ['-', 1], ['=', 1], ['delete', 1.5]] },
  { h: 1, keys: [['tab', 1.5], ...'QWERTYUIOP[]\\'.split('').map((c) => [c, 1])] },
  { h: 1, keys: [['caps lock', 1.8], ...'ASDFGHJKL;\''.split('').map((c) => [c, 1]), ['return', 1.7]] },
  { h: 1, keys: [['shift', 2.3], ...'ZXCVBNM,./'.split('').map((c) => [c, 1]), ['shift', 2.2]] },
  { h: 1, keys: [['fn', 1], ['control', 1], ['option', 1], ['command', 1.25], ['', 5], ['command', 1.25], ['option', 1], ['◀', 1], ['▲▼', 1], ['▶', 1]] },
];

/** Key rectangles in keyboard space (x from left, z from top), in world units. */
function keyLayout(width) {
  const u = width / 14.5, gap = 0.016;
  const keys = [];
  let z = 0;
  for (const row of KEY_ROWS) {
    const rh = row.h * u;
    let x = 0;
    for (const [label, w] of row.keys) {
      const kw = w * u;
      if (label === '▲▼') {
        // half-height up/down arrows stacked in one slot
        const hh = (rh - gap) / 2;
        keys.push({ label: '▲', x: x + gap / 2, z: z + gap / 2, w: kw - gap, d: hh - gap / 4 });
        keys.push({ label: '▼', x: x + gap / 2, z: z + gap / 2 + hh + gap / 4, w: kw - gap, d: hh - gap / 4 });
      } else if (label === '◀' || label === '▶') {
        const hh = (rh - gap) / 2;
        keys.push({ label, x: x + gap / 2, z: z + gap / 2 + hh + gap / 4, w: kw - gap, d: hh - gap / 4 });
      } else {
        keys.push({ label, x: x + gap / 2, z: z + gap / 2, w: kw - gap, d: rh - gap });
      }
      x += kw;
    }
    z += rh;
  }
  return { keys, depth: z, u };
}

function legendTexture(layout, width, renderer) {
  const px = 2048 / width; // canvas pixels per world unit
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = Math.ceil(layout.depth * px);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(235,235,232,1)';
  ctx.textBaseline = 'middle';
  for (const k of layout.keys) {
    if (!k.label) continue;
    const word = k.label.length > 2;
    const size = (word ? 0.17 : k.label.startsWith('F') && k.label.length > 1 ? 0.24 : 0.34) * layout.u * px;
    ctx.font = `500 ${size}px 'Helvetica Neue', Arial, sans-serif`;
    if (word) {
      // modifier words sit bottom-left, like a real keyboard
      ctx.textAlign = 'left';
      ctx.fillText(k.label, (k.x + k.w * 0.1) * px, (k.z + k.d * 0.75) * px);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(k.label, (k.x + k.w / 2) * px, (k.z + k.d / 2) * px);
    }
  }
  const t = canvasTexture(c, renderer);
  return t;
}

function grilleTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  for (let y = 6; y < c.height; y += 11) {
    for (let x = 6 + ((y / 11) % 2) * 5; x < c.width; x += 11) {
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvasTexture(c, renderer);
}

function buildLaptop(cfg, renderer, texSize) {
  const W = 3.1, D = 2.15, T = 0.075, LH = 2.06, LT = 0.034, R = 0.13, BEV = 0.012;
  const laptop = new THREE.Group();
  const alu = new THREE.MeshPhysicalMaterial({
    color: cfg.colors.aluminium, metalness: 1, roughness: 0.34,
    anisotropy: 0.35, clearcoat: 0.12, clearcoatRoughness: 0.4,
  });

  // unibody base: rounded in plan, softly rounded edges
  const baseGeo = roundedSlab(W, D, R, T - BEV * 2, BEV);
  baseGeo.rotateX(-Math.PI / 2);
  const base = new THREE.Mesh(baseGeo, alu);
  base.position.y = T / 2;
  base.castShadow = base.receiveShadow = true;
  laptop.add(base);
  const top = T + 0.0004;

  // side ports (left): MagSafe + two USB-C
  const portMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.6 });
  [[-0.62, 0.11], [-0.4, 0.07], [-0.26, 0.07]].forEach(([z, len]) => {
    const p = new THREE.Mesh(new RoundedBoxGeometry(0.01, 0.024, len, 2, 0.004), portMat);
    p.position.set(-W / 2 + 0.002, T * 0.5, z);
    laptop.add(p);
  });

  // keyboard: caps (instanced) + legend overlay
  const KW = 2.6;
  const layout = keyLayout(KW);
  const kx0 = -KW / 2, kz0 = -D / 2 + 0.2;
  const capH = 0.013;
  const keyGeo = new RoundedBoxGeometry(1, capH, 1, 2, 0.0045);
  const keyMat = new THREE.MeshPhysicalMaterial({ color: cfg.colors.keys, roughness: 0.48, metalness: 0, clearcoat: 0.2, clearcoatRoughness: 0.6 });
  const keys = new THREE.InstancedMesh(keyGeo, keyMat, layout.keys.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  layout.keys.forEach((k, i) => {
    ps.set(kx0 + k.x + k.w / 2, top + capH / 2, kz0 + k.z + k.d / 2);
    sc.set(k.w, 1, k.d);
    m.compose(ps, q, sc);
    keys.setMatrixAt(i, m);
  });
  keys.receiveShadow = true;
  laptop.add(keys);
  const legends = new THREE.Mesh(
    new THREE.PlaneGeometry(KW, layout.depth),
    new THREE.MeshBasicMaterial({ map: legendTexture(layout, KW, renderer), transparent: true, opacity: 0.62, depthWrite: false }),
  );
  legends.rotation.x = -Math.PI / 2;
  legends.position.set(0, top + capH + 0.0006, kz0 + layout.depth / 2);
  laptop.add(legends);

  // speaker grilles either side of the keyboard
  const grilleTex = grilleTexture(renderer);
  [-1, 1].forEach((side) => {
    const g = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, layout.depth),
      new THREE.MeshBasicMaterial({ map: grilleTex, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    g.rotation.x = -Math.PI / 2;
    g.position.set(side * (KW / 2 + 0.115), top + 0.0003, kz0 + layout.depth / 2);
    laptop.add(g);
  });

  // large glass trackpad
  const padD = D / 2 - (kz0 + layout.depth) - 0.17;
  const pad = new THREE.Mesh(
    roundedPlane(1.5, padD, 0.05),
    new THREE.MeshPhysicalMaterial({ color: cfg.colors.aluminium, metalness: 0.6, roughness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.12 }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, top + 0.0002, kz0 + layout.depth + 0.075 + padD / 2);
  pad.receiveShadow = true;
  laptop.add(pad);
  // front thumb notch
  const notch = new THREE.Mesh(roundedPlane(0.42, 0.03, 0.014), new THREE.MeshStandardMaterial({ color: 0x4c4e51, metalness: 0.9, roughness: 0.45 }));
  notch.rotation.x = -Math.PI / 2;
  notch.position.set(0, top + 0.0002, D / 2 - 0.012);
  laptop.add(notch);

  // black hinge bar
  const hinge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, W - 0.62, 20),
    new THREE.MeshPhysicalMaterial({ color: 0x111113, metalness: 0.4, roughness: 0.35, clearcoat: 0.5 }),
  );
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, T + 0.004, -D / 2 + 0.035);
  laptop.add(hinge);

  // lid on the hinge; lidPivot.rotation.x = (90 - angle)°
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, T + 0.004, -D / 2 + 0.035);
  laptop.add(lidPivot);
  const lid = new THREE.Mesh(roundedSlab(W, LH, R, LT - 0.016, 0.008), alu);
  lid.position.set(0, LH / 2 + 0.02, -LT / 2);
  lid.castShadow = lid.receiveShadow = true;
  lidPivot.add(lid);

  // edge-to-edge black glass with thin bezels
  const bezel = new THREE.Mesh(
    roundedPlane(W - 0.03, LH - 0.03, R - 0.015),
    new THREE.MeshPhysicalMaterial({ color: 0x040405, roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
  );
  bezel.position.set(0, LH / 2 + 0.02, 0.0008);
  lidPivot.add(bezel);
  const sw = W - 0.14, sh = sw * 0.625;
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0x000000, emissive: 0xffffff, emissiveMap: canvasTexture(drawLaptopScreen(texSize), renderer),
    emissiveIntensity: 1, roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
  });
  screenMat.toneMapped = false;
  const screen = new THREE.Mesh(roundedPlane(sw, sh, 0.02), screenMat);
  const screenY = 0.02 + 0.075 + sh / 2;
  screen.position.set(0, screenY, 0.0016);
  lidPivot.add(screen);
  // camera in the black band above the picture (full-screen notch area)
  const cam = new THREE.Mesh(
    new THREE.CircleGeometry(0.013, 20),
    new THREE.MeshPhysicalMaterial({ color: 0x0b1020, roughness: 0.05, clearcoat: 1 }),
  );
  cam.position.set(0, screenY + sh / 2 + (LH + 0.02 - 0.03 - (screenY + sh / 2)) / 2, 0.0016);
  lidPivot.add(cam);

  const padZ = kz0 + layout.depth + 0.075 + padD / 2;
  const outlines = [
    { obj: laptop, pts: rectLoop(W, D, R, 'xz', [0, T, 0]) },
    { obj: laptop, pts: rectLoop(W, D, R, 'xz', [0, 0.004, 0]) },
    { obj: laptop, pts: rectLoop(KW, layout.depth, 0.03, 'xz', [0, top + capH, kz0 + layout.depth / 2]) },
    { obj: laptop, pts: rectLoop(1.5, padD, 0.05, 'xz', [0, top, padZ]) },
    { obj: lidPivot, pts: rectLoop(W, LH, R, 'xy', [0, LH / 2 + 0.02, 0.002]) },
    { obj: lidPivot, pts: rectLoop(sw, sh, 0.02, 'xy', [0, screenY, 0.003]) },
  ];
  return { group: laptop, lidPivot, screenMat, outlines };
}

function buildPhone(cfg, renderer, texSize) {
  const W = 0.72, H = 1.49, R = 0.115, DEP = 0.05, BEV = 0.016;
  const phone = new THREE.Group();
  const body = new THREE.Mesh(
    roundedSlab(W, H, R, DEP, BEV),
    new THREE.MeshPhysicalMaterial({ color: cfg.colors.titanium, metalness: 0.85, roughness: 0.3, clearcoat: 0.3 }),
  );
  body.castShadow = body.receiveShadow = true;
  phone.add(body);
  const front = body.geometry.boundingBox.max.z;

  const glass = new THREE.Mesh(
    roundedPlane(W - 0.012, H - 0.012, R - 0.006),
    new THREE.MeshPhysicalMaterial({ color: 0x030304, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }),
  );
  glass.position.z = front + 0.0006;
  phone.add(glass);

  const sw = W - 0.055, sh = H - 0.055;
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0x000000, emissive: 0xffffff, emissiveMap: canvasTexture(drawPhoneScreen(Math.round(texSize * 0.5)), renderer),
    emissiveIntensity: 1, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04,
  });
  screenMat.toneMapped = false;
  const screen = new THREE.Mesh(roundedPlane(sw, sh, R - 0.03), screenMat);
  screen.position.z = front + 0.0012;
  phone.add(screen);

  const notch = new THREE.Mesh(roundedPlane(0.25, 0.09, 0.035), new THREE.MeshBasicMaterial({ color: 0x030304 }));
  notch.position.set(0, sh / 2 - 0.01, front + 0.0018);
  phone.add(notch);

  // side buttons
  const btnMat = body.material;
  [[-1, 0.33, 0.12], [-1, 0.16, 0.12], [1, 0.22, 0.2]].forEach(([side, y, len]) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.014, len, 0.03, 2, 0.006), btnMat);
    b.position.set(side * (W / 2 + 0.004), y, 0);
    phone.add(b);
  });
  const outlines = [
    { obj: phone, pts: rectLoop(W, H, R, 'xy', [0, 0, front]) },
    { obj: phone, pts: rectLoop(W, H, R, 'xy', [0, 0, -front]) },
    { obj: phone, pts: rectLoop(sw, sh, R - 0.03, 'xy', [0, 0, front + 0.002]) },
  ];
  const materials = [body.material, glass.material, screenMat, notch.material];
  return { group: phone, screenMat, outlines, materials };
}

function buildCard(kind, width, renderer, texSize) {
  const { canvas, aspect } = drawCard(kind, Math.round(texSize * 0.6));
  const w = width, h = width / aspect;
  const card = new THREE.Group();
  const edge = new THREE.MeshPhysicalMaterial({
    color: 0xd9d9d6, roughness: 0.35, metalness: 0, clearcoat: 0.6,
  });
  const body = new THREE.Mesh(roundedSlab(w, h, 0.075, 0.008, 0.007), edge);
  body.castShadow = true;
  card.add(body);
  const face = new THREE.Mesh(
    roundedPlane(w - 0.004, h - 0.004, 0.072),
    new THREE.MeshPhysicalMaterial({
      map: canvasTexture(canvas, renderer), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.25,
    }),
  );
  face.position.z = body.geometry.boundingBox.max.z + 0.0006;
  card.add(face);
  const outlines = [{ obj: card, pts: rectLoop(w, h, 0.075, 'xy', [0, 0, face.position.z + 0.002], 0.2) }];
  return { group: card, materials: [edge, face.material], outlines };
}

/**
 * @param {{canvas: HTMLCanvasElement, mobile?: boolean, reducedMotion?: boolean}} opts
 */
export function createDeviceScene({ canvas, mobile = false, reducedMotion = false }) {
  const cfg = DIGITAL_CONFIG;
  const tier = mobile ? cfg.mobile : cfg.desktop;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, tier.dpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = tier.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xf3f1ea, 0x0b0c0b, 0.35);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-3.5, 6.5, 5.5);
  key.castShadow = tier.shadows;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -4;
  key.shadow.camera.right = key.shadow.camera.top = 4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 20;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key);
  // Faint lime rim from behind: the site's accent, kept very low.
  const rim = new THREE.DirectionalLight(cfg.colors.lime, 0.08);
  rim.position.set(-5, 2, -6);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(cfg.camera.fov, 1, 0.1, 60);
  const target = new THREE.Vector3(...cfg.camera.target);

  // ---- objects ----
  const stage = new THREE.Group();
  scene.add(stage);
  const laptop = buildLaptop(cfg, renderer, tier.tex);
  const phone = buildPhone(cfg, renderer, tier.tex);
  const cards = {
    order: buildCard('order', 1.36, renderer, tier.tex),
    message: buildCard('message', 1.55, renderer, tier.tex),
    sales: buildCard('sales', 1.2, renderer, tier.tex),
  };
  const items = {
    laptop: { obj: laptop.group },
    phone: { obj: phone.group, mats: phone.materials },
    order: { obj: cards.order.group, mats: cards.order.materials },
    message: { obj: cards.message.group, mats: cards.message.materials },
    sales: { obj: cards.sales.group, mats: cards.sales.materials },
  };
  for (const [name, it] of Object.entries(items)) {
    it.rest = cfg.poses[name];
    // entrance offsets, tweened back to zero by GSAP
    it.anim = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, s: 1, o: 1 };
    stage.add(it.obj);
  }
  const lid = { angle: cfg.lidAngle };
  const screens = { glow: 1 };

  // ---- Transition state (scroll-linked mode only) ----
  // light: scene lighting 0..1 (devices emerge from darkness)
  // lines: travel progress of the outline lines, lineAlpha: their opacity
  const flow = { light: 1, lines: 1, lineAlpha: 0 };
  const lightBase = { hemi: hemi.intensity, key: key.intensity, rim: rim.intensity, env: scene.environmentIntensity };
  let lines = null; // built lazily: only the scroll-linked transition uses them

  // ---- state ----
  let reduced = reducedMotion;
  let visible = true;
  let raf = 0;
  let lastT = 0;
  let tweening = 0;
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  let holdTimer = 0;
  let scroll = 0.5;
  let entrance = null;
  let entered = false;

  function applyPoses() {
    const P = cfg.parallax;
    for (const it of Object.values(items)) {
      const { p, r, depth } = it.rest, a = it.anim, d = depth;
      it.obj.position.set(
        p[0] + a.px + par.x * P.shift * d,
        p[1] + a.py + par.y * P.shift * d * 0.7,
        p[2] + a.pz,
      );
      it.obj.rotation.set(
        r[0] + a.rx - par.y * P.rotX * d,
        r[1] + a.ry + par.x * P.rotY * d,
        r[2] + a.rz,
      );
      it.obj.scale.setScalar(a.s);
      if (it.mats) {
        // Transparent only while fading, so settled cards sort and shade normally.
        const fading = a.o < 0.999;
        for (const mt of it.mats) {
          if (mt.transparent !== fading) { mt.transparent = fading; mt.needsUpdate = true; }
          mt.opacity = a.o;
        }
      }
    }
    laptop.lidPivot.rotation.x = (90 - lid.angle) * DEG;
    laptop.screenMat.emissiveIntensity = screens.glow;
    phone.screenMat.emissiveIntensity = screens.glow;
    const L = flow.light;
    hemi.intensity = lightBase.hemi * L;
    key.intensity = lightBase.key * L;
    rim.intensity = lightBase.rim * L;
    scene.environmentIntensity = lightBase.env * L;
    if (lines) updateLines();
    const s = reduced ? 0 : scroll - 0.5;
    stage.rotation.y = -s * cfg.scroll.rotY;
    stage.position.y = -s * cfg.scroll.lift;
  }

  // Time-based easing so the feel is identical at 60 and 120 Hz.
  const ease = (k, dt) => 1 - Math.pow(1 - k, dt * 60);
  function updateParallax(dt) {
    const k = ease(cfg.parallax.follow, dt);
    par.x += (par.tx - par.x) * k;
    par.y += (par.ty - par.y) * k;
    const moving = Math.abs(par.tx - par.x) > 0.0005 || Math.abs(par.ty - par.y) > 0.0005;
    if (!moving) { par.x = par.tx; par.y = par.ty; }
    return moving;
  }

  function frame(t) {
    raf = 0;
    const gap = (t - lastT) / 1000;
    const dt = !lastT || gap > 0.1 ? 1 / 60 : Math.min(gap, 0.25);
    lastT = t;
    const moving = updateParallax(dt);
    applyPoses();
    renderer.render(scene, camera);
    if (moving || tweening > 0) invalidate();
  }

  function invalidate() {
    if (!raf && visible) raf = requestAnimationFrame(frame);
  }

  function frameCamera(width, height) {
    const aspect = width / height;
    camera.aspect = aspect;
    const C = cfg.camera;
    const vf = C.fov * DEG;
    const hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
    // Fit the composition's half-width and half-height (it is wider than tall).
    const halfW = mobile ? C.halfWMobile : C.halfW; // a little side margin on phones
    const dist = Math.max(halfW / Math.tan(hf / 2), C.halfH / Math.tan(vf / 2));
    camera.position.set(target.x, target.y + Math.sin(C.elevation) * dist, target.z + Math.cos(C.elevation) * dist);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }

  // ---- Outline lines: the Hero's diamond wall re-forming as the devices ----
  // Every segment starts as one edge of a small lime diamond in a loose wall
  // (the Hero's visual language) above the composition, and travels to an
  // edge of the real laptop/phone/card outline at its rest pose.
  function buildLines() {
    const keep = { ...flow };
    setFinal();
    applyPoses();
    stage.updateMatrixWorld(true);
    const toStage = (obj, p) => stage.worldToLocal(obj.localToWorld(p.clone()));
    const segs = [];
    const groups = [laptop.outlines, phone.outlines, cards.order.outlines, cards.message.outlines, cards.sales.outlines];
    for (const g of groups) {
      for (const o of g) {
        for (let i = 0; i < o.pts.length; i++) {
          segs.push([toStage(o.obj, o.pts[i]), toStage(o.obj, o.pts[(i + 1) % o.pts.length])]);
        }
      }
    }
    const S = segs.length;
    const start = new Float32Array(S * 6), target = new Float32Array(S * 6), delay = new Float32Array(S);
    let minX = Infinity, maxX = -Infinity;
    for (const [a] of segs) { minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x); }
    // Four consecutive outline segments form one wall diamond. Each diamond
    // sits on the wall directly above the part of the device it becomes, so
    // the lines fall into place along short, roughly parallel paths.
    const GX = 0.46, GY = 0.3, taken = new Set();
    const cellPos = [];
    for (let c = 0; c * 4 < S; c++) {
      let mx = 0, my = 0, n = 0;
      for (let i = c * 4; i < Math.min(S, c * 4 + 4); i++) {
        const [a, b] = segs[i];
        mx += a.x + b.x; my += a.y + b.y; n += 2;
      }
      mx /= n; my /= n;
      let row = Math.round((1.75 + (my + 1.3) * 0.45) / GY);
      let col = Math.round((mx * 1.12) / GX - (row % 2) * 0.5);
      for (let k = 0; taken.has(`${row},${col}`) && k < 40; k++) {
        // nearest free spot: alternate sideways, then up a row
        const off = ((k >> 1) + 1) * (k % 2 ? -1 : 1);
        if (!taken.has(`${row},${col + off}`)) { col += off; break; }
        if (k % 6 === 5) row += 1;
      }
      taken.add(`${row},${col}`);
      cellPos.push([(col + (row % 2) * 0.5) * GX, row * GY]);
    }
    segs.forEach(([a, b], i) => {
      target.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
      const c = i >> 2, e = i & 3;
      const h1 = hash1(c * 1.7), h2 = hash1(c * 3.1 + 2), h3 = hash1(c * 5.3 + 7);
      const [cx, cy] = cellPos[c], cz = -1.5 + h1 * 0.6;
      const sz = 0.13 * (0.8 + h2 * 0.45), rot = (h3 - 0.5) * 0.5;
      const v = (k) => [Math.cos(rot + (k * Math.PI) / 2 + Math.PI / 2) * sz, Math.sin(rot + (k * Math.PI) / 2 + Math.PI / 2) * sz];
      const [x0, y0] = v(e), [x1, y1] = v(e + 1);
      start.set([cx + x0, cy + y0, cz, cx + x1, cy + y1, cz], i * 6);
      // sweep left → right across the composition, slightly irregular
      delay[i] = 0.5 * ((a.x - minX) / (maxX - minX || 1)) + 0.1 * h1;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * 6), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(S * 6), 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const mesh = new THREE.LineSegments(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    stage.add(mesh);
    lines = { mesh, start, target, delay, S, last: -1 };
    Object.assign(flow, keep);
  }

  const limeC = new THREE.Color(cfg.colors.lime), whiteC = new THREE.Color(0xf3f1ea);
  function updateLines() {
    const { mesh, start, target, delay, S } = lines;
    mesh.material.opacity = flow.lineAlpha * 0.8;
    mesh.visible = flow.lineAlpha > 0.002;
    if (!mesh.visible || lines.last === flow.lines) return;
    lines.last = flow.lines;
    const pos = mesh.geometry.attributes.position.array, col = mesh.geometry.attributes.color.array;
    for (let i = 0; i < S; i++) {
      let t = (flow.lines - delay[i]) / 0.36;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const e = t * t * (3 - 2 * t);
      const arc = Math.sin(Math.PI * e) * 0.18; // a gentle bow toward the viewer while travelling
      for (let k = 0; k < 6; k++) {
        const j = i * 6 + k;
        pos[j] = start[j] + (target[j] - start[j]) * e + (k % 3 === 2 ? arc : 0);
      }
      const r = limeC.r + (whiteC.r - limeC.r) * e, g = limeC.g + (whiteC.g - limeC.g) * e, b = limeC.b + (whiteC.b - limeC.b) * e;
      for (let k = 0; k < 2; k++) { const j = i * 6 + k * 3; col[j] = r; col[j + 1] = g; col[j + 2] = b; }
    }
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.attributes.color.needsUpdate = true;
  }

  /**
   * Scroll-linked entrance (0 → 1), for the Hero → Intro → Digital
   * Experience flow. Lines draw the devices, the laptop emerges from the
   * dark and opens, then the phone and the cards follow. The caller scrubs
   * it with ScrollTrigger, so it reverses with the scroll.
   */
  function buildScrollTimeline() {
    if (!lines) buildLines();
    stage.visible = true;
    entered = true; // the one-time entrance is not used in this mode
    const zero = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, s: 1, o: 1 };
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' }, onUpdate: invalidate });
    // 1–3: lines appear as the wall, then travel into the outlines
    tl.fromTo(flow, { lineAlpha: 0 }, { lineAlpha: 1, duration: 0.1 }, 0.0);
    tl.fromTo(flow, { lines: 0 }, { lines: 1, duration: 0.56 }, 0.02);
    // 4: the laptop emerges from the dark and opens
    tl.fromTo(flow, { light: 0 }, { light: 1, duration: 0.32, ease: 'power1.inOut' }, 0.3);
    tl.fromTo(items.laptop.anim, { px: 0, py: -0.3, pz: -0.8, rx: 0.2, ry: -0.28, rz: 0.05, s: 0.95, o: 1 },
      { ...zero, duration: 0.34, ease: 'power2.out' }, 0.26);
    tl.fromTo(lid, { angle: 8 }, { angle: cfg.lidAngle, duration: 0.24, ease: 'power2.inOut' }, 0.34);
    tl.fromTo(screens, { glow: 0 }, { glow: 1, duration: 0.14, ease: 'power1.out' }, 0.56);
    // lines hand over to the solid devices
    tl.to(flow, { lineAlpha: 0, duration: 0.24, ease: 'power1.in' }, 0.56);
    // 5: phone, then the cards one after another
    tl.fromTo(items.phone.anim, { px: -1.7, py: -0.3, pz: 0.7, rx: -0.2, ry: 0.85, rz: 0.35, s: 1, o: 0 },
      { ...zero, duration: 0.24, ease: 'power2.out' }, 0.5);
    [['order', 0.6], ['message', 0.66], ['sales', 0.72]].forEach(([n, at]) => {
      const f = from[n];
      tl.fromTo(items[n].anim, { px: f.px * 0.5, py: f.py * 0.5, pz: f.pz * 0.5, rx: f.rx * 0.6, ry: f.ry * 0.6, rz: f.rz * 0.6, s: 0.8, o: 0 },
        { ...zero, duration: 0.22, ease: 'power2.out' }, at);
    });
    // 6: settled by the end
    tl.set({}, {}, 1);
    return tl;
  }

  // ---- entrance choreography ----
  const from = {
    laptop: { px: 0.9, py: -3.0, pz: -4.2, rx: 1.25, ry: -1.9, rz: 0.55, s: 0.8 },
    phone: { px: -4.6, py: -0.9, pz: 2.0, rx: -0.6, ry: 2.1, rz: 0.95 },
    order: { px: -2.4, py: 0.8, pz: -3.8, rx: 0.9, ry: 1.7, rz: -0.5, s: 0.55, o: 0 },
    message: { px: 0.9, py: 2.4, pz: -4.4, rx: -1.3, ry: -0.9, rz: 0.6, s: 0.55, o: 0 },
    sales: { px: 2.7, py: -1.6, pz: 2.6, rx: 0.7, ry: -1.6, rz: -0.8, s: 0.55, o: 0 },
  };
  function buildEntrance() {
    const tl = gsap.timeline({
      paused: true,
      defaults: { overwrite: 'auto' },
      onStart: () => { tweening++; stage.visible = true; invalidate(); },
      onComplete: () => { tweening = Math.max(0, tweening - 1); entered = true; invalidate(); },
      onUpdate: invalidate,
    });
    tl.fromTo(items.laptop.anim, from.laptop, { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, s: 1, duration: 1.2, ease: 'expo.out' }, 0);
    tl.fromTo(lid, { angle: 4 }, { angle: cfg.lidAngle, duration: 0.85, ease: 'power3.inOut' }, 0.18);
    tl.fromTo(screens, { glow: 0 }, { glow: 1, duration: 0.45, ease: 'power2.out' }, 0.62);
    tl.fromTo(items.phone.anim, from.phone, { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, duration: 1.05, ease: 'expo.out' }, 0.22);
    ['order', 'message', 'sales'].forEach((n, i) => {
      tl.fromTo(items[n].anim, from[n], {
        px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, s: 1, o: 1, duration: 0.95, ease: 'expo.out',
      }, 0.4 + i * 0.09);
    });
    return tl;
  }
  function setStart() {
    for (const [n, f] of Object.entries(from)) Object.assign(items[n].anim, { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, s: 1, o: 1 }, f);
    lid.angle = 4;
    screens.glow = 0;
    stage.visible = false;
  }
  function setFinal() {
    flow.light = 1;
    flow.lines = 1;
    flow.lineAlpha = 0;
    for (const it of Object.values(items)) Object.assign(it.anim, { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, s: 1, o: 1 });
    lid.angle = cfg.lidAngle;
    screens.glow = 1;
    stage.visible = true;
    entered = true;
  }

  if (reduced) setFinal(); else setStart();

  return {
    /** Scroll-linked entrance timeline (see buildScrollTimeline). */
    scrollTimeline: () => buildScrollTimeline(),
    /** Play the entrance once (no-op if already played or reduced motion). */
    playEntrance() {
      if (entered || reduced) { invalidate(); return; }
      if (!entrance) entrance = buildEntrance();
      entrance.play();
    },
    /** Pointer in normalised coords (-1..1). Returns to rest after a short hold. */
    pointerMove(nx, ny) {
      if (reduced) return;
      par.tx = THREE.MathUtils.clamp(nx, -1, 1);
      par.ty = THREE.MathUtils.clamp(ny, -1, 1);
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { par.tx = 0; par.ty = 0; invalidate(); }, cfg.parallax.hold);
      invalidate();
    },
    pointerLeave() {
      clearTimeout(holdTimer);
      par.tx = 0; par.ty = 0;
      invalidate();
    },
    /** Scroll progress of the section through the viewport, 0..1. */
    setScroll(p) {
      if (Math.abs(p - scroll) < 1e-4) return;
      scroll = p;
      if (!reduced) invalidate();
    },
    setReducedMotion(on) {
      reduced = on;
      if (on) {
        if (entrance) entrance.progress(1).kill();
        entrance = null;
        tweening = 0;
        clearTimeout(holdTimer);
        par.x = par.y = par.tx = par.ty = 0;
        setFinal();
      }
      invalidate();
    },
    /**
     * Canvas size, plus the stage rectangle inside it (fx, fy, fw, fh).
     * The camera is framed on the stage; the canvas may extend past it
     * (bleed) so cards near the edge are never clipped.
     */
    resize(cw, ch, fx = 0, fy = 0, fw = cw, fh = ch) {
      if (!cw || !ch || !fw || !fh) return;
      renderer.setSize(cw, ch, false);
      frameCamera(fw, fh);
      camera.setViewOffset(fw, fh, -fx, -fy, cw, ch);
      invalidate();
    },
    setVisible(v) {
      visible = v;
      if (v) invalidate();
    },
    get reducedMotion() { return reduced; },
    get animating() { return tweening > 0 || raf !== 0; },
    get entered() { return entered; },
    dispose() {
      cancelAnimationFrame(raf);
      clearTimeout(holdTimer);
      entrance?.kill();
      scene.traverse((o) => {
        o.geometry?.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const mt of mats) { mt.map?.dispose(); mt.emissiveMap?.dispose(); mt.dispose(); }
      });
      envRT.dispose();
      renderer.dispose();
    },
    // Testing hooks: drive time manually (hidden panes pause rAF).
    _debug: {
      scene, camera, renderer, items, par, lid, screens, cfg,
      get entrance() { return entrance; },
      step(dt = 1 / 60) { const m = updateParallax(dt); applyPoses(); renderer.render(scene, camera); return m; },
      render() { applyPoses(); renderer.render(scene, camera); },
      setFinal, setStart, frameCamera,
    },
  };
}
