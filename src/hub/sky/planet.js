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
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}
`;

const BODY_VERT = /* glsl */ `
varying vec3 vObjNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vObjNormal = normalize(normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BODY_FRAG = /* glsl */ `
uniform vec3 uLightDir;
uniform float uTime;
uniform float uHover;
varying vec3 vObjNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

${NOISE_2D}

void main() {
  vec3 nObj = normalize(vObjNormal);
  float lat = asin(clamp(nObj.y, -1.0, 1.0));
  vec2 ringCoord = vec2(nObj.x, nObj.z);
  float drift = uTime * 0.015;

  float turb = fbm(vec2(lat * 4.5, ringCoord.x * 1.8 + ringCoord.y * 1.3 + drift)) * 0.48;
  float bands = fbm(vec2(lat * 7.5 + turb, ringCoord.x * 0.9 - ringCoord.y * 0.8 - drift * 0.6));
  float fine = fbm(vec2(lat * 20.0 + turb * 1.8, ringCoord.x * 2.2 + ringCoord.y * 1.9 + drift));

  // 巨型气旋风暴眼
  vec2 stormCenter = vec2(-0.28, 0.45);
  vec2 stormD = vec2(lat - stormCenter.x, (nObj.x - stormCenter.y) * 0.8);
  float stormMask = exp(-dot(stormD, stormD) * 28.0);
  float swirl = fbm(stormD * 18.0 + vec2(turb * 3.0));

  vec3 slate = vec3(0.145, 0.204, 0.290);
  vec3 teal = vec3(0.231, 0.353, 0.388);
  vec3 sand = vec3(0.745, 0.665, 0.545);
  vec3 shadow = vec3(0.035, 0.048, 0.075);
  vec3 stormCol = vec3(0.55, 0.72, 0.88);

  vec3 albedo = mix(slate, teal, smoothstep(0.30, 0.70, bands));
  albedo = mix(albedo, sand, smoothstep(0.65, 0.88, fine) * 0.42);
  albedo = mix(shadow, albedo, smoothstep(0.18, 0.58, bands));
  albedo = mix(albedo, stormCol, stormMask * (0.35 + 0.55 * swirl));

  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uLightDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndl = dot(N, L);
  float diff = smoothstep(-0.14, 0.65, ndl);

  // 大气边缘瑞利散射增亮
  float ndv = max(dot(N, V), 0.0);
  float rim = pow(1.0 - ndv, 2.6) * smoothstep(-0.2, 0.5, ndl);

  // 夜半球极光环与深空闪电微光
  float auroraLat = smoothstep(0.08, 0.0, abs(abs(lat) - 1.12));
  float auroraWave = fbm(vec2(ringCoord.x * 6.0 + uTime * 0.15, ringCoord.y * 6.0));
  vec3 aurora = vec3(0.2, 0.85, 0.75) * auroraLat * smoothstep(0.4, 0.8, auroraWave) * smoothstep(0.15, -0.35, ndl) * 0.28;

  vec3 night = vec3(0.006, 0.008, 0.018) + albedo * 0.025 + aurora;
  vec3 day = albedo * 0.62 + vec3(0.32, 0.56, 0.88) * rim * 0.38;
  vec3 col = mix(night, day, diff) * (1.0 + uHover * 0.15);

  gl_FragColor = vec4(col, 1.0);
}
`;

const ATMO_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const ATMO_FRAG = /* glsl */ `
uniform vec3 uLightDir;
uniform float uHover;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndv, 3.0) * smoothstep(0.0, 0.28, ndv);
  float sun = smoothstep(-0.35, 0.5, dot(N, normalize(uLightDir)));
  vec3 col = vec3(0.435, 0.702, 1.0) * fresnel * sun * (0.65 + uHover * 0.25);
  gl_FragColor = vec4(col, 1.0);
}
`;

const RING_VERT = /* glsl */ `
varying vec3 vLocalPos;
varying vec3 vWorldPos;

void main() {
  vLocalPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const RING_FRAG = /* glsl */ `
uniform vec3 uLightDir;
uniform vec3 uPlanetCenter;
uniform float uPlanetRadius;
uniform float uHover;
varying vec3 vLocalPos;
varying vec3 vWorldPos;

void main() {
  float r = length(vLocalPos.xy);
  if (r < 1.32 || r > 2.35) discard;

  float t = (r - 1.32) / (2.35 - 1.32);
  // 卡西尼缝与多层精细环带
  float cassini = smoothstep(0.015, 0.045, abs(t - 0.62));
  float innerGap = smoothstep(0.008, 0.025, abs(t - 0.26));
  float bands = 0.55
    + 0.25 * sin(t * 95.0)
    + 0.15 * sin(t * 240.0 + 1.2)
    + 0.08 * cos(t * 420.0);
  float edge = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.88, t);
  float density = clamp(bands, 0.1, 1.0) * cassini * innerGap * edge;
  if (density < 0.02) discard;

  // 行星本影投射到星环上
  vec3 L = normalize(uLightDir);
  vec3 rel = vWorldPos - uPlanetCenter;
  float alongL = dot(rel, L);
  vec3 perp = rel - L * alongL;
  float distAxis = length(perp);
  float inShadow = alongL < 0.0
    ? smoothstep(uPlanetRadius * 0.94, uPlanetRadius * 1.03, distAxis)
    : 1.0;

  vec3 colInner = vec3(0.42, 0.54, 0.68);
  vec3 colOuter = vec3(0.68, 0.64, 0.58);
  vec3 col = mix(colInner, colOuter, t);
  col *= (0.12 + 0.88 * inShadow) * (0.72 + uHover * 0.22);

  float alpha = density * 0.62;
  gl_FragColor = vec4(col, alpha);
}
`;

export function createPlanet({ coarse = false } = {}) {
  const R = 120;
  const group = new THREE.Group();
  const lightDir = new THREE.Vector3(-0.6, 0.5, 0.3).normalize();
  const uTime = { value: 0 };
  const uHover = { value: 0 };
  const uPlanetCenter = { value: new THREE.Vector3() };

  const bodyGeo = new THREE.SphereGeometry(R, coarse ? 64 : 96, coarse ? 48 : 64);
  const bodyMat = new THREE.ShaderMaterial({
    uniforms: {
      uLightDir: { value: lightDir },
      uTime,
      uHover,
    },
    vertexShader: BODY_VERT,
    fragmentShader: BODY_FRAG,
    transparent: false,
    depthWrite: true,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.renderOrder = 2;
  group.add(body);

  const atmoGeo = new THREE.SphereGeometry(R * 1.035, coarse ? 48 : 64, coarse ? 36 : 48);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {
      uLightDir: { value: lightDir },
      uHover,
    },
    vertexShader: ATMO_VERT,
    fragmentShader: ATMO_FRAG,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const atmo = new THREE.Mesh(atmoGeo, atmoMat);
  atmo.renderOrder = 6;
  group.add(atmo);

  // 3D 行星环（带卡西尼缝与行星本影投射）
  const ringGeo = new THREE.PlaneGeometry(5.0, 5.0, 1, 1);
  const ringMat = new THREE.ShaderMaterial({
    uniforms: {
      uLightDir: { value: lightDir },
      uPlanetCenter,
      uPlanetRadius: { value: R },
      uHover,
    },
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.scale.set(R, R, R);
  ringMesh.rotation.set(1.22, -0.32, 0.25);
  ringMesh.renderOrder = 5;
  group.add(ringMesh);

  let phaseAngle = 0;

  function setLightPhase(angleRad) {
    phaseAngle = angleRad;
    lightDir.set(-0.6 * Math.cos(angleRad) + 0.3 * Math.sin(angleRad), 0.45, 0.3 * Math.cos(angleRad) + 0.6 * Math.sin(angleRad)).normalize();
  }

  function layout(fovDeg, aspect) {
    const d = 260;
    const halfH = Math.tan((fovDeg * Math.PI) / 360) * d;
    const halfW = halfH * aspect;
    if (aspect < 0.8) {
      group.position.set(halfW * 1.15 + R * 0.45, halfH * 1.12 + R * 0.35, -d);
    } else {
      group.position.set(halfW * 1.05 + R * 0.35, -halfH * 1.05 - R * 0.25, -d);
    }
    uPlanetCenter.value.copy(group.position);
  }

  function update(dt, still, elapsed = 0) {
    uTime.value = still ? 0 : elapsed;
    uPlanetCenter.value.copy(group.position);
    if (!still) {
      body.rotation.y += dt * 0.008;
    }
  }

  return {
    group,
    radius: R,
    ringMesh,
    uniforms: { uTime, uHover, uLightDir: { value: lightDir } },
    setLightPhase,
    getLightPhase: () => phaseAngle,
    layout,
    update,
  };
}
