import '@fontsource/space-grotesk/300.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/jetbrains-mono/400.css';
import * as THREE from 'three';
import './style.css';
import { site } from '../site.js';
import { works } from '../works.js';
import { KEY_ARRIVE, KEY_RETURN } from '../shared/transition.js';
import { initPersona, getPersona, setPersona, onPersonaChange, PERSONAS } from '../shared/persona.js';
import { createSkyScene } from './sky/scene.js';
import { createSound } from './sound.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (n) => String(n).padStart(2, '0');
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const params = new URLSearchParams(location.search);
const isStill = params.has('still');
const isHq = params.has('hq');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCoarse = matchMedia('(pointer: coarse)').matches;
const staticMode = isStill || reduceMotion;

let lastInputType = isCoarse ? 'touch' : 'mouse';
addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType) lastInputType = e.pointerType;
  },
  { capture: true, passive: true }
);

// 文案填充与三态身份系统初始化
document.title = site.name;
$$('[data-site-name]').forEach((el) => (el.textContent = site.name));
$$('[data-site-about]').forEach((el) => (el.textContent = site.about));

const slotTotal = Math.max(7, works.length);
const unlitCount = Math.max(0, slotTotal - works.length);

const HUB_PERSONA_COPY = {
  explorer: {
    tagline: '把冷冰冰的后端算法与图形数学，装进人人都能玩懂的深空电影宇宙。',
    meta: `✦ 漫游视角已就绪 · ${pad(works.length)} 座互动故事星系 · 02 颗奇观天体`,
    routeLabel: '🚀 开启 60 秒星际漫游路线（先看：14万粒子星系大片）',
    banner: '当前以【✦ 漫游视角】浏览：生活故事隐喻 & 电影级导览',
  },
  builder: {
    tagline: '动手改参数、亲手搞崩分布式集群 —— 在看得见的因果律里吃透计算机原理。',
    meta: `⚡ 闯关视角已就绪 · 6 个互动破局挑战 · 实时着色器与协议沙盒`,
    routeLabel: '🎯 开启闯关路线：去共识竞技场挑战“3步搞垮集群”',
    banner: '当前以【⚡ 闯关视角】浏览：分步原理拆解 & 互动破局挑战',
  },
  interviewer: {
    tagline: '2027 届 Go 后端 & 产品工程师作品集：高并发分布式共识仿真引擎与 140K 粒子零 GC 渲染架构。',
    meta: `⌘ 架构验货模式 · Go 1.23 · Raft/Paxos/PBFT/Gossip · GLSL SIMD`,
    routeLabel: '⌘ 30 秒核心架构验货：直达分布式共识全谱压测台 →',
    banner: '当前以【⌘ 面试官验货视角】浏览：全量状态矩阵 & Go 1.23 架构源码',
  },
};

const CELESTIAL_PERSONA_COPY = {
  blackhole: {
    explorer: {
      cardDesc: '“电影《星际穿越》同款巨型黑洞。”注意看黑洞上下两圈发亮的金色光环 —— 那其实是被恐怖引力像哈哈镜一样掰弯的同一个吸积盘。',
      cardFoot: '电影级引力奇观 · 360° 环绕机位',
      inspectDesc:
        '“电影《星际穿越》同款巨型黑洞。”注意看黑洞上下两圈发亮的金色光环 —— 那其实是被恐怖引力像哈哈镜一样掰弯的同一个吸积盘。点击下方按钮一键切换最佳摄影机位！',
      spec: '电影引力奇观 · 360° 环绕',
      presetLabels: ['电影正面特写', '高空俯瞰全貌', '极热蓝光暴走'],
    },
    builder: {
      cardDesc: '“为什么黑洞下半圈也有吸积盘的像？”切换观测倾角与温度，直观观察引力透镜如何把黑洞背面的光线弯折到你眼前，以及左侧朝你飞来的物质为何变蓝。',
      cardFoot: '引力光线弯折 · 多普勒冷暖频移',
      inspectDesc:
        '“为什么黑洞下半圈也有吸积盘的像？”切换观测倾角与温度，直观观察引力透镜如何把黑洞背面的光线弯折到你眼前，以及左侧朝你飞来的物质为何因多普勒效应变蓝。',
      spec: '引力透镜拆解 · 多普勒蓝移',
      presetLabels: ['观察背面光线弯折', '俯视光子环', '触发多普勒8200K蓝移'],
    },
    interviewer: {
      cardDesc: '“实时测地线光线步进与屏幕空间引力透镜。”Fragment Shader 60 步 Raymarching 解算史瓦西度规光子环（38 rs）、黑体辐射色表与相对论多普勒束流。',
      cardFoot: 'GLSL 60-Step Raymarching · 视界 38 rs',
      inspectDesc:
        '“实时测地线光线步进与屏幕空间引力透镜。”Fragment Shader 60 步 Raymarching 解算史瓦西度规光子环（38 rs）、黑体辐射色表（5200K~8200K）与相对论多普勒束流。',
      spec: '视界 38 rs · 60-Step Raymarching',
      presetLabels: ['掠射吸积盘 (5200K)', '高倾角光子环', '相对论极热态 (8200K)'],
    },
  },
  planet: {
    explorer: {
      cardDesc: '“拥有巨大冰晶光环的深空巨行星。”绕到它背对恒星的黑暗夜半球，你能看到极地高空常年跳动的青绿色极光环与风暴气旋眼。',
      cardFoot: '冰晶星环 · 夜半球极光机位',
      inspectDesc:
        '“拥有巨大冰晶光环的深空巨行星。”绕到它背对恒星的黑暗夜半球，你能看到极地高空常年跳动的青绿色极光环与风暴气旋眼。点击下方按钮立即绕到背面看极光！',
      spec: '冰晶星环 · 夜半球极光',
      presetLabels: ['逆光星环大片', '绕去背面看极光', '贴着冰晶环飞行'],
    },
    builder: {
      cardDesc: '“行星光环上的黑色弧形阴影是怎么实时算出来的？”切到夜半球机位，观察巨大的行星球体如何在自己的冰晶环上投下整齐的本影，以及晨昏线的大气散射。',
      cardFoot: '行星本影投射 · 大气散射几何',
      inspectDesc:
        '“行星光环上的黑色弧形阴影是怎么实时算出来的？”切到夜半球机位，观察巨大的行星球体如何在自己的冰晶环上投下整齐的本影，以及晨昏线的大气散射。',
      spec: '几何本影遮挡 · 瑞利大气散射',
      presetLabels: ['观察晨昏线大气散射', '观察行星本影与极光', '近距观察风暴眼'],
    },
    interviewer: {
      cardDesc: '“3D FBM 湍流风带与射线-球体解析本影求交。”球面多层 FBM 噪声驱动纬向流场；星环 Pass 通过解析几何求交计算硬本影衰减，夜半球叠加磁纬极光发射谱。',
      cardFoot: 'Procedural 3D FBM · Ray-Sphere 解析本影',
      inspectDesc:
        '“3D FBM 湍流风带与射线-球体解析本影求交。”球面多层 FBM 噪声驱动纬向流场；星环 Pass 通过解析几何求交计算硬本影衰减，夜半球叠加磁纬极光发射谱。',
      spec: '3D FBM 流场 · 解析本影求交',
      presetLabels: ['晨昏侧逆光 · 卡西尼缝', '行星本影求交 · 极光', '低轨环面 · 气旋眼'],
    },
  },
};

const hintEl = $('#hint');
const defaultHintText = isCoarse
  ? '轻点天体查看 · 再次轻点超光速跃迁'
  : '拖动星空 · 点击星系、黑洞或行星进行超光速跃迁';
const inspectHintText = isCoarse
  ? '单指 360° 环绕 · 双指缩放距离 · 左上角返回星图'
  : '拖拽 360° 环绕观测 · 滚轮缩放距离 · 按 ESC 返回星图';
