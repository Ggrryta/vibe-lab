import * as THREE from 'three';

const VERTEX = /* glsl */ `
uniform vec3 uCenter;
uniform float uQuadSize;
varying vec3 vWorld;

void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 world = uCenter + (right * position.x + up * position.y) * uQuadSize;
  vWorld = world;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uCenter;
uniform float uScale;
uniform mat3 uToLocal;
uniform float uTime;
uniform float uReveal;
uniform float uSteps;
uniform float uIntensity;
uniform float uDim;
varying vec3 vWorld;

#define BOUND 16.0

float hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float hash3(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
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
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

vec3 bgStars(vec3 d) {
  vec3 p = d * 180.0;
  vec3 c = floor(p);
  float h = hash3(c);
  vec3 f = fract(p) - 0.5;
  float star = step(0.993, h) * exp(-dot(f, f) * 60.0) * (0.3 + (h - 0.993) / 0.007 * 1.2);
  return vec3(0.8, 0.85, 1.0) * star + vec3(0.01, 0.012, 0.02);
}

vec4 disk(vec3 hit, vec3 v) {
  float r = length(hit.xz);
  float phi = atan(hit.z, hit.x);
  float rot = phi + uTime * 2.0 / pow(r, 1.5);
  float n = fbm(vec2(r * 1.6, rot * 3.0));
  float streak = fbm(vec2(r * 8.0, rot));
  float t = clamp((r - 3.0) / 9.0, 0.0, 1.0);
  float temp = pow(1.0 - t, 1.6);

  vec3 base = mix(vec3(1.0, 0.35, 0.08), vec3(1.0, 0.78, 0.5), temp);
  base = mix(base, vec3(1.0), pow(temp, 4.0) * 0.25);

  vec3 vel = normalize(vec3(-hit.z, 0.0, hit.x)) * sqrt(0.5 / r);
  float dop = max(1.0 + 1.4 * dot(vel, -normalize(v)), 0.25);
  float I = (0.4 + 0.9 * n) * (0.6 + 0.6 * streak) * temp * 0.9 * pow(dop, 2.0);
  I = min(I, 1.4);

  vec3 c = base * I;
  c = mix(c, c * vec3(0.7, 0.85, 1.3), clamp(dop - 1.0, 0.0, 1.0) * 0.4);
  float edge = smoothstep(3.0, 3.4, r) * smoothstep(12.0, 9.5, r);
  return vec4(c * edge, clamp(I * 1.4, 0.0, 0.85) * edge);
}

void main() {
  vec3 ro = uToLocal * ((cameraPosition - uCenter) / uScale);
  vec3 rd = normalize(uToLocal * normalize(vWorld - cameraPosition));

  float b = dot(ro, rd);
  float c = dot(ro, ro) - BOUND * BOUND;
  float disc = b * b - c;
  if (disc < 0.0) discard;

  float t0 = max(-b - sqrt(disc), 0.0);
  vec3 p = ro + rd * t0;
  vec3 v = rd;
  float impact = length(cross(ro, rd));
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  bool captured = false;

  for (int i = 0; i < 160; i++) {
    if (float(i) >= uSteps) break;
    float r2 = dot(p, p);
    float r = sqrt(r2);
    if (r < 1.0) {
      captured = true;
      break;
    }
    if (r > BOUND + 0.5 && dot(p, v) > 0.0) break;

    float dt = clamp(0.08 * r, 0.02, 1.0);
    v += (-1.5 * h2 * p / (r2 * r2 * r)) * dt;
    vec3 pn = p + v * dt;

    if (p.y * pn.y < 0.0) {
      vec3 hit = mix(p, pn, p.y / (p.y - pn.y));
      float hr = length(hit.xz);
      if (hr > 3.0 && hr < 12.0) {
        vec4 dc = disk(hit, v);
        col += dc.rgb * (1.0 - alpha);
        alpha += dc.a * (1.0 - alpha);
      }
    }

    p = pn;
    if (alpha > 0.98) break;
  }

  if (captured) {
    alpha = 1.0;
  } else {
    float cov = 1.0 - smoothstep(5.0, 14.0, impact);
    col += bgStars(normalize(v)) * (1.0 - alpha) * cov;
    alpha += cov * (1.0 - alpha);
  }

  col = col / (1.0 + col * 0.9);
  col *= uIntensity * mix(1.0, 0.5, uDim);
  gl_FragColor = vec4(col * uReveal, alpha * uReveal);
}
`;

export function createBlackHole({ coarse = false } = {}) {
  const uniforms = {
    uCenter: { value: new THREE.Vector3(0, 0, -1500) },
    uScale: { value: 45 },
    uToLocal: { value: new THREE.Matrix3() },
    uQuadSize: { value: 1512 },
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uSteps: { value: coarse ? 70 : 120 },
    uIntensity: { value: 0.45 },
    uDim: { value: 0 },
  };

  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;

  const worldUp = new THREE.Vector3(0, 1, 0);
  const toCam = new THREE.Vector3();
  const right = new THREE.Vector3();
  const upPerp = new THREE.Vector3();
  const n = new THREE.Vector3();
  const X = new THREE.Vector3();
  const Z = new THREE.Vector3();

  function layout(fovDeg, aspect) {
    const D = 1500;
    const halfH = Math.tan((fovDeg * Math.PI) / 360) * D;
    const halfW = halfH * aspect;

    const portrait = aspect < 0.8;
    const nx = portrait ? 0.12 : 0.18;
    const ny = portrait ? -0.4 : 0.56;
    const rs = portrait ? 38 * 0.6 : 38;

    const center = uniforms.uCenter.value;
    center.set(nx * halfW * 0.88, ny * halfH * 0.88, -D);
    uniforms.uScale.value = rs;
    uniforms.uQuadSize.value = 2 * 16 * rs * 1.05;

    toCam.copy(center).negate().normalize();
    right.crossVectors(worldUp, toCam).normalize();
    upPerp.crossVectors(toCam, right).normalize();

    const inc = (8 * Math.PI) / 180;
    n.copy(upPerp).multiplyScalar(Math.cos(inc)).addScaledVector(toCam, Math.sin(inc)).normalize();
    n.applyAxisAngle(toCam, (-10 * Math.PI) / 180);

    X.crossVectors(n, toCam).normalize();
    Z.crossVectors(X, n).normalize();
    uniforms.uToLocal.value.set(X.x, X.y, X.z, n.x, n.y, n.z, Z.x, Z.y, Z.z);
  }

  return { mesh, uniforms, layout };
}
