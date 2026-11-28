import * as THREE from 'three';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

export class LayerRenderPass extends RenderPass {
  constructor(scene, camera, layer) {
    super(scene, camera);
    this.layer = layer;
  }
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    const mask = this.camera.layers.mask;
    this.camera.layers.set(this.layer);
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    this.camera.layers.mask = mask;
  }
}

export const GravLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uThetaE: { value: 0 },
    uAspect: { value: 1 },
    uFalloff: { value: 0.45 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uCenter;
    uniform float uThetaE;
    uniform float uAspect;
    uniform float uFalloff;
    varying vec2 vUv;

    void main() {
      vec2 d = vUv - uCenter;
      d.x *= uAspect;
      float th = max(length(d), 1e-5);
      float defl = uThetaE * uThetaE / th;
      defl *= 1.0 - smoothstep(uFalloff * 0.5, uFalloff, th);
      float beta = th - defl;
      vec2 src = (d / th) * beta;
      src.x /= uAspect;
      gl_FragColor = texture2D(tDiffuse, clamp(uCenter + src, 0.0, 1.0));
    }
  `,
};

export const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uStrength: { value: 0 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uCenter;
    uniform float uStrength;
    uniform float uAspect;
    varying vec2 vUv;

    void main() {
      vec2 d = vUv - uCenter;
      d.x *= uAspect;
      float r = length(d) + 1e-4;
      float rs = 0.06 * uStrength;
      float k = min(rs * rs / r, r * 0.95);
      vec2 off = (d / r) * k;
      off.x /= uAspect;
      gl_FragColor = vec4(
        texture2D(tDiffuse, vUv - off * 1.04).r,
        texture2D(tDiffuse, vUv - off).g,
        texture2D(tDiffuse, vUv - off * 0.96).b,
        1.0
      );
    }
  `,
};

export const ZoomBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uStrength: { value: 0 },
    uWarp: { value: 0 },
    uTime: { value: 0 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uCenter;
    uniform float uStrength;
    uniform float uWarp;
    uniform float uTime;
    uniform float uAspect;
    varying vec2 vUv;

    float hash(float n) {
      return fract(sin(n) * 43758.5453123);
    }

    void main() {
      vec2 delta = vUv - uCenter;
      vec3 acc = vec3(0.0);
      float total = 0.0;
      float chroma = uWarp * 0.085;

      for (int i = 0; i < 24; i++) {
        float t = float(i) / 23.0;
        float w = 1.0 - 0.5 * t;
        float sG = 1.0 - uStrength * t;
        float sR = 1.0 - uStrength * t * (1.0 + chroma);
        float sB = 1.0 - uStrength * t * (1.0 - chroma);
        acc.r += texture2D(tDiffuse, clamp(uCenter + delta * sR, 0.0, 1.0)).r * w;
        acc.g += texture2D(tDiffuse, clamp(uCenter + delta * sG, 0.0, 1.0)).g * w;
        acc.b += texture2D(tDiffuse, clamp(uCenter + delta * sB, 0.0, 1.0)).b * w;
        total += w;
      }
      vec3 col = acc / total;

      // 超光速跃迁隧道流光与切伦科夫激波环（稀疏星流 + 中心净空）
      if (uWarp > 0.001) {
        vec2 dA = delta;
        dA.x *= uAspect;
        float r = length(dA);
        float ang = atan(dA.y, dA.x);

        float cell = floor((ang + 3.14159265) * 22.0);
        float h1 = hash(cell);
        float h2 = hash(cell + 73.1);
        float onBeam = step(0.62, h1);
        float angCenter = (cell + 0.5) / 22.0 - 3.14159265;
        float beam = exp(-pow((ang - angCenter) * 190.0, 2.0)) * onBeam;

        float rush = fract(r * (1.2 + h1 * 1.1) - uTime * (2.2 + h2 * 1.5) + h2);
        float streak = smoothstep(0.0, 0.18, rush) * smoothstep(0.75, 0.25, rush);
        float radialMask = smoothstep(0.18, 0.42, r) * smoothstep(1.15, 0.52, r);

        vec3 streakCol = mix(vec3(0.38, 0.68, 1.0), vec3(0.95, 0.82, 0.65), step(0.88, h2));
        col += streakCol * beam * streak * radialMask * uWarp * 0.42;

        // 跃迁激波环
        float ringR = 0.22 + uWarp * 0.34;
        float shock = exp(-pow((r - ringR) / 0.035, 2.0)) * uWarp * 0.14;
        col += vec3(0.48, 0.76, 1.0) * shock;
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1440, 900) },
    uGrain: { value: 0.025 },
    uVignette: { value: 0.35 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uGrain;
    uniform float uVignette;
    varying vec2 vUv;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      float vig = mix(1.0, smoothstep(1.15, 0.35, length(vUv - 0.5) * 1.4), uVignette);
      col.rgb *= vig;
      float g = (hash(vUv * uResolution + fract(uTime) * 100.0) - 0.5) * uGrain;
      col.rgb += g;
      gl_FragColor = vec4(max(col.rgb, 0.0), col.a);
    }
  `,
};
