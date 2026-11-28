export const galaxyVertex = /* glsl */ `
uniform float uTime;
uniform float uSize;
uniform float uPixelRatio;
uniform float uIntro;
uniform float uRadius;
uniform vec3 uMouse;
uniform float uMouseForce;
uniform float uMouseActive;
uniform vec3 uShockCenter;
uniform float uShockAge;

attribute vec3 aColor;
attribute float aScale;
attribute float aSeed;

varying vec3 vColor;

void main() {
  vec3 p = position;
  float r = length(p.xz);

  // 诞生：由内向外展开
  float grow = clamp(uIntro * 1.8 - r / uRadius * 0.8, 0.0, 1.0);
  grow = 1.0 - pow(1.0 - grow, 3.0);
  p *= grow;

  // 轻微的上下呼吸
  p.y += sin(uTime * 0.6 + aSeed * 6.2831) * 0.025 * (1.0 + r * 0.1);

  // 鼠标引力场（正值排斥，负值吸引）
  vec2 d = p.xz - uMouse.xz;
  float dist = length(d) + 1e-4;
  float fall = exp(-dist * dist * 0.9) * uMouseActive;
  float push = fall * uMouseForce;
  push = max(push, -dist * 0.85);
  p.xz += (d / dist) * push;
  p.y += fall * abs(uMouseForce) * 0.35 * (aSeed - 0.5) * 2.0;

  // 冲击波
  float band = 0.0;
  if (uShockAge >= 0.0) {
    vec2 sd = p.xz - uShockCenter.xz;
    float sdist = length(sd) + 1e-4;
    float ring = uShockAge * 4.5;
    band = exp(-pow(sdist - ring, 2.0) * 3.0) * exp(-uShockAge * 0.8);
    p.xz += (sd / sdist) * band * 0.6;
    p.y += band * 0.6 * (aSeed - 0.5) * 2.0;
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * aScale * uPixelRatio / -mv.z;

  float twinkle = 0.78 + 0.22 * sin(uTime * (1.5 + aSeed * 3.0) + aSeed * 40.0);
  vColor = (aColor * twinkle + vec3(0.55, 0.65, 1.0) * band * 0.9 + aColor * fall * 0.6) * grow;
}
`;

export const galaxyFragment = /* glsl */ `
varying vec3 vColor;

void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = pow(smoothstep(0.5, 0.0, d), 2.2);
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;
