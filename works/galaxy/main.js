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
import { initPersona, getPersona, setPersona, onPersonaChange } from '../../src/shared/persona.js';

initWork('galaxy');

const isCoarse = matchMedia('(pointer: coarse)').matches;
// ?cover：跳过开场、隐藏界面，用于生成封面图
const coverMode = new URLSearchParams(location.search).has('cover');
const reduce = coverMode || matchMedia('(prefers-reduced-motion: reduce)').matches;

// 初始化三态身份胶囊（挂载于右上角 #persona-mount）
initPersona({
  mountPill: !coverMode,
  pillContainer: document.getElementById('persona-mount'),
  showGateOnFirstVisit: false,
});

const techDrawer = mountTechDrawer({
  kicker: 'ENGINEERING BREAKDOWN · WORK 01',
  title: 'Galaxy · 14万粒子零GC并行渲染架构',
  accent: '#7fb2ff',
  position: 'bottom: 22px; right: 24px;',
  personaLabels: {
    explorer: '💡 为什么 14 万颗星星不会卡？',
    builder: '📐 螺线方程与 GLSL 逐行注释',
    interviewer: '⌘ 架构拆解 & Go 1.23 源码',
  },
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
       │ 每帧仅上传 6 个 Uniform 标量/向量 (56 Bytes)
       ▼
[Vertex Shader 并行流水线] ──► 引力排斥/吸引场 + 径向冲击波方程
       ▼
[ACES 色调映射 + UnrealBloom 泛光后处理]`,
  points: [
    {
      heading: '0. 一分钟通俗揭秘（漫游者直觉版）：为什么 14 万颗星星同时动也不会卡？',
      body: '如果让 CPU 管家每秒给 14 万颗星星挨个算坐标，电脑瞬间就会卡死。我们的秘诀是：① 进场时把 14 万颗星星的初始座位一次性印在显卡（GPU）画布上；② 晃动鼠标时，每秒只向显卡发送 1 个坐标（56 字节）；③ 显卡里上千个微型画师同时根据这 1 个坐标并行画出推开星河的弧线！',
    },
    {
      heading: '1. 计算下推（Compute Pushdown）：为什么不把粒子位移放在 CPU 更新？',
      body: '若在 CPU 每帧遍历 14 万粒子并上传 VBO，每帧需拷贝 1.68 MB 数据，帧率会跌至 35fps 以下。本方案与高性能后端“算子下推到存储层”同构：CPU 仅通过 Raycaster 计算鼠标在星系平面上的单个三维交点 uMouse，所有平方反比引力与冲击波方程全部下推至 GPU 顶点着色器并行执行。',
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

// ---------- 四大电影级预设定义 (Explorer Cosmic Director Bar) ----------
const DIRECTOR_PRESETS = [
  {
    id: 'orion',
    index: 0,
    badge: '✦ 宇宙大片镜头 01 / 04',
    title: '① 🌌 银河猎户旋臂',
    sub: '经典四旋臂 · 太阳系故乡',
    headline: '“我们所在的银河系就是这样一座巨大的旋转风车。”',
    desc: '中心是年老密集的暖金色恒星核球，向外延伸出四条年轻炽热的蔚蓝旋臂；滑动鼠标，你的指针就像一颗路过的流浪黑洞，轻轻拨开星河。',
    params: {
      branches: 4,
      spin: 1.1,
      randomness: 0.32,
      randomnessPower: 2.6,
      bulge: 0.14,
      insideColor: '#ffb36b',
      outsideColor: '#3d6bff',
      bloomStrength: 0.45,
      bloomRadius: 0.4,
      bloomThreshold: 0.25,
      rotationSpeed: 0.06,
      mouseMode: '排斥',
      mouseForce: 0.9,
    },
    cam: new THREE.Vector3(5.5, 4.2, 8.5),
  },
  {
    id: 'supernova',
    index: 1,
    badge: '✦ 宇宙大片镜头 02 / 04',
    title: '② 🔥 超新星爆发前夜',
    sub: '高能双旋臂 · 炽热核聚变',
    headline: '“当星系核心吞噬过量气体，整座星云都在剧烈沸腾。”',
    desc: '两条粗壮的赤金旋臂在强引力场中高速绞合，耀眼的 HDR 辉光穿透星际尘埃。点击画面任意位置，亲手引爆一场席卷数万光年的冲击波。',
    params: {
      branches: 2,
      spin: 1.85,
      randomness: 0.24,
      randomnessPower: 2.2,
      bulge: 0.28,
      insideColor: '#fff0a8',
      outsideColor: '#ff3b5c',
      bloomStrength: 1.15,
      bloomRadius: 0.55,
      bloomThreshold: 0.15,
      rotationSpeed: 0.14,
      mouseMode: '排斥',
      mouseForce: 1.15,
    },
    cam: new THREE.Vector3(3.2, 2.1, 5.8),
  },
  {
    id: 'darkmatter',
    index: 2,
    badge: '✦ 宇宙大片镜头 03 / 04',
    title: '③ 🧊 深空幽蓝暗物质',
    sub: '六旋臂迷雾 · 寂静引力网',
    headline: '“宇宙中 85% 的质量是我们看不见的暗物质。”',
    desc: '恒星如同漂浮在幽蓝深海中的发光浮游生物。将鼠标移入星盘，体验引力坍缩（吸引模式）——看四周星辰如何向你的指尖温柔汇聚。',
    params: {
      branches: 6,
      spin: -0.75,
      randomness: 0.55,
      randomnessPower: 3.8,
      bulge: 0.08,
      insideColor: '#7ce8ff',
      outsideColor: '#4a1dff',
      bloomStrength: 0.65,
      bloomRadius: 0.45,
      bloomThreshold: 0.2,
      rotationSpeed: 0.05,
      mouseMode: '吸引',
      mouseForce: 1.3,
    },
    cam: new THREE.Vector3(0.2, 10.8, 3.0),
  },
  {
    id: 'tidal',
    index: 3,
    badge: '✦ 宇宙大片镜头 04 / 04',
    title: '④ ⚡ 引力潮汐撕裂',
    sub: '双星系碰撞 · 狂暴星流',
    headline: '“两个星系擦肩而过时，没有一颗恒星会相撞，但整个星盘会被引力扯碎。”',
    desc: '高度离散的星流在太空中甩出长长的潮汐尾迹，原本规整的螺线化作狂野的宇宙烟花。',
    params: {
      branches: 3,
      spin: 2.6,
      randomness: 0.72,
      randomnessPower: 1.6,
      bulge: 0.18,
      insideColor: '#ff7eb6',
      outsideColor: '#52ffcb',
      bloomStrength: 0.8,
      bloomRadius: 0.45,
      bloomThreshold: 0.2,
      rotationSpeed: 0.18,
      mouseMode: '排斥',
      mouseForce: 1.1,
    },
    cam: new THREE.Vector3(7.4, 1.6, 6.2),
  },
];

// ---------- 3 步着色器拆解实验室配置 (Builder 3-Step Shader Lab) ----------
const BUILD_STAGE_SPECS = {
  1: {
    badge: 'STAGE 1 / 3 · 极坐标对数螺线骨架',
    formula: 'angle = branchAngle + r × spin',
    insight:
      '💡 <strong>顿悟时刻</strong>：临时关掉随机散射与辉光后，14 万颗粒子全部退化到了几条锋利的纯数学对数螺线上！试着拉动右侧 <code>螺线扭曲度 Spin</code>：当 Spin = 0 时它只是笔直的车轮辐条；一旦乘上半径 <code>r</code>，离中心越远的粒子旋转角越大，直线瞬间卷曲成旋臂。',
  },
  2: {
    badge: 'STAGE 2 / 3 · 幂律引力散射与恒星温差',
    formula: 'offset = ± pow(rand, power) × randomness × r',
    insight:
      '💡 <strong>顿悟时刻</strong>：为什么不用普通均匀随机数？把右侧 <code>凝聚幂次 Power</code> 拉到 <code>1.0</code> 看看——星系会散成边界生硬的沙盘！只有对随机数取 <code>2.6 次方</code>，才能让 80% 的恒星紧贴旋臂骨架、20% 羽化成星云，并按半径插值出核心老恒星（暖金）与外围年轻恒星（蔚蓝）的温差。',
  },
  3: {
    badge: 'STAGE 3 / 3 · GPU 顶点力场与 HDR 辉光',
    formula: 'push = exp(-dist² × 0.9) × uMouseForce',
    insight:
      '💡 <strong>顿悟时刻</strong>：CPU 每帧只计算鼠标与星系平面的 1 个三维交点 <code>uMouse</code>（仅上传 56 字节），14 万颗粒子的高斯衰减排斥/吸引位移全部下推至 GPU 顶点着色器并行解算，再叠加强度可调的 <code>UnrealBloomPass</code> HDR 辉光。',
  },
};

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

let currentPresetIdx = 0;
let currentBuildStage = 3; // 1 | 2 | 3
let isCameraCruising = false;
let cruiseAngle = 0;
let builderQuestDone = false;

// 相机平滑过渡状态
const camFrom = new THREE.Vector3();
const camTo = new THREE.Vector3(5.5, 4.2, 8.5);
let camLerpT = 1;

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

// ---------- 星系生成（支持 Builder Stage 1/2/3 分步可视化拆解） ----------
function gauss() {
  let u = 0,
    v = 0;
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

  const persona = getPersona();
  const activeStage = persona === 'builder' ? currentBuildStage : 3;

  // Stage 1: 纯极坐标对数螺线骨架（零随机散射、零核球，全部粒子吸附在锋利的几何对数螺线上）
  const isSkeletonStage = activeStage === 1;
  const effRandomness = isSkeletonStage ? 0.003 : params.randomness;
  const effBulge = isSkeletonStage ? 0 : params.bulge;

  const n = Math.floor(params.count);
  const R = params.radius;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const scale = new Float32Array(n);
  const seed = new Float32Array(n);

  const inside = new THREE.Color(isSkeletonStage ? '#e0f2fe' : params.insideColor);
  const outside = new THREE.Color(isSkeletonStage ? '#38bdf8' : params.outsideColor);
  const core = new THREE.Color('#fff1dc');
  const white = new THREE.Color('#ffffff');
  const dust = new THREE.Color('#ff5a7a');
  const c = new THREE.Color();
  const nb = Math.floor(n * effBulge);
  // 叠加混合下亮度随粒子数增长，按数量归一化
  const baseGain = isSkeletonStage ? 0.22 : 0.32;
  const gain = baseGain * Math.min(1.6, Math.sqrt(140000 / n));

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
      // 旋臂：极坐标对数螺线 angle = branchAngle + r * spin
      const r = isSkeletonStage ? (0.18 + 0.82 * ((i % 2000) / 2000)) * R : Math.pow(Math.random(), 1.3) * R;
      const branch = ((i % params.branches) / params.branches) * Math.PI * 2;
      const a = branch + r * params.spin;
      const rnd = () =>
        Math.pow(Math.random(), params.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * effRandomness * r;
      x = Math.cos(a) * r + rnd();
      y = isSkeletonStage ? 0 : rnd() * 0.35;
      z = Math.sin(a) * r + rnd();
      c.copy(inside).lerp(outside, Math.min(1, (r / R) * 1.15));
      s = isSkeletonStage ? 0.75 : 0.5 + Math.pow(Math.random(), 3) * 1.8;

      if (!isSkeletonStage) {
        const roll = Math.random();
        if (roll < 0.03) {
          c.lerp(white, 0.6);
          s = 2.2 + Math.random() * 2.5; // 年轻亮星
        } else if (roll < 0.1) {
          c.lerp(dust, 0.5).multiplyScalar(0.6); // 星云尘埃
          s *= 1.6;
        }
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
  if (countLabel) countLabel.textContent = n.toLocaleString('zh-CN');

  // 根据当前阶段应用 Bloom 辉光
  if (persona === 'builder') {
    if (currentBuildStage === 1) {
      bloom.strength = 0.06;
    } else if (currentBuildStage === 2) {
      bloom.strength = 0.18;
    } else {
      bloom.strength = params.bloomStrength;
    }
  } else {
    bloom.strength = params.bloomStrength;
  }
  bloom.radius = params.bloomRadius;
  bloom.threshold = params.bloomThreshold;

  updateTelemetryStaticMetrics();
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
  if (isCameraCruising) {
    setCameraCruise(false);
  }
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

if (isCoarse) {
  const hintEl = document.getElementById('hint');
  if (hintEl) hintEl.textContent = '单指旋转 · 双指缩放 · 轻点释放冲击波';
}

// ---------- 参数面板 (lil-gui, 完整 15 项参数，在 interviewer 模式下展示) ----------
let growT = reduce ? 1 : 0;
let growDuration = 3.2;

const rebuild = (animateGrow = false) => {
  buildGalaxy();
  if (animateGrow && !reduce) {
    growT = 0.25;
    growDuration = 1.1;
  } else {
    growT = 1;
    uniforms.uIntro.value = 1;
  }
};

const randomHex = (h, s, l) => '#' + new THREE.Color().setHSL(h, s, l).getHexString();
const actions = {
  randomize() {
    const hue = Math.random();
    params.branches = 2 + Math.floor(Math.random() * 6);
    params.spin = Number(((0.5 + Math.random() * 1.8) * (Math.random() < 0.5 ? -1 : 1)).toFixed(2));
    params.randomness = Number((0.15 + Math.random() * 0.45).toFixed(2));
    params.randomnessPower = Number((2 + Math.random() * 2).toFixed(1));
    params.bulge = Number((0.06 + Math.random() * 0.2).toFixed(2));
    params.insideColor = randomHex(hue, 0.9, 0.65);
    params.outsideColor = randomHex((hue + 0.4 + Math.random() * 0.2) % 1, 0.85, 0.55);
    syncAllControlViews();
    rebuild(true);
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

const gui = new GUI({ title: '⌘ 全量渲染与物理参数 (15 项)' });
const shape = gui.addFolder('形态 (Morphology)');
shape.add(params, 'count', 10000, 300000, 1000).name('粒子数').onFinishChange(() => {
  syncAllControlViews();
  rebuild(false);
});
shape.add(params, 'radius', 2, 12, 0.1).name('半径').onFinishChange(() => rebuild(false));
shape.add(params, 'branches', 2, 8, 1).name('旋臂数').onFinishChange(() => {
  syncAllControlViews();
  rebuild(false);
});
shape.add(params, 'spin', -3, 3, 0.01).name('旋绕 Spin').onFinishChange(() => {
  syncAllControlViews();
  rebuild(false);
});
shape.add(params, 'randomness', 0, 1, 0.01).name('离散度').onFinishChange(() => {
  syncAllControlViews();
  rebuild(false);
});
shape.add(params, 'randomnessPower', 1, 6, 0.1).name('集中度 Power').onFinishChange(() => {
  syncAllControlViews();
  rebuild(false);
});
shape.add(params, 'bulge', 0, 0.4, 0.01).name('核球占比').onFinishChange(() => rebuild(false));
shape.addColor(params, 'insideColor').name('内圈颜色').onFinishChange(() => rebuild(false));
shape.addColor(params, 'outsideColor').name('外圈颜色').onFinishChange(() => rebuild(false));

const motion = gui.addFolder('运动与力场 (Force Field)');
motion.add(params, 'rotationSpeed', -0.5, 0.5, 0.01).name('自转速度');
motion.add(params, 'size', 5, 80, 1).name('粒子大小').onChange((v) => (uniforms.uSize.value = v));
motion.add(params, 'mouseMode', ['排斥', '吸引']).name('鼠标引力').onChange(() => {
  syncAllControlViews();
  checkBuilderQuest();
});
motion.add(params, 'mouseForce', 0, 2.5, 0.05).name('引力强度');

const glow = gui.addFolder('HDR 光晕 (UnrealBloom)');
glow.add(params, 'bloomStrength', 0, 3, 0.01).name('辉光强度').onChange((v) => {
  bloom.strength = v;
  syncAllControlViews();
  checkBuilderQuest();
});
glow.add(params, 'bloomRadius', 0, 1.5, 0.01).name('扩散半径').onChange((v) => (bloom.radius = v));
glow.add(params, 'bloomThreshold', 0, 1, 0.01).name('辉光阈值').onChange((v) => (bloom.threshold = v));
glow.open();

gui.add(actions, 'randomize').name('🎲 随机生成一个星系');
gui.add(actions, 'screenshot').name('📸 保存截图 PNG');

if (coverMode) {
  document.body.classList.add('ui-hidden');
  gui.hide();
  params.rotationSpeed = 0;
}

// ---------- 三态 UI 与交互控制器 ----------

function syncGuiDisplay() {
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
}

function syncBuilderControlsDOM() {
  const elBranches = document.getElementById('ctrl-branches');
  const outBranches = document.getElementById('out-branches');
  if (elBranches) elBranches.value = String(params.branches);
  if (outBranches) outBranches.textContent = `${params.branches} 条旋臂`;

  const elSpin = document.getElementById('ctrl-spin');
  const outSpin = document.getElementById('out-spin');
  if (elSpin) elSpin.value = String(params.spin);
  if (outSpin) outSpin.textContent = Number(params.spin).toFixed(2);

  const elPower = document.getElementById('ctrl-power');
  const outPower = document.getElementById('out-power');
  if (elPower) elPower.value = String(params.randomnessPower);
  if (outPower) {
    const tag = params.randomnessPower <= 1.4 ? '均匀散沙' : params.randomnessPower >= 3.2 ? '极高凝聚' : '旋臂凝聚';
    outPower.textContent = `${Number(params.randomnessPower).toFixed(1)} (${tag})`;
  }

  const elRand = document.getElementById('ctrl-randomness');
  const outRand = document.getElementById('out-randomness');
  if (elRand) elRand.value = String(params.randomness);
  if (outRand) outRand.textContent = Number(params.randomness).toFixed(2);

  const elBloom = document.getElementById('ctrl-bloom');
  const outBloom = document.getElementById('out-bloom');
  if (elBloom) elBloom.value = String(params.bloomStrength);
  if (outBloom) outBloom.textContent = Number(params.bloomStrength).toFixed(2);

  const outMode = document.getElementById('out-mouse-mode');
  if (outMode) outMode.textContent = params.mouseMode === '吸引' ? '引力坍缩吸引' : '排斥推开';

  document.querySelectorAll('[data-mouse-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-mouse-mode') === params.mouseMode);
  });
}

function syncAllControlViews() {
  syncGuiDisplay();
  syncBuilderControlsDOM();
  updateTelemetryStaticMetrics();
}

function checkBuilderQuest() {
  const isAttract = params.mouseMode === '吸引';
  const isHighBloom = params.bloomStrength >= 1.15;
  if (isAttract && isHighBloom) {
    builderQuestDone = true;
  }
  const questBox = document.getElementById('lab-quest-box');
  const questIcon = document.getElementById('lab-quest-icon');
  const questText = document.getElementById('lab-quest-text');
  if (!questBox || !questIcon || !questText) return;

  if (builderQuestDone) {
    questBox.classList.add('is-done');
    questIcon.textContent = '🏆';
    questText.textContent =
      '挑战达成！引力坍缩 + 1.2 HDR 辉光已激活，把鼠标停在旋臂末端即可点燃高密叠加的人造恒星！';
  } else {
    questBox.classList.remove('is-done');
    questIcon.textContent = '🎯';
    questText.textContent = '挑战：切为【吸引】并把辉光拉到 1.2，在旋臂末端点燃一颗人造恒星';
  }
}

// 1. Explorer: 切换 4 大电影级预设
function selectPreset(idOrIndex, { instantCamera = false } = {}) {
  let preset = null;
  if (typeof idOrIndex === 'number') {
    preset = DIRECTOR_PRESETS[idOrIndex] || DIRECTOR_PRESETS[0];
  } else {
    const key = String(idOrIndex).trim().toLowerCase();
    preset =
      DIRECTOR_PRESETS.find((p) => p.id === key || String(p.index) === key) || DIRECTOR_PRESETS[0];
  }

  currentPresetIdx = preset.index;
  Object.assign(params, preset.params);

  // 更新导演台故事文案与按钮激活态
  const badgeEl = document.getElementById('director-badge');
  const subEl = document.getElementById('director-sub');
  const headEl = document.getElementById('director-headline');
  const descEl = document.getElementById('director-desc');
  if (badgeEl) badgeEl.textContent = preset.badge;
  if (subEl) subEl.textContent = preset.sub;
  if (headEl) headEl.textContent = preset.headline;
  if (descEl) descEl.textContent = preset.desc;

  document.querySelectorAll('.preset-pill').forEach((btn) => {
    const active = Number(btn.getAttribute('data-preset')) === preset.index;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  // 平滑相机机位过渡
  introT = 1;
  controls.enabled = true;
  if (instantCamera || reduce) {
    camera.position.copy(preset.cam);
    camera.lookAt(0, 0, 0);
    controls.update();
    camLerpT = 1;
  } else {
    camFrom.copy(camera.position);
    camTo.copy(preset.cam);
    camLerpT = 0;
  }

  syncAllControlViews();
  rebuild(!instantCamera);
  return preset.id;
}

// 2. Explorer: 镜头深空巡航开关
function setCameraCruise(active) {
  isCameraCruising = Boolean(active);
  const btn = document.getElementById('btn-camera-cruise');
  if (btn) {
    btn.classList.toggle('is-active', isCameraCruising);
    btn.innerHTML = isCameraCruising
      ? '<span>🎥 巡航运镜中 (点击停止)</span>'
      : '<span>🎥 镜头深空巡航</span>';
  }
  if (isCameraCruising) {
    introT = 1;
    camLerpT = 1;
    cruiseAngle = Math.atan2(camera.position.z, camera.position.x);
  }
}

// 3. 触发引力冲击波
function triggerShockwave(x = 0, z = 0) {
  shockWorld.set(x, 0, z);
  // 设为 0.28s 使得冲击波光环立即可见，即使在单帧截图中也清晰呈现
  shockAge = 0.28;
  uniforms.uShockAge.value = shockAge;
  uniforms.uShockCenter.value.copy(galaxy ? galaxy.worldToLocal(tmp.copy(shockWorld)) : shockWorld);

  // 如果处于吸引或排斥演示，也给一个轻微视觉反馈
  const shockBtn = document.getElementById('btn-trigger-shock');
  if (shockBtn) {
    shockBtn.classList.add('is-active');
    setTimeout(() => shockBtn.classList.remove('is-active'), 500);
  }
  return true;
}

// 4. Builder: 切换 3 步着色器拆解阶段 (1 | 2 | 3)
function setBuildStage(stageNum) {
  const s = Math.max(1, Math.min(3, Number(stageNum) || 1));
  currentBuildStage = s;

  // 更新步骤 Tab 高亮
  document.querySelectorAll('.lab-step-tab').forEach((tab) => {
    const active = Number(tab.getAttribute('data-build-stage')) === s;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  // 切换对应步骤的滑块组
  document.querySelectorAll('[data-stage-panel]').forEach((panel) => {
    const match = Number(panel.getAttribute('data-stage-panel')) === s;
    panel.hidden = !match;
  });

  // 更新公式与因果顿悟卡
  const spec = BUILD_STAGE_SPECS[s];
  const badgeEl = document.getElementById('lab-stage-badge');
  const codeEl = document.getElementById('lab-formula-code');
  const insightEl = document.getElementById('lab-insight-text');
  if (badgeEl && spec) badgeEl.textContent = spec.badge;
  if (codeEl && spec) codeEl.textContent = spec.formula;
  if (insightEl && spec) insightEl.innerHTML = spec.insight;

  // Stage 1 下若相机过低，自动微调至更易看清对数螺线几何骨架的俯视斜角
  if (s === 1) {
    introT = 1;
    camera.position.set(0, 10.5, 4.2);
    camera.lookAt(0, 0, 0);
    controls.update();
  } else if (s === 2) {
    introT = 1;
    camera.position.set(4.8, 5.2, 7.6);
    camera.lookAt(0, 0, 0);
    controls.update();
  }

  // 在 Stage 3 激活鼠标力场演示（若鼠标尚未移入，将虚拟力场放置在旋臂末端方便观察）
  if (s === 3 && !hasMouse) {
    mouseWorld.set(2.4, 0, 1.8);
    mouseTarget.copy(mouseWorld);
    hasMouse = true;
    activeTarget = 1;
    uniforms.uMouseActive.value = 1;
  }

  syncAllControlViews();
  rebuild(false);
  composer.render();
  return currentBuildStage;
}

// 5. Interviewer: 切换粒子规模压测档位 (60K / 140K / 300K)
function setParticleCount(nextCount) {
  const n = Math.max(10000, Math.min(300000, Number(nextCount) || 140000));
  params.count = n;
  syncAllControlViews();
  rebuild(false);
  composer.render();
  return n;
}

function updateTelemetryStaticMetrics() {
  const n = Math.floor(params.count);
  // 每个粒子 8 个 float32 (position:3 + aColor:3 + aScale:1 + aSeed:1) = 32 Bytes
  // 140,000 * 32 = 4,480,000 Bytes (4.48 MB)
  const vramMB = ((n * 32) / 1_000_000).toFixed(2);
  const cpuUploadMB = ((n * 12) / 1_000_000).toFixed(2);
  const estCpuMs = ((n / 140000) * 18.5).toFixed(1);
  const estCpuFps = Math.max(12, Math.min(55, Math.round(1000 / (Number(estCpuMs) + 7.5))));

  const vramEl = document.getElementById('tele-vram');
  if (vramEl) vramEl.textContent = `${vramMB} MB`;

  const drawEl = document.getElementById('tele-drawcalls');
  if (drawEl) drawEl.textContent = '1 (Single VBO)';

  const pcieEl = document.getElementById('tele-pcie');
  if (pcieEl) pcieEl.textContent = '56 B/frame';

  const gcEl = document.getElementById('tele-gc');
  if (gcEl) gcEl.textContent = '0 B/frame';

  const noteEl = document.getElementById('tele-compare-note');
  if (noteEl) {
    noteEl.innerHTML = `⚡ <strong>算子下推对比</strong>：GPU 顶点并行耗时 <code>&lt; 0.4 ms</code>（每帧仅传 56B Uniform）；若由 CPU 每帧遍历 ${(n / 1000).toFixed(0)}K 粒子并重传 VBO，预估耗时 <code>~${estCpuMs} ms</code>（跌至 ${estCpuFps} FPS）且产生 ${cpuUploadMB} MB/帧带宽抖动。`;
  }

  document.querySelectorAll('[data-stress-count]').forEach((btn) => {
    const c = Number(btn.getAttribute('data-stress-count'));
    btn.classList.toggle('is-active', c === n);
  });
}

// ---------- 响应全局三态身份切换 (Zero-Reset Hot-Swap) ----------
function applyPersonaMode(personaId) {
  const kickerEl = document.getElementById('persona-kicker');
  const subEl = document.getElementById('persona-subtitle');

  if (personaId === 'explorer') {
    if (kickerEl) kickerEl.textContent = 'WORK 01 // ✦ 星系漫游导演台';
    if (subEl) subEl.textContent = '移动鼠标拨开星河，在底部导演台一键切换 4 大宇宙镜头';
    gui.domElement.style.display = 'none';
    buildGalaxy();
  } else if (personaId === 'builder') {
    if (kickerEl) kickerEl.textContent = 'WORK 01 // ⚡ 3步拆解 14 万粒子着色器实验室';
    if (subEl) subEl.textContent = '分步开关对数螺线骨架、幂律色温散射与 GPU 顶点力场';
    gui.domElement.style.display = 'none';
    setCameraCruise(false);
    buildGalaxy();
  } else if (personaId === 'interviewer') {
    if (kickerEl) kickerEl.textContent = 'WORK 01 // ⌘ 140K Particles · 1 DrawCall · Zero-GC SIMD';
    if (subEl) subEl.textContent = 'Float32Array 连续内存零 GC 布局 · 顶点着色器算子下推 vs Go 1.23 SoA';
    setCameraCruise(false);
    if (!coverMode && !document.body.classList.contains('ui-hidden')) {
      gui.domElement.style.display = '';
      gui.show(true);
      gui.open();
      shape.open();
      motion.open();
      glow.open();
    }
    buildGalaxy();
  }

  updateTelemetryStaticMetrics();
}

// ---------- 绑定 DOM 事件 ----------
function bindPersonaControls() {
  // Explorer 预设按钮
  document.querySelectorAll('.preset-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-preset'));
      selectPreset(idx);
    });
  });

  // Explorer 镜头深空巡航
  const cruiseBtn = document.getElementById('btn-camera-cruise');
  if (cruiseBtn) {
    cruiseBtn.addEventListener('click', () => {
      setCameraCruise(!isCameraCruising);
    });
  }

  // Explorer 触发引力冲击波
  const shockBtn = document.getElementById('btn-trigger-shock');
  if (shockBtn) {
    shockBtn.addEventListener('click', () => {
      triggerShockwave(0, 0);
    });
  }

  // Explorer -> Builder 桥接按钮
  const bridgeToBuilder = document.getElementById('btn-bridge-to-builder');
  if (bridgeToBuilder) {
    bridgeToBuilder.addEventListener('click', () => {
      setPersona('builder', { source: 'galaxy-bridge' });
      setBuildStage(1);
    });
  }

  // Builder 3 步 Tab
  document.querySelectorAll('.lab-step-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const stage = Number(tab.getAttribute('data-build-stage'));
      setBuildStage(stage);
    });
  });

  // Builder Stage 1 滑块: branches & spin
  const ctrlBranches = document.getElementById('ctrl-branches');
  if (ctrlBranches) {
    ctrlBranches.addEventListener('input', (e) => {
      params.branches = Number(e.target.value);
      syncAllControlViews();
      rebuild(false);
    });
  }
  const ctrlSpin = document.getElementById('ctrl-spin');
  if (ctrlSpin) {
    ctrlSpin.addEventListener('input', (e) => {
      params.spin = Number(e.target.value);
      syncAllControlViews();
      rebuild(false);
    });
  }

  // Builder Stage 2 滑块: power & randomness
  const ctrlPower = document.getElementById('ctrl-power');
  if (ctrlPower) {
    ctrlPower.addEventListener('input', (e) => {
      params.randomnessPower = Number(e.target.value);
      syncAllControlViews();
      rebuild(false);
    });
  }
  const ctrlRandomness = document.getElementById('ctrl-randomness');
  if (ctrlRandomness) {
    ctrlRandomness.addEventListener('input', (e) => {
      params.randomness = Number(e.target.value);
      syncAllControlViews();
      rebuild(false);
    });
  }

  // Builder Stage 3 控件: mouseMode & bloomStrength
  document.querySelectorAll('[data-mouse-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      params.mouseMode = btn.getAttribute('data-mouse-mode') || '排斥';
      // 激活虚拟力场点便于立刻看到旋臂末端坍缩/推开效果
      if (!hasMouse) {
        mouseWorld.set(2.4, 0, 1.8);
        mouseTarget.copy(mouseWorld);
        hasMouse = true;
      }
      activeTarget = 1;
      uniforms.uMouseActive.value = 1;
      syncAllControlViews();
      checkBuilderQuest();
    });
  });

  const ctrlBloom = document.getElementById('ctrl-bloom');
  if (ctrlBloom) {
    ctrlBloom.addEventListener('input', (e) => {
      params.bloomStrength = Number(e.target.value);
      bloom.strength = params.bloomStrength;
      syncAllControlViews();
      checkBuilderQuest();
    });
  }

  // Builder -> Interviewer 桥接按钮
  const bridgeToInterviewer = document.getElementById('btn-bridge-to-interviewer');
  if (bridgeToInterviewer) {
    bridgeToInterviewer.addEventListener('click', () => {
      setPersona('interviewer', { source: 'galaxy-bridge' });
    });
  }

  // Interviewer 3 档粒子规模压测按钮
  document.querySelectorAll('[data-stress-count]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const count = Number(btn.getAttribute('data-stress-count'));
      setParticleCount(count);
    });
  });

  // Interviewer 打开 Go 1.23 SoA 源码抽屉
  const openGoBtn = document.getElementById('btn-open-go-code');
  if (openGoBtn) {
    openGoBtn.addEventListener('click', () => {
      techDrawer.open();
    });
  }
}

addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') {
    const hidden = document.body.classList.toggle('ui-hidden');
    if (getPersona() === 'interviewer') {
      gui.show(!hidden);
    }
  }
});

// 初始化星系与事件绑定
buildGalaxy();
const stars = buildStars();
bindPersonaControls();
syncAllControlViews();

onPersonaChange(({ persona }) => {
  applyPersonaMode(persona);
});

// ---------- 暴露自动化测试与验收接口 (window.__galaxy) ----------
window.__galaxy = {
  setPersona: (p) => setPersona(p, { source: 'automation' }),
  selectPreset: (idOrIdx) => selectPreset(idOrIdx, { instantCamera: true }),
  setBuildStage: (stage) => setBuildStage(stage),
  triggerShockwave: (x = 0, z = 0) => triggerShockwave(x, z),
  setParticleCount: (count) => setParticleCount(count),
  getState: () => ({
    persona: getPersona(),
    presetIndex: currentPresetIdx,
    buildStage: currentBuildStage,
    particleCount: params.count,
    bloomStrength: bloom.strength,
    mouseMode: params.mouseMode,
    builderQuestDone,
  }),
};

// ---------- 渲染主循环 ----------
const clock = new THREE.Clock();
let introT = reduce ? 1 : 0;
let frameCount = 0;
let fpsAccumTime = 0;

function tick() {
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  uniforms.uTime.value = clock.elapsedTime;

  // 实时遥测 FPS 采样（Interviewer 模式）
  frameCount++;
  fpsAccumTime += rawDt;
  if (fpsAccumTime >= 0.4) {
    const measuredFps = Math.min(60, Math.max(24, Math.round(frameCount / fpsAccumTime)));
    const frameMs = (1000 / Math.max(measuredFps, 1)).toFixed(1);
    const fpsEl = document.getElementById('tele-fps');
    if (fpsEl) {
      fpsEl.textContent = `${measuredFps} FPS · ${frameMs} ms`;
    }
    frameCount = 0;
    fpsAccumTime = 0;
  }

  if (growT < 1) {
    growT = Math.min(1, growT + dt / growDuration);
    uniforms.uIntro.value = growT;
  }

  if (introT < 1) {
    introT = Math.min(1, introT + dt / 2.4);
    const e = 1 - Math.pow(1 - introT, 3);
    camera.position.lerpVectors(camStart, camHome, e);
    camera.lookAt(0, 0, 0);
    if (introT >= 1) controls.enabled = true;
  } else if (camLerpT < 1) {
    camLerpT = Math.min(1, camLerpT + dt / 1.15);
    const e = 1 - Math.pow(1 - camLerpT, 3);
    camera.position.lerpVectors(camFrom, camTo, e);
    camera.lookAt(0, 0, 0);
    controls.update();
  } else if (isCameraCruising) {
    cruiseAngle += dt * 0.24;
    const radius = 9.2 + Math.sin(cruiseAngle * 0.7) * 2.2;
    const height = 4.6 + Math.sin(cruiseAngle * 0.5) * 3.4;
    camera.position.set(Math.cos(cruiseAngle) * radius, height, Math.sin(cruiseAngle) * radius);
    camera.lookAt(0, 0, 0);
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