hintEl.textContent = defaultHintText;

// 列表抽屉
const panel = $('#list-panel');
const listToggle = $('#list-toggle');
const listClose = $('#list-close');
const panelPersonaBanner = $('#panel-persona-banner');
const routeCtaBtn = $('#route-cta');
const routeCtaText = $('#route-cta-text');
let lastFocus = null;

function renderPanelWorks(personaId = getPersona()) {
  const hubCopy = HUB_PERSONA_COPY[personaId] || HUB_PERSONA_COPY.explorer;
  $$('[data-site-tagline]').forEach((el) => (el.textContent = hubCopy.tagline));
  $('#site-meta').textContent = hubCopy.meta;
  if (routeCtaText) routeCtaText.textContent = hubCopy.routeLabel;
  if (panelPersonaBanner) panelPersonaBanner.textContent = hubCopy.banner;

  $('#panel-works').innerHTML = works
    .map((w, i) => {
      const pCopy = w.personaCopy?.[personaId];
      const desc = pCopy?.cardDesc || w.description;
      const highlight = pCopy?.listHighlight || '';
      return `
  <li class="panel-work">
    <a href="works/${esc(w.slug)}/">
      <div class="panel-work-top">
        <span class="panel-num">${pad(i + 1)}</span>
        <span class="panel-name">${esc(w.title)}</span>
        <span class="panel-zh">${esc(w.titleZh || '')}</span>
      </div>
      <p class="panel-desc">${esc(desc)}</p>
      ${highlight ? `<div class="panel-highlight">${esc(highlight)}</div>` : ''}
      <div class="panel-meta">${w.tech.map(esc).join(' · ')} · ${esc(w.year)}</div>
      ${w.cover ? `<img class="panel-thumb" src="${esc(w.cover)}" alt="${esc(w.title)}" loading="lazy" />` : ''}
    </a>
  </li>`;
    })
    .join('');
}

initPersona({
  mountPill: true,
  pillContainer: $('.bar-actions'),
  showGateOnFirstVisit: true,
  gateDelayMs: staticMode ? 0 : 750,
});
renderPanelWorks(getPersona());

$('#panel-links').innerHTML = site.links
  .map((l) => `<li><a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)}</a></li>`)
  .join('');

function openPanel() {
  lastFocus = document.activeElement;
  panel.hidden = false;
  listToggle.setAttribute('aria-expanded', 'true');
  listClose.focus();
}

function closePanel() {
  if (panel.hidden) return;
  panel.hidden = true;
  listToggle.setAttribute('aria-expanded', 'false');
  if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
}

listToggle.addEventListener('click', () => (panel.hidden ? openPanel() : closePanel()));
listClose.addEventListener('click', closePanel);

// 声音
const sound = createSound($('#sound-toggle'));

// 陀螺仪体感按钮（移动端）
const motionBtn = $('#motion-toggle');
const gyro = { enabled: false, nx: 0, ny: 0, baseBeta: null };
if (isCoarse && motionBtn) motionBtn.hidden = false;

function onDeviceOrientation(e) {
  if (e.gamma == null || e.beta == null) return;
  if (gyro.baseBeta === null) gyro.baseBeta = e.beta;
  gyro.nx = THREE.MathUtils.clamp(e.gamma / 25, -1, 1);
  gyro.ny = THREE.MathUtils.clamp((e.beta - gyro.baseBeta) / 25, -1, 1);
}

if (motionBtn) {
  motionBtn.addEventListener('click', async () => {
    if (gyro.enabled) {
      gyro.enabled = false;
      gyro.baseBeta = null;
      removeEventListener('deviceorientation', onDeviceOrientation);
      motionBtn.classList.remove('is-on');
      motionBtn.setAttribute('aria-pressed', 'false');
      return;
    }
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') return;
      }
      gyro.enabled = true;
      gyro.baseBeta = null;
      addEventListener('deviceorientation', onDeviceOrientation);
      motionBtn.classList.add('is-on');
      motionBtn.setAttribute('aria-pressed', 'true');
    } catch {
      // ignore
    }
  });
}

// 星空场景
const canvas = $('#sky');
let sky = null;
try {
  sky = createSkyScene(canvas, works, { coarse: isCoarse, still: staticMode });
} catch {
  document.body.classList.add('no-webgl', 'is-title-in', 'is-ui-ready');
  openPanel();
}

