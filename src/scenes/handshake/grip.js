// Contact-based grip solving for the handshake.
//
// Instead of hand-tuned finger angles, each finger joint bends until the
// finger touches the other hand's surface, proximal → intermediate → distal.
// That produces a genuine wrap around the other hand (with natural curvature
// where nothing is touched) and keeps fingers from passing through it.

import * as THREE from 'three';
import { applyPose, FINGERS } from './handRig.js';

const FINGER_ONLY = FINGERS.slice(1);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _v = new THREE.Vector3();

/** Region of each vertex by its dominant joint: a finger/thumb name or 'palm'. */
export function vertexRegions(mesh) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const bones = mesh.skeleton.bones;
  const out = [];
  for (let v = 0; v < skinIndex.count; v++) {
    let best = 0, w = -1;
    for (let c = 0; c < 4; c++) {
      const wc = skinWeight.getComponent(v, c);
      if (wc > w) { w = wc; best = skinIndex.getComponent(v, c); }
    }
    const name = bones[best].name;
    // The whole thumb (including its metacarpal) is its own region.
    if (name.startsWith('thumb')) out.push('thumb');
    else out.push(/phalanx|tip/.test(name) ? name.replace(/-(phalanx-.*|tip)$/, '') : 'palm');
  }
  return out;
}

/** World positions of the skinned vertices whose region passes `keep`. */
export function worldPoints(mesh, regions, keep) {
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
  const pts = [];
  for (let v = 0; v < regions.length; v++) {
    if (!keep(regions[v])) continue;
    mesh.getVertexPosition(v, _v).applyMatrix4(mesh.matrixWorld);
    pts.push(_v.x, _v.y, _v.z);
  }
  return new Float32Array(pts);
}

