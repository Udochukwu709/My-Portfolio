// Creative Technology devices, in decimetres (1 unit = 10 cm):
//   laptop — MacBook-style 13" (30.4 × 21.5 cm), adapted from the Digital
//            Experience builder (that file is not modified), with keys that
//            can be pressed individually;
//   tablet — portrait tablet with black bezel and a thin metal band;
//   stylus — pencil-style stylus (16.6 cm, 8.9 mm), white, cone tip.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function roundedRectShape(w, h, r) {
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
export function roundedPlane(w, h, r, segments = 10) {
  const g = new THREE.ShapeGeometry(roundedRectShape(w, h, r), segments);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  return g;
}
function roundedSlab(w, h, r, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(roundedRectShape(w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel)), {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12,
  });
  g.center();
  return g;
}
export function canvasTexture(canvas, renderer) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

// ---- Laptop -----------------------------------------------------------------
const KEY_ROWS = [
  { h: 0.55, keys: [['esc', 1.5], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, 1]), ['', 1]] },
  { h: 1, keys: [['`', 1], ...'1234567890'.split('').map((c) => [c, 1]), ['-', 1], ['=', 1], ['delete', 1.5]] },
  { h: 1, keys: [['tab', 1.5], ...'QWERTYUIOP[]\\'.split('').map((c) => [c, 1])] },
  { h: 1, keys: [['caps lock', 1.8], ...'ASDFGHJKL;\''.split('').map((c) => [c, 1]), ['return', 1.7]] },
  { h: 1, keys: [['shift', 2.3], ...'ZXCVBNM,./'.split('').map((c) => [c, 1]), ['shift', 2.2]] },
  { h: 1, keys: [['fn', 1], ['control', 1], ['option', 1], ['command', 1.25], ['', 5], ['command', 1.25], ['option', 1], ['◀', 1], ['▲▼', 1], ['▶', 1]] },
];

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
  const px = 2048 / width;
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
      ctx.textAlign = 'left';
      ctx.fillText(k.label, (k.x + k.w * 0.1) * px, (k.z + k.d * 0.75) * px);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(k.label, (k.x + k.w / 2) * px, (k.z + k.d / 2) * px);
    }
  }
  return canvasTexture(c, renderer);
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

