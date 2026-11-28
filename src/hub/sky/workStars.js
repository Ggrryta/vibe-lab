import * as THREE from 'three';

const LANDSCAPE_SLOTS = [
  [-0.62, 0.1],
  [-0.38, 0.32],
  [-0.12, 0.18],
  [0.1, -0.08],
  [0.36, 0.02],
  [0.52, 0.3],
  [0.3, -0.36],
];

const PORTRAIT_SLOTS = [
  [-0.3, 0.62],
  [0.22, 0.48],
  [0.05, 0.26],
  [-0.22, 0.08],
  [0.18, -0.06],
  [0.4, 0.2],
  [-0.05, -0.22],
];

const VERTEX = /* glsl */ `
uniform float uSize;
varying vec2 vUv;

void main() {
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
  vUv = uv * 2.0 - 1.0;
}
`;

const LIT_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uHover;
uniform float uIgnite;
uniform float uDim;
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;

void main() {
  float r = length(vUv);
  float core = exp(-r * r * 240.0);
  float halo = exp(-r * 8.0) * 0.42;
  float spikes = (exp(-abs(vUv.x) * 95.0) + exp(-abs(vUv.y) * 95.0)) * exp(-r * (3.4 - uHover * 1.4));
  float diag = (exp(-abs(vUv.x + vUv.y) * 125.0) + exp(-abs(vUv.x - vUv.y) * 125.0)) * exp(-r * 6.0) * 0.35;
  float ring = smoothstep(0.015, 0.0, abs(r - (0.28 + 0.04 * sin(uTime * 1.6)))) * 0.25 * uHover;
  float pulse = 0.85 + 0.15 * sin(uTime * 1.3 + uSeed * 6.2831);

  vec3 col = vec3(1.0) * core * 1.35
    + uColor * (halo + (spikes + diag) * (0.6 + uHover * 1.15)) * pulse
    + uColor * ring;
  col *= uIgnite * mix(1.0, 0.45, uDim);
  gl_FragColor = vec4(col, 1.0);
}
`;

const UNLIT_FRAG = /* glsl */ `
uniform float uIgnite;
uniform float uDim;
uniform float uHover;
varying vec2 vUv;

void main() {
  float r = length(vUv);
  float core = exp(-r * r * 180.0);
  float halo = exp(-r * 7.0) * 0.25;
  vec3 col = vec3(0.6, 0.66, 0.78) * (core * 0.9 + halo * (1.0 + uHover * 0.8)) * uIgnite * mix(1.0, 0.5, uDim);
  gl_FragColor = vec4(col, 1.0);
}
`;

function getSlotNormalized(i, aspect) {
  const table = aspect < 0.8 ? PORTRAIT_SLOTS : LANDSCAPE_SLOTS;
  if (i < table.length) return table[i];
  const k = i - table.length + 1;
  const angle = k * 2.3999632; // golden angle
  const radius = 0.45 + ((k * 0.37) % 0.35);
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

export function createWorkStars(works) {
  const slotCount = Math.max(7, works.length);
  const geo = new THREE.PlaneGeometry(1, 1);
  const group = new THREE.Group();
  const stars = [];

  for (let i = 0; i < slotCount; i++) {
    const work = works[i] || null;
    const lit = Boolean(work);
    const baseSize = lit ? 14 : 5;

    const uniforms = {
      uSize: { value: baseSize },
      uColor: { value: new THREE.Color(lit ? work.accent || '#7fb2ff' : '#99a8c7') },
      uHover: { value: 0 },
      uIgnite: { value: 0 },
      uDim: { value: 0 },
      uTime: { value: 0 },
      uSeed: { value: Math.random() },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: lit ? LIT_FRAG : UNLIT_FRAG,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    group.add(mesh);

    stars.push({
      index: i,
      lit,
      work,
      mesh,
      uniforms,
      baseSize,
      hoverVal: 0,
      dimVal: 0,
      igniteVal: 0,
      popScale: 1,
      diveScale: 1,
    });
  }

  function layout(fovDeg, aspect) {
    const halfH = Math.tan((fovDeg * Math.PI) / 360) * 100;
    const halfW = halfH * aspect;
    for (const s of stars) {
      const [nx, ny] = getSlotNormalized(s.index, aspect);
      s.mesh.position.set(nx * halfW * 0.88, ny * halfH * 0.88, -100);
    }
  }

  return { group, stars, layout };
}