export function minDistance(a, b) {
  let best = Infinity;
  for (let i = 0; i < a.length; i += 3) {
    for (let j = 0; j < b.length; j += 3) {
      const dx = a[i] - b[j], dy = a[i + 1] - b[j + 1], dz = a[i + 2] - b[j + 2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

function segmentHits(cloud, a, b, r) {
  const r2 = r * r;
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz || 1e-9;
  for (let i = 0; i < cloud.length; i += 3) {
    const px = cloud[i] - a.x, py = cloud[i + 1] - a.y, pz = cloud[i + 2] - a.z;
    let t = (px * abx + py * aby + pz * abz) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - abx * t, dy = py - aby * t, dz = pz - abz * t;
    if (dx * dx + dy * dy + dz * dz < r2) return true;
  }
  return false;
}

export function clonePose(p) { return JSON.parse(JSON.stringify(p)); }

// Segment radii (finger thickness) from base to tip, metres.
const FINGER_RADII = [0.0095, 0.0085, 0.0076];
const THUMB_RADII = [0.0115, 0.0098, 0.0088];
const FINGER_MAX = [1.45, 1.65, 1.1];
const THUMB_MAX = [0.9, 0.95, 1.0];

/**
 * Bend each finger (and the thumb) of `hand` from `basePose` until it meets
 * `cloud` (world-space points of the other hand). Returns the solved pose and
 * a report. Fingers that never touch stop at a natural loose curl.
 */
export function solveGrip(hand, basePose, cloud, { step = 0.02, squeeze = 0.035, thumbCloud = cloud } = {}) {
  const pose = clonePose(basePose);
  const report = {};
  const apply = () => { applyPose(hand, pose); hand.holder.updateMatrixWorld(true); };

  // `ignore`: segments already resting on the other hand at the start; they
  // stay where they are, and the joints beyond them still wrap.
  const hits = (chain, from, radii, pts = cloud, ignore = null) => {
    for (let k = from; k < chain.length - 1; k++) {
      if (ignore && ignore.has(k)) continue;
      chain[k].getWorldPosition(_a);
      chain[k + 1].getWorldPosition(_b);
      if (segmentHits(pts, _a, _b, radii[k - (chain.length - 1 - radii.length)])) return true;
    }
    return false;
  };

  // Fingers: chain = [metacarpal, proximal, intermediate, distal, tip].
  for (const f of FINGER_ONLY) {
    const chain = hand.chains[f];
    const curl = pose[f].curl;
    apply();
    const startHit = hits(chain, 1, FINGER_RADII);
    const touched = [false, false, false];
    // Segments already lying on the other hand count as touching.
    const resting = new Set();
    if (startHit) {
      for (let k = 1; k < chain.length - 1; k++) {
        if (hits({ length: 2, 0: chain[k], 1: chain[k + 1] }, 0, [FINGER_RADII[k - 1]])) resting.add(k);
      }
    }
    const firstFree = resting.size ? Math.max(...resting) : 0; // joints past the last resting segment bend
    {
      for (let j = firstFree; j < 3; j++) {
        while (curl[j] < FINGER_MAX[j]) {
          curl[j] = Math.min(FINGER_MAX[j], curl[j] + step);
          apply();
          if (hits(chain, j + 1, FINGER_RADII, cloud, resting)) { curl[j] -= step; touched[j] = true; apply(); break; }
        }
      }
      for (const k of resting) touched[k - 1] = true;
      // A firm grip presses slightly into the soft tissue.
      for (let j = 0; j < 3; j++) if (touched[j]) curl[j] += squeeze;
    }
    report[f] = { curl: curl.map((v) => +v.toFixed(3)), touched, startHit };
  }

  // Thumb: chain = [metacarpal, proximal, distal, tip]; the metacarpal flexes
  // across (negative local X), then the two thumb joints.
  {
    const chain = hand.chains.thumb;
    const t = pose.thumb;
    apply();
    const startHit = hits(chain, 0, THUMB_RADII, thumbCloud);
    const touched = [false, false, false];
    const get = (j) => (j === 0 ? -t.base[0] + basePose.thumb.base[0] : t.curl[j - 1]);
    const set = (j, v) => { if (j === 0) t.base[0] = basePose.thumb.base[0] - v; else t.curl[j - 1] = v; };
    if (!startHit) {
      for (let j = 0; j < 3; j++) {
        let v = j === 0 ? 0 : get(j);
        while (v < THUMB_MAX[j]) {
          v = Math.min(THUMB_MAX[j], v + step);
          set(j, v); apply();
          if (hits(chain, j, THUMB_RADII, thumbCloud)) { v -= step; set(j, v); touched[j] = true; apply(); break; }
        }
      }
      for (let j = 0; j < 3; j++) if (touched[j]) set(j, get(j) + squeeze * 0.6);
    }
    report.thumb = { base: t.base.map((v) => +v.toFixed(3)), curl: t.curl.map((v) => +v.toFixed(3)), touched, startHit };
  }
  return { pose, report };
}

/**
 * Fit the thumb (metacarpal flex + swing, two curls) by pattern search.
 * Cost = distance of the tip to `target` (if given)
 *      + a steep penalty for any thumb segment closer than `margin` to `cloud`
 *      + a small pull toward the starting pose (stays natural).
 * With no target it simply finds the nearest pose that clears the cloud.
 * Mutates pose.thumb; returns a small report.
 */
export function fitThumb(hand, pose, cloud, { target = null, margin = 0.0008, iterations = 90, pull = 0.004 } = {}) {
  const t = pose.thumb;
  const chain = hand.chains.thumb;
  const start = [t.base[0], t.base[1], t.curl[0], t.curl[1]];
  const params = [...start];
  const lim = [[-1.3, 0.7], [-1.0, 1.0], [-0.2, 1.0], [-0.1, 1.1]];
  const tip = new THREE.Vector3();
  const write = () => { t.base[0] = params[0]; t.base[1] = params[1]; t.curl[0] = params[2]; t.curl[1] = params[3]; };
  const evalPose = () => {
    write();
    applyPose(hand, pose);
    hand.holder.updateMatrixWorld(true);
    let pen = 0, worst = Infinity;
    for (let k = 0; k < chain.length - 1; k++) {
      chain[k].getWorldPosition(_a); chain[k + 1].getWorldPosition(_b);
      const c = segmentClearance(cloud, _a, _b, THUMB_RADII[k]);
      worst = Math.min(worst, c);
      if (c < margin) pen += margin - c;
    }
    chain[chain.length - 1].getWorldPosition(tip);
    let dev = 0;
    for (let i = 0; i < 4; i++) dev += Math.abs(params[i] - start[i]);
    const cost = (target ? tip.distanceTo(target) : 0) + 12 * pen + pull * dev;
    return { cost, worst };
  };
  let best = evalPose().cost;
  let step = 0.25;
  for (let it = 0; it < iterations && step > 0.003; it++) {
    let improved = false;
    for (let i = 0; i < 4; i++) {
      for (const dir of [1, -1]) {
        const old = params[i];
        params[i] = Math.min(lim[i][1], Math.max(lim[i][0], old + dir * step));
        const c = evalPose().cost;
        if (c < best - 1e-7) { best = c; improved = true; } else params[i] = old;
      }
    }
    if (!improved) step *= 0.5;
  }
  const { worst } = evalPose();
  return {
    base: t.base.map((v) => +v.toFixed(3)), curl: t.curl.map((v) => +v.toFixed(3)),
    tipError: target ? +tip.distanceTo(target).toFixed(4) : null, clearance: +worst.toFixed(4),
  };
}

/** Smallest clearance (metres) between a capsule segment and a cloud; < 0 = inside. */
export function segmentClearance(cloud, a, b, r) {
  let best = Infinity;
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz || 1e-9;
  for (let i = 0; i < cloud.length; i += 3) {
    const px = cloud[i] - a.x, py = cloud[i + 1] - a.y, pz = cloud[i + 2] - a.z;
    let t = (px * abx + py * aby + pz * abz) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - abx * t, dy = py - aby * t, dz = pz - abz * t;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best) - r;
}

/** Per-digit clearance of `hand`'s fingers/thumb against `cloud` (debugging). */
export function digitClearance(hand, cloud) {
  const out = {};
  for (const f of FINGERS) {
    const chain = hand.chains[f];
    const isThumb = f === 'thumb';
    const radii = isThumb ? THUMB_RADII : FINGER_RADII;
    const from = isThumb ? 0 : 1;
    let worst = Infinity;
    for (let k = from; k < chain.length - 1; k++) {
      chain[k].getWorldPosition(_a); chain[k + 1].getWorldPosition(_b);
      worst = Math.min(worst, segmentClearance(cloud, _a, _b, radii[k - from]));
    }
    out[f.split('-')[0]] = +worst.toFixed(4);
  }
  return out;
}
