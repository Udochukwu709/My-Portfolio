// Visual treatments for the handshake hands, matching motion.png:
//  - halftone: screen-space dot screen whose dot size follows the lit surface
//  - quad mesh: the model's edges with the triangle diagonals removed, so the
//    surface reads as the quad grid of the original wireframe hand
//  - occluder: depth-only pass so lines behind a hand stay hidden

import * as THREE from 'three';

/** Halftone dots: lit like a Lambert surface, printed as a rotated dot screen. */
export function halftoneMaterial({ ink = 0xbdbdbd, cell = 5.5, gain = 1.15, tone = 0x9a9a9a } = {}) {
  const mat = new THREE.MeshLambertMaterial({ color: tone, transparent: true });
  mat.userData.uniforms = {
    uInk: { value: new THREE.Color(ink) },
    uCell: { value: cell },
    uGain: { value: gain },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mat.userData.uniforms);
    // vSurf: bind-pose position, so the skin texture sticks to the surface.
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vSurf;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `uniform vec3 uInk;
        uniform float uCell;
        uniform float uGain;
        varying vec3 vSurf;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float vnoise(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        void main() {`
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float lum = clamp(dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)) * uGain, 0.0, 1.0);
        // Skin mottling, like the tonal patches in the printed artwork.
        float n = vnoise(vSurf * 55.0) * 0.6 + vnoise(vSurf * 140.0) * 0.4;
        lum = smoothstep(0.06, 0.95, lum * (0.72 + 0.5 * n));
        vec2 p = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (gl_FragCoord.xy / uCell);
        float d = length(fract(p) - 0.5);
        float r = 0.6 * sqrt(lum);
        float aa = fwidth(d) * 0.8;
        float a = 1.0 - smoothstep(r - aa, r + aa, d);
        if (a < 0.03) discard;
        gl_FragColor = vec4(uInk, a);`
      );
  };
  mat.customProgramCacheKey = () => 'halftone-v2';
  return mat;
}

/**
 * Forearm for the wrist-ended hand model: an elliptical, slightly tapered
 * tube parented to the wrist joint (joint space: +Z runs toward the elbow,
 * X across the hand, Y through it).
 * Returns { group, solid } — solid is a Mesh for a surface material, and a
 * depth-only twin is always included so the arm hides lines behind it.
 */
export function createForearm(wristBone, { length = 0.26, width = 0.056, thickness = 0.036, start = -0.004, flare = 1.22, rings = 9, sides = 16, wire = null } = {}) {
  const geo = new THREE.CylinderGeometry(0.5, flare * 0.5, length, sides, rings, true);
  geo.rotateX(-Math.PI / 2);              // axis along Z; top (wrist end) at -Z
  geo.translate(0, 0, start + length / 2);
  geo.scale(width, thickness, 1);

  const group = new THREE.Group();
  const solid = new THREE.Mesh(geo);
  solid.frustumCulled = false;
  const depth = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
  depth.renderOrder = -1;
  group.add(depth, solid);

  if (wire) {
    // Rings and long lines only (no diagonals), matching the quad grid.
    const pos = geo.attributes.position;
    const idx = [];
    const cols = sides + 1;
    for (let r = 0; r <= rings; r++) {
      for (let s = 0; s < sides; s++) {
        const a = r * cols + s;
        idx.push(a, a + 1);                       // ring
        if (r < rings) idx.push(a, a + cols);     // long line
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', pos);
    lg.setIndex(idx);
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: wire.color, transparent: true, opacity: wire.opacity }));
    lines.renderOrder = 1;
    group.add(lines);
    solid.visible = false;
  }

  wristBone.add(group);
  return { group, solid };
}

/** Grid lines from the model's UV layout (experimental comparison). */
export function uvGridMaterial({ ink = 0xe6e6e6, lines = 28 } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color: ink, transparent: true, side: THREE.FrontSide });
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLines = { value: lines };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uLines;\nvoid main() {')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        vec2 g = vUv * uLines;
        vec2 w = fwidth(g);
        vec2 l = abs(fract(g - 0.5) - 0.5) / max(w, 1e-4);
        float a = 1.0 - min(min(l.x, l.y), 1.0);
        if (a < 0.05) discard;
        gl_FragColor.a *= a;`
      );
  };
  return mat;
}

/** Depth-only twin of a skinned mesh: hides lines that sit behind a hand. */
export function createOccluder(mesh) {
  const occ = new THREE.SkinnedMesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({
      colorWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 2,
    })
  );
  occ.bind(mesh.skeleton, mesh.bindMatrix);
  occ.frustumCulled = false;
  occ.renderOrder = -1;
  mesh.parent.add(occ);
  occ.position.copy(mesh.position);
  occ.quaternion.copy(mesh.quaternion);
  occ.scale.copy(mesh.scale);
  return occ;
}