export function buildLaptop({ renderer, screenCanvas, colors }) {
  const W = 3.04, D = 2.15, T = 0.11, LH = 1.97, LT = 0.045, R = 0.12, BEV = 0.014;
  const group = new THREE.Group();
  const alu = new THREE.MeshPhysicalMaterial({
    color: colors.aluminium, metalness: 1, roughness: 0.38, anisotropy: 0.3, clearcoat: 0.1, clearcoatRoughness: 0.45,
  });
  const base = new THREE.Mesh((() => { const g = roundedSlab(W, D, R, T - BEV * 2, BEV); g.rotateX(-Math.PI / 2); return g; })(), alu);
  base.position.y = T / 2;
  base.castShadow = base.receiveShadow = true;
  group.add(base);
  const top = T + 0.0004;

  // keyboard well (slightly darker recess)
  const KW = 2.6;
  const layout = keyLayout(KW);
  const kx0 = -KW / 2, kz0 = -D / 2 + 0.2;
  const well = new THREE.Mesh(roundedPlane(KW + 0.04, layout.depth + 0.04, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x2a2b2e, metalness: 0.6, roughness: 0.6 }));
  well.rotation.x = -Math.PI / 2;
  well.position.set(0, top + 0.0002, kz0 + layout.depth / 2);
  well.receiveShadow = true;
  group.add(well);

  // keys: instanced; each can be pressed (travel 1 mm)
  const capH = 0.016, travel = 0.009;
  const keyGeo = new RoundedBoxGeometry(1, capH, 1, 2, 0.005);
  const keyMat = new THREE.MeshPhysicalMaterial({ color: colors.keys, roughness: 0.5, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.6 });
  const keys = new THREE.InstancedMesh(keyGeo, keyMat, layout.keys.length);
  keys.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  keys.receiveShadow = true;
  keys.castShadow = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const keyInfo = layout.keys.map((k, i) => {
    const c = new THREE.Vector3(kx0 + k.x + k.w / 2, top + capH / 2, kz0 + k.z + k.d / 2);
    ps.copy(c);
    sc.set(k.w, 1, k.d);
    m.compose(ps, q, sc);
    keys.setMatrixAt(i, m);
    return { label: k.label, center: c, w: k.w, d: k.d, press: 0 };
  });
  group.add(keys);
  const legendMat = new THREE.MeshBasicMaterial({ map: legendTexture(layout, KW, renderer), transparent: true, opacity: 0.6, depthWrite: false });
  const legends = new THREE.Mesh(new THREE.PlaneGeometry(KW, layout.depth), legendMat);
  legends.rotation.x = -Math.PI / 2;
  legends.position.set(0, top + capH + 0.0006, kz0 + layout.depth / 2);
  group.add(legends);

  function setKey(i, press) {
    const k = keyInfo[i];
    if (!k || k.press === press) return;
    k.press = press;
    ps.copy(k.center); ps.y -= travel * press;
    sc.set(k.w, 1, k.d);
    m.compose(ps, q, sc);
    keys.setMatrixAt(i, m);
    keys.instanceMatrix.needsUpdate = true;
  }
  /** Index of the key under a point (laptop space, x/z), or -1. */
  function keyAt(x, z) {
    let best = -1, bd = Infinity;
    keyInfo.forEach((k, i) => {
      const dx = Math.abs(x - k.center.x) - k.w / 2, dz = Math.abs(z - k.center.z) - k.d / 2;
      const d = Math.max(dx, dz);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  const grilleTex = grilleTexture(renderer);
  [-1, 1].forEach((side) => {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(0.15, layout.depth),
      new THREE.MeshBasicMaterial({ map: grilleTex, transparent: true, opacity: 0.5, depthWrite: false }));
    g.rotation.x = -Math.PI / 2;
    g.position.set(side * (KW / 2 + 0.115), top + 0.0003, kz0 + layout.depth / 2);
    group.add(g);
  });

  const padD = D / 2 - (kz0 + layout.depth) - 0.17;
  const pad = new THREE.Mesh(roundedPlane(1.5, padD, 0.05),
    new THREE.MeshPhysicalMaterial({ color: colors.aluminium, metalness: 0.6, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, top + 0.0002, kz0 + layout.depth + 0.075 + padD / 2);
  pad.receiveShadow = true;
  group.add(pad);

  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, W - 0.62, 20),
    new THREE.MeshPhysicalMaterial({ color: 0x111113, metalness: 0.4, roughness: 0.35, clearcoat: 0.5 }));
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, T + 0.004, -D / 2 + 0.04);
  group.add(hinge);

  // lid: lidPivot.rotation.x = (90 - angle)° — 90° upright, > 90° leaning back
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, T + 0.004, -D / 2 + 0.04);
  group.add(lidPivot);
  const lid = new THREE.Mesh(roundedSlab(W, LH, R, LT - 0.016, 0.008), alu);
  lid.position.set(0, LH / 2 + 0.02, -LT / 2);
  lid.castShadow = lid.receiveShadow = true;
  lidPivot.add(lid);
  const bezel = new THREE.Mesh(roundedPlane(W - 0.03, LH - 0.03, R - 0.015),
    new THREE.MeshPhysicalMaterial({ color: 0x040405, roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }));
  bezel.position.set(0, LH / 2 + 0.02, 0.0008);
  lidPivot.add(bezel);
  const sw = W - 0.14, sh = sw * 0.625;
  const screenTex = canvasTexture(screenCanvas, renderer);
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0x000000, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 1,
    roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
  });
  screenMat.toneMapped = false;
  const screen = new THREE.Mesh(roundedPlane(sw, sh, 0.02), screenMat);
  const screenY = 0.02 + 0.075 + sh / 2;
  screen.position.set(0, screenY, 0.0016);
  lidPivot.add(screen);

  return {
    group, lidPivot, screenTex, screenMat, keys: keyInfo, setKey, keyAt,
    dims: { W, D, T, top: top + capH, travel, kz0, kdepth: layout.depth, KW },
    materials: [alu, keyMat, legendMat, screenMat],
  };
}

