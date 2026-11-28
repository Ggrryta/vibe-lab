import * as THREE from 'three';

export function createConstellation(stars) {
  const segCount = Math.max(0, stars.length - 1);
  const pos = new Float32Array(segCount * 2 * 3);
  const aT = new Float32Array(segCount * 2);
  const aLit = new Float32Array(segCount * 2);
  const aCol = new Float32Array(segCount * 2 * 3);

  const fallbackCol = new THREE.Color('#9fb4d8');
  const c0 = new THREE.Color();
  const c1 = new THREE.Color();
  const mixCol = new THREE.Color();

  for (let i = 0; i < segCount; i++) {
    const s0 = stars[i];
    const s1 = stars[i + 1];
    const bothLit = s0.lit && s1.lit;

    if (bothLit) {
      c0.set(s0.work.accent || '#7fb2ff');
      c1.set(s1.work.accent || '#7fb2ff');
      mixCol.copy(c0).lerp(c1, 0.5).lerp(fallbackCol, 0.35);
    } else {
      mixCol.copy(fallbackCol);
    }

    const v0 = i * 2;
    const v1 = v0 + 1;
    aLit[v0] = aLit[v1] = bothLit ? 1 : 0;
    aCol.set([mixCol.r, mixCol.g, mixCol.b], v0 * 3);
    aCol.set([mixCol.r, mixCol.g, mixCol.b], v1 * 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
  geo.setAttribute('aLit', new THREE.BufferAttribute(aLit, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(aCol, 3));

  const uniforms = {
    uDraw: { value: 0 },
    uTotalLen: { value: 1 },
    uDim: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aT;
      attribute float aLit;
      attribute vec3 aColor;
      varying float vT;
      varying float vLit;
      varying vec3 vColor;

      void main() {
        vT = aT;
        vLit = aLit;
        vColor = aColor;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDraw;
      uniform float uTotalLen;
      uniform float uDim;
      varying float vT;
      varying float vLit;
      varying vec3 vColor;

      void main() {
        if (vT > uDraw) discard;
        float dash = mix(step(0.5, fract(vT * uTotalLen / 1.6)), 1.0, step(0.5, vLit));
        if (dash < 0.5) discard;
        float alpha = mix(0.15, 0.35, step(0.5, vLit));
        alpha *= mix(1.0, 0.35, uDim);
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  });

  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 4;

  function syncPositions() {
    let total = 0;
    const cum = [0];
    for (let i = 0; i < segCount; i++) {
      total += stars[i].group.position.distanceTo(stars[i + 1].group.position);
      cum.push(total);
    }
    const safeTotal = total || 1;
    uniforms.uTotalLen.value = safeTotal;

    const pAttr = geo.attributes.position;
    const tAttr = geo.attributes.aT;
    for (let i = 0; i < segCount; i++) {
      const p0 = stars[i].group.position;
      const p1 = stars[i + 1].group.position;
      pAttr.setXYZ(i * 2, p0.x, p0.y, p0.z);
      pAttr.setXYZ(i * 2 + 1, p1.x, p1.y, p1.z);
      tAttr.setX(i * 2, cum[i] / safeTotal);
      tAttr.setX(i * 2 + 1, cum[i + 1] / safeTotal);
    }
    pAttr.needsUpdate = true;
    tAttr.needsUpdate = true;
  }

  return { lines, uniforms, syncPositions };
}
