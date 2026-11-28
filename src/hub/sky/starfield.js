import * as THREE from 'three';

const PALETTE = [
  { hex: '#9bb0ff', w: 0.14 },
  { hex: '#cad7ff', w: 0.22 },
  { hex: '#ffffff', w: 0.26 },
  { hex: '#fff4e8', w: 0.2 },
  { hex: '#ffd2a1', w: 0.14 },
  { hex: '#ffb08a', w: 0.04 },
];

function pickStarColor(out) {
  let r = Math.random();
  for (const p of PALETTE) {
    r -= p.w;
    if (r <= 0) return out.set(p.hex);
  }
  return out.set('#ffffff');
}

export function createStarfield({ coarse = false, pixelRatio = 1 } = {}) {
  const count = coarse ? 10000 : 20000;
  const depth = 1200;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    let x, y, z;
    do {
      x = (Math.random() - 0.5) * depth;
      y = (Math.random() - 0.5) * depth;
      z = (Math.random() - 0.5) * depth;
    } while (x * x + y * y + z * z < 3600);

    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;

    pickStarColor(c);
    const bright = 0.55 + Math.random() * 0.45;
    col[i * 3] = c.r * bright;
    col[i * 3 + 1] = c.g * bright;
    col[i * 3 + 2] = c.b * bright;

    size[i] = 0.6 + Math.pow(Math.random(), 6) * 3.0;
    seed[i] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

  const uniforms = {
    uTime: { value: 0 },
    uTravel: { value: 0 },
    uDepth: { value: depth },
    uSize: { value: 1.5 },
    uPixelRatio: { value: pixelRatio },
    uDim: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uTravel;
      uniform float uDepth;
      uniform float uSize;
      uniform float uPixelRatio;
      uniform float uDim;

      attribute vec3 aColor;
      attribute float aSize;
      attribute float aSeed;

      varying vec3 vColor;

      void main() {
        vec3 p = position;
        p.z = mod(p.z + uTravel + uDepth * 0.5, uDepth) - uDepth * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = mv.z < -0.5
          ? clamp(uSize * aSize * uPixelRatio * (300.0 / -mv.z), 0.0, 8.0 * uPixelRatio)
          : 0.0;

        float twinkle = 0.75 + 0.25 * sin(uTime * (0.8 + aSeed * 2.0) + aSeed * 50.0);
        vColor = aColor * twinkle * mix(1.0, 0.55, uDim);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = pow(smoothstep(0.5, 0.0, d), 2.0);
        gl_FragColor = vec4(vColor * a, 1.0);
      }
    `,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return { points, uniforms };
}
