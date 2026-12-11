// ============================================================================
// 星谷庄园物语 — Tactile 60 FPS 100bcards-Grade Gacha Altar & Editorial 3D Cards
// Zero synchronous pointermove style-recalc thrashing (single rAF lerp loop),
// pure GPU transform/opacity sheen, no-spoiler progressive topbar counters,
// museum-grade centered 5-axis SVG radar w/ inline numbers & standout badges,
// full-width trait banner, drag-to-tear foil pack, Codex & 3D Card Inspector.
// ============================================================================

import {
  PACKS,
  PACK_MAP,
  WORKERS,
  WORKER_MAP,
  RARITIES,
  RARITY_ORDER,
  GACHA_PITY,
  WORK_STATIONS,
} from '../core/config.js';
import * as cardSceneMod from '../art/cardSceneRenderer.js';

const renderWorkerCardScene = cardSceneMod.renderWorkerCardScene;

const STAT_META = [
  { key: 'frm', short: '农耕', name: '农耕种植', desc: '决定农田自动浇水、收获速度与金星作物产出率。' },
  { key: 'crf', short: '手艺', name: '工坊手艺', desc: '提升风车磨坊、烘焙屋、酿酒桶与果酱罐加工速度与品质。' },
  { key: 'fsh', short: '渔牧', name: '垂钓牧艺', desc: '影响池塘自动垂钓频率、稀有鱼获概率与牧场照料效率。' },
  { key: 'biz', short: '商才', name: '商贸经营', desc: '提升酒馆、咖啡馆与庄园议事厅的每日金币营收与出货溢价。' },
  { key: 'lck', short: '运气', name: '福运奇遇', desc: '提高劳作暴击、双倍收获、林间寻珍与高品质产出概率。' },
];

