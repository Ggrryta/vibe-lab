import * as THREE from 'three';

export function createMeteors({ disabled = false } = {}) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);

  const pool = Array.from({ length: 2 }, () => {
    const uniforms = {
      uAlpha: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float along = smoothstep(0.0, 1.0, vUv.x);
          float across = exp(-pow((vUv.y - 0.5) * 6.0, 2.0));
          vec3 col = mix(vec3(0.55, 0.72, 1.0), vec3(1.0), along);
          gl_FragColor = vec4(col * along * across * uAlpha, 1.0);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    group.add(mesh);
    return {
      mesh,
      uniforms,
      active: false,
      age: 0,
      duration: 0.8,
      start: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      dist: 120,
    };
  });

  let nextSpawn = 4 + Math.random() * 6;

  function spawn(m) {
    const sx = (Math.random() - 0.5) * 260;
    const sy = 25 + Math.random() * 110;
    const angle = -0.35 - Math.random() * 0.55 + (Math.random() < 0.5 ? 0 : -Math.PI * 0.55);
    m.start.set(sx, sy, -300);
    m.dir.set(Math.cos(angle), Math.sin(angle), 0).normalize();
    m.dist = 80 + Math.random() * 70;
    m.duration = 0.7 + Math.random() * 0.3;
    m.age = 0;
    m.active = true;
    m.mesh.visible = true;
    m.mesh.scale.set(28, 0.75, 1);
    m.mesh.rotation.set(0, 0, Math.atan2(m.dir.y, m.dir.x));
  }

  function update(dt) {
    if (disabled) return;
    nextSpawn -= dt;
    if (nextSpawn <= 0) {
      const idle = pool.find((m) => !m.active);
      if (idle) spawn(idle);
      nextSpawn = 6 + Math.random() * 6;
    }
    for (const m of pool) {
      if (!m.active) continue;
      m.age += dt;
      const t = m.age / m.duration;
      if (t >= 1) {
        m.active = false;
        m.mesh.visible = false;
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 2);
      m.mesh.position.copy(m.start).addScaledVector(m.dir, ease * m.dist);
      m.uniforms.uAlpha.value = Math.sin(t * Math.PI) * 0.9;
    }
  }

  return { group, update };
}