// ---- Tablet -----------------------------------------------------------------
export function buildTablet({ renderer, screenCanvas, aspect, colors }) {
  // Portrait, proportions from the artwork. Screen aspect matches the canvas.
  const SH = 2.14, SW = SH * aspect, BZ = 0.085;
  const W = SW + BZ * 2, H = SH + BZ * 2, T = 0.062, R = 0.16;
  const group = new THREE.Group();
  const metal = new THREE.MeshPhysicalMaterial({ color: colors.tabletBody, metalness: 1, roughness: 0.35, clearcoat: 0.2 });
  const body = new THREE.Mesh((() => { const g = roundedSlab(W, H, R, T - 0.02, 0.01); g.rotateX(-Math.PI / 2); return g; })(), metal);
  body.position.y = T / 2;
  body.castShadow = body.receiveShadow = true;
  group.add(body);
  const glass = new THREE.Mesh(roundedPlane(W - 0.012, H - 0.012, R - 0.006),
    new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }));
  glass.rotation.x = -Math.PI / 2;
  glass.position.y = T + 0.0006;
  glass.receiveShadow = true;
  group.add(glass);
  const screenTex = canvasTexture(screenCanvas, renderer);
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0x000000, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 0.94,
    roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06,
  });
  screenMat.toneMapped = false;
  const screen = new THREE.Mesh(roundedPlane(SW, SH, 0.09), screenMat);
  screen.rotation.x = -Math.PI / 2;
  screen.position.y = T + 0.0012;
  screen.receiveShadow = true;
  group.add(screen);
  // The screen glows, so lighting can't darken it: a shadow-only layer just
  // above it lets the hand and stylus cast their shadows onto the display.
  const screenShadow = new THREE.Mesh(roundedPlane(SW, SH, 0.09), new THREE.ShadowMaterial({ opacity: 0.28, depthWrite: false }));
  screenShadow.rotation.x = -Math.PI / 2;
  screenShadow.position.y = T + 0.0016;
  screenShadow.receiveShadow = true;
  screenShadow.renderOrder = 1;
  group.add(screenShadow);
  // front camera dot on the top bezel
  const cam = new THREE.Mesh(new THREE.CircleGeometry(0.014, 16), new THREE.MeshPhysicalMaterial({ color: 0x0b1020, clearcoat: 1, roughness: 0.05 }));
  cam.rotation.x = -Math.PI / 2;
  cam.position.set(0, T + 0.0014, -H / 2 + BZ / 2);
  group.add(cam);

  /** Screen (u, v) → tablet-space point on the glass. */
  const uvToLocal = (u, v, out = new THREE.Vector3()) => out.set((u - 0.5) * SW, T + 0.0012, (v - 0.5) * SH);
  return { group, screenTex, screenMat, uvToLocal, dims: { W, H, T, SW, SH }, materials: [metal, screenMat] };
}

// ---- Stylus -----------------------------------------------------------------
/** Built along +Y from the tip (y = 0) to the end (y = L). */
export function buildStylus() {
  const L = 1.66, Rr = 0.0445, TIP = 0.13;
  const group = new THREE.Group();
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf1f1ee, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(Rr, Rr, L - TIP - 0.02, 32, 1), white);
  barrel.position.y = TIP + (L - TIP - 0.02) / 2;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(Rr, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), white);
  cap.scale.y = 0.45;
  cap.position.y = L - 0.02;
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(Rr, 0.011, TIP - 0.018, 32, 1), white);
  cone.position.y = 0.018 + (TIP - 0.018) / 2;
  const nib = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 10), new THREE.MeshPhysicalMaterial({ color: 0xb9bbbd, roughness: 0.4 }));
  nib.position.y = 0.011;
  const nibNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 16), nib.material);
  nibNeck.position.y = 0.017;
  for (const o of [barrel, cap, cone, nib, nibNeck]) { o.castShadow = true; group.add(o); }
  return { group, length: L, radius: Rr, materials: [white, nib.material] };
}
