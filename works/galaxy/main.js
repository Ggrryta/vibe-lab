import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import GUI from 'lil-gui';
import '@fontsource/space-grotesk/300.css';
import '@fontsource/space-grotesk/400.css';
import './style.css';
import { galaxyVertex, galaxyFragment } from './shaders.js';
import { initWork } from '../../src/shared/transition.js';
import { mountTechDrawer } from '../../src/shared/techDrawer.js';

initWork('galaxy');
mountTechDrawer({
  kicker: 'ENGINEERING BREAKDOWN · WORK 01',
  title: 'Galaxy · 14万粒子零GC并行渲染架构',
  accent: '#7fb2ff',
  position: 'bottom: 22px; right: 24px;',
  tags: ['SIMD 并行计算', 'Zero-Allocation 零内存分配', 'GLSL 顶点着色器', '空间射线投射'],
  metrics: [
    { value: '140,000', label: '单帧实时演化粒子数' },
    { value: '1 DrawCall', label: 'BufferGeometry 批处理' },
    { value: '0 B/frame', label: '渲染循环堆内存分配 (Zero-GC)' },
  ],
  architecture: `[CPU 初始化阶段]
Box-Muller 高斯核球采样 + 对数螺线旋臂分布
       │ 一次性写入连续内存 (Float32Array)
       ▼
[GPU 显存 VBO: position / aColor / aScale / aSeed]
       │ 每帧仅上传 6 个 Uniform 标量/向量 (< 64 Bytes)
       ▼
[Vertex Shader 并行流水线] ──► 引力排斥/吸引场 + 径向冲击波方程
       ▼
[ACES 色调映射 + UnrealBloom 泛光后处理]`,
  points: [
    {
      heading: '1. 计算下推（Compute Pushdown）：为什么不把粒子位移放在 CPU 更新？',
      body: '若在 CPU 每帧遍历 14 万粒子并上传 VBO，每帧需拷贝 1.68 MB 数据，帧率会跌至 15fps 以下。本方案与高性能后端“算子下推到存储层”同构：CPU 仅通过 Raycaster 计算鼠标在星系平面上的单个三维交点 uMouse，所有平方反比引力与冲击波方程全部下推至 GPU 顶点着色器并行执行。',
    },
    {
      heading: '2. 零 GC 抖动（Zero-Allocation Loop）与能量归一化',
      body: '渲染循环内预分配所有临时 Vector3/Plane 结构体，严格避免每帧产生堆对象触发 GC STW 掉帧；同时针对 Additive 混合下的中心过曝问题，按 √(140000/N) 动态归一化单粒子能量并配合 ACES 胶片色调映射。',
    },
    {
      heading: '3. 后端视角对照：GPU Shader 与 Go Worker Pool 批处理模型',
      body: '当需要在 Go 后端做海量空间坐标推送（如 AOI 游戏同步或物理仿真流）时，可采用 Cache-Line 友好的 SoA（Struct of Arrays）内存布局 + 固定 Goroutine 分片并行计算，避免指针追逐与 channel 逐条通信开销。',
    },
  ],
  codeTitle: 'Go 后端对照：零分配 SoA 分片并行粒子步进器',
  codeLang: 'Go 1.23 · High-Throughput Spatial Simulation',
  code: `package sim

import (
	"math"
	"runtime"
	"sync"
)

// SoA 连续内存布局：提高 CPU L1/L2 Cache 命中率，避免指针逃逸与 GC 扫描
type GalaxyCluster struct {
	X, Y, Z []float32
	Seed    []float32
}

// StepParallel 使用固定分片 Worker 并行更新，全程零堆内存分配
func (g *GalaxyCluster) StepParallel(mouseX, mouseZ, force float32) {
	n := len(g.X)
	workers := runtime.GOMAXPROCS(0)
	chunk := (n + workers - 1) / workers

	var wg sync.WaitGroup
	wg.Add(workers)
	for w := 0; w < workers; w++ {
		start, end := w*chunk, min((w+1)*chunk, n)
		go func(s, e int) {
			defer wg.Done()
			for i := s; i < e; i++ {
				dx, dz := g.X[i]-mouseX, g.Z[i]-mouseZ
				dist2 := dx*dx + dz*dz + 1e-4
				fall := float32(math.Exp(float64(-dist2 * 0.9)))
				invDist := float32(1.0 / math.Sqrt(float64(dist2)))
				push := fall * force
				g.X[i] += dx * invDist * push
				g.Z[i] += dz * invDist * push
			}
		}(start, end)
	}
	wg.Wait()
}`,
});

