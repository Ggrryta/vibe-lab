import * as THREE from 'three';

const NOISE_2D = /* glsl */ `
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
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}
`;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const GLOW_FRAG = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uSeed;
uniform float uIntensity;
varying vec2 vUv;

${NOISE_2D}

void main() {
  float d = length(vUv - 0.5);
  float mask = smoothstep(0.5, 0.15, d);
  if (mask <= 0.001) discard;

  vec2 p = vUv * 3.0 + vec2(uSeed, uSeed * 1.7) + vec2(uTime * 0.003, -uTime * 0.002);
  vec2 q = vec2(fbm(p), fbm(p + vec2(5.2, 1.3)));
  float n = fbm(p + 1.8 * q);

  vec3 col = mix(uColorA, uColorB, smoothstep(0.35, 0.75, q.x));
  col *= pow(n, 2.2) * mask * uIntensity * uReveal;
  gl_FragColor = vec4(col, 1.0);
}
`;

const DUST_FRAG = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uSeed;
varying vec2 vUv;

${NOISE_2D}

void main() {
  float d = length(vUv - 0.5);
  float mask = smoothstep(0.5, 0.16, d);
  if (mask <= 0.001) discard;

  vec2 p = vUv * 3.2 + vec2(uSeed, uSeed * 0.7) + vec2(uTime * 0.002, 0.0);
  float n1 = fbm(p);
  float n2 = fbm(p * 1.6 + vec2(n1 * 1.4));
  float ridge = 1.0 - abs(n2 - 0.5) * 2.0;
  float alpha = smoothstep(0.45, 0.75, ridge) * mask * 0.85 * uReveal;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vec3(0.008, 0.008, 0.02), alpha);
}
`;

const BAKED_GLOW_FRAG = /* glsl */ `
uniform sampler2D tTex;
uniform float uReveal;
varying vec2 vUv;
void main() {
  vec3 col = texture2D(tTex, vUv).rgb * uReveal;
  gl_FragColor = vec4(col, 1.0);
}
`;

const BAKED_DUST_FRAG = /* glsl */ `
uniform sampler2D tTex;
uniform float uReveal;
varying vec2 vUv;
void main() {
  vec4 tex = texture2D(tTex, vUv);
  float a = tex.a * uReveal;
  if (a < 0.01) discard;
  gl_FragColor = vec4(tex.rgb, a);
}
`;

function bakeLayerTexture(renderer, bakeMat, size = 384) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
  });
  const bakeScene = new THREE.Scene();
  const bakeCam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bakeMat);
  bakeScene.add(quad);

  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();

  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(bakeScene, bakeCam);

  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClearColor, prevClearAlpha);
  quad.geometry.dispose();
  bakeMat.dispose();
  return rt.texture;
}

export function createNebulaLayers({ renderer } = {}) {
  const shared = {
    uTime: { value: 0 },
    uReveal: { value: 0 },
  };
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);

  const glows = [
    { pos: [-260, 90, -320], size: 750, a: '#0f4a52', b: '#0b1a3a', seed: 1.3, intensity: 0.1 },
    { pos: [320, -40, -560], size: 1000, a: '#0b1a3a', b: '#5a2a1a', seed: 4.7, intensity: 0.09 },
    { pos: [-120, 220, -900], size: 1400, a: '#0f4a52', b: '#0b1a3a', seed: 8.2, intensity: 0.08 },
    { pos: [60, -160, -1300], size: 2000, a: '#0b1a3a', b: '#13284f', seed: 12.6, intensity: 0.08 },
    { pos: [500, 260, -1100], size: 1500, a: '#3a1a2e', b: '#0b1a3a', seed: 17.1, intensity: 0.075 },
  ];

  for (const g of glows) {
    let mat;
    if (renderer) {
      const bakeMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uReveal: { value: 1 },
          uColorA: { value: new THREE.Color(g.a) },
          uColorB: { value: new THREE.Color(g.b) },
          uSeed: { value: g.seed },
          uIntensity: { value: g.intensity },
        },
        vertexShader: VERTEX,
        fragmentShader: GLOW_FRAG,
        blending: THREE.NoBlending,
        depthWrite: false,
      });
      const tex = bakeLayerTexture(renderer, bakeMat, 384);
      mat = new THREE.ShaderMaterial({
        uniforms: {
          tTex: { value: tex },
          uReveal: shared.uReveal,
        },
        vertexShader: VERTEX,
        fragmentShader: BAKED_GLOW_FRAG,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      });
    } else {
      mat = new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          uColorA: { value: new THREE.Color(g.a) },
          uColorB: { value: new THREE.Color(g.b) },
          uSeed: { value: g.seed },
          uIntensity: { value: g.intensity },
        },
        vertexShader: VERTEX,
        fragmentShader: GLOW_FRAG,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      });
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...g.pos);
    m.scale.set(g.size, g.size, 1);
    m.renderOrder = 1;
    m.frustumCulled = false;
    group.add(m);
  }

  // 暗尘埃云（位于作品星之后 z < -185，提供真实遮挡）
  const occluders = [
    { pos: [-170, -60, -210], size: 260, seed: 21.4 },
    { pos: [230, 140, -260], size: 300, seed: 29.8 },
    { pos: [40, -170, -320], size: 380, seed: 35.2 },
  ];

  for (const o of occluders) {
    let mat;
    if (renderer) {
      const bakeMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uReveal: { value: 1 },
          uSeed: { value: o.seed },
        },
        vertexShader: VERTEX,
        fragmentShader: DUST_FRAG,
        blending: THREE.NoBlending,
        depthWrite: false,
      });
      const tex = bakeLayerTexture(renderer, bakeMat, 384);
      mat = new THREE.ShaderMaterial({
        uniforms: {
          tTex: { value: tex },
          uReveal: shared.uReveal,
        },
        vertexShader: VERTEX,
        fragmentShader: BAKED_DUST_FRAG,
        blending: THREE.NormalBlending,
        depthTest: true,
        depthWrite: false,
        transparent: true,
      });
    } else {
      mat = new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          uSeed: { value: o.seed },
        },
        vertexShader: VERTEX,
        fragmentShader: DUST_FRAG,
        blending: THREE.NormalBlending,
        depthTest: true,
        depthWrite: false,
        transparent: true,
      });
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...o.pos);
    m.scale.set(o.size, o.size, 1);
    m.renderOrder = 3;
    m.frustumCulled = false;
    group.add(m);
  }

  return { group, uniforms: shared };
}
