import * as THREE from 'three';

export function createCameraRig(camera, { pivot = new THREE.Vector3(0, 0, -110), radius = 110 } = {}) {
  const parallax = new THREE.Vector2();
  const offset = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const drift = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  function computePose(
    {
      time = 0,
      nx = 0,
      ny = 0,
      yaw = 0,
      pitch = 0,
      still = false,
      introZ = 0,
      targetPivot = pivot,
      targetRadius = radius,
      driftScale = 1.0,
    } = {},
    outPos = new THREE.Vector3(),
    outLook = new THREE.Vector3()
  ) {
    const k = still ? 1.0 : 0.06;
    const pScale = targetRadius / 110;
    parallax.x += (nx * 6 * pScale - parallax.x) * k;
    parallax.y += (-ny * 4 * pScale - parallax.y) * k;

    if (still) {
      drift.set(0, 0, 0);
    } else {
      const ds = pScale * driftScale;
      drift.set(
        1.2 * ds * Math.sin(0.07 * time),
        0.8 * ds * Math.sin(0.05 * time + 1.0),
        0.6 * ds * Math.sin(0.04 * time + 2.0)
      );
    }

    euler.set(pitch, yaw, 0, 'YXZ');
    offset.set(0, 0, targetRadius).applyEuler(euler);
    right.set(1, 0, 0).applyAxisAngle(yAxis, yaw);
    up.set(0, 1, 0).applyEuler(euler);

    outPos
      .copy(targetPivot)
      .add(offset)
      .addScaledVector(right, parallax.x)
      .addScaledVector(up, parallax.y)
      .add(drift);
    outPos.z += introZ;
    outLook.copy(targetPivot);
    return { pos: outPos, look: outLook };
  }

  function update(opts = {}) {
    const { pos, look } = computePose(opts);
    camera.position.copy(pos);
    camera.lookAt(look);
  }

  function homePosition(out = new THREE.Vector3()) {
    return out.copy(pivot).add(new THREE.Vector3(0, 0, radius));
  }

  return { pivot, radius, computePose, update, homePosition };
}