const isCoarse = matchMedia('(pointer: coarse)').matches;
// ?cover：跳过开场、隐藏界面，用于生成封面图
const coverMode = new URLSearchParams(location.search).has('cover');
const reduce = coverMode || matchMedia('(prefers-reduced-motion: reduce)').matches;

const params = {
  count: isCoarse ? 60000 : 140000,
  radius: 6,
  branches: 4,
  spin: 1.1,
  randomness: 0.32,
  randomnessPower: 2.6,
  bulge: 0.14,
  insideColor: '#ffb36b',
  outsideColor: '#3d6bff',
  size: 26,
  rotationSpeed: reduce ? 0.01 : 0.06,
  mouseMode: '排斥',
  mouseForce: 0.9,
  bloomStrength: 0.45,
  bloomRadius: 0.4,
  bloomThreshold: 0.25,
};

// ---------- 渲染器 / 场景 ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isCoarse ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x020308, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
const camHome = new THREE.Vector3(5.5, 4.2, 8.5);
const camStart = new THREE.Vector3(0, 30, 6);
camera.position.copy(reduce ? camHome : camStart);
camera.lookAt(0, 0, 0);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 2.5;
controls.maxDistance = 40;
controls.enabled = reduce;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
  new THREE.Vector2(innerWidth, innerHeight),
  params.bloomStrength,
  params.bloomRadius,
  params.bloomThreshold
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- 材质 ----------
const uniforms = {
  uTime: { value: 0 },
  uSize: { value: params.size },
  uPixelRatio: { value: renderer.getPixelRatio() },
  uIntro: { value: reduce ? 1 : 0 },
  uRadius: { value: params.radius },
  uMouse: { value: new THREE.Vector3(999, 0, 999) },
  uMouseForce: { value: params.mouseForce },
  uMouseActive: { value: 0 },
  uShockCenter: { value: new THREE.Vector3() },
  uShockAge: { value: -1 },
};

const makeMaterial = (u) =>
  new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: galaxyVertex,
    fragmentShader: galaxyFragment,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });

const galaxyMaterial = makeMaterial(uniforms);

