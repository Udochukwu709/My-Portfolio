// Rigged hand wrapper around the WebXR "generic-hand" GLB.
//
// The GLB ships its 25 joints as flat siblings (WebXR drives every joint with
// a world pose), so bending a knuckle would not carry the fingertip with it.
// createHand() re-parents the joints into a proper wrist → finger chain while
// preserving their world transforms, which keeps the bind pose intact and
// gives us forward kinematics for posing.
//
// Joint space (WebXR convention): -Z points toward the fingertip,
// +Y points out of the back of the hand. Flexing a finger toward the palm is
// a negative rotation about the joint's local X axis.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const SEGMENTS = {
  thumb: ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'],
  finger: ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'],
};

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();

export async function loadHandSource(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  return gltf.scene;
}

/** Build an independently poseable hand from a loaded GLB scene. */
export function createHand(source) {
  const root = cloneSkinned(source);
  const bones = {};
  let mesh = null;
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isSkinnedMesh) mesh = o;
  });
  if (!mesh || !bones.wrist) throw new Error('Hand model has no skinned mesh or wrist joint');

  root.updateMatrixWorld(true);
  const chains = {};
  for (const finger of FINGERS) {
    const segs = finger === 'thumb' ? SEGMENTS.thumb : SEGMENTS.finger;
    let parent = bones.wrist;
    chains[finger] = segs.map((s) => {
      const bone = bones[`${finger}-${s}`];
      if (!bone) throw new Error(`Missing joint ${finger}-${s}`);
      parent.attach(bone); // keeps world transform
      parent = bone;
      return bone;
    });
  }

  const rest = new Map();
  for (const b of Object.values(bones)) rest.set(b, b.quaternion.clone());

  mesh.frustumCulled = false; // bounds change as the fingers move

  // The holder lets us place the hand by palm/finger direction in world space.
  const holder = new THREE.Group();
  holder.add(root);

  return { holder, root, mesh, bones, chains, rest };
}

/**
 * Orient and place a hand.
 * fingerDir: where the fingers point. palmDir: where the palm faces.
 * anchor: world position for the wrist joint.
 */
export function placeHand(hand, fingerDir, palmDir, anchor) {
  const { holder, root, bones } = hand;
  holder.position.set(0, 0, 0);
  holder.quaternion.identity();
  holder.updateMatrixWorld(true);

  const wristQ = bones.wrist.getWorldQuaternion(new THREE.Quaternion());
  const z = fingerDir.clone().normalize().negate();
  const y = palmDir.clone().normalize().negate();
  y.sub(z.clone().multiplyScalar(y.dot(z))).normalize(); // orthogonalise
  const x = new THREE.Vector3().crossVectors(y, z);
  const target = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, z));
  holder.quaternion.copy(target.multiply(wristQ.invert()));
  holder.updateMatrixWorld(true);

  const wristPos = bones.wrist.getWorldPosition(new THREE.Vector3());
  holder.position.add(anchor.clone().sub(wristPos));
  holder.updateMatrixWorld(true);
  return root;
}

/**
 * Apply a pose. Every value is in radians and relative to the rest pose.
 * pose = {
 *   wrist: [x, y, z],                        // local wrist rotation
 *   thumb: { base: [x, y, z], curl: [prox, dist] },
 *   'index-finger': { spread, curl: [prox, inter, dist] }, ...
 * }
 * Positive curl closes the finger toward the palm.
 */
export function applyPose(hand, pose) {
  const { bones, chains, rest } = hand;
  const set = (bone, x, y, z) => {
    _q.setFromEuler(_e.set(x, y, z, 'XYZ'));
    bone.quaternion.copy(rest.get(bone)).multiply(_q);
  };
  const w = pose.wrist || [0, 0, 0];
  set(bones.wrist, w[0], w[1], w[2]);

  const t = pose.thumb || {};
  const tb = t.base || [0, 0, 0];
  const tc = t.curl || [0, 0];
  set(chains.thumb[0], tb[0], tb[1], tb[2]);
  set(chains.thumb[1], -tc[0], 0, 0);
  set(chains.thumb[2], -tc[1], 0, 0);

  for (const finger of FINGERS.slice(1)) {
    const f = pose[finger] || {};
    const c = f.curl || [0, 0, 0];
    const [meta, prox, inter, dist] = chains[finger];
    set(meta, 0, 0, 0);
    set(prox, -c[0], f.spread || 0, 0);
    set(inter, -c[1], 0, 0);
    set(dist, -c[2], 0, 0);
  }
}
