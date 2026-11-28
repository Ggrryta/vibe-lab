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

const DEPTHS = [95, 140, 70, 165, 110, 80, 150];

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
  float pulse = 0.90 + 0.10 * sin(uTime * 0.5 + uSeed * 6.2831);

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
  float core = exp(-r * r * 200.0);
  float halo = exp(-r * 7.5) * 0.22;
  vec3 col = vec3(0.6, 0.66, 0.78) * (core * 0.85 + halo * (1.0 + uHover * 0.8)) * uIgnite * mix(1.0, 0.5, uDim);
  gl_FragColor = vec4(col, 1.0);
}
`;

const GLOW_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uIgnite;
uniform float uDim;
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.05;
    a *= 0.5;
  }
  return v;
}

void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float n = fbm(vUv * 2.2 + vec2(uSeed * 10.0, uTime * 0.02));
  float fall = exp(-r * 2.5) * smoothstep(1.0, 0.2, r);
  vec3 col = uColor * (0.45 + 0.55 * n) * fall * 0.14 * uIgnite * mix(1.0, 0.45, uDim);
  gl_FragColor = vec4(col, 1.0);
}
`;

const RING_VERT = /* glsl */ `
uniform float uPixelRatio;
uniform float uDepth;
attribute float aRand;
attribute float aFall;
varying float vFall;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPixelRatio * (1.2 + aRand * 1.6) * (300.0 / max(1.0, -mv.z)), 1.0, 4.0 * uPixelRatio);
  vFall = aFall;
}
`;

const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uHover;
uniform float uIgnite;
uniform float uDim;
varying float vFall;

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = pow(1.0 - d, 2.0);
  vec3 col = mix(uColor, vec3(1.0), 0.3) * vFall * (0.5 + 1.3 * uHover) * uIgnite * mix(1.0, 0.45, uDim);
  gl_FragColor = vec4(col * a, 1.0);
}
`;

function getSlotNormalized(i, aspect) {
  const table = aspect < 0.8 ? PORTRAIT_SLOTS : LANDSCAPE_SLOTS;
  if (i < table.length) return table[i];
  const k = i - table.length + 1;
  const angle = k * 2.3999632;
  const radius = 0.45 + ((k * 0.37) % 0.35);
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

function getDepth(i) {
  if (i < DEPTHS.length) return DEPTHS[i];
  const k = i - DEPTHS.length + 1;
  return 90 + ((k * 37) % 90);
}

export function createWorkStars(works, { coarse = false, pixelRatio = 1 } = {}) {
  const slotCount = Math.max(7, works.length);
  const geo = new THREE.PlaneGeometry(1, 1);
  const group = new THREE.Group();
  const stars = [];

  for (let i = 0; i < slotCount; i++) {
    const work = works[i] || null;
    const lit = Boolean(work);
    const depth = getDepth(i);
    const baseSize = (lit ? 14 : 5) * Math.pow(depth / 100, 0.6);
    const accentColor = new THREE.Color(lit ? work.accent || '#7fb2ff' : '#99a8c7');

    const starGroup = new THREE.Group();
    group.add(starGroup);

    const uniforms = {
      uSize: { value: baseSize },
      uColor: { value: accentColor },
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
    mesh.renderOrder = 5;
    starGroup.add(mesh);

    let ring = null;
    let ringUniforms = null;
    let glow = null;
    let glowUniforms = null;

    if (lit) {
      glowUniforms = {
        uSize: { value: 60 * (depth / 100) },
        uColor: uniforms.uColor,
        uIgnite: uniforms.uIgnite,
        uDim: uniforms.uDim,
        uTime: uniforms.uTime,
        uSeed: uniforms.uSeed,
      };
      const glowMat = new THREE.ShaderMaterial({
        uniforms: glowUniforms,
        vertexShader: VERTEX,
        fragmentShader: GLOW_FRAG,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      });
      glow = new THREE.Mesh(geo, glowMat);
      glow.frustumCulled = false;
      glow.renderOrder = 4;
      starGroup.add(glow);

      const ringCount = coarse ? 300 : 600;
      const rPos = new Float32Array(ringCount * 3);
      const rRand = new Float32Array(ringCount);
      const rFall = new Float32Array(ringCount);
      const rScale = baseSize / 14;
      for (let j = 0; j < ringCount; j++) {
        const t = Math.random();
        const r = (3 + Math.pow(t, 0.7) * 7) * rScale;
        const ang = Math.random() * Math.PI * 2;
        const y = (Math.random() - 0.5) * 0.5;
        rPos.set([Math.cos(ang) * r, y, Math.sin(ang) * r], j * 3);
        rRand[j] = Math.random();
        rFall[j] = 1.0 - t * 0.65;
      }
      const ringGeo = new THREE.BufferGeometry();
      ringGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
      ringGeo.setAttribute('aRand', new THREE.BufferAttribute(rRand, 1));
      ringGeo.setAttribute('aFall', new THREE.BufferAttribute(rFall, 1));

      ringUniforms = {
        uPixelRatio: { value: pixelRatio },
        uDepth: { value: depth },
        uColor: uniforms.uColor,
        uHover: uniforms.uHover,
        uIgnite: uniforms.uIgnite,
        uDim: uniforms.uDim,
      };
      const ringMat = new THREE.ShaderMaterial({
        uniforms: ringUniforms,
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      });
      ring = new THREE.Points(ringGeo, ringMat);
      ring.rotation.x = 1.15 + Math.random() * 0.3;
      ring.rotation.z = Math.random() * 0.6;
      ring.renderOrder = 5;
      ring.frustumCulled = false;
      starGroup.add(ring);
    }

    stars.push({
      index: i,
      lit,
      work,
      depth,
      group: starGroup,
      mesh,
      ring,
      ringUniforms,
      glow,
      glowUniforms,
      uniforms,
      baseSize,
      hoverVal: 0,
      dimVal: 0,
      igniteVal: 0,
      popScale: 1,
      diveScale: 1,
    });
  }

  function layout(fovDeg, aspect, pr = pixelRatio) {
    const tanHalf = Math.tan((fovDeg * Math.PI) / 360);
    for (const s of stars) {
      const [nx, ny] = getSlotNormalized(s.index, aspect);
      const halfH = tanHalf * s.depth;
      const halfW = halfH * aspect;
      s.group.position.set(nx * halfW * 0.88, ny * halfH * 0.88, -s.depth);
      s.baseSize = (s.lit ? 14 : 5) * Math.pow(s.depth / 100, 0.6);
      if (s.ringUniforms) s.ringUniforms.uPixelRatio.value = pr;
      if (s.glowUniforms) s.glowUniforms.uSize.value = 60 * (s.depth / 100);
    }
  }

  return { group, stars, layout };
}