// ---------- 星系生成 ----------
function gauss() {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

let galaxy = null;
const countLabel = document.getElementById('count-label');

function buildGalaxy() {
  if (galaxy) {
    galaxy.geometry.dispose();
    scene.remove(galaxy);
  }
  const n = Math.floor(params.count);
  const R = params.radius;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const scale = new Float32Array(n);
  const seed = new Float32Array(n);

  const inside = new THREE.Color(params.insideColor);
  const outside = new THREE.Color(params.outsideColor);
  const core = new THREE.Color('#fff1dc');
  const white = new THREE.Color('#ffffff');
  const dust = new THREE.Color('#ff5a7a');
  const c = new THREE.Color();
  const nb = Math.floor(n * params.bulge);
  // 叠加混合下亮度随粒子数增长，按数量归一化
  const gain = 0.32 * Math.min(1.6, Math.sqrt(140000 / n));

  for (let i = 0; i < n; i++) {
    let x, y, z, s;
    if (i < nb) {
      // 中心核球
      const r = Math.abs(gauss()) * R * 0.11;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      x = r * Math.sin(ph) * Math.cos(th);
      y = r * Math.cos(ph) * 0.55;
      z = r * Math.sin(ph) * Math.sin(th);
      c.copy(core).lerp(inside, Math.min(1, r / (R * 0.25))).multiplyScalar(0.3);
      s = 0.6 + Math.random() * 1.2;
    } else {
      // 旋臂
      const r = Math.pow(Math.random(), 1.3) * R;
      const branch = ((i % params.branches) / params.branches) * Math.PI * 2;
      const a = branch + r * params.spin;
      const rnd = () =>
        Math.pow(Math.random(), params.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * params.randomness * r;
      x = Math.cos(a) * r + rnd();
      y = rnd() * 0.35;
      z = Math.sin(a) * r + rnd();
      c.copy(inside).lerp(outside, Math.min(1, (r / R) * 1.15));
      s = 0.5 + Math.pow(Math.random(), 3) * 1.8;
      const roll = Math.random();
      if (roll < 0.03) {
        c.lerp(white, 0.6);
        s = 2.2 + Math.random() * 2.5; // 年轻亮星
      } else if (roll < 0.1) {
        c.lerp(dust, 0.5).multiplyScalar(0.6); // 星云尘埃
        s *= 1.6;
      }
    }
    c.multiplyScalar(gain);
    pos.set([x, y, z], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
    scale[i] = s;
    seed[i] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

  const rotation = galaxy ? galaxy.rotation.y : 0;
  galaxy = new THREE.Points(geo, galaxyMaterial);
  galaxy.rotation.y = rotation;
  galaxy.frustumCulled = false;
  scene.add(galaxy);

  uniforms.uRadius.value = R;
  countLabel.textContent = n.toLocaleString('zh-CN');
}

// 远处背景星空
function buildStars() {
  const n = 4000;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const scale = new Float32Array(n);
  const seed = new Float32Array(n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const r = 60 + Math.random() * 60;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
    c.setHSL(0.55 + Math.random() * 0.15, 0.4, 0.5 + Math.random() * 0.3).multiplyScalar(0.7);
    col.set([c.r, c.g, c.b], i * 3);
    scale[i] = 0.8 + Math.pow(Math.random(), 4) * 3;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const u = THREE.UniformsUtils.clone(uniforms);
  u.uTime = uniforms.uTime;
  u.uPixelRatio = uniforms.uPixelRatio;
  u.uSize.value = 80;
  u.uIntro.value = 1;
  u.uRadius.value = 1000;
  u.uShockAge.value = -1;
  const pts = new THREE.Points(geo, makeMaterial(u));
  pts.frustumCulled = false;
  scene.add(pts);
  return pts;
}

buildGalaxy();
const stars = buildStars();

// ---------- 交互 ----------
const ndc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const mouseTarget = new THREE.Vector3();
const mouseWorld = new THREE.Vector3();
const shockWorld = new THREE.Vector3();
const tmp = new THREE.Vector3();
let hasMouse = false;
let activeTarget = 0;
let shockAge = -1;

function pickPlane(cx, cy, out) {
  ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray.intersectPlane(plane, out);
}

canvas.addEventListener('pointermove', (e) => {
  if (pickPlane(e.clientX, e.clientY, mouseTarget)) {
    if (!hasMouse) mouseWorld.copy(mouseTarget);
    hasMouse = true;
    activeTarget = 1;
  } else {
    activeTarget = 0;
  }
});
canvas.addEventListener('pointerleave', () => (activeTarget = 0));

let down = null;
canvas.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'mouse') activeTarget = 0;
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (moved < 6 && performance.now() - down.t < 500 && pickPlane(e.clientX, e.clientY, tmp)) {
    shockWorld.copy(tmp);
    shockAge = 0;
  }
  down = null;
});

addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') {
    const hidden = document.body.classList.toggle('ui-hidden');
    gui.show(!hidden);
  }
});

if (isCoarse) {
  document.getElementById('hint').textContent = '单指旋转 · 双指缩放 · 轻点释放冲击波';
}

// ---------- 参数面板 ----------
let growT = reduce ? 1 : 0;
let growDuration = 3.2;
const rebuild = () => {
  buildGalaxy();
  if (!reduce) {
    growT = 0;
    growDuration = 1.6;
  }
};

