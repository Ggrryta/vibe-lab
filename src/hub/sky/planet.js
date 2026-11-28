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
  for (int i = 0; i < 4; i++) {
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

void main() {
  vObjNormal = normalize(normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BODY_FRAG = /* glsl */ `
uniform vec3 uLightDir;
varying vec3 vObjNormal;
varying vec3 vWorldNormal;

${NOISE_2D}

void main() {
  vec3 nObj = normalize(vObjNormal);
  float lat = asin(clamp(nObj.y, -1.0, 1.0));
  vec2 ringCoord = vec2(nObj.x, nObj.z);

  float turb = fbm(vec2(lat * 4.0, ringCoord.x * 1.6 + ringCoord.y * 1.1)) * 0.45;
  float bands = fbm(vec2(lat * 6.5 + turb, ringCoord.x * 0.8 - ringCoord.y * 0.7));
  float fine = fbm(vec2(lat * 16.0 + turb * 1.5, ringCoord.x * 1.5 + ringCoord.y * 1.3));

  vec3 slate = vec3(0.145, 0.204, 0.290); // #25344a
  vec3 teal = vec3(0.231, 0.353, 0.388);  // #3b5a63
  vec3 sand = vec3(0.725, 0.651, 0.541);  // #b9a68a
  vec3 shadow = vec3(0.039, 0.051, 0.078); // #0a0d14

  vec3 albedo = mix(slate, teal, smoothstep(0.32, 0.68, bands));
  albedo = mix(albedo, sand, smoothstep(0.7, 0.88, fine) * 0.35);
  albedo = mix(shadow, albedo, smoothstep(0.2, 0.58, bands));

  vec3 N = normalize(vWorldNormal);
  float diff = smoothstep(-0.12, 0.65, dot(N, normalize(uLightDir)));
  vec3 night = vec3(0.008, 0.008, 0.02) + albedo * 0.03;
  vec3 col = mix(night, albedo * 0.58, diff);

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
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndv, 3.0) * smoothstep(0.0, 0.28, ndv);
  float sun = smoothstep(-0.35, 0.5, dot(N, normalize(uLightDir)));
  vec3 col = vec3(0.435, 0.702, 1.0) * fresnel * sun * 0.65;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createPlanet({ coarse = false } = {}) {
  const R = 120;
  const group = new THREE.Group();
  const lightDir = new THREE.Vector3(-0.6, 0.5, 0.3).normalize();

  const bodyGeo = new THREE.SphereGeometry(R, coarse ? 64 : 96, coarse ? 48 : 64);
  const bodyMat = new THREE.ShaderMaterial({
    uniforms: { uLightDir: { value: lightDir } },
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
    uniforms: { uLightDir: { value: lightDir } },
    vertexShader: ATMO_VERT,
    fragmentShader: ATMO_FRAG,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const atmo = new THREE.Mesh(atmoGeo, atmoMat);
  atmo.renderOrder = 6;
  group.add(atmo);

  function layout(fovDeg, aspect) {
    const d = 260;
    const halfH = Math.tan((fovDeg * Math.PI) / 360) * d;
    const halfW = halfH * aspect;
    if (aspect < 0.8) {
      group.position.set(halfW * 1.15 + R * 0.45, halfH * 1.12 + R * 0.35, -d);
    } else {
      group.position.set(halfW * 1.05 + R * 0.35, -halfH * 1.05 - R * 0.25, -d);
    }
  }

  function update(dt, still) {
    if (!still) body.rotation.y += dt * 0.004;
  }

  return { group, layout, update };
}
