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
uniform float uTempScale;
varying vec3 vWorld;

#define BOUND 16.0

float hash3(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash3(i);
  float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash3(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}

vec3 blackbody(float K) {
  float t = K / 100.0;
  vec3 c;
  c.r = t <= 66.0 ? 1.0 : clamp(1.29293618606 * pow(t - 60.0, -0.1332047592), 0.0, 1.0);
  c.g = t <= 66.0
    ? clamp(0.39008157876 * log(t) - 0.63184144378, 0.0, 1.0)
    : clamp(1.12989086089 * pow(t - 60.0, -0.0755148492), 0.0, 1.0);
  c.b = t >= 66.0
    ? 1.0
    : (t <= 19.0 ? 0.0 : clamp(0.54320678911 * log(t - 10.0) - 1.19625408914, 0.0, 1.0));
  return pow(c, vec3(2.2));
}

vec4 disk(vec3 hit, vec3 v) {
  float r = length(hit.xz);
  float phi = atan(hit.z, hit.x);
  float rot = phi + uTime * 1.8 * pow(r, -1.5);

  float n  = fbm3(vec3(cos(rot) * 2.5, sin(rot) * 2.5, r * 1.8));
  float n2 = fbm3(vec3(cos(rot) * 6.0, sin(rot) * 6.0, r * 5.0));
  float stria = 0.88 + 0.12 * sin(r * 22.0 + n * 8.0);
  float tex = (0.35 + 0.9 * n) * (0.7 + 0.5 * n2) * stria;

  // Shakura–Sunyaev 温度分布，r_in = 3 (ISCO)
  float f = pow(3.0 / r, 0.75) * pow(max(1.0 - sqrt(3.0 / r), 0.0), 0.25);
  float Tn = f / 0.488;

  // 相对论多普勒 + 引力红移
  vec3 velDir = normalize(vec3(-hit.z, 0.0, hit.x));
  float beta = sqrt(0.5 / r);
  float gamma = inversesqrt(1.0 - beta * beta);
  float cosT = dot(velDir, -v);
  float g = 1.0 / (gamma * (1.0 - beta * cosT));
  g *= sqrt(max(1.0 - 1.5 / r, 0.0));

  float Tobs = Tn * g;
  vec3 colr = blackbody(clamp(uTempScale * Tobs, 1000.0, 14000.0));
  float I = 1.25 * pow(Tobs, 2.6) * tex;

  float edge = smoothstep(3.0, 3.15, r) * smoothstep(12.0, 8.5, r);
  return vec4(colr * I * edge, clamp(I * 2.0, 0.0, 1.0) * edge);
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
  float rmin = 1e9;

  for (int i = 0; i < 160; i++) {
    if (float(i) >= uSteps) break;
    float r2 = dot(p, p);
    float r = sqrt(r2);
    rmin = min(rmin, r);
    if (r < 1.0) {
      captured = true;
      break;
    }
    if (r > BOUND + 0.5 && dot(p, v) > 0.0) break;

    float dt = clamp(0.08 * r, 0.02, 1.0);
    vec3 acc = -1.5 * h2 * p / (r2 * r2 * r);
    v = normalize(v + acc * dt);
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
    col += blackbody(6500.0) * exp(-pow((rmin - 1.55) / 0.08, 2.0)) * 1.1 * (1.0 - alpha * 0.5);
  }

  col *= uIntensity * mix(1.0, 0.5, uDim);
  gl_FragColor = vec4(col * uReveal, alpha * uReveal);
}
`;

export function createBlackHole({ coarse = false } = {}) {
  const uniforms = {
    uCenter: { value: new THREE.Vector3(0, 0, -1500) },
    uScale: { value: 38 },
    uToLocal: { value: new THREE.Matrix3() },
    uQuadSize: { value: 1277 },
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uSteps: { value: coarse ? 70 : 120 },
    uIntensity: { value: 1.0 },
    uDim: { value: 0 },
    uTempScale: { value: 5200.0 },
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

  const tmp = new THREE.Vector3();

  function updateLens(camera, gravUniforms, reveal, lensMul = 1.0) {
    tmp.copy(uniforms.uCenter.value).project(camera);
    if (tmp.z > 1 || tmp.z < -1) {
      gravUniforms.uThetaE.value = 0;
      return false;
    }
    gravUniforms.uCenter.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);
    const dist = Math.max(80, camera.position.distanceTo(uniforms.uCenter.value));
    const rsH = uniforms.uScale.value / dist / (2 * Math.tan((camera.fov * Math.PI) / 360));
    gravUniforms.uThetaE.value = Math.min(0.32, 3.0 * rsH * reveal * lensMul);
    gravUniforms.uFalloff.value = Math.min(0.85, 16 * rsH);
    return true;
  }

  return { mesh, uniforms, radius: 38, layout, updateLens };
}
