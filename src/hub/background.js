// 首页背景：域扭曲噪声 + 等高线，鼠标处产生透镜扰动并点亮线条
const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uTint;
uniform float uFocus;
out vec4 o;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 m = (uMouse - 0.5 * uRes) / uRes.y;
  vec2 dm = p - m;
  float md = length(dm);
  float t = uTime * 0.04;

  vec2 q = vec2(fbm(p * 1.4 + vec2(0.0, t)), fbm(p * 1.4 + vec2(5.2, -t)));
  vec2 w = p * 1.4 + 2.2 * q + dm * 1.1 * exp(-md * md * 7.0);
  float f = fbm(w + vec2(t * 1.3, 1.7));

  vec3 col = vec3(0.039, 0.043, 0.047);
  col += vec3(0.05, 0.053, 0.058) * smoothstep(0.3, 0.9, f);

  float c = f * 16.0;
  float fw = fwidth(c);
  float line = 1.0 - clamp(abs(fract(c - 0.5) - 0.5) / (fw * 1.2), 0.0, 1.0);
  float major = mod(floor(c + 0.5), 4.0) < 0.5 ? 1.0 : 0.45;

  float glow = exp(-md * md * 5.0);
  vec3 lineCol = mix(vec3(0.2, 0.21, 0.22), uTint, clamp(glow * 1.4 + uFocus * 0.55, 0.0, 1.0));
  col += lineCol * line * major * (0.32 + glow * 0.9 + uFocus * 0.25);

  vec2 uv = gl_FragCoord.xy / uRes;
  col *= 0.6 + 0.4 * smoothstep(1.1, 0.2, length(uv - 0.5) * 1.3);
  o = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(s));
    return null;
  }
  return s;
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function createBackground(canvas, { tint = '#c6ff4a' } = {}) {
  const noop = { setTint() {}, resetTint() {} };
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) {
    canvas.classList.add('is-fallback');
    return noop;
  }
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) {
    canvas.classList.add('is-fallback');
    return noop;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());

  const loc = (n) => gl.getUniformLocation(prog, n);
  const U = { res: loc('uRes'), time: loc('uTime'), mouse: loc('uMouse'), tint: loc('uTint'), focus: loc('uFocus') };

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const baseTint = hexToRgb(tint);
  const tintCur = [...baseTint];
  let tintTarget = [...baseTint];
  let focus = 0;
  let focusTarget = 0;

  let scale = 1, w = 1, h = 1;
  const resize = () => {
    scale = Math.min(devicePixelRatio || 1, 2) * 0.5;
    w = Math.max(1, Math.round(innerWidth * scale));
    h = Math.max(1, Math.round(innerHeight * scale));
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  };
  addEventListener('resize', resize);
  resize();

  const mouse = { x: innerWidth * 0.65, y: innerHeight * 0.4 };
  const cur = { ...mouse };
  let lastMove = -1e9;
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      lastMove = performance.now();
    },
    { passive: true }
  );

  const start = performance.now();
  const frame = (now) => {
    const t = (now - start) / 1000;
    const idle = now - lastMove > 3500;
    if (idle && !reduce) {
      mouse.x = innerWidth * (0.5 + 0.32 * Math.sin(t * 0.13));
      mouse.y = innerHeight * (0.5 + 0.28 * Math.sin(t * 0.19 + 1.3));
    }
    const k = idle ? 0.02 : 0.12;
    cur.x += (mouse.x - cur.x) * k;
    cur.y += (mouse.y - cur.y) * k;
    for (let i = 0; i < 3; i++) tintCur[i] += (tintTarget[i] - tintCur[i]) * 0.08;
    focus += (focusTarget - focus) * 0.08;

    gl.uniform2f(U.res, w, h);
    gl.uniform1f(U.time, reduce ? 0 : t);
    gl.uniform2f(U.mouse, cur.x * scale, (innerHeight - cur.y) * scale);
    gl.uniform3fv(U.tint, tintCur);
    gl.uniform1f(U.focus, focus);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  return {
    setTint(hex) {
      tintTarget = hexToRgb(hex);
      focusTarget = 1;
    },
    resetTint() {
      tintTarget = [...baseTint];
      focusTarget = 0;
    },
  };
}
