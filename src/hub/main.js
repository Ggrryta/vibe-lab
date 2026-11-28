import '@fontsource/space-grotesk/300.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/jetbrains-mono/400.css';
import * as THREE from 'three';
import './style.css';
import { site } from '../site.js';
import { works } from '../works.js';
import { KEY_ARRIVE, KEY_RETURN } from '../shared/transition.js';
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

// 文案填充
document.title = site.name;
$$('[data-site-name]').forEach((el) => (el.textContent = site.name));
$$('[data-site-tagline]').forEach((el) => (el.textContent = site.tagline));
$$('[data-site-about]').forEach((el) => (el.textContent = site.about));

const slotTotal = Math.max(7, works.length);
const unlitCount = Math.max(0, slotTotal - works.length);
$('#site-meta').textContent = `${pad(works.length)} 件作品 · ${pad(unlitCount)} 颗待点亮`;

const hintEl = $('#hint');
if (isCoarse) hintEl.textContent = '轻点星星查看 · 再点一次进入';

// 列表抽屉
const panel = $('#list-panel');
const listToggle = $('#list-toggle');
const listClose = $('#list-close');
let lastFocus = null;

$('#panel-works').innerHTML = works
  .map(
    (w, i) => `
  <li class="panel-work">
    <a href="works/${esc(w.slug)}/">
      <div class="panel-work-top">
        <span class="panel-num">${pad(i + 1)}</span>
        <span class="panel-name">${esc(w.title)}</span>
        <span class="panel-zh">${esc(w.titleZh || '')}</span>
      </div>
      <p class="panel-desc">${esc(w.description)}</p>
      <div class="panel-meta">${w.tech.map(esc).join(' · ')} · ${esc(w.year)}</div>
      ${w.cover ? `<img class="panel-thumb" src="${esc(w.cover)}" alt="${esc(w.title)}" loading="lazy" />` : ''}
    </a>
  </li>`
  )
  .join('');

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
      // ignore permission errors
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

  // 为每颗已点亮的星创建可聚焦的无障碍链接 + 名称标签
  const starLinks = workStars.stars.map((s) => {
    if (!s.lit) return null;
    const a = document.createElement('a');
    a.className = 'star-link';
    a.href = `works/${s.work.slug}/`;
    a.setAttribute('aria-label', `进入作品：${s.work.title}`);
    a.innerHTML = `<span class="star-caption">${esc(s.work.title)}</span>`;
    a.addEventListener('focus', () => {
      if (mode === 'idle' && a.matches(':focus-visible')) setActiveStar(s.index);
    });
    a.addEventListener('blur', () => {
      if (activeIndex === s.index) setActiveStar(-1);
    });
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (mode !== 'idle') return;
      if ((isCoarse || lastInputType !== 'mouse') && activeIndex !== s.index) {
        setActiveStar(s.index);
        return;
      }
      startDive(s);
    });
    labelsLayer.appendChild(a);
    return a;
  });

  // 状态机: 'intro' | 'returning' | 'idle' | 'diving'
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

  // 指针视差与拖拽环绕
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

  // 巡航、潜入、返回、性能降级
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
    for (const s of workStars.stars) {
      s.igniteVal = 1;
      s.popScale = 1;
      s.uniforms.uIgnite.value = 1;
    }
    rig.update({ time: 0, nx: 0, ny: 0, yaw: drag.ry, pitch: drag.rx, still: staticMode, introZ: 0 });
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
  const screenPos = workStars.stars.map(() => ({ x: 0, y: 0, uvx: 0.5, uvy: 0.5, sizePx: 0, visible: false }));

  function projectStars() {
    camera.updateMatrixWorld();
    const w = innerWidth;
    const h = innerHeight;
    const halfH = Math.tan((camera.fov * Math.PI) / 360);
    for (let i = 0; i < workStars.stars.length; i++) {
      const s = workStars.stars[i];
      s.mesh.getWorldPosition(tmpVec);
      const dist = Math.max(1, camera.position.distanceTo(tmpVec));
      tmpVec.project(camera);
      const out = screenPos[i];
      out.visible = tmpVec.z < 1;
      out.x = (tmpVec.x * 0.5 + 0.5) * w;
      out.y = (-tmpVec.y * 0.5 + 0.5) * h;
      out.uvx = tmpVec.x * 0.5 + 0.5;
      out.uvy = tmpVec.y * 0.5 + 0.5;
      out.sizePx = (s.uniforms.uSize.value / (2 * dist * halfH)) * h;
    }
  }

  function setActiveStar(idx) {
    if (idx === activeIndex) return;
    activeIndex = idx;
    starLinks.forEach((a, i) => a && a.classList.toggle('is-active', i === idx));

    if (idx < 0) {
      canvas.style.cursor = drag.down ? 'grabbing' : 'grab';
      card.classList.remove('is-on', 'is-touchable');
      leaderSvg.classList.remove('is-on');
      card.setAttribute('aria-hidden', 'true');
      return;
    }

    const s = workStars.stars[idx];
    canvas.style.cursor = s.lit ? 'pointer' : 'default';
    sound.hover(idx);

    if (s.lit && !prefetched.has(s.work.slug)) {
      prefetched.add(s.work.slug);
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = `works/${s.work.slug}/`;
      document.head.appendChild(link);
    }

    if (idx !== cardIndex) {
      cardIndex = idx;
      if (s.lit) {
        card.innerHTML = `
          <div class="card-num">${pad(idx + 1)}</div>
          <div class="card-title">${esc(s.work.title)}</div>
          ${s.work.titleZh ? `<div class="card-zh">${esc(s.work.titleZh)}</div>` : ''}
          <p class="card-desc">${esc(s.work.description)}</p>
          <div class="card-foot">
            <span>${s.work.tech.map(esc).join(' · ')} · ${esc(s.work.year)}</span>
            <button type="button" class="card-enter">
              <span>进入</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
            </button>
          </div>
        `;
        const enterBtn = $('.card-enter', card);
        enterBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (mode === 'idle') startDive(s);
        });
      } else {
        card.innerHTML = `<div class="card-unlit">尚未点亮 · 下一件作品的位置</div>`;
      }
    }

    card.classList.add('is-on');
    card.classList.toggle('is-touchable', (isCoarse || lastInputType !== 'mouse') && s.lit);
    card.setAttribute('aria-hidden', 'false');
    leaderSvg.classList.add('is-on');
  }

  function updateCardLayout() {
    if (activeIndex < 0) return;
    const sp = screenPos[activeIndex];
    const cw = card.offsetWidth || 280;
    const ch = card.offsetHeight || 120;
    const margin = 16;
    const gap = 42;

    const placeLeft = sp.x + gap + cw > innerWidth - margin;
    let cx = placeLeft ? Math.max(margin, sp.x - gap - cw) : Math.min(innerWidth - cw - margin, sp.x + gap);
    let cy = Math.max(72, Math.min(innerHeight - ch - margin, sp.y - ch * 0.4));
    let targetX = placeLeft ? cx + cw : cx;
    let targetY = cy + 22;

    if (innerWidth < 560) {
      cx = Math.max(margin, Math.min(innerWidth - cw - margin, sp.x - cw * 0.5));
      const below = sp.y + 52 + ch <= innerHeight - 110;
      cy = below ? sp.y + 52 : Math.max(72, sp.y - ch - 36);
      targetX = Math.max(cx + 16, Math.min(cx + cw - 16, sp.x));
      targetY = below ? cy : cy + ch;
    }

    if (Math.abs(cx - lastCardPos.x) > 0.3 || Math.abs(cy - lastCardPos.y) > 0.3) {
      card.style.left = `${cx}px`;
      card.style.top = `${cy}px`;
      lastCardPos = { x: cx, y: cy };
    }

    leaderLine.setAttribute('x1', sp.x.toFixed(1));
    leaderLine.setAttribute('y1', sp.y.toFixed(1));
    leaderLine.setAttribute('x2', targetX.toFixed(1));
    leaderLine.setAttribute('y2', targetY.toFixed(1));
    leaderDot.setAttribute('cx', sp.x.toFixed(1));
    leaderDot.setAttribute('cy', sp.y.toFixed(1));
  }

  function pickStar(x, y) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < screenPos.length; i++) {
      const sp = screenPos[i];
      if (!sp.visible) continue;
      const hitR = Math.max(36, sp.sizePx * 0.5);
      const d = Math.hypot(x - sp.x, y - sp.y);
      if (d <= hitR && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function startDive(star) {
    if (!star || !star.lit || mode === 'diving') return;
    mode = 'diving';
    diveStar = star;
    diveStart = performance.now();
    setActiveStar(-1);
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

      if (mode === 'idle' && drag.down) {
        const dx = e.clientX - drag.sx;
        const dy = e.clientY - drag.sy;
        if (Math.hypot(dx, dy) > 6) drag.moved = true;
        drag.ry = THREE.MathUtils.clamp(drag.startRy - dx * 0.0022, (-35 * Math.PI) / 180, (35 * Math.PI) / 180);
        drag.rx = THREE.MathUtils.clamp(drag.startRx - dy * 0.0022, (-20 * Math.PI) / 180, (20 * Math.PI) / 180);
      }
    },
    { passive: true }
  );

  canvas.addEventListener('pointerdown', (e) => {
    if (mode === 'intro') {
      finishIntroInstant();
      return;
    }
    if (mode !== 'idle') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const hit = pickStar(e.clientX, e.clientY);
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

  addEventListener('pointerup', (e) => {
    if (drag.down) {
      drag.down = false;
      canvas.style.cursor = activeIndex >= 0 && workStars.stars[activeIndex]?.lit ? 'pointer' : 'grab';
    }
    if (mode !== 'idle') return;
    if (drag.moved) {
      drag.moved = false;
      return;
    }

    if (e.target !== canvas) return;
    const hit = pickStar(e.clientX, e.clientY);
    if (e.pointerType !== 'mouse') {
      if (hit >= 0) {
        if (hit === activeIndex && workStars.stars[hit].lit) {
          startDive(workStars.stars[hit]);
        } else {
          setActiveStar(hit);
        }
      } else {
        setActiveStar(-1);
      }
    } else if (hit >= 0 && workStars.stars[hit].lit) {
      startDive(workStars.stars[hit]);
    }
  });

  const skipOnKeyOrWheel = (e) => {
    if (e.type === 'keydown' && e.key === 'Escape') {
      closePanel();
      return;
    }
    if (mode === 'intro') finishIntroInstant();
  };
  addEventListener('keydown', skipOnKeyOrWheel);
  addEventListener('wheel', skipOnKeyOrWheel, { passive: true });

  addEventListener('resize', () => {
    resize();
    projectStars();
    updateCardLayout();
  });

  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    flash.style.opacity = '0';
    zoomBlurPass.uniforms.uStrength.value = 0;
    lensPass.uniforms.uStrength.value = 0;
    finishIntroInstant();
  });

  // 主循环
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
    meteors.update(dt);
    planet.update(dt, staticMode);

    if (!staticMode) {
      cruise += dt * (mode === 'diving' ? 48 : 1.2);
    }

    let warp = 0;

    // 1. 阶段状态推进
    if (mode === 'intro') {
      const t = (now - introStart) / 1000 / introScale;

      const warpP = Math.min(1, t / 2.0);
      const warpEase = 1 - Math.pow(1 - warpP, 4);
      warp = 2400 * (1 - warpEase);
      const speed = warpP < 1 ? 4 * Math.pow(1 - warpP, 3) : 0;
      zoomBlurPass.uniforms.uCenter.value.set(0.5, 0.5);
      zoomBlurPass.uniforms.uStrength.value = Math.min(0.55, (speed / 4) * 0.55);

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
    } else if (mode === 'returning') {
      const t = Math.min(1, (now - returnStart) / 1600);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(returnFrom, homePos, ease);
      camera.lookAt(rig.pivot);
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
      diveLook.copy(rig.pivot).lerp(diveStarWorld, ease);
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

    starLayers.uniforms.uTravel.value = cruise + warp;

    // 2. 相机平移视差与环绕（?still 下依然允许视差和拖拽环绕）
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
    }

    camera.updateMatrixWorld();
    starLayers.uniforms.uCamPos.value.copy(camera.position);
    blackHole.updateLens(camera, gravLensPass.uniforms, blackHole.uniforms.uReveal.value);

    // 3. 投影与悬停拾取
    projectStars();

    if (mode === 'idle' && !isCoarse && pointer.active && !drag.down && panel.hidden) {
      const hit = pickStar(pointer.x, pointer.y);
      if (hit !== activeIndex) setActiveStar(hit);
    }

    // 4. 景深对焦与透镜
    const hasHover = activeIndex >= 0;
    const hoveredStar = hasHover ? workStars.stars[activeIndex] : null;
    const focusTarget = hoveredStar
      ? camera.position.distanceTo(hoveredStar.group.getWorldPosition(tmpVec))
      : camera.position.distanceTo(rig.pivot);
    starLayers.uniforms.uFocus.value +=
      (focusTarget - starLayers.uniforms.uFocus.value) * (staticMode ? 1.0 : 0.06);

    const lensTarget = !lensDisabled && hoveredStar ? (hoveredStar.lit ? 1.0 : 0.35) : 0;
    if (mode !== 'diving' && !lensDisabled) {
      lensPass.uniforms.uStrength.value += (lensTarget - lensPass.uniforms.uStrength.value) * (staticMode ? 1.0 : 0.1);
      if (hoveredStar) {
        const sp = screenPos[activeIndex];
        lensPass.uniforms.uCenter.value.set(sp.uvx, sp.uvy);
      }
    }

    const dimTarget = hasHover ? 1 : 0;
    starLayers.uniforms.uDim.value += (dimTarget - starLayers.uniforms.uDim.value) * (staticMode ? 1.0 : 0.1);
    constellation.uniforms.uDim.value += (dimTarget - constellation.uniforms.uDim.value) * (staticMode ? 1.0 : 0.1);

    for (let i = 0; i < workStars.stars.length; i++) {
      const s = workStars.stars[i];
      const isTarget = i === activeIndex;
      const lerpK = staticMode ? 1.0 : 0.12;
      s.hoverVal += ((isTarget ? 1 : 0) - s.hoverVal) * lerpK;
      s.dimVal += ((hasHover && !isTarget ? 1 : 0) - s.dimVal) * lerpK;
      s.uniforms.uHover.value = s.hoverVal;
      s.uniforms.uDim.value = s.dimVal;
      s.uniforms.uTime.value = staticMode ? 0 : elapsed;
      s.uniforms.uSize.value = s.baseSize * s.popScale * s.diveScale;

      if (s.ring && !staticMode) {
        s.ring.rotation.y += dt * THREE.MathUtils.lerp(0.15, 0.5, s.hoverVal);
      }

      const a = starLinks[i];
      if (a) {
        const sp = screenPos[i];
        a.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, 0)`;
        a.style.display = sp.visible ? 'block' : 'none';
      }
    }

    updateCardLayout();
    render();
  }

  requestAnimationFrame(tick);

  // 调试钩子
  window.__vibe = {
    starScreen(i) {
      projectStars();
      const sp = screenPos[i];
      return sp ? { x: sp.x, y: sp.y } : null;
    },
    skipIntro() {
      finishIntroInstant();
    },
    state() {
      return { mode, activeIndex };
    },
    perf() {
      return { avgMs: Math.round(lastAvgMs * 10) / 10, level: perfLevel };
    },
  };
}