if (sky) {
  const {
    bloomPass,
    finalPass,
    camera,
    rig,
    starLayers,
    nebulaLayers,
    workStars,
    constellation,
    planet,
    blackHole,
    meteors,
    gravLensPass,
    lensPass,
    zoomBlurPass,
    resize,
    render,
  } = sky;

  const labelsLayer = $('#labels');
  const card = $('#star-card');
  const leaderSvg = $('#leader-svg');
  const leaderLine = $('#leader-line');
  const leaderDot = $('#leader-dot');
  const flash = $('#flash');

  const warpTargetName = $('#warp-target-name');
  const warpSpeedEl = $('#warp-speed');
  const inspectBackBtn = $('#inspect-back');
  const inspectKicker = $('#inspect-kicker');
  const inspectTitle = $('#inspect-title');
  const inspectSub = $('#inspect-sub');
  const inspectDesc = $('#inspect-desc');
  const teleDist = $('#tele-dist');
  const teleAngle = $('#tele-angle');
  const teleSpec = $('#tele-spec');
  const inspectPresets = $('#inspect-presets');
  const inspectActions = $('#inspect-actions');
  const inspectEnterBtn = $('#inspect-enter');

  // 构建所有可交互天体实体列表：作品星 + 黑洞 + 气态巨行星
  const targets = [];

  workStars.stars.forEach((s, i) => {
    targets.push({
      index: targets.length,
      id: `work-${i}`,
      slug: s.lit ? s.work.slug : null,
      type: s.lit ? 'work' : 'unlit',
      lit: s.lit,
      star: s,
      getWorldPos: (out) => s.group.getWorldPosition(out),
      getWorldRadius: () => s.baseSize * 0.5,
      minHitPx: 36,
      clampLabel: false,
      caption: s.lit ? s.work.title : '',
      inspectConfig: s.lit
        ? {
            defaultRadius: 21,
            minRadius: 12,
            maxRadius: 46,
            defaultYaw: 0.28,
            defaultPitch: -0.22,
            kicker: `STAR SYSTEM · ${pad(i + 1)}`,
            title: s.work.title,
            sub: s.work.titleZh || '作品恒星系',
            accent: s.work.accent || '#7fb2ff',
            desc: s.work.description,
            spec: `${s.work.tech.join(' · ')} · 双层星环`,
            unitScale: 0.12,
            unitName: 'AU',
            presets: [
              { label: '俯瞰双星环', yaw: 0.32, pitch: -0.44, radius: 21 },
              { label: '掠过沸腾光球', yaw: -0.25, pitch: -0.06, radius: 13.5 },
              { label: '伴星公转轨道', yaw: 0.85, pitch: 0.24, radius: 28 },
            ],
          }
        : null,
    });
  });

  const bhTarget = {
    index: targets.length,
    id: 'blackhole',
    slug: null,
    type: 'blackhole',
    lit: true,
    star: null,
    getWorldPos: (out) => out.copy(blackHole.uniforms.uCenter.value),
    getWorldRadius: () => blackHole.uniforms.uScale.value * 7.5,
    minHitPx: 68,
    clampLabel: false,
    caption: 'Gargantua · 黑洞',
    inspectConfig: {
      defaultRadius: 620,
      minRadius: 380,
      maxRadius: 1120,
      defaultYaw: 0.06,
      defaultPitch: -0.05,
      kicker: 'SINGULARITY · GARGANTUA',
      title: 'Gargantua',
      sub: '史瓦西旋转黑洞',
      accent: '#ffb870',
      desc: '被相对论吸积盘环绕的超大质量黑洞。光线在事件视界外围发生强引力偏折，形成光子环、多普勒蓝移亮翼与爱因斯坦环。',
      spec: '视界 38 rs · 峰值 5200 K',
      unitScale: 1 / 38,
      unitName: 'rs',
      presets: [
        { label: '掠射吸积盘', yaw: 0.05, pitch: -0.04, radius: 600, temp: 5200, spec: '视界 38 rs · 峰值 5200 K' },
        { label: '高轨俯瞰视界', yaw: -0.35, pitch: -0.52, radius: 680, temp: 5200, spec: '高倾角 · 完整光子环' },
        { label: '蓝移极热态 8200K', yaw: 0.16, pitch: 0.16, radius: 520, temp: 8200, spec: '多普勒极热 · 8200 K' },
      ],
    },
  };
  targets.push(bhTarget);

  const planetTarget = {
    index: targets.length,
    id: 'planet',
    slug: null,
    type: 'planet',
    lit: true,
    star: null,
    getWorldPos: (out) => out.copy(planet.group.position),
    getWorldRadius: () => planet.radius * 1.15,
    minHitPx: 84,
    clampLabel: true,
    caption: 'Aether-IV · 巨行星',
    inspectConfig: {
      defaultRadius: 410,
      minRadius: 245,
      maxRadius: 680,
      defaultYaw: -0.38,
      defaultPitch: -0.22,
      kicker: 'EXOPLANET · AETHER-IV',
      title: 'Aether-IV',
      sub: '环状气态巨行星',
      accent: '#6fb3ff',
      desc: '拥有宽阔冰晶环带与卡西尼缝的气态巨行星。高速纬向风带孕育出巨型气旋风暴，夜半球极区常年闪烁青绿色极光。',
      spec: '星环 2.35 R · 极光活跃',
      unitScale: 1 / 120,
      unitName: 'Rₚ',
      presets: [
        { label: '晨昏线与星环', yaw: -0.38, pitch: -0.22, radius: 410, phase: 0, spec: '晨昏侧逆光 · 卡西尼缝' },
        { label: '夜半球极光与本影', yaw: 0.52, pitch: 0.26, radius: 365, phase: 1.85, spec: '行星本影 · 极区极光' },
        { label: '低轨掠过环面', yaw: -0.15, pitch: -0.05, radius: 280, phase: -0.35, spec: '近距环面 · 气旋风暴眼' },
      ],
    },
  };
  targets.push(planetTarget);

  // 为每个可跃迁天体创建无障碍锚点 + 标签
  const targetLinks = targets.map((t) => {
    if (!t.lit) return null;
    const a = document.createElement('a');
    a.className = `star-link${t.type !== 'work' ? ' is-celestial' : ''}`;
    a.href = t.type === 'work' ? `works/${t.slug}/` : `#${t.id}`;
    a.dataset.targetId = t.id;
    a.setAttribute('aria-label', `超光速跃迁至：${t.inspectConfig.title}`);
    a.innerHTML = `<span class="star-caption">${esc(t.caption)}</span>`;
    a.addEventListener('focus', () => {
      if (mode === 'idle' && a.matches(':focus-visible')) setActiveTarget(t.index);
    });
    a.addEventListener('blur', () => {
      if (activeIndex === t.index) setActiveTarget(-1);
    });
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (mode !== 'idle') return;
      if ((isCoarse || lastInputType !== 'mouse') && activeIndex !== t.index) {
        setActiveTarget(t.index);
        return;
      }
      startWarp(t);
    });
    labelsLayer.appendChild(a);
    return a;
  });

  // 状态机: 'intro' | 'returning' | 'idle' | 'warping' | 'inspect' | 'diving'
  let mode = 'intro';
  let introStart = performance.now();
  const repeatIntro = (() => {
    try {
      return sessionStorage.getItem('vibe:intro-seen') === '1';
    } catch {
      return false;
    }
  })();
  try {
    sessionStorage.setItem('vibe:intro-seen', '1');
  } catch {
    // ignore
  }
  const introScale = repeatIntro ? 0.45 : 1.0;

  let activeIndex = -1;
  let cardIndex = -1;
  let lastCardPos = { x: 0, y: 0 };
  const prefetched = new Set();

  const pointer = { x: innerWidth / 2, y: innerHeight / 2, active: false };
  const drag = {
    down: false,
    moved: false,
    sx: 0,
    sy: 0,
    rx: 0,
    ry: 0,
    vx: 0,
    vy: 0,
    startRx: 0,
    startRy: 0,
  };

  // 超光速跃迁与近距离观测状态
  const currentLookAt = new THREE.Vector3().copy(rig.pivot);
  const warp = {
    dir: 'in', // 'in' | 'out'
    target: null,
    start: 0,
    duration: 1500,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromLook: new THREE.Vector3(),
    toLook: new THREE.Vector3(),
    frozenProgress: null,
  };

  const inspect = {
    target: null,
    yaw: 0,
    pitch: 0,
    radius: 100,
    targetYaw: 0,
    targetPitch: 0,
    targetRadius: 100,
    presetIdx: 0,
  };

  let cruise = 0;
  let introZ = 0;
  let diveStar = null;
  let diveStart = 0;
  const diveFrom = new THREE.Vector3();
  const diveTo = new THREE.Vector3();
  const diveStarWorld = new THREE.Vector3();
  const diveLook = new THREE.Vector3();
  let returnStart = 0;
  const returnFrom = new THREE.Vector3();
  const homePos = rig.homePosition(new THREE.Vector3());

  let perfLevel = 0;
  let perfFrames = 0;
  let perfSum = 0;
  let lastAvgMs = 0;
  let lensDisabled = false;

  function finishIntroInstant() {
    mode = 'idle';
    introZ = 0;
    starLayers.uniforms.uTravel.value = cruise;
    nebulaLayers.uniforms.uReveal.value = 1;
    blackHole.uniforms.uReveal.value = 1;
    constellation.uniforms.uDraw.value = 1;
    zoomBlurPass.uniforms.uStrength.value = 0;
    zoomBlurPass.uniforms.uWarp.value = 0;
    for (const s of workStars.stars) {
      s.igniteVal = 1;
      s.popScale = 1;
      s.uniforms.uIgnite.value = 1;
    }
    rig.update({ time: 0, nx: 0, ny: 0, yaw: drag.ry, pitch: drag.rx, still: staticMode, introZ: 0 });
    currentLookAt.copy(rig.pivot);
    document.body.classList.add('is-title-in', 'is-ui-ready');
  }

  function checkReturn() {
    let raw;
    try {
      raw = sessionStorage.getItem(KEY_RETURN);
      sessionStorage.removeItem(KEY_RETURN);
    } catch {
      return false;
    }
    if (!raw) return false;
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return false;
    }
    if (!data || Date.now() - data.t > 8000) return false;
    const star = workStars.stars.find((s) => s.lit && s.work.slug === data.slug);
    if (!star) return false;

    finishIntroInstant();
    mode = 'returning';
    returnStart = performance.now();
    star.group.getWorldPosition(diveStarWorld);
    returnFrom.copy(homePos).lerp(diveStarWorld, 0.94);
    camera.position.copy(returnFrom);
    camera.lookAt(rig.pivot);
    currentLookAt.copy(rig.pivot);
    flash.style.background = `radial-gradient(circle at 50% 50%, #fff 0%, ${star.work.accent || '#7fb2ff'} 30%, #000 80%)`;
    flash.style.opacity = '1';
    return true;
  }

  if (staticMode) {
    finishIntroInstant();
  } else if (!checkReturn()) {
    mode = 'intro';
    introStart = performance.now();
    introZ = 60;
    starLayers.uniforms.uTravel.value = 2400;
  }

  const tmpVec = new THREE.Vector3();
  const tmpTargetPos = new THREE.Vector3();
  const screenPos = targets.map(() => ({
    x: 0,
    y: 0,
    labelX: 0,
    labelY: 0,
    uvx: 0.5,
    uvy: 0.5,
    sizePx: 0,
    visible: false,
  }));

  function projectTargets() {
    camera.updateMatrixWorld();
    const w = innerWidth;
    const h = innerHeight;
    const halfH = Math.tan((camera.fov * Math.PI) / 360);
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      t.getWorldPos(tmpVec);
      const dist = Math.max(1, camera.position.distanceTo(tmpVec));
      tmpVec.project(camera);
      const out = screenPos[i];
      out.visible = tmpVec.z < 1;
      out.x = (tmpVec.x * 0.5 + 0.5) * w;
      out.y = (-tmpVec.y * 0.5 + 0.5) * h;
      out.uvx = tmpVec.x * 0.5 + 0.5;
      out.uvy = tmpVec.y * 0.5 + 0.5;
      out.sizePx = ((t.getWorldRadius() * 2) / (2 * dist * halfH)) * h;
      if (t.clampLabel) {
        out.labelX = THREE.MathUtils.clamp(out.x, 76, w - 92);
        out.labelY = THREE.MathUtils.clamp(out.y, 76, h - 86);
      } else {
        out.labelX = out.x;
        out.labelY = out.y;
      }
    }
  }

  function renderStarCardContent(t, personaId = getPersona()) {
    if (!t) return;
    if (t.type === 'work') {
      const w = t.star.work;
      const pCopy = w.personaCopy?.[personaId] || {};
      const desc = pCopy.cardDesc || w.description;
      const footText = pCopy.cardFoot || w.tech.join(' · ');
      const enterLabel = pCopy.cardEnter || '跃迁观测';
      const directLabel = pCopy.cardDirect || '直接进入';

      card.innerHTML = `
        <div class="card-num">STAR SYSTEM · ${pad(t.star.index + 1)}</div>
        <div class="card-title">${esc(w.title)}</div>
        ${w.titleZh ? `<div class="card-zh">${esc(w.titleZh)}</div>` : ''}
        <p class="card-desc">${esc(desc)}</p>
        <div class="card-foot">
          <span>${esc(footText)}</span>
          <div class="card-actions">
            <button type="button" class="card-enter">
              <span>${esc(enterLabel)}</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
            </button>
            <button type="button" class="card-direct">${esc(directLabel)}</button>
          </div>
        </div>
      `;
      $('.card-enter', card).addEventListener('click', (e) => {
        e.stopPropagation();
        if (mode === 'idle') startWarp(t);
      });
      $('.card-direct', card).addEventListener('click', (e) => {
        e.stopPropagation();
        if (mode === 'idle') startDive(t.star);
      });
    } else if (t.type === 'blackhole' || t.type === 'planet') {
      const cfg = t.inspectConfig;
      const cCopy = CELESTIAL_PERSONA_COPY[t.type]?.[personaId] || {};
      const desc = cCopy.cardDesc || cfg.desc;
      const footText = cCopy.cardFoot || cfg.spec;

      card.innerHTML = `
        <div class="card-num">${esc(cfg.kicker)}</div>
        <div class="card-title">${esc(cfg.title)}</div>
        <div class="card-zh">${esc(cfg.sub)}</div>
        <p class="card-desc">${esc(desc)}</p>
        <div class="card-foot">
          <span>${esc(footText)}</span>
          <button type="button" class="card-enter">
            <span>超光速跃迁</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
          </button>
        </div>
      `;
      $('.card-enter', card).addEventListener('click', (e) => {
        e.stopPropagation();
        if (mode === 'idle') startWarp(t);
      });
    } else {
      card.innerHTML = `<div class="card-unlit">尚未点亮 · 下一件作品的位置</div>`;
    }
  }

  function setActiveTarget(idx) {
    if (idx === activeIndex) return;
    activeIndex = idx;
    targetLinks.forEach((a, i) => a && a.classList.toggle('is-active', i === idx));

    if (idx < 0) {
      canvas.style.cursor = drag.down ? 'grabbing' : 'grab';
      card.classList.remove('is-on');
      leaderSvg.classList.remove('is-on');
      card.setAttribute('aria-hidden', 'true');
      return;
    }

    const t = targets[idx];
    canvas.style.cursor = t.lit ? 'pointer' : 'default';
    sound.hover(idx);

    if (t.type === 'work' && !prefetched.has(t.slug)) {
      prefetched.add(t.slug);
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = `works/${t.slug}/`;
      document.head.appendChild(link);
    }

    if (idx !== cardIndex) {
      cardIndex = idx;
      renderStarCardContent(t, getPersona());
    }

    card.classList.add('is-on');
    card.setAttribute('aria-hidden', 'false');
    leaderSvg.classList.add('is-on');
  }

  function updateCardLayout() {
    if (activeIndex < 0 || mode !== 'idle') return;
    const t = targets[activeIndex];
    const sp = screenPos[activeIndex];
    const anchorX = t.clampLabel ? sp.labelX : sp.x;
    const anchorY = t.clampLabel ? sp.labelY : sp.y;
    const cw = card.offsetWidth || 295;
    const ch = card.offsetHeight || 130;
    const margin = 16;
    const gap = 44;

    const placeLeft = anchorX + gap + cw > innerWidth - margin;
    let cx = placeLeft ? Math.max(margin, anchorX - gap - cw) : Math.min(innerWidth - cw - margin, anchorX + gap);
    let cy = Math.max(72, Math.min(innerHeight - ch - margin, anchorY - ch * 0.45));
    let targetX = placeLeft ? cx + cw : cx;
    let targetY = cy + 22;

    if (innerWidth < 560) {
      cx = Math.max(margin, Math.min(innerWidth - cw - margin, anchorX - cw * 0.5));
      const below = anchorY + 52 + ch <= innerHeight - 110;
      cy = below ? anchorY + 52 : Math.max(72, anchorY - ch - 36);
      targetX = Math.max(cx + 16, Math.min(cx + cw - 16, anchorX));
      targetY = below ? cy : cy + ch;
    }

    if (Math.abs(cx - lastCardPos.x) > 0.3 || Math.abs(cy - lastCardPos.y) > 0.3) {
      card.style.left = `${cx}px`;
      card.style.top = `${cy}px`;
      lastCardPos = { x: cx, y: cy };
    }

    leaderLine.setAttribute('x1', anchorX.toFixed(1));
    leaderLine.setAttribute('y1', anchorY.toFixed(1));
    leaderLine.setAttribute('x2', targetX.toFixed(1));
    leaderLine.setAttribute('y2', targetY.toFixed(1));
    leaderDot.setAttribute('cx', anchorX.toFixed(1));
    leaderDot.setAttribute('cy', anchorY.toFixed(1));
  }

  function pickTarget(x, y) {
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const sp = screenPos[i];
      if (!sp.visible) continue;
      const hitR = Math.max(t.minHitPx, sp.sizePx * (t.type === 'planet' ? 0.52 : t.type === 'blackhole' ? 0.42 : 0.5));
      const d = Math.hypot(x - sp.x, y - sp.y);
      const dLabel = Math.hypot(x - sp.labelX, y - sp.labelY);
      const effD = Math.min(d, dLabel <= 42 ? dLabel : Infinity);
      if (effD <= hitR) {
        // 优先命中作品星，其次按归一化距离
        const priority = t.type === 'work' || t.type === 'unlit' ? 0 : 12;
        const score = effD + priority;
        if (score < bestScore) {
          bestScore = score;
          best = i;
        }
      }
    }
    return best;
  }

  function populateInspectHud(target, personaId = getPersona()) {
    if (!target || !target.inspectConfig) return;
    const cfg = target.inspectConfig;
    document.documentElement.style.setProperty('--accent', cfg.accent);
    inspectKicker.textContent = cfg.kicker;
    inspectTitle.textContent = cfg.title;
    inspectSub.textContent = cfg.sub;

    let desc = cfg.desc;
    let specText = cfg.spec;
    let presetLabels = cfg.presets.map((p) => p.label);
    let enterBtnLabel = '进入作品空间 →';

    if (target.type === 'work' && target.star?.work) {
      const pCopy = target.star.work.personaCopy?.[personaId] || {};
      desc = pCopy.inspectDesc || cfg.desc;
      specText = pCopy.teleSpec || cfg.spec;
      enterBtnLabel = pCopy.inspectEnter || '进入作品空间 →';
    } else if (target.type === 'blackhole' || target.type === 'planet') {
      const cCopy = CELESTIAL_PERSONA_COPY[target.type]?.[personaId] || {};
      desc = cCopy.inspectDesc || cfg.desc;
      specText = cCopy.spec || cfg.spec;
      if (Array.isArray(cCopy.presetLabels)) {
        presetLabels = cCopy.presetLabels;
      }
    }

    inspectDesc.textContent = desc;
    teleSpec.textContent = specText;

    const enterSpan = $('span', inspectEnterBtn);
    if (enterSpan) enterSpan.textContent = enterBtnLabel;

    const currentPresetIdx = inspect.presetIdx || 0;
    inspectPresets.innerHTML = cfg.presets
      .map(
        (p, idx) =>
          `<button type="button" class="preset-btn${idx === currentPresetIdx ? ' is-active' : ''}" data-preset="${idx}">${esc(presetLabels[idx] || p.label)}</button>`
      )
      .join('');

    $$('.preset-btn', inspectPresets).forEach((btn) => {
      btn.addEventListener('click', () => {
        applyInspectPreset(Number(btn.dataset.preset));
      });
    });

    inspectActions.hidden = target.type !== 'work';
  }

  function applyInspectPreset(presetIdx, instant = false) {
    const t = inspect.target;
    if (!t || !t.inspectConfig) return;
    const p = t.inspectConfig.presets[presetIdx];
    if (!p) return;
    inspect.presetIdx = presetIdx;
    inspect.targetYaw = p.yaw;
    inspect.targetPitch = p.pitch;
    inspect.targetRadius = p.radius;
    if (instant || staticMode) {
      inspect.yaw = p.yaw;
      inspect.pitch = p.pitch;
      inspect.radius = p.radius;
    }
    if (p.spec) {
      const cCopy = CELESTIAL_PERSONA_COPY[t.type]?.[getPersona()];
      teleSpec.textContent = cCopy?.spec || p.spec;
    }
    if (t.type === 'blackhole' && p.temp) {
      blackHole.uniforms.uTempScale.value = p.temp;
    }
    if (t.type === 'planet' && typeof p.phase === 'number') {
      planet.setLightPhase(p.phase);
    }
    $$('.preset-btn', inspectPresets).forEach((b, i) => b.classList.toggle('is-active', i === presetIdx));
  }

  function startWarp(target, { instant = false, progress = null } = {}) {
    if (!target || !target.lit || !target.inspectConfig) return;
    if (mode === 'diving') return;
    closePanel();
    setActiveTarget(-1);

    const cfg = target.inspectConfig;
    inspect.target = target;
    inspect.yaw = inspect.targetYaw = cfg.defaultYaw;
    inspect.pitch = inspect.targetPitch = cfg.defaultPitch;
    inspect.radius = inspect.targetRadius = cfg.defaultRadius;
    inspect.presetIdx = 0;

    if (target.type === 'blackhole') blackHole.uniforms.uTempScale.value = 5200;
    if (target.type === 'planet') planet.setLightPhase(0);
    populateInspectHud(target);

    target.getWorldPos(tmpTargetPos);
    warp.dir = 'in';
    warp.target = target;
    warp.start = performance.now();
    warp.duration = 1480;
    warp.fromPos.copy(camera.position);
    warp.fromLook.copy(currentLookAt);
    rig.computePose(
      {
        targetPivot: tmpTargetPos,
        targetRadius: inspect.radius,
        yaw: inspect.yaw,
        pitch: inspect.pitch,
        still: true,
      },
      warp.toPos,
      warp.toLook
    );
    warp.frozenProgress = progress;

    warpTargetName.textContent = `${cfg.title.toUpperCase()} · ${cfg.sub}`;

    if (instant) {
      warp.frozenProgress = null;
      mode = 'inspect';
      camera.fov = 55;
      camera.updateProjectionMatrix();
      camera.position.copy(warp.toPos);
      camera.lookAt(warp.toLook);
      currentLookAt.copy(warp.toLook);
      zoomBlurPass.uniforms.uStrength.value = 0;
      zoomBlurPass.uniforms.uWarp.value = 0;
      document.body.classList.remove('is-warping');
      document.body.classList.add('is-inspecting');
      hintEl.textContent = inspectHintText;
      return;
    }

    mode = 'warping';
    document.body.classList.remove('is-inspecting');
    document.body.classList.add('is-warping');
    sound.warp();
  }

  function startReturnWarp({ instant = false } = {}) {
    if (mode !== 'inspect' && mode !== 'warping') return;
    warp.dir = 'out';
    warp.start = performance.now();
    warp.duration = 1150;
    warp.fromPos.copy(camera.position);
    warp.fromLook.copy(currentLookAt);
    warp.toPos.copy(homePos);
    warp.toLook.copy(rig.pivot);
    warp.frozenProgress = null;
    warpTargetName.textContent = 'DEEP SPACE CHART · 深空星图';
    drag.rx = 0;
    drag.ry = 0;
    drag.vx = 0;
    drag.vy = 0;

    if (instant) {
      mode = 'idle';
      inspect.target = null;
      camera.fov = 55;
      camera.updateProjectionMatrix();
      camera.position.copy(homePos);
      camera.lookAt(rig.pivot);
      currentLookAt.copy(rig.pivot);
      zoomBlurPass.uniforms.uStrength.value = 0;
      zoomBlurPass.uniforms.uWarp.value = 0;
      document.body.classList.remove('is-inspecting', 'is-warping');
      hintEl.textContent = defaultHintText;
      return;
    }

    mode = 'warping';
    document.body.classList.remove('is-inspecting');
    document.body.classList.add('is-warping');
    hintEl.textContent = defaultHintText;
    sound.warp();
  }

  inspectBackBtn.addEventListener('click', () => startReturnWarp());
  inspectEnterBtn.addEventListener('click', () => {
    if (inspect.target && inspect.target.type === 'work') {
      startDive(inspect.target.star);
    }
  });

  if (routeCtaBtn) {
    routeCtaBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (mode === 'intro') finishIntroInstant();
      if (mode !== 'idle' && mode !== 'inspect') return;
      const personaId = getPersona();
      if (personaId === 'explorer') {
        const galaxyTarget = findTarget('galaxy');
        if (galaxyTarget) startWarp(galaxyTarget);
      } else if (personaId === 'builder') {
        const raftTarget = findTarget('raft');
        if (raftTarget) startWarp(raftTarget);
      } else {
        const raftTarget = findTarget('raft');
        if (raftTarget && raftTarget.star) {
          startDive(raftTarget.star);
        }
      }
    });
  }

  onPersonaChange(({ persona }) => {
    renderPanelWorks(persona);
    if (activeIndex >= 0 && targets[activeIndex]) {
      renderStarCardContent(targets[activeIndex], persona);
    }
    if (inspect.target) {
      populateInspectHud(inspect.target, persona);
    }
  }, { immediate: false });

  function startDive(star) {
    if (!star || !star.lit || mode === 'diving') return;
    mode = 'diving';
    diveStar = star;
    diveStart = performance.now();
    setActiveTarget(-1);
    document.body.classList.remove('is-inspecting', 'is-warping');
    sound.dive();

    try {
      sessionStorage.setItem(KEY_ARRIVE, JSON.stringify({ slug: star.work.slug, accent: star.work.accent, t: Date.now() }));
    } catch {
      // ignore
    }

    if (staticMode) {
      const sp = screenPos[star.index];
      flash.style.background = `radial-gradient(circle at ${sp.x}px ${sp.y}px, #fff 0%, ${star.work.accent || '#7fb2ff'} 30%, #000 80%)`;
      const anim = flash.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-in', fill: 'forwards' });
      anim.onfinish = () => {
        location.href = `works/${star.work.slug}/`;
      };
      return;
    }

    diveFrom.copy(camera.position);
    star.group.getWorldPosition(diveStarWorld);
    diveTo.copy(diveFrom).lerp(diveStarWorld, 0.94);
  }

  // 事件绑定
  canvas.style.cursor = 'grab';

  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;

      if (drag.down) {
        const dx = e.clientX - drag.sx;
        const dy = e.clientY - drag.sy;
        if (Math.hypot(dx, dy) > 6) drag.moved = true;
        if (mode === 'idle') {
          drag.ry = THREE.MathUtils.clamp(drag.startRy - dx * 0.0022, (-35 * Math.PI) / 180, (35 * Math.PI) / 180);
          drag.rx = THREE.MathUtils.clamp(drag.startRx - dy * 0.0022, (-20 * Math.PI) / 180, (20 * Math.PI) / 180);
        } else if (mode === 'inspect') {
          inspect.targetYaw = drag.startRy - dx * 0.0055;
          inspect.targetPitch = THREE.MathUtils.clamp(
            drag.startRx - dy * 0.0045,
            (-68 * Math.PI) / 180,
            (68 * Math.PI) / 180
          );
        }
      }
    },
    { passive: true }
  );

  // 触屏双指缩放与单指环绕支持
  const activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartRadius = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (mode === 'intro') {
      finishIntroInstant();
      return;
    }
    if (mode !== 'idle' && mode !== 'inspect') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (mode === 'inspect' && activePointers.size === 2) {
      const pts = [...activePointers.values()];
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRadius = inspect.targetRadius;
      drag.down = false;
      return;
    }

    if (mode === 'inspect') {
      drag.down = true;
      drag.moved = false;
      drag.sx = e.clientX;
      drag.sy = e.clientY;
      drag.startRx = inspect.targetPitch;
      drag.startRy = inspect.targetYaw;
      canvas.style.cursor = 'grabbing';
      return;
    }

    const hit = pickTarget(e.clientX, e.clientY);
    if (e.pointerType === 'mouse' && hit < 0) {
      drag.down = true;
      drag.moved = false;
      drag.sx = e.clientX;
      drag.sy = e.clientY;
      drag.startRx = drag.rx;
      drag.startRy = drag.ry;
      drag.vx = 0;
      drag.vy = 0;
      canvas.style.cursor = 'grabbing';
    }
  });

  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (mode === 'inspect' && activePointers.size === 2 && pinchStartDist > 10) {
        const pts = [...activePointers.values()];
        const dist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        const cfg = inspect.target?.inspectConfig;
        if (cfg) {
          inspect.targetRadius = THREE.MathUtils.clamp(
            pinchStartRadius * (pinchStartDist / dist),
            cfg.minRadius,
            cfg.maxRadius
          );
        }
        return;
      }

      if (e.pointerType !== 'mouse' && mode === 'inspect' && drag.down) {
        const dx = e.clientX - drag.sx;
        const dy = e.clientY - drag.sy;
        if (Math.hypot(dx, dy) > 6) drag.moved = true;
        inspect.targetYaw = drag.startRy - dx * 0.006;
        inspect.targetPitch = THREE.MathUtils.clamp(
          drag.startRx - dy * 0.005,
          (-68 * Math.PI) / 180,
          (68 * Math.PI) / 180
        );
      }
    },
    { passive: true }
  );

  addEventListener('pointerup', (e) => {
    activePointers.delete(e.pointerId);
    if (drag.down) {
      drag.down = false;
      if (mode === 'inspect') {
        canvas.style.cursor = 'grab';
      } else {
        canvas.style.cursor = activeIndex >= 0 && targets[activeIndex]?.lit ? 'pointer' : 'grab';
      }
    }
    if (mode !== 'idle') {
      drag.moved = false;
      return;
    }
    if (drag.moved) {
      drag.moved = false;
      return;
    }

    if (e.target !== canvas) return;
    const hit = pickTarget(e.clientX, e.clientY);
    if (e.pointerType !== 'mouse') {
      if (hit >= 0) {
        if (hit === activeIndex && targets[hit].lit) {
          startWarp(targets[hit]);
        } else {
          setActiveTarget(hit);
        }
      } else {
        setActiveTarget(-1);
      }
    } else if (hit >= 0 && targets[hit].lit) {
      startWarp(targets[hit]);
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (mode === 'intro') {
        finishIntroInstant();
        return;
      }
      if (mode === 'inspect' && inspect.target?.inspectConfig) {
        e.preventDefault();
        const cfg = inspect.target.inspectConfig;
        const factor = Math.exp(e.deltaY * 0.0012);
        inspect.targetRadius = THREE.MathUtils.clamp(inspect.targetRadius * factor, cfg.minRadius, cfg.maxRadius);
      }
    },
    { passive: false }
  );

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!panel.hidden) {
        closePanel();
      } else if (mode === 'inspect') {
        startReturnWarp();
      }
      return;
    }
    if (mode === 'intro') finishIntroInstant();
  });

  addEventListener('resize', () => {
    resize();
    projectTargets();
    updateCardLayout();
  });

  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    flash.style.opacity = '0';
    zoomBlurPass.uniforms.uStrength.value = 0;
    zoomBlurPass.uniforms.uWarp.value = 0;
    lensPass.uniforms.uStrength.value = 0;
    finishIntroInstant();
  });

  // 主循环
  const tmpProj = new THREE.Vector3();
  let lastT = performance.now();

  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) {
      lastT = now;
      return;
    }
    const rawDt = (now - lastT) / 1000;
    const dt = Math.min(rawDt, 0.05);
    lastT = now;
    const elapsed = now / 1000;

    // 性能自动降级（?hq 下跳过）
    if (!isHq && !staticMode && mode === 'idle' && perfLevel < 2) {
      perfFrames++;
      perfSum += rawDt * 1000;
      if (perfFrames >= 90) {
        lastAvgMs = perfSum / perfFrames;
        perfFrames = 0;
        perfSum = 0;
        if (lastAvgMs > 25) {
          if (perfLevel === 0) {
            perfLevel = 1;
            resize(1);
            for (const l of starLayers.dofLayers) l.userData.dofUniform.value = l.userData.baseDof * 0.5;
            finalPass.enabled = false;
          } else if (perfLevel === 1) {
            perfLevel = 2;
            bloomPass.setSize(Math.max(1, Math.floor(innerWidth * 0.5)), Math.max(1, Math.floor(innerHeight * 0.5)));
            lensDisabled = true;
            lensPass.uniforms.uStrength.value = 0;
            blackHole.uniforms.uSteps.value = 60;
          }
        }
      }
    }

    starLayers.uniforms.uTime.value = staticMode ? 0 : elapsed;
    nebulaLayers.uniforms.uTime.value = staticMode ? 0 : elapsed;
    blackHole.uniforms.uTime.value = staticMode ? 0 : elapsed;
    blackHole.uniforms.uReveal.value = nebulaLayers.uniforms.uReveal.value;
    blackHole.uniforms.uDim.value = starLayers.uniforms.uDim.value;
    finalPass.uniforms.uTime.value = staticMode ? 0 : elapsed;
    zoomBlurPass.uniforms.uTime.value = elapsed;
    meteors.update(dt);
    planet.update(dt, staticMode, elapsed);

    if (!staticMode) {
      cruise += dt * (mode === 'diving' ? 48 : 1.2);
    }

    let warpOffset = 0;

    // 1. 阶段状态推进
    if (mode === 'intro') {
      const t = (now - introStart) / 1000 / introScale;

      const warpP = Math.min(1, t / 2.0);
      const warpEase = 1 - Math.pow(1 - warpP, 4);
      warpOffset = 2400 * (1 - warpEase);
      const speed = warpP < 1 ? 4 * Math.pow(1 - warpP, 3) : 0;
      zoomBlurPass.uniforms.uCenter.value.set(0.5, 0.5);
      zoomBlurPass.uniforms.uStrength.value = Math.min(0.55, (speed / 4) * 0.55);
      zoomBlurPass.uniforms.uWarp.value = 0;

      const camP = Math.min(1, t / 2.4);
      introZ = 60 * Math.pow(1 - camP, 4);

      const nebP = THREE.MathUtils.clamp((t - 1.2) / 1.4, 0, 1);
      nebulaLayers.uniforms.uReveal.value = nebP * nebP * (3 - 2 * nebP);

      const litFirst = [...workStars.stars].sort((a, b) => Number(b.lit) - Number(a.lit) || a.index - b.index);
      litFirst.forEach((s, order) => {
        const st = 1.8 + order * 0.12;
        const p = THREE.MathUtils.clamp((t - st) / 0.6, 0, 1);
        s.igniteVal = p;
        s.popScale = p > 0 && p < 1 ? 1 + 0.6 * Math.sin(p * Math.PI) * (1 - p) : 1;
        s.uniforms.uIgnite.value = s.igniteVal;
      });
      const lineP = THREE.MathUtils.clamp((t - 1.85) / 1.15, 0, 1);
      constellation.uniforms.uDraw.value = lineP;

      if (t >= 2.3) document.body.classList.add('is-title-in');
      if (t >= 3.0) {
        document.body.classList.add('is-ui-ready');
        mode = 'idle';
      }
    } else if (mode === 'warping') {
      const p =
        warp.frozenProgress !== null
          ? warp.frozenProgress
          : Math.min(1, (now - warp.start) / Math.max(1, warp.duration));

      // 位置 S 曲线 + 视线提前锁定目标
      const posT = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const lookT = 1 - Math.pow(1 - p, 2.8);

      if (warp.dir === 'in' && inspect.target) {
        inspect.target.getWorldPos(tmpTargetPos);
        rig.computePose(
          {
            targetPivot: tmpTargetPos,
            targetRadius: inspect.radius,
            yaw: inspect.yaw,
            pitch: inspect.pitch,
            still: true,
          },
          warp.toPos,
          warp.toLook
        );
      }

      camera.position.lerpVectors(warp.fromPos, warp.toPos, posT);
      currentLookAt.lerpVectors(warp.fromLook, warp.toLook, lookT);
      camera.lookAt(currentLookAt);

      const bell = Math.sin(p * Math.PI);
      const warpIntensity = Math.pow(bell, 1.1);
      camera.fov = 55 + warpIntensity * 19;
      camera.updateProjectionMatrix();

      // 将跃迁终点投影到屏幕作为隧道中心
      tmpProj.copy(warp.toLook).project(camera);
      const cx = THREE.MathUtils.clamp(tmpProj.x * 0.5 + 0.5, 0.15, 0.85);
      const cy = THREE.MathUtils.clamp(tmpProj.y * 0.5 + 0.5, 0.15, 0.85);
      zoomBlurPass.uniforms.uCenter.value.set(cx, cy);
      zoomBlurPass.uniforms.uStrength.value = warpIntensity * 0.62;
      zoomBlurPass.uniforms.uWarp.value = warpIntensity * 0.95;

      cruise += dt * warpIntensity * 115;
      warpSpeedEl.textContent = `${(warpIntensity * 420).toFixed(1)} c`;

      if (p >= 1 && warp.frozenProgress === null) {
        camera.fov = 55;
        camera.updateProjectionMatrix();
        zoomBlurPass.uniforms.uStrength.value = 0;
        zoomBlurPass.uniforms.uWarp.value = 0;
        document.body.classList.remove('is-warping');

        if (warp.dir === 'in') {
          mode = 'inspect';
          document.body.classList.add('is-inspecting');
          hintEl.textContent = inspectHintText;
          canvas.style.cursor = 'grab';
        } else {
          mode = 'idle';
          inspect.target = null;
          hintEl.textContent = defaultHintText;
          canvas.style.cursor = 'grab';
        }
      }
    } else if (mode === 'inspect' && inspect.target) {
      if (!drag.down && !staticMode) {
        inspect.targetYaw += dt * 0.045;
      }
      const k = staticMode ? 1.0 : 0.12;
      inspect.yaw += (inspect.targetYaw - inspect.yaw) * k;
      inspect.pitch += (inspect.targetPitch - inspect.pitch) * k;
      inspect.radius += (inspect.targetRadius - inspect.radius) * k;

      inspect.target.getWorldPos(tmpTargetPos);
      const nx = gyro.enabled ? gyro.nx : pointer.active ? (pointer.x / innerWidth - 0.5) * 2 : 0;
      const ny = gyro.enabled ? gyro.ny : pointer.active ? (pointer.y / innerHeight - 0.5) * 2 : 0;

      rig.update({
        time: elapsed,
        nx,
        ny,
        yaw: inspect.yaw,
        pitch: inspect.pitch,
        still: staticMode,
        targetPivot: tmpTargetPos,
        targetRadius: inspect.radius,
        driftScale: 0.35,
      });
      currentLookAt.copy(tmpTargetPos);

      const cfg = inspect.target.inspectConfig;
      if (cfg) {
        const val = (inspect.radius * cfg.unitScale).toFixed(1);
        teleDist.textContent = `${val} ${cfg.unitName}`;
        const degPitch = Math.round((-inspect.pitch * 180) / Math.PI);
        const degYaw = Math.round(((inspect.yaw * 180) / Math.PI) % 360);
        teleAngle.textContent = `${degPitch >= 0 ? '+' : ''}${degPitch}° / ${degYaw}°`;
      }
    } else if (mode === 'returning') {
      const t = Math.min(1, (now - returnStart) / 1600);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(returnFrom, homePos, ease);
      camera.lookAt(rig.pivot);
      currentLookAt.copy(rig.pivot);
      const flashP = Math.min(1, (now - returnStart) / 700);
      flash.style.opacity = String(1 - flashP);
      zoomBlurPass.uniforms.uCenter.value.set(0.5, 0.5);
      zoomBlurPass.uniforms.uStrength.value = 0.5 * (1 - ease);
      if (t >= 1) {
        camera.position.copy(homePos);
        camera.lookAt(rig.pivot);
        flash.style.opacity = '0';
        zoomBlurPass.uniforms.uStrength.value = 0;
        mode = 'idle';
      }
    } else if (mode === 'diving' && !staticMode) {
      const t = Math.min(1, (now - diveStart) / 1200);
      const ease = t * t * t;
      camera.position.lerpVectors(diveFrom, diveTo, ease);
      diveLook.copy(currentLookAt).lerp(diveStarWorld, ease);
      camera.lookAt(diveLook);
      diveStar.diveScale = 1 + ease * 4.0;
      const sp = screenPos[diveStar.index];
      zoomBlurPass.uniforms.uCenter.value.set(sp.uvx, sp.uvy);
      zoomBlurPass.uniforms.uStrength.value = ease * 0.65;
      if (!lensDisabled) {
        lensPass.uniforms.uCenter.value.set(sp.uvx, sp.uvy);
        lensPass.uniforms.uStrength.value = 1 + ease * 0.6;
      }

      if (t >= 0.55) {
        const fp = (t - 0.55) / 0.45;
        flash.style.background = `radial-gradient(circle at ${sp.x}px ${sp.y}px, #fff 0%, ${diveStar.work.accent || '#7fb2ff'} 30%, #000 80%)`;
        flash.style.opacity = String(fp);
      }
      if (t >= 1) {
        location.href = `works/${diveStar.work.slug}/`;
        return;
      }
    }

    starLayers.uniforms.uTravel.value = cruise + warpOffset;

    // 2. 星图模式下的相机平移视差与环绕
    if (mode === 'intro' || mode === 'idle') {
      if (!drag.down) {
        if (staticMode) {
          drag.rx = 0;
          drag.ry = 0;
          drag.vx = 0;
          drag.vy = 0;
        } else {
          const k = 12;
          const c = 2 * Math.sqrt(k);
          drag.vx += (-k * drag.rx - c * drag.vx) * dt;
          drag.vy += (-k * drag.ry - c * drag.vy) * dt;
          drag.rx += drag.vx * dt;
          drag.ry += drag.vy * dt;
        }
      }

      const nx = gyro.enabled ? gyro.nx : pointer.active ? (pointer.x / innerWidth - 0.5) * 2 : 0;
      const ny = gyro.enabled ? gyro.ny : pointer.active ? (pointer.y / innerHeight - 0.5) * 2 : 0;

      rig.update({
        dt,
        time: elapsed,
        nx,
        ny,
        yaw: drag.ry,
        pitch: drag.rx,
        still: staticMode,
        introZ: mode === 'intro' ? introZ : 0,
      });
      currentLookAt.copy(rig.pivot);
    }

    camera.updateMatrixWorld();
    starLayers.uniforms.uCamPos.value.copy(camera.position);
    blackHole.updateLens(camera, gravLensPass.uniforms, blackHole.uniforms.uReveal.value);

    // 3. 投影与悬停拾取
    projectTargets();

    if (mode === 'idle' && !isCoarse && pointer.active && !drag.down && panel.hidden) {
      const hit = pickTarget(pointer.x, pointer.y);
      if (hit !== activeIndex) setActiveTarget(hit);
    }

    // 4. 景深对焦与透镜
    const hoveredTarget = mode === 'idle' && activeIndex >= 0 ? targets[activeIndex] : null;
    const focusObj = mode === 'inspect' ? inspect.target : hoveredTarget;
    const focusDist = focusObj
      ? camera.position.distanceTo(focusObj.getWorldPos(tmpVec))
      : camera.position.distanceTo(rig.pivot);
    starLayers.uniforms.uFocus.value +=
      (focusDist - starLayers.uniforms.uFocus.value) * (staticMode ? 1.0 : 0.08);

    const hoveredStar = hoveredTarget && hoveredTarget.star ? hoveredTarget.star : null;
    const lensTarget = !lensDisabled && hoveredStar ? (hoveredStar.lit ? 1.0 : 0.35) : 0;
    if (mode !== 'diving' && !lensDisabled) {
      lensPass.uniforms.uStrength.value += (lensTarget - lensPass.uniforms.uStrength.value) * (staticMode ? 1.0 : 0.1);
      if (hoveredStar) {
        const sp = screenPos[activeIndex];
        lensPass.uniforms.uCenter.value.set(sp.uvx, sp.uvy);
      }
    }

    const planetHovered =
      (hoveredTarget && hoveredTarget.type === 'planet') || (mode === 'inspect' && inspect.target?.type === 'planet');
    planet.uniforms.uHover.value += ((planetHovered ? 1 : 0) - planet.uniforms.uHover.value) * (staticMode ? 1.0 : 0.1);

    const dimTarget = mode === 'idle' && activeIndex >= 0 ? 1 : 0;
    starLayers.uniforms.uDim.value += (dimTarget - starLayers.uniforms.uDim.value) * (staticMode ? 1.0 : 0.1);
    constellation.uniforms.uDim.value +=
      ((mode === 'inspect' ? 0.75 : dimTarget) - constellation.uniforms.uDim.value) * (staticMode ? 1.0 : 0.1);

    for (let i = 0; i < workStars.stars.length; i++) {
      const s = workStars.stars[i];
      const isHovered = mode === 'idle' && activeIndex === i;
      const isInspected =
        (mode === 'inspect' || (mode === 'warping' && warp.dir === 'in')) && inspect.target?.star === s;
      const lerpK = staticMode ? 1.0 : 0.12;

      s.hoverVal += ((isHovered || isInspected ? 1 : 0) - s.hoverVal) * lerpK;
      s.dimVal += ((mode === 'idle' && activeIndex >= 0 && !isHovered ? 1 : 0) - s.dimVal) * lerpK;
      s.uniforms.uHover.value = s.hoverVal;
      s.uniforms.uDim.value = s.dimVal;
      s.uniforms.uTime.value = staticMode ? 0 : elapsed;
      s.uniforms.uCloseUp.value += ((isInspected ? 1 : 0) - s.uniforms.uCloseUp.value) * lerpK;
      s.uniforms.uSize.value = s.baseSize * s.popScale * s.diveScale;

      if (s.ring && !staticMode) {
        s.ring.rotation.y += dt * THREE.MathUtils.lerp(0.15, 0.45, s.hoverVal);
      }
      if (s.moons && s.moons.length && !staticMode) {
        for (const m of s.moons) {
          m.phase += dt * m.speed;
          m.mesh.position.set(Math.cos(m.phase) * m.orbitR, 0, Math.sin(m.phase) * m.orbitR);
        }
      }
    }

    for (let i = 0; i < targetLinks.length; i++) {
      const a = targetLinks[i];
      if (!a) continue;
      const sp = screenPos[i];
      a.style.transform = `translate3d(${sp.labelX.toFixed(1)}px, ${sp.labelY.toFixed(1)}px, 0)`;
      a.style.display = sp.visible ? 'block' : 'none';
    }

    updateCardLayout();
    render();
  }

  requestAnimationFrame(tick);

  function findTarget(idOrIndex) {
    if (typeof idOrIndex === 'number') return targets[idOrIndex] || null;
    return (
      targets.find(
        (t) => t.id === idOrIndex || t.slug === idOrIndex || (idOrIndex === `star-${t.index}` && t.star)
      ) || null
    );
  }

  // 调试钩子
  window.__vibe = {
    starScreen(i) {
      projectTargets();
      const sp = screenPos[i];
      return sp ? { x: sp.x, y: sp.y } : null;
    },
    targetScreen(id) {
      projectTargets();
      const t = findTarget(id);
      if (!t) return null;
      const sp = screenPos[t.index];
      return sp ? { x: sp.labelX, y: sp.labelY, rawX: sp.x, rawY: sp.y } : null;
    },
    warpTo(id, opts = {}) {
      const t = findTarget(id);
      if (!t) return false;
      startWarp(t, opts);
      return true;
    },
    returnToMap(opts = {}) {
      startReturnWarp(opts);
    },
    setInspectView({ yaw, pitch, radius, presetIndex } = {}) {
      if (typeof presetIndex === 'number') {
        applyInspectPreset(presetIndex, true);
        return;
      }
      if (typeof yaw === 'number') inspect.yaw = inspect.targetYaw = yaw;
      if (typeof pitch === 'number') inspect.pitch = inspect.targetPitch = pitch;
      if (typeof radius === 'number') inspect.radius = inspect.targetRadius = radius;
    },
    skipIntro() {
      finishIntroInstant();
    },
    state() {
      return { mode, activeIndex, inspecting: inspect.target?.id || null };
    },
    perf() {
      return { avgMs: Math.round(lastAvgMs * 10) / 10, level: perfLevel };
    },
  };
}