const RARITY_SPOTLIGHT_COLORS = {
  N:   { color: '#9a8f7e', glow: 'rgba(154, 143, 126, 0.35)', particles: ['#f5ead2', '#d4c3a3'] },
  R:   { color: '#4ea867', glow: 'rgba(78, 168, 103, 0.48)',  particles: ['#8ff0a4', '#fff2a6', '#56c271'] },
  SR:  { color: '#5c8ef0', glow: 'rgba(116, 134, 245, 0.58)', particles: ['#9ec5ff', '#d4a6ff', '#fff3b8'] },
  SSR: { color: '#b366e8', glow: 'rgba(245, 190, 66, 0.72)',  particles: ['#ffe066', '#e09cff', '#ffad5c', '#ffffff'] },
  UR:  { color: '#f5b82e', glow: 'rgba(255, 214, 78, 0.88)',  particles: ['#ffe46b', '#ff85b3', '#78f0d8', '#8cb8ff', '#d99bff', '#ffffff'] },
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getPackArtFallback(atlas, packId) {
  try {
    if (atlas && typeof atlas.getPackArtUrl === 'function') {
      const u = atlas.getPackArtUrl(packId);
      if (u) return u;
    }
  } catch { /* fallback below */ }
  const map = {
    meadow_pack: '../../assets/manor/v4/pack_meadow.png',
    harvest_five_pack: '../../assets/manor/v4/pack_starlight.png',
    artisan_seal_pack: '../../assets/manor/v4/pack_artisan.png',
    legend_crest_pack: '../../assets/manor/v4/pack_legend.png',
  };
  return map[packId] || map.meadow_pack;
}

function getCardBackUrl(atlas) {
  try {
    if (atlas && typeof atlas.getCardBackUrl === 'function') {
      const u = atlas.getCardBackUrl();
      if (u) return u;
    }
  } catch { /* fallback */ }
  return '../../assets/manor/v2/packs/card_back.png';
}

function getPortraitUrl(atlas, workerId) {
  try {
    if (atlas && typeof atlas.getPortraitUrl === 'function') {
      return atlas.getPortraitUrl(workerId, 'worker') || '';
    }
  } catch { /* fallback */ }
  return '';
}

export class GachaStage {
  constructor(engine, atlas, sound, callbacks = {}) {
    this.engine = engine;
    this.atlas = atlas;
    this.sound = sound;
    this.callbacks = callbacks;

    this.opened = false;
    this.inspectorOpen = false;
    this.activeTab = 'altar'; // 'altar' | 'codex'
    this.codexFilter = 'ALL';
    this.selectedPackId = PACKS[0].id;

    // Physical drag-to-tear state (rendered via rAF, never synchronous pointermove!)
    this._drag = null;
    this._lastCrinkleTear = 0;

    // Single shared rAF lerp controller for 60 FPS GPU 3D tilt & drag
    this._rafId = 0;
    this._tiltState = null; // { targetEl, glareEl, rx, ry, trx, try_, mx, my, tmx, tmy, active, maxTiltX, maxTiltY }

    // Staged reveal session state (with no-spoiler snapshots)
    this._session = null;
    this._timers = [];
    this._inspectedWorkerId = null;

    this._mountDom();
    this._bindEvents();

    // Auto-refresh card backdrops once lazy-loaded v4/card_biomes.png finishes decoding
    if (typeof cardSceneMod.onCardBiomesReady === 'function') {
      cardSceneMod.onCardBiomesReady(() => this.refreshOnAtlasReady());
    }
  }

  _setTimer(fn, ms) {
    const id = setTimeout(() => {
      this._timers = this._timers.filter((t) => t !== id);
      fn();
    }, ms);
    this._timers.push(id);
    return id;
  }

  _clearTimers() {
    this._timers.forEach((id) => clearTimeout(id));
    this._timers = [];
  }

  // ==========================================================================
  // Single Shared rAF Lerp Loop (Pure GPU Transform + Opacity, Auto-Sleeps!)
  // ==========================================================================

  _ensureRafLoop() {
    if (this._rafId) return;
    const step = () => {
      this._rafId = 0;
      let keepRunning = false;

      // 1. Smooth 3D hover tilt lerp for active Pack or Collector Card
      const ts = this._tiltState;
      if (ts && ts.targetEl) {
        const ease = ts.active ? 0.22 : 0.16;
        ts.rx += (ts.trx - ts.rx) * ease;
        ts.ry += (ts.try_ - ts.ry) * ease;
        ts.mx += (ts.tmx - ts.mx) * ease;
        ts.my += (ts.tmy - ts.my) * ease;

        ts.targetEl.style.transform = `perspective(950px) rotateX(${ts.rx.toFixed(2)}deg) rotateY(${ts.ry.toFixed(2)}deg)`;
        if (ts.glareEl) {
          const gx = (ts.mx - 0.5) * 46;
          const gy = (ts.my - 0.5) * 46;
          ts.glareEl.style.transform = `translate3d(${gx.toFixed(1)}%, ${gy.toFixed(1)}%, 0)`;
          ts.glareEl.style.opacity = ts.active ? ts.glareMax : ts.glareRest;
        }

        const settled =
          !ts.active &&
          Math.abs(ts.rx - ts.trx) < 0.04 &&
          Math.abs(ts.ry - ts.try_) < 0.04 &&
          Math.abs(ts.mx - ts.tmx) < 0.004 &&
          Math.abs(ts.my - ts.tmy) < 0.004;

        if (settled) {
          ts.targetEl.classList.remove('is-tilting');
          ts.targetEl.style.transform = '';
          if (ts.glareEl) {
            ts.glareEl.style.transform = '';
            ts.glareEl.style.opacity = ts.glareRest;
          }
          this._tiltState = null;
        } else {
          keepRunning = true;
        }
      }

      // 2. Smooth drag-to-tear foil peel lerp (at most 1 style write per frame!)
      const d = this._drag;
      if (d) {
        d.curTear += (d.targetTear - d.curTear) * 0.35;
        this.el.packWrapper.style.setProperty('--tear', d.curTear.toFixed(3));
        if (d.curTear > 0.02) {
          this.el.packTearPct.textContent = `${Math.round(d.curTear * 100)}%`;
        }
        if (d.curTear > 0.14) {
          this.el.packHint.classList.add('is-faded');
          this.el.godRays.style.setProperty('--rarity-glow', 'rgba(255, 214, 92, 0.48)');
          this.el.godRays.classList.add('is-active');
        }
        keepRunning = true;
      }

      if (keepRunning && this.isOpen()) {
        this._rafId = requestAnimationFrame(step);
      }
    };
    this._rafId = requestAnimationFrame(step);
  }

  _stopRafLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    if (this._tiltState && this._tiltState.targetEl) {
      this._tiltState.targetEl.classList.remove('is-tilting');
      this._tiltState.targetEl.style.transform = '';
    }
    this._tiltState = null;
  }

  _bindGpuTilt(listenEl, transformEl, glareEl, opts = {}) {
    const maxRx = opts.maxRx || 12;
    const maxRy = opts.maxRy || 14;
    const glareMax = opts.glareMax || '0.78';
    const glareRest = opts.glareRest || '0.28';

    listenEl.addEventListener('pointermove', (e) => {
      if (opts.guard && !opts.guard()) return;
      const rect = listenEl.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));

      if (!this._tiltState || this._tiltState.targetEl !== transformEl) {
        if (this._tiltState && this._tiltState.targetEl) {
          this._tiltState.targetEl.classList.remove('is-tilting');
        }
        transformEl.classList.add('is-tilting');
        this._tiltState = {
          targetEl: transformEl,
          glareEl,
          rx: 0,
          ry: 0,
          trx: 0,
          try_: 0,
          mx: 0.5,
          my: 0.35,
          tmx: 0.5,
          tmy: 0.35,
          active: true,
          glareMax,
          glareRest,
        };
      }
      this._tiltState.active = true;
      this._tiltState.trx = (0.5 - ny) * maxRx * 2;
      this._tiltState.try_ = (nx - 0.5) * maxRy * 2;
      this._tiltState.tmx = nx;
      this._tiltState.tmy = ny;
      this._ensureRafLoop();
    });

    listenEl.addEventListener('pointerleave', () => {
      if (this._tiltState && this._tiltState.targetEl === transformEl) {
        this._tiltState.active = false;
        this._tiltState.trx = 0;
        this._tiltState.try_ = 0;
        this._tiltState.tmx = 0.5;
        this._tiltState.tmy = 0.35;
        this._ensureRafLoop();
      }
    });
  }

  // ==========================================================================
  // DOM Mounting & Event Binding
  // ==========================================================================

  _mountDom() {
    let overlay = document.getElementById('gacha-altar-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'gacha-altar-overlay';
      document.body.appendChild(overlay);
    }
    overlay.className = 'gs-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '星谷招募祭坛');

    overlay.innerHTML = `
      <div class="gs-spotlight-veil"></div>

      <!-- Top Altar Header -->
      <header class="gs-topbar">
        <div class="gs-tabs">
          <button type="button" class="gs-tab active" data-gs-tab="altar">🎴 祭坛抽卡</button>
          <button type="button" class="gs-tab" data-gs-tab="codex">📖 名士图鉴 <span id="gs-tab-codex-cnt">1/28</span></button>
        </div>

        <div class="gs-pity-strip">
          <div class="gs-pity-chip" id="gs-pity-sr-chip" title="连续未出SR+时第8抽必得SR或以上">
            <span>SR+保底</span>
            <div class="gs-pity-bar"><div class="gs-pity-fill sr" id="gs-pity-sr-fill" style="width:0%"></div></div>
            <b id="gs-pity-sr-txt">0/8</b>
          </div>
          <div class="gs-pity-chip" id="gs-pity-ssr-chip" title="连续未出SSR/UR时第25抽必得SSR或UR">
            <span>SSR+保底</span>
            <div class="gs-pity-bar"><div class="gs-pity-fill ssr" id="gs-pity-ssr-fill" style="width:0%"></div></div>
            <b id="gs-pity-ssr-txt">0/25</b>
          </div>
          <div class="gs-stat-pill" id="gs-codex-pill" title="已收集名士图鉴进度">
            <span>✨ 图鉴</span>
            <b id="gs-codex-pill-val">1/28</b>
          </div>
        </div>

        <div class="gs-topbar-right">
          <div class="gs-gold-pill" title="庄园金币">
            <img src="../../assets/manor/v2/ui/icon_gold.png" alt="金币" />
            <span id="gs-gold-val">520</span>G
          </div>
          <button type="button" class="gs-close-btn" id="gs-btn-close">← 返回庄园</button>
        </div>
      </header>

      <!-- Center Stage (Pack Altar + Physical Multi-Card Reveal) -->
      <main class="gs-stage" id="gs-stage">
        <div class="gs-fx-layer">
          <div class="gs-god-rays" id="gs-god-rays"></div>
          <div class="gs-shockwave" id="gs-shockwave"></div>
          <div class="gs-particles" id="gs-particles"></div>
        </div>

        <!-- Seamless Full-Bleed Hero 3D Foil Pack Arena -->
        <section class="gs-pack-arena" id="gs-pack-arena">
          <div class="gs-pack-hint" id="gs-pack-hint">→ 向右拖动顶部金边撕开，或点击招募包直接启封</div>
          <div class="gs-pack-wrapper" id="gs-pack-wrapper" data-pack="meadow_pack" style="--tear:0">
            <i class="gs-pack-sparkle s1"></i>
            <i class="gs-pack-sparkle s2"></i>
            <i class="gs-pack-sparkle s3"></i>
            <span class="gs-pack-count-badge" id="gs-pack-count-badge">1张</span>
            <div class="gs-pack-body" id="gs-pack-body">
              <div class="gs-pack-top-strip" id="gs-pack-top-strip">
                <span class="gs-pack-handle"><span class="gs-pack-handle-arrow">➜</span> 拖动撕开</span>
                <span class="gs-pack-tear-pct" id="gs-pack-tear-pct"></span>
              </div>
              <div class="gs-pack-tear-seam" id="gs-pack-tear-seam"></div>
              <div class="gs-pack-pouch">
                <img class="gs-pack-foil" id="gs-pack-foil" src="" alt="招募卡包" draggable="false" />
                <div class="gs-pack-pillow-shade" aria-hidden="true"></div>
                <div class="gs-pack-glare" id="gs-pack-glare"></div>
                <div class="gs-pack-name-ribbon" id="gs-pack-name-ribbon">田园草帽招募函</div>
                <div class="gs-pack-rarity-bar">
                  <span data-r="N">N</span>
                  <span data-r="R">R</span>
                  <span data-r="SR">SR</span>
                  <span data-r="SSR">SSR</span>
                  <span data-r="UR">UR</span>
                </div>
              </div>
              <div class="gs-pack-bottom-crimp" aria-hidden="true"></div>
            </div>
          </div>
          <div class="gs-pack-shadow"></div>
        </section>

        <!-- Physical Card Stack & 1-by-1 Dramatic Reveal Arena -->
        <section class="gs-reveal-arena" id="gs-reveal-arena">
          <div class="gs-counter-pill" id="gs-counter-pill">
            <span id="gs-counter-text">1 / 1</span>
            <div class="gs-dots" id="gs-dots"></div>
          </div>
          <div class="gs-card-viewport" id="gs-card-viewport">
            <div class="gs-card-stack" id="cardStack"></div>
            <div class="gs-card-flip-wrap is-entering" id="gs-card-flip-wrap"></div>
          </div>
        </section>
      </main>

      <!-- Codex Gallery View inside Altar -->
      <section class="gs-codex-view" id="gs-codex-view">
        <div class="gs-codex-toolbar">
          <div class="gs-filter-pills" id="gs-filter-pills"></div>
          <div style="font-size:12px;font-weight:700;color:var(--gs-sepia-mid)">点击任意已收集名士可 3D 翻看典藏卡面与五维战力！</div>
        </div>
        <div class="gs-codex-grid" id="gs-codex-grid"></div>
      </section>

      <!-- Bottom Pack Switcher Tray & Zero-Friction Reveal CTAs -->
      <footer class="gs-bottom-bar" id="gs-bottom-bar">
        <div class="gs-pack-tray" id="gs-pack-tray"></div>
        <div class="gs-pack-cta-row" id="gs-pack-cta-row">
          <button type="button" class="gs-primary-btn" id="gs-btn-rip-cta">🎴 拆开招募函 (180G)</button>
          <button type="button" class="gs-secondary-btn" id="gs-btn-goto-roster">👥 管理派工</button>
        </div>
        <div class="gs-reveal-actions" id="gs-reveal-actions">
          <button type="button" class="gs-secondary-btn" id="gs-btn-return-altar">← 返回祭坛</button>
          <button type="button" class="gs-primary-btn" id="gs-btn-next-or-again">下一张 →</button>
          <button type="button" class="gs-secondary-btn" id="gs-btn-skip-rest" style="display:none">跳过余下</button>
        </div>
      </footer>
    `;

    // Standalone 3D Card Inspector Modal (usable from Codex OR Roster!)
    let inspector = document.getElementById('gacha-inspector-backdrop');
    if (!inspector) {
      inspector = document.createElement('div');
      inspector.id = 'gacha-inspector-backdrop';
      document.body.appendChild(inspector);
    }
    inspector.className = 'gs-inspector-backdrop';
    inspector.setAttribute('role', 'dialog');
    inspector.setAttribute('aria-modal', 'true');
    inspector.innerHTML = `
      <div id="gs-inspector-mount"></div>
      <div class="gs-inspector-hint">移动鼠标感受 3D 典藏卡面与金属光泽 · 点击五维雷达顶点或特性查看详情 · 按 ESC 关闭</div>
      <button type="button" class="gs-secondary-btn" id="gs-inspector-close">✕ 关闭检视</button>
    `;

    this.el = {
      overlay,
      stage: overlay.querySelector('#gs-stage'),
      godRays: overlay.querySelector('#gs-god-rays'),
      shockwave: overlay.querySelector('#gs-shockwave'),
      particles: overlay.querySelector('#gs-particles'),
      tabCodexCnt: overlay.querySelector('#gs-tab-codex-cnt'),
      pitySrChip: overlay.querySelector('#gs-pity-sr-chip'),
      pitySrFill: overlay.querySelector('#gs-pity-sr-fill'),
      pitySrTxt: overlay.querySelector('#gs-pity-sr-txt'),
      pitySsrChip: overlay.querySelector('#gs-pity-ssr-chip'),
      pitySsrFill: overlay.querySelector('#gs-pity-ssr-fill'),
      pitySsrTxt: overlay.querySelector('#gs-pity-ssr-txt'),
      codexPill: overlay.querySelector('#gs-codex-pill'),
      codexPillVal: overlay.querySelector('#gs-codex-pill-val'),
      goldVal: overlay.querySelector('#gs-gold-val'),
      btnClose: overlay.querySelector('#gs-btn-close'),

      packArena: overlay.querySelector('#gs-pack-arena'),
      packHint: overlay.querySelector('#gs-pack-hint'),
      packWrapper: overlay.querySelector('#gs-pack-wrapper'),
      packBody: overlay.querySelector('#gs-pack-body'),
      packGlare: overlay.querySelector('#gs-pack-glare'),
      packTopStrip: overlay.querySelector('#gs-pack-top-strip'),
      packTearPct: overlay.querySelector('#gs-pack-tear-pct'),
      packFoil: overlay.querySelector('#gs-pack-foil'),
      packCountBadge: overlay.querySelector('#gs-pack-count-badge'),
      packNameRibbon: overlay.querySelector('#gs-pack-name-ribbon'),

      revealArena: overlay.querySelector('#gs-reveal-arena'),
      counterPill: overlay.querySelector('#gs-counter-pill'),
      counterText: overlay.querySelector('#gs-counter-text'),
      dots: overlay.querySelector('#gs-dots'),
      cardStack: overlay.querySelector('#cardStack'),
      cardFlipWrap: overlay.querySelector('#gs-card-flip-wrap'),

      codexView: overlay.querySelector('#gs-codex-view'),
      filterPills: overlay.querySelector('#gs-filter-pills'),
      codexGrid: overlay.querySelector('#gs-codex-grid'),

      bottomBar: overlay.querySelector('#gs-bottom-bar'),
      packTray: overlay.querySelector('#gs-pack-tray'),
      packCtaRow: overlay.querySelector('#gs-pack-cta-row'),
      btnRipCta: overlay.querySelector('#gs-btn-rip-cta'),
      btnGotoRoster: overlay.querySelector('#gs-btn-goto-roster'),
      revealActions: overlay.querySelector('#gs-reveal-actions'),
      btnReturnAltar: overlay.querySelector('#gs-btn-return-altar'),
      btnNextOrAgain: overlay.querySelector('#gs-btn-next-or-again'),
      btnSkipRest: overlay.querySelector('#gs-btn-skip-rest'),

      inspector,
      inspectorMount: inspector.querySelector('#gs-inspector-mount'),
      inspectorClose: inspector.querySelector('#gs-inspector-close'),
    };
  }

  _bindEvents() {
    this.el.overlay.querySelectorAll('[data-gs-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound?.unlock();
        this.sound?.play('uiClick');
        this._switchTab(btn.dataset.gsTab);
      });
    });

    this.el.btnClose.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.close();
    });

    this.el.btnGotoRoster.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.close();
      this.callbacks.onOpenRoster?.();
    });

    this.el.btnRipCta.addEventListener('click', () => {
      this.sound?.unlock();
      if (!this._session) this._commitTearPack();
    });

    this.el.btnReturnAltar.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this._returnToAltar(true);
    });

    this.el.btnNextOrAgain.addEventListener('click', () => {
      this.sound?.unlock();
      this._handleRevealPrimaryAction();
    });

    this.el.btnSkipRest.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this._skipToLastCard();
    });

    this.el.inspectorClose.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.closeInspector();
    });
    this.el.inspector.addEventListener('click', (e) => {
      if (e.target === this.el.inspector) {
        this.sound?.play('uiClick');
        this.closeInspector();
      }
    });

    // GPU rAF 3D tilt on Hero Foil Booster Pack
    const pw = this.el.packWrapper;
    this._bindGpuTilt(pw, this.el.packBody, this.el.packGlare, {
      maxRx: 9,
      maxRy: 11,
      glareMax: '0.88',
      glareRest: '0.32',
      guard: () => !this._session,
    });

    // Physical drag-to-tear (writes ONLY numeric targetTear on pointermove; rAF applies DOM update)
    pw.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this._session) return;
      this.sound?.unlock();
      e.preventDefault();
      pw.setPointerCapture?.(e.pointerId);
      pw.classList.remove('is-snapback');
      pw.classList.add('is-dragging');
      this._lastCrinkleTear = 0;
      this._drag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        targetTear: 0,
        curTear: 0,
        moved: false,
      };
      this.sound?.play('foilCrinkle', 0.08);
      this._ensureRafLoop();
    });

    pw.addEventListener('pointermove', (e) => {
      const d = this._drag;
      if (!d || d.pointerId !== e.pointerId || this._session) return;
      const dx = Math.max(0, e.clientX - d.startX);
      const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (dist > 6) d.moved = true;

      const tear = Math.max(0, Math.min(1, dx / 155));
      d.targetTear = tear;

      if (Math.abs(tear - this._lastCrinkleTear) >= 0.12) {
        this._lastCrinkleTear = tear;
        this.sound?.play('foilCrinkle', tear);
      }

      if (tear >= 0.56) {
        this._releaseDrag(e.pointerId, true);
      }
    });

    const onUp = (e) => {
      if (this._drag && this._drag.pointerId === e.pointerId) {
        this._releaseDrag(e.pointerId, false);
      }
    };
    pw.addEventListener('pointerup', onUp);
    pw.addEventListener('pointercancel', onUp);
  }

  _releaseDrag(pointerId, forcedCommit) {
    const d = this._drag;
    this._drag = null;
    const pw = this.el.packWrapper;
    try { pw.releasePointerCapture?.(pointerId); } catch { /* ignore */ }
    pw.classList.remove('is-dragging');

    if (forcedCommit || (d && d.targetTear >= 0.55) || (d && !d.moved)) {
      this._commitTearPack();
      return;
    }

    // Spring snapback if released < 55%
    pw.classList.add('is-snapback');
    pw.style.setProperty('--tear', '0');
    this.el.packTearPct.textContent = '';
    this.el.packHint.classList.remove('is-faded');
    this.el.godRays.classList.remove('is-active');
    this.sound?.play('uiClick');
  }

  // ==========================================================================
  // Public Lifecycle & Keyboard Control
  // ==========================================================================

  isOpen() {
    return this.opened || this.inspectorOpen;
  }

  open(initialTab = 'altar') {
    this._clearTimers();
    this._stopRafLoop();
    this.opened = true;
    this._session = null;
    this._drag = null;
    this.el.overlay.classList.add('open');
    this._clearSpotlight();
    this._syncTopbar();
    this._renderPackTray();
    this._renderActivePack();
    this._switchTab(initialTab);
  }

  close() {
    this._clearTimers();
    this._stopRafLoop();
    this.opened = false;
    this._session = null;
    this._drag = null;
    this._clearSpotlight();
    this.el.overlay.classList.remove('open');
    this.callbacks.onStateSync?.();
    this.callbacks.onClose?.();
  }

  refreshOnAtlasReady() {
    if (this.opened) {
      if (this.activeTab === 'codex') {
        this._renderCodexView();
      } else if (this._session && this._session.results[this._session.index]) {
        const cur = this._session.results[this._session.index];
        const img = this.el.cardFlipWrap.querySelector('.gc-scene-img');
        if (img && WORKER_MAP[cur.workerId]) {
          img.src = renderWorkerCardScene(this.atlas, WORKER_MAP[cur.workerId], 284, 148);
        }
      }
    }
    if (this.inspectorOpen && this._inspectedWorkerId) {
      const img = this.el.inspectorMount.querySelector('.gc-scene-img');
      if (img && WORKER_MAP[this._inspectedWorkerId]) {
        img.src = renderWorkerCardScene(this.atlas, WORKER_MAP[this._inspectedWorkerId], 284, 148);
      }
    }
  }

  handleKeydown(e) {
    if (!this.isOpen()) return false;

    if (e.code === 'Escape') {
      e.preventDefault();
      const openPop = document.querySelector('.gc-popover.is-open');
      if (openPop) {
        openPop.classList.remove('is-open');
        return true;
      }
      if (this.inspectorOpen) {
        this.closeInspector();
        return true;
      }
      if (this.opened) {
        this.close();
        return true;
      }
    }

    if (this.inspectorOpen) return true;

    if (this.opened && this.activeTab === 'altar') {
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        if (this._session) {
          this._handleRevealPrimaryAction();
        } else {
          this._commitTearPack();
        }
        return true;
      }
      if (!this._session && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !e.repeat) {
        e.preventDefault();
        const idx = PACKS.findIndex((p) => p.id === this.selectedPackId);
        const next = (idx + (e.code === 'ArrowRight' ? 1 : -1) + PACKS.length) % PACKS.length;
        this.selectedPackId = PACKS[next].id;
        this.sound?.play('uiClick');
        this._renderPackTray();
        this._renderActivePack();
        return true;
      }
    }

    return true;
  }

  // ==========================================================================
  // Header, No-Spoiler Progressive Counters & Pack Selection
  // ==========================================================================

  _switchTab(tab) {
    this.activeTab = tab === 'codex' ? 'codex' : 'altar';
    this.el.overlay.querySelectorAll('[data-gs-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.gsTab === this.activeTab);
    });

    if (this.activeTab === 'codex') {
      this._clearSpotlight();
      this._stopRafLoop();
      this.el.stage.style.display = 'none';
      this.el.bottomBar.style.display = 'none';
      this.el.codexView.classList.add('is-active');
      this._renderCodexView();
    } else {
      this.el.codexView.classList.remove('is-active');
      this.el.stage.style.display = '';
      this.el.bottomBar.style.display = '';
      if (!this._session) {
        this._showPackArenaState();
      }
    }
  }

  _syncTopbar(override = null) {
    const s = this.engine.state;
    const g = s.gacha || {};
    const pitySR = override ? override.pitySR : (g.pitySR || 0);
    const pitySSR = override ? override.pitySSR : (g.pitySSR || 0);
    const codexCount = override ? override.codexCount : Object.keys(g.codex || {}).length;

    this.el.goldVal.textContent = Math.floor(s.gold).toLocaleString();
    this.el.tabCodexCnt.textContent = `${codexCount}/${WORKERS.length}`;
    this.el.codexPillVal.textContent = `${codexCount}/${WORKERS.length}`;

    this.el.pitySrFill.style.width = `${Math.min(100, (pitySR / GACHA_PITY.SR_THRESHOLD) * 100)}%`;
    this.el.pitySrTxt.textContent = `${pitySR}/${GACHA_PITY.SR_THRESHOLD}`;
    this.el.pitySsrFill.style.width = `${Math.min(100, (pitySSR / GACHA_PITY.SSR_THRESHOLD) * 100)}%`;
    this.el.pitySsrTxt.textContent = `${pitySSR}/${GACHA_PITY.SSR_THRESHOLD}`;
  }

  _renderPackTray() {
    const gold = this.engine.state.gold;
    this.el.packTray.innerHTML = PACKS.map((p) => {
      const active = p.id === this.selectedPackId;
      const art = getPackArtFallback(this.atlas, p.id);
      const sub = `${p.cost}G · ${p.count}连${p.guaranteeMinRarity ? `必${p.guaranteeMinRarity}+` : ''}`;
      return `
        <button type="button" class="gs-pack-option ${active ? 'active' : ''}" data-select-pack="${p.id}" data-pack="${p.id}" style="${gold < p.cost ? 'opacity:0.72' : ''}">
          <img class="gs-pack-tab-img" src="${art}" alt="${esc(p.name)}" />
          <div class="gs-pack-opt-meta">
            <span class="gs-pack-opt-name">${esc(p.shortName || p.name)}</span>
            <span class="gs-pack-opt-sub">${esc(sub)}</span>
          </div>
        </button>
      `;
    }).join('');

    this.el.packTray.querySelectorAll('[data-select-pack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this._session) return;
        this.sound?.unlock();
        this.sound?.play('uiClick');
        this.selectedPackId = btn.dataset.selectPack;
        this._renderPackTray();
        this._renderActivePack();
      });
    });
  }

  _renderActivePack() {
    const pack = PACK_MAP[this.selectedPackId] || PACKS[0];
    const gold = this.engine.state.gold;
    const canAfford = gold >= pack.cost;

    const pw = this.el.packWrapper;
    pw.dataset.pack = pack.id;
    pw.classList.remove('is-tearing', 'is-dragging', 'is-snapback');
    pw.style.setProperty('--tear', '0');
    this.el.packBody.style.transform = '';
    this.el.packTearPct.textContent = '';
    this.el.packHint.classList.remove('is-faded');

    this.el.packFoil.src = getPackArtFallback(this.atlas, pack.id);
    this.el.packCountBadge.textContent = `${pack.count}张`;
    this.el.packNameRibbon.textContent = pack.name;

    this.el.btnRipCta.disabled = !canAfford;
    this.el.btnRipCta.textContent = canAfford
      ? `🎴 拆开「${pack.shortName}」(${pack.cost}G)`
      : `金币不足 (需 ${pack.cost}G)`;
  }

  _showPackArenaState() {
    this._clearSpotlight();
    this._stopRafLoop();
    this.el.packArena.classList.remove('is-hidden');
    this.el.revealArena.classList.remove('is-active');
    this.el.packTray.classList.remove('is-hidden');
    this.el.packCtaRow.style.display = 'flex';
    this.el.revealActions.classList.remove('is-active', 'is-visible');
    this._renderPackTray();
    this._renderActivePack();
    this._syncTopbar();
  }

  // ==========================================================================
  // Foil Tear-Off Burst & No-Spoiler Physical Multi-Card Staged Reveal
  // ==========================================================================

  _commitTearPack() {
    if (this._session) return;
    const pack = PACK_MAP[this.selectedPackId] || PACKS[0];
    if (this.engine.state.gold < pack.cost) {
      this.sound?.play('error');
      this.callbacks.onToast?.(`金币不足！拆开「${pack.name}」需要 ${pack.cost}G`, 'warn');
      this.el.packWrapper.classList.add('is-snapback');
      this.el.packWrapper.style.setProperty('--tear', '0');
      this.el.packTearPct.textContent = '';
      this.el.packHint.classList.remove('is-faded');
      this.el.godRays.classList.remove('is-active');
      return;
    }

    // Snapshot pre-pull counters so multi-pack cards NEVER spoil unrevealed cards in topbar!
    const gBefore = this.engine.state.gacha || {};
    const preSnapshot = {
      codexCount: Object.keys(gBefore.codex || {}).length,
      pitySR: gBefore.pitySR || 0,
      pitySSR: gBefore.pitySSR || 0,
    };

    if (this.sound) this.sound._suppressRarityUntil = performance.now() + 140;
    const res = this.engine.openPack(pack.id);
    if (this.sound) this.sound._suppressRarityUntil = 0;

    if (!res || !res.ok || !res.results || res.results.length === 0) {
      this.sound?.play('error');
      this.callbacks.onToast?.(res?.error || '开启招募包失败', 'warn');
      return;
    }

    const results = res.results;
    let bestRank = 0;
    let newCount = 0;
    let starUpCount = 0;
    let legacyCount = 0;
    for (const r of results) {
      const idx = RARITY_ORDER.indexOf(r.rarity);
      if (idx > bestRank) bestRank = idx;
      if (r.isNew) newCount += 1;
      if (r.isStarUp) starUpCount += 1;
      if (r.legacyGain) legacyCount += r.legacyGain;
    }
    const bestRarity = RARITY_ORDER[bestRank] || 'N';

    this._stopRafLoop();
    this._session = {
      packId: pack.id,
      results,
      index: 0,
      busy: true,
      newCount,
      starUpCount,
      legacyCount,
      progCodex: preSnapshot.codexCount,
      progPitySR: preSnapshot.pitySR,
      progPitySSR: preSnapshot.pitySSR,
      revealedUpTo: -1,
    };

    this.el.packTray.classList.add('is-hidden');
    this.el.packCtaRow.style.display = 'none';
    this.el.packHint.classList.add('is-faded');
    this.el.packWrapper.style.setProperty('--tear', '1');
    this.el.packTearPct.textContent = '100%';
    this.el.packWrapper.classList.add('is-tearing');

    // Keep pre-pull codex/pity visible during tear (gold updates immediately)
    this._syncTopbar({
      codexCount: preSnapshot.codexCount,
      pitySR: preSnapshot.pitySR,
      pitySSR: preSnapshot.pitySSR,
    });

    this.sound?.play('packRip');
    this._fireBurstFx(bestRarity, true);
    this.callbacks.onStateSync?.();

    this._setTimer(() => {
      if (!this._session) return;
      this.el.packArena.classList.add('is-hidden');
      this.el.revealArena.classList.add('is-active');
      this._showRevealCard(0);
    }, 220);
  }

  _advanceNoSpoilerCountersUpTo(targetIndex) {
    const sess = this._session;
    if (!sess) return;
    while (sess.revealedUpTo < targetIndex && sess.revealedUpTo + 1 < sess.results.length) {
      sess.revealedUpTo += 1;
      const item = sess.results[sess.revealedUpTo];
      if (item.isNew) sess.progCodex += 1;
      const rIdx = RARITY_ORDER.indexOf(item.rarity);
      if (rIdx >= RARITY_ORDER.indexOf('SSR')) {
        sess.progPitySR = 0;
        sess.progPitySSR = 0;
      } else if (rIdx >= RARITY_ORDER.indexOf('SR')) {
        sess.progPitySR = 0;
        sess.progPitySSR = Math.min(GACHA_PITY.SSR_THRESHOLD, sess.progPitySSR + 1);
      } else {
        sess.progPitySR = Math.min(GACHA_PITY.SR_THRESHOLD, sess.progPitySR + 1);
        sess.progPitySSR = Math.min(GACHA_PITY.SSR_THRESHOLD, sess.progPitySSR + 1);
      }
    }
    if (sess.revealedUpTo >= sess.results.length - 1) {
      this._syncTopbar(); // Final card reached: sync exact authoritative engine state
    } else {
      this._syncTopbar({
        codexCount: sess.progCodex,
        pitySR: sess.progPitySR,
        pitySSR: sess.progPitySSR,
      });
    }
  }

  _showRevealCard(index) {
    const sess = this._session;
    if (!sess || index >= sess.results.length) return;
    this._stopRafLoop();
    sess.index = index;
    sess.busy = true;

    const item = sess.results[index];
    const total = sess.results.length;
    const rarity = item.rarity || 'N';

    this.el.counterPill.style.display = total > 1 ? 'inline-flex' : 'none';
    this.el.counterText.textContent = `${index + 1} / ${total}`;
    this.el.dots.innerHTML = sess.results
      .map((_, i) => `<span class="gs-dot ${i < index ? 'done' : i === index ? 'current' : ''}"></span>`)
      .join('');

    const remaining = Math.min(4, total - index - 1);
    const backUrl = getCardBackUrl(this.atlas);
    let stackHtml = '';
    for (let s = remaining; s >= 1; s--) {
      stackHtml += `<div class="gs-stack-card" style="--stack-i:${s}"><img src="${backUrl}" alt="" /></div>`;
    }
    this.el.cardStack.innerHTML = stackHtml;

    this.el.revealActions.classList.add('is-active');
    this.el.revealActions.classList.remove('is-visible');

    const cardEl = this._buildCollectorCardElement(item, { collapseRadar: true, revealStamps: false });
    const wrap = this.el.cardFlipWrap;
    wrap.className = 'gs-card-flip-wrap is-entering';
    wrap.innerHTML = '';
    wrap.appendChild(cardEl);

    this.sound?.play('cardSlide');

    // Step 1 (30ms): Card glides onto stage face-down
    this._setTimer(() => {
      if (!this._session || this._session.index !== index) return;
      wrap.classList.remove('is-entering');
      wrap.classList.add('is-back');
    }, 30);

    // Step 2 (155ms): Smooth 3D Y-flip + Rarity Spotlight + Progressive Topbar update!
    this._setTimer(() => {
      if (!this._session || this._session.index !== index) return;
      wrap.classList.remove('is-back');
      wrap.classList.add('is-revealed');

      this._advanceNoSpoilerCountersUpTo(index);
      this._applySpotlight(rarity);
      this.sound?.play('cardFlip');
      this.sound?.play('rarity', { rarity });

      if (rarity === 'SR' || rarity === 'SSR' || rarity === 'UR') {
        this._fireBurstFx(rarity, false);
      }
      if (rarity === 'SSR' || rarity === 'UR') {
        this.el.stage.classList.remove('is-shaking');
        void this.el.stage.offsetWidth;
        this.el.stage.classList.add('is-shaking');
      }
    }, 155);

    // Step 3 (440ms anticipation beat): 5-axis SVG Radar blooms + Wax Stamp bounces + CTA fades in!
    this._setTimer(() => {
      if (!this._session || this._session.index !== index) return;
      const poly = cardEl.querySelector('.gc-radar-poly');
      if (poly) {
        poly.classList.remove('is-collapsed');
        this.sound?.play('radarFill');
      }

      const stamp = cardEl.querySelector('.gc-badge-starup, .gc-badge-new');
      if (stamp) {
        stamp.style.visibility = 'visible';
        stamp.classList.add('gc-stamp-bounce');
      }
      if (item.isStarUp) {
        this.sound?.play('starUp');
      }

      this._updateRevealButtons();
      this.el.revealActions.classList.add('is-visible');
      sess.busy = false;
    }, 440);
  }

  _updateRevealButtons() {
    const sess = this._session;
    if (!sess) return;
    const remaining = sess.results.length - sess.index - 1;
    const pack = PACK_MAP[sess.packId] || PACKS[0];

    if (remaining > 0) {
      this.el.btnNextOrAgain.disabled = false;
      this.el.btnNextOrAgain.textContent = `下一张 → (余 ${remaining} 张)`;
      this.el.btnSkipRest.style.display = remaining > 1 ? 'inline-flex' : 'none';
    } else {
      const canAgain = this.engine.state.gold >= pack.cost;
      this.el.btnNextOrAgain.disabled = !canAgain;
      this.el.btnNextOrAgain.textContent = canAgain
        ? `🎴 再抽一包 (${pack.cost}G) →`
        : `金币不足 (${pack.cost}G)`;
      this.el.btnSkipRest.style.display = 'none';
    }
  }

  _handleRevealPrimaryAction() {
    const sess = this._session;
    if (!sess || sess.busy) return;

    const nextIdx = sess.index + 1;
    if (nextIdx < sess.results.length) {
      sess.busy = true;
      this._stopRafLoop();
      this.el.cardFlipWrap.classList.add('is-exiting');
      this._setTimer(() => {
        if (!this._session) return;
        this._showRevealCard(nextIdx);
      }, 200);
    } else {
      const pack = PACK_MAP[sess.packId] || PACKS[0];
      if (this.engine.state.gold < pack.cost) {
        this.sound?.play('error');
        this.callbacks.onToast?.(`金币不足！需要 ${pack.cost}G`, 'warn');
        return;
      }
      this._launchSessionRewardPills(sess);
      this._clearTimers();
      this._stopRafLoop();
      this._session = null;
      this._clearSpotlight();
      this.el.revealArena.classList.remove('is-active');
      this.el.packArena.classList.remove('is-hidden');
      this._renderActivePack();
      this._commitTearPack();
    }
  }

  _skipToLastCard() {
    const sess = this._session;
    if (!sess || sess.busy) return;
    this._showRevealCard(sess.results.length - 1);
  }

  _returnToAltar(withFlyingPills = true) {
    const prevSess = this._session;
    this._clearTimers();
    this._stopRafLoop();
    this._session = null;
    this._showPackArenaState();
    if (withFlyingPills && prevSess) {
      this._launchSessionRewardPills(prevSess);
    }
  }

  // ==========================================================================
  // Rarity Spotlight, God Rays, Shockwave, Particles & Flying Reward Pills
  // ==========================================================================

  _clearSpotlight() {
    this.el.overlay.classList.remove('spotlight-SR', 'spotlight-SSR', 'spotlight-UR');
    this.el.godRays.classList.remove('is-active', 'is-burst');
    this.el.shockwave.classList.remove('is-active');
    this.el.particles.innerHTML = '';
  }

  _applySpotlight(rarity) {
    this.el.overlay.classList.remove('spotlight-SR', 'spotlight-SSR', 'spotlight-UR');
    const palette = RARITY_SPOTLIGHT_COLORS[rarity] || RARITY_SPOTLIGHT_COLORS.N;
    this.el.godRays.style.setProperty('--rarity-glow', palette.glow);
    this.el.shockwave.style.setProperty('--rarity-color', palette.color);
    this.el.shockwave.style.setProperty('--rarity-glow', palette.glow);

    if (rarity === 'SR' || rarity === 'SSR' || rarity === 'UR') {
      this.el.overlay.classList.add(`spotlight-${rarity}`);
      this.el.godRays.classList.add('is-active');
      if (rarity === 'UR') this.el.godRays.classList.add('is-burst');
    } else {
      this.el.godRays.classList.remove('is-active', 'is-burst');
    }
  }

  _fireBurstFx(rarity, isPackTear) {
    const palette = RARITY_SPOTLIGHT_COLORS[rarity] || RARITY_SPOTLIGHT_COLORS.N;
    this.el.godRays.style.setProperty('--rarity-glow', palette.glow);
    this.el.godRays.classList.add('is-active', 'is-burst');

    this.el.shockwave.style.setProperty('--rarity-color', palette.color);
    this.el.shockwave.style.setProperty('--rarity-glow', palette.glow);
    this.el.shockwave.classList.remove('is-active');
    void this.el.shockwave.offsetWidth;
    this.el.shockwave.classList.add('is-active');

    // Lean particle count for buttery 60 FPS on every device
    const starCount = rarity === 'UR' ? 20 : rarity === 'SSR' ? 16 : rarity === 'SR' ? 12 : isPackTear ? 10 : 6;
    const confettiCount = rarity === 'UR' ? 14 : rarity === 'SSR' ? 6 : 0;
    const frag = document.createDocumentFragment();

    for (let i = 0; i < starCount; i++) {
      const p = document.createElement('i');
      p.className = 'gs-star-particle';
      const angle = (Math.PI * 2 * i) / starCount + (Math.random() - 0.5) * 0.35;
      const radius = 92 + Math.random() * (rarity === 'UR' ? 190 : 135);
      const sz = 9 + Math.random() * (rarity === 'UR' ? 12 : 8);
      const col = palette.particles[i % palette.particles.length];
      p.style.setProperty('--tx', `${(Math.cos(angle) * radius).toFixed(0)}px`);
      p.style.setProperty('--ty', `${(Math.sin(angle) * radius).toFixed(0)}px`);
      p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 320)}deg`);
      p.style.setProperty('--sz', `${sz.toFixed(0)}px`);
      p.style.setProperty('--col', col);
      p.style.setProperty('--dur', `${(0.58 + Math.random() * 0.36).toFixed(2)}s`);
      frag.appendChild(p);
    }

    for (let i = 0; i < confettiCount; i++) {
      const c = document.createElement('i');
      c.className = 'gs-confetti-particle';
      const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const radius = 115 + Math.random() * 185;
      c.style.setProperty('--tx', `${(Math.cos(angle) * radius).toFixed(0)}px`);
      c.style.setProperty('--ty', `${(Math.sin(angle) * radius).toFixed(0)}px`);
      c.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 480)}deg`);
      c.style.setProperty('--col', palette.particles[i % palette.particles.length]);
      c.style.setProperty('--dur', `${(0.78 + Math.random() * 0.4).toFixed(2)}s`);
      frag.appendChild(c);
    }

    this.el.particles.innerHTML = '';
    this.el.particles.appendChild(frag);
  }

  _launchSessionRewardPills(sess) {
    const pills = [];
    if (sess.newCount > 0) {
      pills.push({ text: `图鉴 +${sess.newCount}`, target: this.el.codexPill, tone: 'emerald' });
    }
    if (sess.starUpCount > 0) {
      pills.push({ text: `升星 +${sess.starUpCount}★`, target: this.el.codexPill, tone: 'gold' });
    }
    if (sess.legacyCount > 0) {
      pills.push({ text: `传承 +${sess.legacyCount}`, target: this.el.pitySsrChip, tone: 'gold' });
    }
    pills.push({ text: `保底推进 +${sess.results.length}`, target: this.el.pitySrChip, tone: 'gold' });

    const startX = window.innerWidth * 0.5;
    const startY = window.innerHeight * 0.54;

    pills.forEach((p, idx) => {
      setTimeout(() => {
        const rect = p.target?.getBoundingClientRect();
        const tx = rect ? rect.left + rect.width / 2 : startX;
        const ty = rect ? rect.top + rect.height / 2 : 30;

        const node = document.createElement('div');
        node.className = `gs-fly-pill${p.tone === 'emerald' ? ' tone-emerald' : ''}`;
        node.textContent = p.text;
        node.style.left = `${startX + (idx - 1) * 32}px`;
        node.style.top = `${startY}px`;
        node.style.setProperty('--dx', `${(tx - startX).toFixed(0)}px`);
        node.style.setProperty('--dy', `${(ty - startY).toFixed(0)}px`);
        document.body.appendChild(node);

        setTimeout(() => {
          if (p.target) {
            p.target.classList.add('is-pulsing');
            setTimeout(() => p.target.classList.remove('is-pulsing'), 340);
          }
          node.remove();
        }, 880);
      }, idx * 100);
    });
  }

  // ==========================================================================
  // Museum-Grade Editorial Tactile Collector Card Builder (Reveal + Inspector)
  // ==========================================================================

  _buildCollectorCardElement(cardData, opts = {}) {
    const workerId = cardData.workerId || cardData.id;
    const def = cardData.def || WORKER_MAP[workerId];
    if (!def) return document.createElement('div');

    const rarity = def.rarity || 'N';
    const rar = RARITIES[rarity] || RARITIES.N;
    const stationDef = WORK_STATIONS[def.station] || WORK_STATIONS.farm;

    const ownedWorker = (this.engine.state.workers || []).find((w) => w.workerId === workerId);
    const stars = cardData.newStars || ownedWorker?.stars || 1;
    const score = cardData.score || (typeof this.engine.getWorkerScore === 'function'
      ? this.engine.getWorkerScore(def, stars)
      : 100);
    const rankInfo = typeof this.engine.getWorkerArchiveRank === 'function'
      ? this.engine.getWorkerArchiveRank(workerId)
      : { serialText: 'NO. 001', stats: {} };
    const isFav = typeof this.engine.isFavoriteWorker === 'function'
      ? this.engine.isFavoriteWorker(workerId)
      : false;

    const sceneUrl = renderWorkerCardScene(this.atlas, def, 284, 148);
    const portraitUrl = getPortraitUrl(this.atlas, workerId);
    const backUrl = getCardBackUrl(this.atlas);

    // High-contrast gleaming gold stars vs hollow stars
    let starsHtml = '';
    for (let i = 1; i <= 5; i++) {
      if (i <= stars) {
        const isFreshStar = cardData.isStarUp && i === stars;
        starsHtml += `<span class="star-filled ${isFreshStar ? 'star-new' : ''}">★</span>`;
      } else {
        starsHtml += `<span class="star-empty">☆</span>`;
      }
    }

    // Sleek top-right wax-seal ribbon (NEVER covers pixel sprite!)
    let stampHtml = '';
    const hiddenStyle = opts.revealStamps === false ? 'style="visibility:hidden"' : '';
    if (cardData.isNew) {
      stampHtml = `<span class="gc-badge-new" ${hiddenStyle}>NEW 新入伙</span>`;
    } else if (cardData.isStarUp) {
      stampHtml = `<span class="gc-badge-starup" ${hiddenStyle}>★ 升星突破 ${stars}★!</span>`;
    }

    const dupNoteHtml = cardData.isMaxDup
      ? `<div class="gc-dup-note">🌟 满星传承：+${cardData.legacyGain || 1} 传承点 · +${cardData.refundGold || 0}G</div>`
      : '';

    // Centered, larger 5-Axis SVG Radar Chart (stat values + UR/SSR/SR badges right on vertices!)
    const radarSvgHtml = this._buildRadarSvg(def, rankInfo, !!opts.collapseRadar);

    const isDispatched = ownedWorker && ownedWorker.station && ownedWorker.station !== 'idle';
    const currentStation = isDispatched ? WORK_STATIONS[ownedWorker.station] : null;
    const dispatchLabel = !ownedWorker
      ? '尚未拥有'
      : isDispatched
        ? `✓ 已在岗：${currentStation ? currentStation.icon + currentStation.name : ownedWorker.station}`
        : `⚡ 立刻派工至 ${stationDef.icon} ${stationDef.name}`;

    const card = document.createElement('div');
    card.className = `gc-card rarity-${rarity}`;
    card.innerHTML = `
      <i class="gc-edge" style="--z:-1px"></i>
      <i class="gc-edge" style="--z:-2px"></i>

      <div class="gc-card-face gc-card-back">
        <img src="${backUrl}" alt="名士卡背" draggable="false" />
      </div>

      <div class="gc-card-face gc-card-front">
        <div class="gc-holo-glare"></div>

        <div class="gc-scene-box">
          <img class="gc-scene-img" src="${sceneUrl}" alt="${esc(def.name)}场景" draggable="false" />
          <span class="gc-serial">${esc(rankInfo.serialText || 'NO. 001')}</span>
          ${stampHtml}
          <button type="button" class="gc-fav-btn ${isFav ? 'is-fav' : ''}" data-gc-fav="${esc(workerId)}" title="收藏名士">${isFav ? '♥' : '♡'}</button>
          <div class="gc-portrait-medallion">
            ${portraitUrl ? `<img src="${portraitUrl}" alt="${esc(def.name)}" draggable="false" />` : ''}
          </div>
        </div>

        <div class="gc-header">
          <div class="gc-header-left">
            <div class="gc-name-row">
              <span class="gc-rarity-pill">${rarity}·${esc(rar.label)}</span>
              <span class="gc-name">${esc(def.name)}</span>
            </div>
            <div class="gc-stars">${starsHtml}</div>
          </div>
          <div class="gc-score-box">
            <div class="gc-score-num">${score}</div>
            <div class="gc-score-label">综合评定</div>
          </div>
        </div>

        <div class="gc-subtitle">
          <span>${esc(def.title)}</span>
          <span class="gc-station-tag">${stationDef.icon} ${esc(stationDef.name)}</span>
        </div>

        <div class="gc-quote">「${esc(def.quips[0] || '')}」</div>

        <div class="gc-radar-section">
          <div class="gc-radar-wrap">${radarSvgHtml}</div>
        </div>

        <button type="button" class="gc-trait-chip" data-gc-trait="1">
          <div class="gc-trait-name">
            <span>✦ ${esc(def.trait.name)}</span>
            <span style="font-size:9.5px;opacity:0.72;font-weight:700">详情▸</span>
          </div>
          <div class="gc-trait-desc">${esc(def.trait.desc)}</div>
        </button>
        ${dupNoteHtml}

        <div class="gc-footer">
          <button type="button" class="gc-dispatch-btn ${isDispatched ? 'is-dispatched' : ''}" data-gc-dispatch="${esc(workerId)}" ${ownedWorker ? '' : 'disabled'}>
            ${esc(dispatchLabel)}
          </button>
        </div>

        <div class="gc-popover" data-gc-popover="1">
          <div class="gc-popover-title">
            <span data-pop-title></span>
            <button type="button" class="gc-popover-close" data-pop-close>✕</button>
          </div>
          <div class="gc-popover-body" data-pop-body></div>
        </div>
      </div>
    `;

    // Bind silky 60 FPS rAF GPU tilt + sheen
    const glareEl = card.querySelector('.gc-holo-glare');
    this._bindGpuTilt(card, card, glareEl, {
      maxRx: 9,
      maxRy: 11,
      glareMax: rarity === 'UR' ? '0.78' : rarity === 'SSR' ? '0.68' : '0.52',
      glareRest: rarity === 'UR' ? '0.35' : '0.18',
    });

    // Favorite Heart Toggle
    const favBtn = card.querySelector('[data-gc-fav]');
    favBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof this.engine.toggleFavoriteWorker === 'function') {
        const res = this.engine.toggleFavoriteWorker(workerId);
        const nowFav = !!(res && res.favorited);
        favBtn.classList.toggle('is-fav', nowFav);
        favBtn.textContent = nowFav ? '♥' : '♡';
        if (this.activeTab === 'codex') this._renderCodexView();
      }
    });

    // Crisp Parchment Stat / Trait Detail Popover (zero blur!)
    const popover = card.querySelector('[data-gc-popover]');
    const popTitle = card.querySelector('[data-pop-title]');
    const popBody = card.querySelector('[data-pop-body]');

    const openPopover = (title, body) => {
      this.sound?.play('uiClick');
      popTitle.textContent = title;
      popBody.innerHTML = body;
      popover.classList.add('is-open');
    };

    card.querySelector('[data-pop-close]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      popover.classList.remove('is-open');
    });

    card.querySelectorAll('[data-gc-stat]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const statKey = el.dataset.gcStat;
        const meta = STAT_META.find((m) => m.key === statKey);
        if (!meta) return;
        const val = def.stats[statKey] || 0;
        const statRank = typeof this.engine.getWorkerArchiveRank === 'function'
          ? this.engine.getWorkerArchiveRank(workerId, statKey)
          : null;
        const badgeTxt = statRank?.tierBadge ? ` 【${statRank.tierBadge} 级特长】` : '';
        const rankTxt = statRank
          ? `全谷排名：<b>第 ${statRank.rank} / ${statRank.total} 名</b>（前 ${statRank.topPct}%）<br/>`
          : '';
        openPopover(
          `${meta.name}：${val} 分${badgeTxt}`,
          `${rankTxt}${esc(meta.desc)}`
        );
      });
    });

    card.querySelector('[data-gc-trait]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPopover(
        `✦ 专属特性 · ${def.trait.name}`,
        `<b>效果：</b>${esc(def.trait.desc)}<br/><b>最擅长岗位：</b>${stationDef.icon} ${esc(stationDef.name)}`
      );
    });

    // Quick Dispatch
    const dispatchBtn = card.querySelector('[data-gc-dispatch]');
    dispatchBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const worker = (this.engine.state.workers || []).find((w) => w.workerId === workerId);
      if (!worker) return;
      if (worker.station && worker.station !== 'idle') {
        this.sound?.play('uiClick');
        this.callbacks.onToast?.(`${def.name} 已在「${WORK_STATIONS[worker.station]?.name || worker.station}」勤奋劳作中！`, 'info');
        return;
      }
      const res = this.engine.assignWorker(worker.uid, def.station);
      if (res && res.ok) {
        dispatchBtn.classList.add('is-dispatched');
        dispatchBtn.textContent = `✓ 已上岗：${stationDef.icon} ${stationDef.name}`;
        this.callbacks.onStateSync?.();
      }
    });

    return card;
  }

  _buildRadarSvg(def, rankInfo, collapsed = false) {
    // Larger, centered editorial 5-axis radar with inline numeric values + UR/SSR/SR badges on vertices!
    const cx = 124;
    const cy = 66;
    const maxR = 40;
    const axes = STAT_META;
    const n = axes.length;

    const pt = (i, r) => {
      const ang = -Math.PI / 2 + (Math.PI * 2 * i) / n;
      return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    };

    const ringPolys = [0.35, 0.68, 1.0].map((frac) => {
      const pts = axes.map((_, i) => pt(i, maxR * frac).map((v) => v.toFixed(1)).join(',')).join(' ');
      return `<polygon class="gc-radar-grid" points="${pts}" />`;
    }).join('');

    const axisLines = axes.map((_, i) => {
      const [x, y] = pt(i, maxR);
      return `<line class="gc-radar-axis" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />`;
    }).join('');

    const valCoords = axes.map((m, i) => {
      const val = Math.max(12, Math.min(100, def.stats[m.key] || 0));
      return pt(i, (val / 100) * maxR);
    });
    const polyPts = valCoords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

    const dotsHtml = valCoords.map(([x, y], i) => {
      const key = axes[i].key;
      return `<circle class="gc-radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" data-gc-stat="${key}" />`;
    }).join('');

    // Vertex label placement tuned cleanly around pentagon so nothing ever clips or overlaps
    const labelOffsets = [
      { dx: 0,   dy: -10, anchor: 'middle' }, // top (frm)
      { dx: 12,  dy: 2,   anchor: 'start'  }, // top-right (crf)
      { dx: 10,  dy: 10,  anchor: 'start'  }, // bottom-right (fsh)
      { dx: -10, dy: 10,  anchor: 'end'    }, // bottom-left (biz)
      { dx: -12, dy: 2,   anchor: 'end'    }, // top-left (lck)
    ];

    const labelsHtml = axes.map((m, i) => {
      const [vx, vy] = pt(i, maxR);
      const off = labelOffsets[i];
      const lx = vx + off.dx;
      const ly = vy + off.dy;
      const val = def.stats[m.key] || 0;
      const badge = rankInfo?.stats?.[m.key]?.tierBadge || (val >= 95 ? 'UR' : val >= 85 ? 'SSR' : null);
      const badgeSpan = badge
        ? `<tspan class="gc-stat-tag ${badge.toLowerCase()}" dx="3">${badge}</tspan>`
        : '';
      return `
        <text class="gc-radar-label" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${off.anchor}" data-gc-stat="${m.key}">
          ${m.short}<tspan class="gc-radar-val" dx="3">${val}</tspan>${badgeSpan}
        </text>
      `;
    }).join('');

    return `
      <svg class="gc-radar-svg" viewBox="0 0 248 134" aria-label="五维能力雷达图">
        ${ringPolys}
        ${axisLines}
        <polygon class="gc-radar-poly ${collapsed ? 'is-collapsed' : ''}" points="${polyPts}" />
        ${dotsHtml}
        ${labelsHtml}
      </svg>
    `;
  }

  // ==========================================================================
  // Codex Gallery inside Altar & Standalone 3D Card Inspector
  // ==========================================================================

  _renderCodexView() {
    const s = this.engine.state;
    const codex = (s.gacha && s.gacha.codex) || {};
    const favs = new Set((s.gacha && s.gacha.favorites) || []);

    const filters = [
      { id: 'ALL', label: `全部 (${WORKERS.length})` },
      { id: 'OWNED', label: `已收集 (${Object.keys(codex).length})` },
      { id: 'FAV', label: `♥ 收藏 (${favs.size})` },
      { id: 'UR', label: 'UR' },
      { id: 'SSR', label: 'SSR' },
      { id: 'SR', label: 'SR' },
      { id: 'R', label: 'R' },
      { id: 'N', label: 'N' },
    ];

    this.el.filterPills.innerHTML = filters
      .map((f) => `<button type="button" class="gs-filter-pill ${this.codexFilter === f.id ? 'active' : ''}" data-codex-filter="${f.id}">${esc(f.label)}</button>`)
      .join('');

    this.el.filterPills.querySelectorAll('[data-codex-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound?.play('uiClick');
        this.codexFilter = btn.dataset.codexFilter;
        this._renderCodexView();
      });
    });

    const sorted = [...WORKERS].sort((a, b) => {
      const rDiff = RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity);
      if (rDiff !== 0) return rDiff;
      return WORKERS.indexOf(a) - WORKERS.indexOf(b);
    });

    const filtered = sorted.filter((w) => {
      if (this.codexFilter === 'OWNED') return !!codex[w.id];
      if (this.codexFilter === 'FAV') return favs.has(w.id);
      if (RARITY_ORDER.includes(this.codexFilter)) return w.rarity === this.codexFilter;
      return true;
    });

    this.el.codexGrid.innerHTML = filtered.map((w) => {
      const entry = codex[w.id];
      const unlocked = !!entry;
      const isFav = favs.has(w.id);
      const pUrl = getPortraitUrl(this.atlas, w.id);
      const st = WORK_STATIONS[w.station];
      const stars = entry?.maxStars || 1;

      return `
        <div class="gs-codex-item rarity-${w.rarity} ${unlocked ? '' : 'locked'}" data-inspect-worker="${unlocked ? esc(w.id) : ''}">
          ${isFav ? '<span class="gs-codex-fav">♥</span>' : ''}
          <div class="gs-codex-thumb">
            ${pUrl ? `<img src="${pUrl}" alt="${unlocked ? esc(w.name) : '未解锁'}" />` : ''}
          </div>
          <div class="gs-codex-name">${unlocked ? esc(w.name) : '???'}</div>
          <div class="gs-codex-meta">${w.rarity} · ${unlocked ? '★'.repeat(stars) : esc(st?.name || '神秘名士')}</div>
        </div>
      `;
    }).join('');

    this.el.codexGrid.querySelectorAll('[data-inspect-worker]').forEach((card) => {
      const wid = card.dataset.inspectWorker;
      if (!wid) return;
      card.addEventListener('click', () => {
        this.sound?.play('uiClick');
        this.inspectWorker(wid);
      });
    });
  }

  inspectWorker(workerId) {
    const def = WORKER_MAP[workerId];
    if (!def) return;
    this._stopRafLoop();
    this._inspectedWorkerId = workerId;
    this.inspectorOpen = true;

    const owned = (this.engine.state.workers || []).find((w) => w.workerId === workerId);
    const codexEntry = this.engine.state.gacha?.codex?.[workerId];
    const stars = owned?.stars || codexEntry?.maxStars || 1;

    const cardEl = this._buildCollectorCardElement(
      { workerId, def, newStars: stars, isNew: false, isStarUp: false },
      { collapseRadar: false, revealStamps: true }
    );
    this.el.inspectorMount.innerHTML = '';
    this.el.inspectorMount.appendChild(cardEl);
    this.el.inspector.classList.add('open');
  }

  closeInspector() {
    this._stopRafLoop();
    this.inspectorOpen = false;
    this._inspectedWorkerId = null;
    this.el.inspector.classList.remove('open');
    this.el.inspectorMount.innerHTML = '';
    if (this.opened && this.activeTab === 'codex') {
      this._renderCodexView();
    }
  }
}