/**
 * Quad-style wireframe for a skinned mesh. Triangle diagonals (the longest
 * edge shared by two nearly coplanar triangles) are dropped, leaving the
 * quad grid. Skinning is evaluated on the CPU each frame (1.4k vertices).
 */
export function createQuadWire(mesh, { color = 0xe8e8e8, opacity = 0.9, flatness = 0.94, diagonalOpacity = 0 } = {}) {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const index = geo.index.array;

  // Weld vertices split by UV seams so edges are matched by position.
  const key = (i) => `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
  const canon = new Int32Array(pos.count);
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    if (!seen.has(k)) seen.set(k, i);
    canon[i] = seen.get(k);
  }

  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const triNormal = [];
  const edges = new Map(); // "i_j" -> { i, j, tris: [], len }
  for (let t = 0; t < index.length; t += 3) {
    const v = [canon[index[t]], canon[index[t + 1]], canon[index[t + 2]]];
    a.fromBufferAttribute(pos, v[0]); b.fromBufferAttribute(pos, v[1]); c.fromBufferAttribute(pos, v[2]);
    const n = new THREE.Vector3().subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    const tri = t / 3;
    triNormal[tri] = n;
    const lens = [];
    for (let e = 0; e < 3; e++) {
      const i = v[e], j = v[(e + 1) % 3];
      const lo = Math.min(i, j), hi = Math.max(i, j);
      const k = `${lo}_${hi}`;
      const len = new THREE.Vector3().fromBufferAttribute(pos, lo).distanceTo(new THREE.Vector3().fromBufferAttribute(pos, hi));
      lens.push(len);
      if (!edges.has(k)) edges.set(k, { i: lo, j: hi, tris: [], len, longestIn: 0 });
      edges.get(k).tris.push(tri);
    }
    const maxLen = Math.max(...lens);
    for (let e = 0; e < 3; e++) {
      if (lens[e] === maxLen) {
        const i = v[e], j = v[(e + 1) % 3];
        edges.get(`${Math.min(i, j)}_${Math.max(i, j)}`).longestIn++;
      }
    }
  }

  const pairs = [];
  const diag = [];
  let dropped = 0;
  for (const e of edges.values()) {
    const isDiagonal =
      e.tris.length === 2 &&
      e.longestIn === 2 &&
      triNormal[e.tris[0]].dot(triNormal[e.tris[1]]) > flatness;
    if (isDiagonal) { dropped++; diag.push(e.i, e.j); continue; }
    pairs.push(e.i, e.j);
  }

  const used = [...new Set([...pairs, ...diag])];
  const remap = new Map(used.map((v, k) => [v, k]));
  const lineGeo = new THREE.BufferGeometry();
  const linePos = new THREE.BufferAttribute(new Float32Array(used.length * 3), 3);
  linePos.setUsage(THREE.DynamicDrawUsage);
  lineGeo.setAttribute('position', linePos);
  lineGeo.setIndex(pairs.map((v) => remap.get(v)));

  const lines = new THREE.LineSegments(
    lineGeo,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity })
  );
  lines.frustumCulled = false;
  lines.matrixAutoUpdate = false;

  // Optional faint diagonals: a hint of the triangulated mesh under the quads.
  let diagonals = null;
  if (diagonalOpacity > 0) {
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', linePos);
    dGeo.setIndex(diag.map((v) => remap.get(v)));
    diagonals = new THREE.LineSegments(dGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: diagonalOpacity, depthWrite: false }));
    diagonals.frustumCulled = false;
    diagonals.matrixAutoUpdate = false;
    lines.add(diagonals);
  }

  const tmp = new THREE.Vector3();
  function update() {
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update(); // current-frame bones, so lines sit on the drawn surface
    for (let k = 0; k < used.length; k++) {
      mesh.getVertexPosition(used[k], tmp); // skinned, in mesh space
      linePos.setXYZ(k, tmp.x, tmp.y, tmp.z);
    }
    linePos.needsUpdate = true;
    lines.matrix.copy(mesh.matrixWorld);
    lines.matrixWorld.copy(mesh.matrixWorld);
    if (diagonals) diagonals.matrixWorld.copy(mesh.matrixWorld);
  }

  return { lines, diagonals, update, stats: { edges: edges.size, kept: pairs.length / 2, dropped } };
}

/**
 * Subtle surface under the wireframe: near-black, lit softly, with a silver
 * fresnel edge so the hand's contours read even where lines are sparse.
 */
export function surfaceMaterial({ color = 0x121315, rim = 0x8d9096, rimPower = 2.6 } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.62, metalness: 0.05,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: new THREE.Color(rim) };
    shader.uniforms.uRimPower = { value: rimPower };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uRim;\nuniform float uRimPower;\nvoid main() {')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), uRimPower);
        gl_FragColor.rgb += uRim * fres;`
      );
  };
  mat.customProgramCacheKey = () => 'hand-surface-v1';
  return mat;
}
