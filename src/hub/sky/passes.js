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
    varying vec2 vUv;

    void main() {
      vec4 acc = vec4(0.0);
      float total = 0.0;
      vec2 delta = vUv - uCenter;
      for (int i = 0; i < 24; i++) {
        float t = float(i) / 23.0;
        float w = 1.0 - 0.5 * t;
        vec2 sampleUv = uCenter + delta * (1.0 - uStrength * t);
        acc += texture2D(tDiffuse, sampleUv) * w;
        total += w;
      }
      gl_FragColor = acc / total;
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
