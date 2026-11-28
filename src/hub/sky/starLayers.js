import * as THREE from 'three';

const PALETTE = [
  { hex: '#9bb0ff', w: 0.14 },
  { hex: '#cad7ff', w: 0.22 },
  { hex: '#ffffff', w: 0.26 },
  { hex: '#fff4e8', w: 0.2 },
  { hex: '#ffd2a1', w: 0.14 },
  { hex: '#ffb08a', w: 0.04 },
];

function pickColor(out) {
  let r = Math.random();
  for (const p of PALETTE) {
    r -= p.w;
    if (r <= 0) return out.set(p.hex);
  }
  return out.set('#ffffff');
}

function gauss() {
  let u = 0;
  let v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uTravel;
uniform vec3 uCamPos;
uniform float uFocus;
uniform float uPixelRatio;
uniform float uDim;

uniform float uBox;
uniform float uWrap;
uniform float uLumScale;
uniform float uSizeScale;
uniform float uDof;
uniform float uBokeh;

attribute vec3 aColor;
attribute float aLum;
attribute float aSeed;

varying vec3 vColor;
varying float vBokeh;

void main() {
  vec3 p = position;
  if (uWrap > 0.5) {
    p.z += uTravel;
    p = mod(p - uCamPos + 0.5 * uBox, uBox) - 0.5 * uBox + uCamPos;
  } else {
    p = position + uCamPos;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = max(0.001, -mv.z);
  float b = aLum * uLumScale / (d * d);
  float base = uPixelRatio * uSizeScale * (1.0 + 2.2 * sqrt(min(b, 4.0)));
  float blur = uPixelRatio * min(uDof * abs(d - uFocus) / d, 24.0);
  float size = base + blur;

  gl_PointSize = mv.z < -0.5 ? clamp(size, 1.0, 40.0 * uPixelRatio) : 0.0;

  float energy = (base * base) / (size * size);
  float fade = smoothstep(2.0, 6.0, d);
  if (uWrap > 0.5) {
    fade *= 1.0 - smoothstep(0.38 * uBox, 0.5 * uBox, length(p - uCamPos));
  }
  float shimmer = 0.94 + 0.06 * sin(uTime * (0.25 + aSeed * 0.4) + aSeed * 40.0);
  vColor = aColor * min(b, 1.6) * energy * fade * shimmer * mix(1.0, 0.55, uDim);
  vBokeh = clamp(blur / max(size, 1.0), 0.0, 1.0) * uBokeh;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vBokeh;

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float soft = pow(1.0 - d, 2.0);
  float disc = smoothstep(1.0, 0.85, d) * (0.55 + 0.45 * smoothstep(0.6, 0.95, d));
  float a = mix(soft, disc, vBokeh);
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

export function createStarLayers({ coarse = false, pixelRatio = 1 } = {}) {
  const shared = {
    uTime: { value: 0 },
    uTravel: { value: 0 },
    uCamPos: { value: new THREE.Vector3() },
    uFocus: { value: 110 },
    uPixelRatio: { value: pixelRatio },
    uDim: { value: 0 },
  };

  function makeLayer({ count, box, wrap, lumScale, sizeScale, dof, bokeh, depthWrite, renderOrder, fill }) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const lum = new Float32Array(count);
    const seed = new Float32Array(count);
    const c = new THREE.Color();

    for (let i = 0; i < count; i++) {
      fill(i, pos, col, lum, c);
      seed[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aLum', new THREE.BufferAttribute(lum, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

    const layerDof = { value: dof };
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        uBox: { value: box },
        uWrap: { value: wrap ? 1 : 0 },
        uLumScale: { value: lumScale },
        uSizeScale: { value: sizeScale },
        uDof: layerDof,
        uBokeh: { value: bokeh },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      blending: THREE.AdditiveBlending,
      depthWrite,
      transparent: true,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = renderOrder;
    pts.userData.baseDof = dof;
    pts.userData.dofUniform = layerDof;
    return pts;
  }

  const fillCube = (box, isDust) => (i, pos, col, lum, c) => {
    pos[i * 3] = (Math.random() - 0.5) * box;
    pos[i * 3 + 1] = (Math.random() - 0.5) * box;
    pos[i * 3 + 2] = (Math.random() - 0.5) * box;
    pickColor(c);
    const s = isDust ? 0.45 : 1.0;
    col.set([c.r * s, c.g * s, c.b * s], i * 3);
    lum[i] = isDust ? 0.6 + Math.random() * 0.8 : 0.35 + Math.pow(Math.random(), 8) * 30;
  };

  // 倾斜银河带基向量
  const bandN = new THREE.Vector3(0.35, 1, 0.2).normalize();
  const bandU = new THREE.Vector3(1, 0, 0).cross(bandN).normalize();
  const bandV = new THREE.Vector3().crossVectors(bandN, bandU).normalize();
  const warmCore = new THREE.Color('#ffd9b3');

  const fillFar = (i, pos, col, lum, c) => {
    const r = 1800;
    let dir;
    let inBand = false;
    if (Math.random() < 0.7) {
      const lon = Math.random() * Math.PI * 2;
      const lat = THREE.MathUtils.clamp(gauss() * 0.12, -1.2, 1.2);
      const cl = Math.cos(lat);
      dir = new THREE.Vector3()
        .addScaledVector(bandU, Math.cos(lon) * cl)
        .addScaledVector(bandV, Math.sin(lon) * cl)
        .addScaledVector(bandN, Math.sin(lat));
      inBand = Math.abs(lat) < 0.18;
    } else {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      dir = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    }
    pos.set([dir.x * r, dir.y * r, dir.z * r], i * 3);
    pickColor(c);
    if (inBand) c.lerp(warmCore, 0.25);
    col.set([c.r, c.g, c.b], i * 3);
    lum[i] = 0.35 + Math.pow(Math.random(), 8) * 18;
  };

  const dust = makeLayer({
    count: coarse ? 150 : 300,
    box: 80,
    wrap: true,
    lumScale: 40,
    sizeScale: 1.0,
    dof: 6.0,
    bokeh: 1.0,
    depthWrite: false,
    renderOrder: 6,
    fill: fillCube(80, true),
  });

  const near = makeLayer({
    count: coarse ? 800 : 1500,
    box: 400,
    wrap: true,
    lumScale: 6000,
    sizeScale: 1.0,
    dof: 1.2,
    bokeh: 0.6,
    depthWrite: false,
    renderOrder: 2,
    fill: fillCube(400, false),
  });

  const mid = makeLayer({
    count: coarse ? 7000 : 15000,
    box: 1400,
    wrap: true,
    lumScale: 75000,
    sizeScale: 0.9,
    dof: 1.2,
    bokeh: 0.3,
    depthWrite: false,
    renderOrder: 2,
    fill: fillCube(1400, false),
  });

  const far = makeLayer({
    count: coarse ? 15000 : 40000,
    box: 3600,
    wrap: false,
    lumScale: 450000,
    sizeScale: 0.8,
    dof: 0.0,
    bokeh: 0.0,
    depthWrite: false,
    renderOrder: 0,
    fill: fillFar,
  });

  return {
    layers: [far, mid, near, dust],
    dofLayers: [dust, near, mid],
    uniforms: shared,
  };
}