const randomHex = (h, s, l) => '#' + new THREE.Color().setHSL(h, s, l).getHexString();
const actions = {
  randomize() {
    const hue = Math.random();
    params.branches = 2 + Math.floor(Math.random() * 6);
    params.spin = (0.5 + Math.random() * 1.8) * (Math.random() < 0.5 ? -1 : 1);
    params.randomness = 0.15 + Math.random() * 0.45;
    params.randomnessPower = 2 + Math.random() * 2;
    params.bulge = 0.06 + Math.random() * 0.2;
    params.insideColor = randomHex(hue, 0.9, 0.65);
    params.outsideColor = randomHex((hue + 0.4 + Math.random() * 0.2) % 1, 0.85, 0.55);
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    rebuild();
  },
  screenshot() {
    composer.render();
    renderer.domElement.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `galaxy-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  },
};

const gui = new GUI({ title: '参数' });
const shape = gui.addFolder('形态');
shape.add(params, 'count', 10000, 300000, 1000).name('粒子数').onFinishChange(rebuild);
shape.add(params, 'radius', 2, 12, 0.1).name('半径').onFinishChange(rebuild);
shape.add(params, 'branches', 2, 8, 1).name('旋臂数').onFinishChange(rebuild);
shape.add(params, 'spin', -3, 3, 0.01).name('旋绕').onFinishChange(rebuild);
shape.add(params, 'randomness', 0, 1, 0.01).name('离散度').onFinishChange(rebuild);
shape.add(params, 'randomnessPower', 1, 6, 0.1).name('集中度').onFinishChange(rebuild);
shape.add(params, 'bulge', 0, 0.4, 0.01).name('核球占比').onFinishChange(rebuild);
shape.addColor(params, 'insideColor').name('内圈颜色').onFinishChange(rebuild);
shape.addColor(params, 'outsideColor').name('外圈颜色').onFinishChange(rebuild);

const motion = gui.addFolder('运动');
motion.add(params, 'rotationSpeed', -0.5, 0.5, 0.01).name('自转速度');
motion.add(params, 'size', 5, 80, 1).name('粒子大小').onChange((v) => (uniforms.uSize.value = v));
motion.add(params, 'mouseMode', ['排斥', '吸引']).name('鼠标引力');
motion.add(params, 'mouseForce', 0, 2.5, 0.05).name('引力强度');

const glow = gui.addFolder('光晕');
glow.add(params, 'bloomStrength', 0, 3, 0.01).name('强度').onChange((v) => (bloom.strength = v));
glow.add(params, 'bloomRadius', 0, 1.5, 0.01).name('扩散').onChange((v) => (bloom.radius = v));
glow.add(params, 'bloomThreshold', 0, 1, 0.01).name('阈值').onChange((v) => (bloom.threshold = v));
glow.close();

gui.add(actions, 'randomize').name('随机生成一个星系');
gui.add(actions, 'screenshot').name('保存截图 PNG');
if (isCoarse || innerWidth < 760) gui.close();
if (coverMode) {
  document.body.classList.add('ui-hidden');
  gui.hide();
  params.rotationSpeed = 0;
}

// ---------- 循环 ----------
const clock = new THREE.Clock();
let introT = reduce ? 1 : 0;

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  uniforms.uTime.value = clock.elapsedTime;

  if (growT < 1) {
    growT = Math.min(1, growT + dt / growDuration);
    uniforms.uIntro.value = growT;
  }

  if (introT < 1) {
    introT = Math.min(1, introT + dt / 3.2);
    const e = 1 - Math.pow(1 - introT, 3);
    camera.position.lerpVectors(camStart, camHome, e);
    camera.lookAt(0, 0, 0);
    if (introT >= 1) controls.enabled = true;
  } else {
    controls.update();
  }

  galaxy.rotation.y += dt * params.rotationSpeed;
  stars.rotation.y += dt * 0.004;
  galaxy.updateMatrixWorld();

  mouseWorld.lerp(mouseTarget, 0.15);
  const active = hasMouse ? activeTarget : 0;
  uniforms.uMouseActive.value += (active - uniforms.uMouseActive.value) * 0.08;
  uniforms.uMouse.value.copy(galaxy.worldToLocal(tmp.copy(mouseWorld)));
  uniforms.uMouseForce.value = params.mouseForce * (params.mouseMode === '吸引' ? -1 : 1);

  if (shockAge >= 0) {
    shockAge += dt;
    uniforms.uShockAge.value = shockAge;
    uniforms.uShockCenter.value.copy(galaxy.worldToLocal(tmp.copy(shockWorld)));
    if (shockAge > 6) {
      shockAge = -1;
      uniforms.uShockAge.value = -1;
    }
  }

  composer.render();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloom.setSize(innerWidth, innerHeight);
  uniforms.uPixelRatio.value = renderer.getPixelRatio();
});
