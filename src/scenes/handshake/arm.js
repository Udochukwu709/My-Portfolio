// Forearm for the wrist-ended hand model.
//
// The arm runs from an elbow point to the hand's wrist joint and is re-aimed
// every frame, so when the hands pump the forearms pivot at the elbow and the
// wrists flex — rather than the whole arm moving as one rigid block.
// Wireframe rings + long lines (no diagonals) that fade toward the elbow,
// over a depth-only surface so the arm hides what is behind it.

import * as THREE from 'three';

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _wrist = new THREE.Vector3(), _q = new THREE.Quaternion();

export function createArm({ width = 0.06, thickness = 0.04, flare = 1.28, rings = 14, sides = 20, color = 0xe6e6e6, opacity = 0.5, fadeTo = 0.85 } = {}) {
  // Unit tube: z = 0 at the wrist → z = 1 at the elbow.
  const geo = new THREE.CylinderGeometry(0.5, 0.5 * flare, 1, sides, rings, true);
  geo.rotateX(Math.PI / 2);        // axis along Z, top (wrist end) at z = -0.5
  geo.translate(0, 0, 0.5);        // wrist end at z = 0
  const pos = geo.attributes.position;
  // Ellipse: wider across the hand (X) than through it (Y). Taper slightly
  // just above the wrist, as a real forearm does.
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const neck = 1 - 0.08 * Math.exp(-Math.pow((z - 0.06) / 0.05, 2));
    pos.setXYZ(i, pos.getX(i) * width * neck, pos.getY(i) * thickness * neck, z);
  }
  geo.computeVertexNormals();

  const cols = sides + 1;
  const idx = [];
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * cols + s;
      idx.push(a, a + 1);
      if (r < rings) idx.push(a, a + cols);
    }
  }
  // RGBA vertex colours: lines fade out toward the elbow.
  const c = new THREE.Color(color);
  const rgba = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const a = opacity * (1 - THREE.MathUtils.smoothstep(z, 0.15, fadeTo));
    rgba.set([c.r, c.g, c.b, a], i * 4);
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', pos);
  lineGeo.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  lineGeo.setIndex(idx);

  const group = new THREE.Group();
  const depth = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  depth.renderOrder = -1;
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  lines.renderOrder = 2;
  for (const o of [depth, lines]) o.frustumCulled = false;
  group.add(depth, lines);

  /**
   * Aim the arm from `elbow` to the hand's wrist joint, rolled so its wide
   * axis matches the hand's width. `inset` tucks the arm into the wrist.
   */
  function aim(wristBone, elbow, inset = 0.012) {
    wristBone.getWorldPosition(_wrist);
    _z.subVectors(elbow, _wrist);
    const len = _z.length();
    _z.divideScalar(len);
    wristBone.getWorldQuaternion(_q);
    _x.set(1, 0, 0).applyQuaternion(_q);            // across the hand
    _x.sub(_z.clone().multiplyScalar(_x.dot(_z))).normalize();
    _y.crossVectors(_z, _x);
    const start = _wrist.clone().addScaledVector(_z, -inset);
    _m.makeBasis(_x, _y, _z).scale(new THREE.Vector3(1, 1, len + inset)).setPosition(start);
    group.matrixAutoUpdate = false;
    group.matrix.copy(_m);
    group.matrixWorldNeedsUpdate = true;
  }

  return { group, aim };
}
