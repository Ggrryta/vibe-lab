import * as THREE from 'three';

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
