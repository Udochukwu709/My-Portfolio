// Smoother skinned hand geometry for the Creative Technology hands.
//
// The WebXR generic-hand mesh is low-poly (≈2.3k triangles), which reads as
// faceted once it is shaded as a solid surface. This applies Loop
// subdivision to the bind-pose geometry and carries the skin weights along,
// so the existing rig (and every finger articulation) still drives it.
// UV seams are welded first (the hands are untextured here), so the result
// is one continuous surface with smooth normals.

import * as THREE from 'three';

/** Weld by position; keep position, skinIndex and skinWeight. */
function weld(geo) {
  const pos = geo.attributes.position;
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const map = new Map();
  const remap = new Int32Array(pos.count);
  const P = [], I = [], W = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    if (!map.has(k)) {
      map.set(k, P.length / 3);
      P.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      I.push(si.getX(i), si.getY(i), si.getZ(i), si.getW(i));
      W.push(sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i));
    }
    remap[i] = map.get(k);
  }
  const src = geo.index.array;
  const idx = new Uint32Array(src.length);
  for (let t = 0; t < src.length; t++) idx[t] = remap[src[t]];
  // drop triangles that collapsed in the weld
  const tris = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  return { P, I, W, tris };
}

/** Blend two skin-weight sets (0.5 each), keep the strongest four, renormalise. */
function blendSkin(I, W, a, b, outI, outW) {
  const acc = new Map();
  for (const v of [a, b]) {
    for (let c = 0; c < 4; c++) {
      const w = W[v * 4 + c];
      if (w <= 0) continue;
      const j = I[v * 4 + c];
      acc.set(j, (acc.get(j) || 0) + w * 0.5);
    }
  }
  const top = [...acc.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
  const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
  for (let c = 0; c < 4; c++) {
    outI.push(top[c] ? top[c][0] : 0);
    outW.push(top[c] ? top[c][1] / sum : 0);
  }
}

/** One Loop subdivision step on welded data. */
function loop({ P, I, W, tris }) {
  const nV = P.length / 3;
  const edgeKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const edges = new Map(); // key -> { a, b, opp: [] }
  const neighbours = Array.from({ length: nV }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = tris[t + e], b = tris[t + ((e + 1) % 3)], c = tris[t + ((e + 2) % 3)];
      const k = edgeKey(a, b);
      if (!edges.has(k)) edges.set(k, { a, b, opp: [] });
      edges.get(k).opp.push(c);
      neighbours[a].add(b);
      neighbours[b].add(a);
    }
  }
  // boundary neighbours (for the open wrist)
  const boundaryNb = Array.from({ length: nV }, () => []);
  for (const e of edges.values()) {
    if (e.opp.length === 1) { boundaryNb[e.a].push(e.b); boundaryNb[e.b].push(e.a); }
  }

  const NP = [], NI = [...I], NW = [...W];
  const p = (v, c) => P[v * 3 + c];
  // updated original vertices
  for (let v = 0; v < nV; v++) {
    const bn = boundaryNb[v];
    if (bn.length === 2) {
      for (let c = 0; c < 3; c++) NP.push(0.75 * p(v, c) + 0.125 * (p(bn[0], c) + p(bn[1], c)));
    } else {
      const nb = [...neighbours[v]];
      const n = nb.length;
      const beta = n > 3 ? 3 / (8 * n) : 3 / 16;
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (const u of nb) s += p(u, c);
        NP.push((1 - n * beta) * p(v, c) + beta * s);
      }
    }
  }
  // edge vertices
  const edgeVert = new Map();
  for (const [k, e] of edges) {
    const id = NP.length / 3;
    edgeVert.set(k, id);
    if (e.opp.length === 2) {
      for (let c = 0; c < 3; c++) NP.push(0.375 * (p(e.a, c) + p(e.b, c)) + 0.125 * (p(e.opp[0], c) + p(e.opp[1], c)));
    } else {
      for (let c = 0; c < 3; c++) NP.push(0.5 * (p(e.a, c) + p(e.b, c)));
    }
    blendSkin(I, W, e.a, e.b, NI, NW);
  }
  const NT = [];
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const ab = edgeVert.get(edgeKey(a, b)), bc = edgeVert.get(edgeKey(b, c)), ca = edgeVert.get(edgeKey(c, a));
    NT.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { P: NP, I: NI, W: NW, tris: NT };
}

/**
 * Replace a skinned mesh's geometry with a subdivided, smooth-shaded copy.
 * Call on the loaded source before cloning hands from it.
 */
export function smoothSkinnedMesh(mesh, levels = 1) {
  let data = weld(mesh.geometry);
  for (let i = 0; i < levels; i++) data = loop(data);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(data.P, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.I, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.W, 4));
  g.setIndex(data.tris);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  mesh.geometry = g;
  return { vertices: data.P.length / 3, triangles: data.tris.length / 3 };
}

/** Boundary loop (the open wrist) in the mesh's bind space: centre and extents. */
export function wristOpening(geometry) {
  const pos = geometry.attributes.position;
  const idx = geometry.index.array;
  const count = new Map();
  const key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (let t = 0; t < idx.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const k = key(idx[t + e], idx[t + ((e + 1) % 3)]);
      count.set(k, (count.get(k) || 0) + 1);
    }
  }
  const verts = new Set();
  for (const [k, n] of count) if (n === 1) k.split('_').forEach((v) => verts.add(+v));
  return [...verts].map((v) => new THREE.Vector3().fromBufferAttribute(pos, v));
}
