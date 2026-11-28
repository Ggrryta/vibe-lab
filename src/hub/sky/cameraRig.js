import * as THREE from 'three';

export function createCameraRig(camera, { pivot = new THREE.Vector3(0, 0, -110), radius = 110 } = {}) {
  const parallax = new THREE.Vector2();
  const offset = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const drift = new THREE.Vector3();

  function update({ time = 0, nx = 0, ny = 0, yaw = 0, pitch = 0, still = false, introZ = 0 } = {}) {
    const k = still ? 1.0 : 0.05;
    parallax.x += (nx * 6 - parallax.x) * k;
    parallax.y += (-ny * 4 - parallax.y) * k;

    if (still) {
      drift.set(0, 0, 0);
    } else {
      drift.set(
        1.2 * Math.sin(0.07 * time),
        0.8 * Math.sin(0.05 * time + 1.0),
        0.6 * Math.sin(0.04 * time + 2.0)
      );
    }

    euler.set(pitch, yaw, 0, 'YXZ');
    offset.set(0, 0, radius).applyEuler(euler);
    right.set(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    up.set(0, 1, 0).applyEuler(euler);

    camera.position
      .copy(pivot)
      .add(offset)
      .addScaledVector(right, parallax.x)
      .addScaledVector(up, parallax.y)
      .add(drift);
    camera.position.z += introZ;
    camera.lookAt(pivot);
  }

  function homePosition(out = new THREE.Vector3()) {
    return out.copy(pivot).add(new THREE.Vector3(0, 0, radius));
  }

  return { pivot, update, homePosition };
}
