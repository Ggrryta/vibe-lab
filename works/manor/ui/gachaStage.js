// ============================================================================
// 星谷庄园物语 — Round 9 FULL 100bcards-Grade Tactile Gacha Altar & 3D Cards
// • Curved SVG quadratic-Bezier flexible foil peel strip + mouth glow
// • Velocity-modulated ASMR foil crinkle, 2-stage packRip, anticipationHum, expPop
// • Continuous pack-drop -> card-rise extraction + Rarity Anticipation Hold
// • Pure linen cardstock 3-ply 3D Collector Cards w/ external floating Heart,
//   external Dispatch CTA, prismatic Foil variant, rolled IV specimen stats,
//   larger 264×150 SVG radar w/ sequential standout vertex badge pop-ins
// • Full Altar Flywheel: Recruit Level 10-seg bar, ×N Free Pack stockpile,
//   3-tile stat strip, 🏆 Trophy Gallery tab & cascading floating EXP capsules!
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
  SR:  { color: '#7a52c7', glow: 'rgba(130, 104, 240, 0.62)', particles: ['#c4a8ff', '#9ec5ff', '#fff3b8'] },
  SSR: { color: '#d4921c', glow: 'rgba(245, 190, 66, 0.76)',  particles: ['#ffe066', '#e09cff', '#ffad5c', '#ffffff'] },
  UR:  { color: '#f5b82e', glow: 'rgba(255, 214, 78, 0.90)',  particles: ['#ffe46b', '#ff85b3', '#78f0d8', '#8cb8ff', '#d99bff', '#ffffff'] },
};

const ANTICIPATION_MS = {
  N: 140,
  R: 150,
  SR: 340,
  SSR: 500,
  UR: 640,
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

function buildSerratedFrontPath(startX, width = 226, height = 32) {
  const sx = Math.max(0, Math.min(width - 2, startX));
  const step = 9;
  let d = `M ${sx.toFixed(1)} ${height} L ${sx.toFixed(1)} 5`;
  let x = Math.ceil(sx / step) * step;
  if (x <= sx + 1) x += step;
  while (x < width) {
    const mid = Math.min(width, x - step * 0.5);
    if (mid > sx + 1) d += ` L ${mid.toFixed(1)} 0`;
    d += ` L ${x.toFixed(1)} 5`;
    x += step;
  }
  d += ` L ${width} 2 L ${width} ${height} Z`;
  return d;
}

export class GachaStage {
  constructor(engine, atlas, sound, callbacks = {}) {
    this.engine = engine;
    this.atlas = atlas;
    this.sound = sound;
    this.callbacks = callbacks;

    this.opened = false;
    this.inspectorOpen = false;
    this.activeTab = 'altar'; // 'altar' | 'codex' | 'trophies'
    this.codexFilter = 'ALL';
    this.selectedPackId = PACKS[0].id;

    // Physical drag-to-tear state (rendered via rAF, velocity-modulated audio)
    this._drag = null;
    this._lastCrinkleTear = 0;

    // Single shared rAF lerp controller for 60 FPS GPU 3D tilt & curved foil peel
    this._rafId = 0;
    this._tiltState = null;

    // Staged reveal session state (with no-spoiler progressive snapshots)
    this._session = null;
    this._timers = [];
    this._inspectedWorkerId = null;

    this._mountDom();
    this._bindEvents();
    this._updatePeelSvg(0);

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
  // Curved Quadratic-Bezier Flexible Foil Peel SVG Updater (called in rAF)
  // ==========================================================================

  _updatePeelSvg(tear) {
    const t = Math.max(0, Math.min(1, tear || 0));
    const W = 226;
    const H = 32;
    const peelX = t * W;

    if (this.el.peelFront) {
      this.el.peelFront.setAttribute('d', t >= 0.99 ? '' : buildSerratedFrontPath(peelX, W, H));
    }
    if (this.el.peelSeam) {
      this.el.peelSeam.setAttribute('x1', peelX.toFixed(1));
      this.el.peelSeam.setAttribute('x2', String(W));
      this.el.peelSeam.style.opacity = t >= 0.98 ? '0' : '1';
    }
    if (this.el.peelBack && this.el.peelEdge) {
      if (t <= 0.012) {
        this.el.peelBack.setAttribute('d', '');
        this.el.peelEdge.setAttribute('d', '');
      } else {
        // Curling peeled foil flap lifting up-and-right with realistic quadratic curve!
        const liftY = -8 - t * 34;
        const curlTipX = Math.min(W + 36, peelX + 18 + t * 44);
        const curlTipY = liftY - 6 - t * 14;
        const ctrlTopX = peelX + (curlTipX - peelX) * 0.42;
        const ctrlTopY = liftY - 8;
        const ctrlBotX = peelX + (curlTipX - peelX) * 0.55;
        const ctrlBotY = H - 6 - t * 14;
        const backBotY = Math.max(-14, curlTipY + 24);

        const backD = [
          `M ${peelX.toFixed(1)} ${H}`,
          `Q ${ctrlBotX.toFixed(1)} ${ctrlBotY.toFixed(1)} ${curlTipX.toFixed(1)} ${backBotY.toFixed(1)}`,
          `L ${(curlTipX - 4).toFixed(1)} ${curlTipY.toFixed(1)}`,
          `Q ${ctrlTopX.toFixed(1)} ${ctrlTopY.toFixed(1)} ${peelX.toFixed(1)} 4`,
          'Z',
        ].join(' ');
        const edgeD = `M ${peelX.toFixed(1)} 4 Q ${ctrlTopX.toFixed(1)} ${ctrlTopY.toFixed(1)} ${(curlTipX - 4).toFixed(1)} ${curlTipY.toFixed(1)}`;
        this.el.peelBack.setAttribute('d', backD);
        this.el.peelEdge.setAttribute('d', edgeD);
      }
    }
  }

  // ==========================================================================
  // Single Shared rAF Lerp Loop (Pure GPU Transform + Opacity + Curved Peel!)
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

      // 2. Smooth drag-to-tear curved SVG foil peel + mouth glow
      const d = this._drag;
      if (d) {
        d.curTear += (d.targetTear - d.curTear) * 0.36;
        this.el.packWrapper.style.setProperty('--tear', d.curTear.toFixed(3));
        this._updatePeelSvg(d.curTear);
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
    const maxRx = opts.maxRx || 10;
    const maxRy = opts.maxRy || 12;
    const glareMax = opts.glareMax || '0.78';
    const glareRest = opts.glareRest || '0.24';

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
      <div class="gs-exp-toast-layer" id="gs-exp-toast-layer"></div>

      <!-- Top Altar Header -->
      <header class="gs-topbar">
        <div class="gs-tabs">
          <button type="button" class="gs-tab active" data-gs-tab="altar">🎴 祭坛抽卡</button>
          <button type="button" class="gs-tab" data-gs-tab="codex">📖 图鉴 <span id="gs-tab-codex-cnt">1/28</span></button>
          <button type="button" class="gs-tab" data-gs-tab="trophies">🏆 奖杯 <span id="gs-tab-trophy-cnt">0/10</span></button>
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
        </div>

        <div class="gs-topbar-right">
          <div class="gs-gold-pill" title="庄园金币">
            <img src="../../assets/manor/v2/ui/icon_gold.png" alt="金币" />
            <span id="gs-gold-val">520</span>G
          </div>
          <button type="button" class="gs-close-btn" id="gs-btn-close">← 返回庄园</button>
        </div>
      </header>

      <!-- Center Stage (Minimalist Altar + Continuous Extraction + Reveal Arena) -->
      <main class="gs-stage" id="gs-stage">
        <div class="gs-fx-layer">
          <div class="gs-god-rays" id="gs-god-rays"></div>
          <div class="gs-shockwave" id="gs-shockwave"></div>
          <div class="gs-particles" id="gs-particles"></div>
        </div>

        <!-- Hero 3D Foil Pack Arena + Progression Flywheel -->
        <section class="gs-pack-arena" id="gs-pack-arena">
          <!-- Recruit Level 10-Segment Bar -->
          <div class="gs-level-strip" id="gs-level-strip" title="每升一级即赠 1 封免费招募函！（每 3 级赠匠师精选，每 5 级赠传说三连）">
            <span class="gs-level-badge" id="gs-level-badge">Lv.1</span>
            <div class="gs-level-segs" id="gs-level-segs"></div>
            <span class="gs-level-exp-txt" id="gs-level-exp-txt">0/10</span>
            <span class="gs-level-gift" id="gs-level-gift">🎁</span>
          </div>

          <div class="gs-pack-hint" id="gs-pack-hint">→ 向右拖动顶部金边撕开，或点击招募包直接启封</div>

          <div class="gs-pack-wrapper" id="gs-pack-wrapper" data-pack="meadow_pack" style="--tear:0">
            <i class="gs-pack-sparkle s1"></i>
            <i class="gs-pack-sparkle s2"></i>
            <i class="gs-pack-sparkle s3"></i>
            <span class="gs-pack-count-badge" id="gs-pack-count-badge">1张</span>
            <span class="gs-pack-stock-pill is-empty" id="gs-pack-stock-pill">×2</span>

            <div class="gs-pack-body" id="gs-pack-body">
              <div class="gs-pack-top-strip has-peel-svg" id="gs-pack-top-strip">
                <svg class="gs-pack-peel-svg" viewBox="0 0 226 32" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="gs-peel-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="var(--pack-accent, #fae084)" />
                      <stop offset="28%" stop-color="var(--pack-crimp-top, #56b06b)" />
                      <stop offset="72%" stop-color="var(--pack-crimp-mid, #2d6e40)" />
                      <stop offset="100%" stop-color="var(--pack-crimp-bot, #1b4728)" />
                    </linearGradient>
                  </defs>
                  <path class="gs-peel-foil-front" id="gs-peel-front" fill="url(#gs-peel-grad)" d="" />
                  <line class="gs-peel-seam-dash" id="gs-peel-seam" x1="0" y1="31" x2="226" y2="31" />
                  <path class="gs-peel-foil-back" id="gs-peel-back" d="" />
                  <path class="gs-peel-curl-edge" id="gs-peel-edge" d="" />
                </svg>
                <span class="gs-pack-handle"><span class="gs-pack-handle-arrow">➜</span> 拖动撕开</span>
                <span class="gs-pack-tear-pct" id="gs-pack-tear-pct"></span>
              </div>
              <div class="gs-pack-mouth-glow" id="gs-pack-mouth-glow" aria-hidden="true"></div>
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

          <!-- Minimalist 3-Tile Stat Strip (等级 / 图鉴 / 背包) -->
          <div class="gs-altar-stats">
            <button type="button" class="gs-altar-stat-tile" id="gs-stat-tile-lv" title="查看招募奖杯与成长奖励">
              <span class="gs-altar-stat-label">招募等级</span>
              <span class="gs-altar-stat-val" id="gs-tile-lv-val">Lv.1</span>
            </button>
            <button type="button" class="gs-altar-stat-tile" id="gs-stat-tile-codex" title="浏览全名士图鉴与闪卡收藏">
              <span class="gs-altar-stat-label">名士图鉴</span>
              <span class="gs-altar-stat-val" id="gs-tile-codex-val">1/28</span>
            </button>
            <button type="button" class="gs-altar-stat-tile" id="gs-stat-tile-bag" title="点击切换至有免费库存的招募包">
              <span class="gs-altar-stat-label">免费背包</span>
              <span class="gs-altar-stat-val" id="gs-tile-bag-val">×2</span>
            </button>
          </div>
        </section>

        <!-- Physical Card Stack & 1-by-1 Dramatic Reveal Arena -->
        <section class="gs-reveal-arena" id="gs-reveal-arena">
          <div class="gs-counter-pill" id="gs-counter-pill">
            <span id="gs-counter-text">1 / 1</span>
            <div class="gs-dots" id="gs-dots"></div>
          </div>
          <div class="gs-card-viewport" id="gs-card-viewport">
            <div class="gs-card-stack" id="cardStack"></div>
            <div class="gc-card-stage-wrap" id="gs-card-stage-wrap">
              <div class="gs-card-flip-wrap is-entering" id="gs-card-flip-wrap"></div>
              <button type="button" class="gc-ext-fav-btn is-hidden" id="gs-ext-fav-btn" title="收藏此名士">♡</button>
            </div>
          </div>
        </section>
      </main>

      <!-- Codex Gallery View inside Altar -->
      <section class="gs-codex-view" id="gs-codex-view">
        <div class="gs-codex-toolbar">
          <div class="gs-filter-pills" id="gs-filter-pills"></div>
          <div style="font-size:12px;font-weight:700;color:var(--gs-sepia-mid)">点击任意已收集名士，3D 检视最佳个体标本与五维雷达！</div>
        </div>
        <div class="gs-codex-grid" id="gs-codex-grid"></div>
      </section>

      <!-- Trophy Gallery View inside Altar -->
      <section class="gs-trophy-view" id="gs-trophy-view">
        <div class="gs-trophy-header">
          <div style="font-size:15px;font-weight:900;color:var(--gs-sepia)">🏆 星谷招募荣誉奖杯</div>
          <div class="gs-trophy-summary" id="gs-trophy-summary">达成奖杯即刻获赠经验与免费招募包！</div>
        </div>
        <div class="gs-trophy-grid" id="gs-trophy-grid"></div>
      </section>

      <!-- Bottom Pack Switcher Tray & Zero-Friction Reveal Action Bar -->
      <footer class="gs-bottom-bar" id="gs-bottom-bar">
        <div class="gs-pack-tray" id="gs-pack-tray"></div>
        <div class="gs-pack-cta-row" id="gs-pack-cta-row">
          <button type="button" class="gs-primary-btn" id="gs-btn-rip-cta">🎁 免费拆开「单抽招募」(余 2 包)</button>
          <button type="button" class="gs-secondary-btn" id="gs-btn-goto-roster">👥 管理派工</button>
        </div>
        <div class="gs-reveal-actions" id="gs-reveal-actions">
          <button type="button" class="gs-secondary-btn" id="gs-btn-return-altar">← 返回祭坛</button>
          <button type="button" class="gs-dispatch-cta" id="gs-btn-dispatch-cta">⚡ 立刻派工</button>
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
      <div class="gc-card-stage-wrap" id="gs-inspector-stage">
        <div id="gs-inspector-mount"></div>
        <button type="button" class="gc-ext-fav-btn" id="gs-insp-fav-btn" title="收藏此名士">♡</button>
      </div>
      <div class="gs-inspector-hint">移动鼠标感受 3D 麻纹卡面与金属折光 · 点击五维雷达顶点或天赋查看详情 · 按 ESC 关闭</div>
      <div class="gs-inspector-actions">
        <button type="button" class="gs-dispatch-cta" id="gs-insp-dispatch-btn">⚡ 立刻派工</button>
        <button type="button" class="gs-secondary-btn" id="gs-inspector-close">✕ 关闭检视</button>
      </div>
    `;

    this.el = {
      overlay,
      expToastLayer: overlay.querySelector('#gs-exp-toast-layer'),
      stage: overlay.querySelector('#gs-stage'),
      godRays: overlay.querySelector('#gs-god-rays'),
      shockwave: overlay.querySelector('#gs-shockwave'),
      particles: overlay.querySelector('#gs-particles'),
      tabCodexCnt: overlay.querySelector('#gs-tab-codex-cnt'),
      tabTrophyCnt: overlay.querySelector('#gs-tab-trophy-cnt'),
      pitySrChip: overlay.querySelector('#gs-pity-sr-chip'),
      pitySrFill: overlay.querySelector('#gs-pity-sr-fill'),
      pitySrTxt: overlay.querySelector('#gs-pity-sr-txt'),
      pitySsrChip: overlay.querySelector('#gs-pity-ssr-chip'),
      pitySsrFill: overlay.querySelector('#gs-pity-ssr-fill'),
      pitySsrTxt: overlay.querySelector('#gs-pity-ssr-txt'),
      goldVal: overlay.querySelector('#gs-gold-val'),
      btnClose: overlay.querySelector('#gs-btn-close'),

      levelStrip: overlay.querySelector('#gs-level-strip'),
      levelBadge: overlay.querySelector('#gs-level-badge'),
      levelSegs: overlay.querySelector('#gs-level-segs'),
      levelExpTxt: overlay.querySelector('#gs-level-exp-txt'),
      levelGift: overlay.querySelector('#gs-level-gift'),

      packArena: overlay.querySelector('#gs-pack-arena'),
      packHint: overlay.querySelector('#gs-pack-hint'),
      packWrapper: overlay.querySelector('#gs-pack-wrapper'),
      packBody: overlay.querySelector('#gs-pack-body'),
      packGlare: overlay.querySelector('#gs-pack-glare'),
      packTopStrip: overlay.querySelector('#gs-pack-top-strip'),
      packTearPct: overlay.querySelector('#gs-pack-tear-pct'),
      packFoil: overlay.querySelector('#gs-pack-foil'),
      packCountBadge: overlay.querySelector('#gs-pack-count-badge'),
      packStockPill: overlay.querySelector('#gs-pack-stock-pill'),
      packNameRibbon: overlay.querySelector('#gs-pack-name-ribbon'),
      peelFront: overlay.querySelector('#gs-peel-front'),
      peelSeam: overlay.querySelector('#gs-peel-seam'),
      peelBack: overlay.querySelector('#gs-peel-back'),
      peelEdge: overlay.querySelector('#gs-peel-edge'),

      statTileLv: overlay.querySelector('#gs-stat-tile-lv'),
      statTileCodex: overlay.querySelector('#gs-stat-tile-codex'),
      statTileBag: overlay.querySelector('#gs-stat-tile-bag'),
      tileLvVal: overlay.querySelector('#gs-tile-lv-val'),
      tileCodexVal: overlay.querySelector('#gs-tile-codex-val'),
      tileBagVal: overlay.querySelector('#gs-tile-bag-val'),

      revealArena: overlay.querySelector('#gs-reveal-arena'),
      counterPill: overlay.querySelector('#gs-counter-pill'),
      counterText: overlay.querySelector('#gs-counter-text'),
      dots: overlay.querySelector('#gs-dots'),
      cardStack: overlay.querySelector('#cardStack'),
      cardFlipWrap: overlay.querySelector('#gs-card-flip-wrap'),
      extFavBtn: overlay.querySelector('#gs-ext-fav-btn'),

      codexView: overlay.querySelector('#gs-codex-view'),
      filterPills: overlay.querySelector('#gs-filter-pills'),
      codexGrid: overlay.querySelector('#gs-codex-grid'),

      trophyView: overlay.querySelector('#gs-trophy-view'),
      trophySummary: overlay.querySelector('#gs-trophy-summary'),
      trophyGrid: overlay.querySelector('#gs-trophy-grid'),

      bottomBar: overlay.querySelector('#gs-bottom-bar'),
      packTray: overlay.querySelector('#gs-pack-tray'),
      packCtaRow: overlay.querySelector('#gs-pack-cta-row'),
      btnRipCta: overlay.querySelector('#gs-btn-rip-cta'),
      btnGotoRoster: overlay.querySelector('#gs-btn-goto-roster'),
      revealActions: overlay.querySelector('#gs-reveal-actions'),
      btnReturnAltar: overlay.querySelector('#gs-btn-return-altar'),
      btnDispatchCta: overlay.querySelector('#gs-btn-dispatch-cta'),
      btnNextOrAgain: overlay.querySelector('#gs-btn-next-or-again'),
      btnSkipRest: overlay.querySelector('#gs-btn-skip-rest'),

      inspector,
      inspectorMount: inspector.querySelector('#gs-inspector-mount'),
      inspFavBtn: inspector.querySelector('#gs-insp-fav-btn'),
      inspDispatchBtn: inspector.querySelector('#gs-insp-dispatch-btn'),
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

    // Altar 3-tile shortcuts
    this.el.statTileLv.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this._switchTab('trophies');
    });
    this.el.statTileCodex.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this._switchTab('codex');
    });
    this.el.statTileBag.addEventListener('click', () => {
      this.sound?.play('uiClick');
      // Switch straight to the first pack that has free stock!
      const stocked = PACKS.find((p) => this._getPackStock(p.id) > 0);
      if (stocked) {
        this.selectedPackId = stocked.id;
        this._renderPackTray();
        this._renderActivePack();
        this.callbacks.onToast?.(`已切换至有免费库存的「${stocked.name}」！`, 'success');
      } else {
        this._switchTab('trophies');
      }
    });

    // External floating Heart & External Dispatch button (Reveal Arena)
    this.el.extFavBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = this._session && this._session.results[this._session.index];
      if (!cur) return;
      this._toggleFavoriteForButton(cur.workerId, this.el.extFavBtn);
    });

    this.el.btnDispatchCta.addEventListener('click', () => {
      const cur = this._session && this._session.results[this._session.index];
      if (!cur) return;
      this._handleDispatchForWorker(cur.workerId, this.el.btnDispatchCta);
    });

    // External floating Heart & Dispatch button (3D Inspector)
    this.el.inspFavBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this._inspectedWorkerId) return;
      this._toggleFavoriteForButton(this._inspectedWorkerId, this.el.inspFavBtn);
    });

    this.el.inspDispatchBtn.addEventListener('click', () => {
      if (!this._inspectedWorkerId) return;
      this._handleDispatchForWorker(this._inspectedWorkerId, this.el.inspDispatchBtn);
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

    // Physical drag-to-tear with velocity-modulated ASMR audio & curved SVG peel
    pw.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this._session) return;
      this.sound?.unlock();
      e.preventDefault();
      pw.setPointerCapture?.(e.pointerId);
      pw.classList.remove('is-snapback');
      pw.classList.add('is-dragging');
      this._lastCrinkleTear = 0;
      const now = performance.now();
      this._drag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastTime: now,
        targetTear: 0,
        curTear: 0,
        moved: false,
      };
      this.sound?.play('foilCrinkle', 0.14);
      this._ensureRafLoop();
    });

    pw.addEventListener('pointermove', (e) => {
      const d = this._drag;
      if (!d || d.pointerId !== e.pointerId || this._session) return;
      const dx = Math.max(0, e.clientX - d.startX);
      const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (dist > 6) d.moved = true;

      const now = performance.now();
      const dtMs = Math.max(8, now - d.lastTime);
      const stepDx = Math.abs(e.clientX - d.lastX);
      const velocity = Math.max(0.1, Math.min(1, (stepDx / dtMs) * 0.9));
      d.lastX = e.clientX;
      d.lastTime = now;

      const tear = Math.max(0, Math.min(1, dx / 155));
      d.targetTear = tear;

      if (Math.abs(tear - this._lastCrinkleTear) >= 0.095) {
        this._lastCrinkleTear = tear;
        this.sound?.play('foilCrinkle', velocity);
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
    this._updatePeelSvg(0);
    this.el.packTearPct.textContent = '';
    this.el.packHint.classList.remove('is-faded');
    this.el.godRays.classList.remove('is-active');
    this.sound?.play('uiClick');
  }

  _getPackStock(packId) {
    if (typeof this.engine.getPackStock === 'function') {
      return this.engine.getPackStock(packId);
    }
    return (this.engine.state.gacha?.packsInventory?.[packId]) || 0;
  }

  _getGachaMeta() {
    if (typeof this.engine.getGachaMeta === 'function') {
      return this.engine.getGachaMeta();
    }
    const g = this.engine.state.gacha || {};
    return {
      level: g.level || 1,
      exp: g.exp || 0,
      expToNext: 10 + ((g.level || 1) - 1) * 6,
      totalOpened: g.totalOpened || g.totalPulls || 0,
      codexCount: Object.keys(g.codex || {}).length,
      codexTotal: WORKERS.length,
      trophiesUnlocked: Object.keys(g.trophies || {}).length,
      trophiesTotal: 10,
      totalStock: 0,
      pitySR: g.pitySR || 0,
      pitySSR: g.pitySSR || 0,
    };
  }

  _canOpenPack(pack) {
    return this._getPackStock(pack.id) > 0 || this.engine.state.gold >= pack.cost;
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

    // Auto-select a stocked pack on open if current pack has 0 stock and another has free stock
    if (this._getPackStock(this.selectedPackId) <= 0) {
      const stocked = PACKS.find((p) => this._getPackStock(p.id) > 0);
      if (stocked) this.selectedPackId = stocked.id;
    }

    this.el.overlay.classList.add('open');
    this._clearSpotlight();
    this._syncTopbar();
    this._syncAltarFlywheel();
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
          img.src = renderWorkerCardScene(this.atlas, WORKER_MAP[cur.workerId], 284, 152, { isFoil: !!cur.isFoil });
        }
      }
    }
    if (this.inspectorOpen && this._inspectedWorkerId) {
      const spec = typeof this.engine.getWorkerSpecimen === 'function'
        ? this.engine.getWorkerSpecimen(this._inspectedWorkerId)
        : null;
      const img = this.el.inspectorMount.querySelector('.gc-scene-img');
      if (img && WORKER_MAP[this._inspectedWorkerId]) {
        img.src = renderWorkerCardScene(this.atlas, WORKER_MAP[this._inspectedWorkerId], 284, 152, { isFoil: !!spec?.isFoil });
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
  // Header, Altar Flywheel, Tabs & Pack Selection
  // ==========================================================================

  _switchTab(tab) {
    this.activeTab = tab === 'codex' || tab === 'trophies' ? tab : 'altar';
    this.el.overlay.querySelectorAll('[data-gs-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.gsTab === this.activeTab);
    });

    this.el.codexView.classList.toggle('is-active', this.activeTab === 'codex');
    this.el.trophyView.classList.toggle('is-active', this.activeTab === 'trophies');

    if (this.activeTab === 'altar') {
      this.el.stage.style.display = '';
      this.el.bottomBar.style.display = '';
      if (!this._session) {
        this._showPackArenaState();
      }
    } else {
      this._clearSpotlight();
      this._stopRafLoop();
      this.el.stage.style.display = 'none';
      this.el.bottomBar.style.display = 'none';
      if (this.activeTab === 'codex') this._renderCodexView();
      else this._renderTrophyView();
    }
  }

  _syncTopbar(override = null) {
    const s = this.engine.state;
    const meta = this._getGachaMeta();
    const pitySR = override ? override.pitySR : meta.pitySR;
    const pitySSR = override ? override.pitySSR : meta.pitySSR;
    const codexCount = override ? override.codexCount : meta.codexCount;

    this.el.goldVal.textContent = Math.floor(s.gold).toLocaleString();
    this.el.tabCodexCnt.textContent = `${codexCount}/${meta.codexTotal}`;
    this.el.tabTrophyCnt.textContent = `${meta.trophiesUnlocked}/${meta.trophiesTotal}`;

    this.el.pitySrFill.style.width = `${Math.min(100, (pitySR / GACHA_PITY.SR_THRESHOLD) * 100)}%`;
    this.el.pitySrTxt.textContent = `${pitySR}/${GACHA_PITY.SR_THRESHOLD}`;
    this.el.pitySsrFill.style.width = `${Math.min(100, (pitySSR / GACHA_PITY.SSR_THRESHOLD) * 100)}%`;
    this.el.pitySsrTxt.textContent = `${pitySSR}/${GACHA_PITY.SSR_THRESHOLD}`;
  }

  _syncAltarFlywheel(animateJustFilled = false) {
    const meta = this._getGachaMeta();
    this.el.levelBadge.textContent = `Lv.${meta.level}`;
    this.el.levelExpTxt.textContent = `${meta.exp}/${meta.expToNext}`;

    const ratio = meta.exp / Math.max(1, meta.expToNext);
    const filledSegs = Math.min(10, Math.floor(ratio * 10 + 0.0001));
    let segHtml = '';
    for (let i = 0; i < 10; i++) {
      const filled = i < filledSegs;
      const just = animateJustFilled && i === filledSegs - 1;
      segHtml += `<span class="gs-level-seg ${filled ? 'is-filled' : ''} ${just ? 'is-just-filled' : ''}"></span>`;
    }
    this.el.levelSegs.innerHTML = segHtml;
    this.el.levelGift.classList.toggle('is-ready', ratio >= 0.8);

    // 3-tile minimalist altar stat strip
    this.el.tileLvVal.textContent = `Lv.${meta.level}`;
    this.el.tileCodexVal.textContent = `${meta.codexCount}/${meta.codexTotal}`;
    this.el.tileBagVal.textContent = `×${meta.totalStock}`;
    this.el.statTileBag.classList.toggle('has-stock', meta.totalStock > 0);
  }

  _renderPackTray() {
    const gold = this.engine.state.gold;
    this.el.packTray.innerHTML = PACKS.map((p) => {
      const active = p.id === this.selectedPackId;
      const art = getPackArtFallback(this.atlas, p.id);
      const stock = this._getPackStock(p.id);
      const affordable = stock > 0 || gold >= p.cost;
      const sub = stock > 0
        ? `免费 ×${stock} · ${p.count}连`
        : `${p.cost}G · ${p.count}连${p.guaranteeMinRarity ? `必${p.guaranteeMinRarity}+` : ''}`;
      return `
        <button type="button" class="gs-pack-option ${active ? 'active' : ''}" data-select-pack="${p.id}" data-pack="${p.id}" style="${affordable ? '' : 'opacity:0.70'}">
          ${stock > 0 ? `<span class="gs-pack-opt-stock">×${stock}</span>` : ''}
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
    const stock = this._getPackStock(pack.id);
    const canOpen = this._canOpenPack(pack);

    const pw = this.el.packWrapper;
    pw.dataset.pack = pack.id;
    pw.classList.remove('is-tearing', 'is-dropping', 'is-dragging', 'is-snapback');
    pw.style.setProperty('--tear', '0');
    this._updatePeelSvg(0);
    this.el.packBody.style.transform = '';
    this.el.packTearPct.textContent = '';
    this.el.packHint.classList.remove('is-faded');

    this.el.packFoil.src = getPackArtFallback(this.atlas, pack.id);
    this.el.packCountBadge.textContent = `${pack.count}张`;
    this.el.packNameRibbon.textContent = pack.name;

    // Floating ×N free pack stockpile badge perched to right of hero pack!
    if (stock > 0) {
      this.el.packStockPill.textContent = `×${stock}`;
      this.el.packStockPill.classList.remove('is-empty');
    } else {
      this.el.packStockPill.classList.add('is-empty');
    }

    this.el.btnRipCta.disabled = !canOpen;
    this.el.btnRipCta.classList.toggle('is-free-pack', stock > 0);
    if (stock > 0) {
      this.el.btnRipCta.textContent = `🎁 免费拆开「${pack.shortName}」(余 ${stock} 包)`;
    } else if (canOpen) {
      this.el.btnRipCta.textContent = `🎴 拆开「${pack.shortName}」(${pack.cost}G)`;
    } else {
      this.el.btnRipCta.textContent = `金币不足 (需 ${pack.cost}G)`;
    }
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
    this._syncAltarFlywheel(false);
  }

  // ==========================================================================
  // Curved Foil Tear -> Continuous Pack-Drop & Card-Rise Extraction -> Reveal
  // ==========================================================================

  _commitTearPack() {
    if (this._session) return;
    const pack = PACK_MAP[this.selectedPackId] || PACKS[0];
    if (!this._canOpenPack(pack)) {
      this.sound?.play('error');
      this.callbacks.onToast?.(`金币不足！拆开「${pack.name}」需要 ${pack.cost}G`, 'warn');
      this.el.packWrapper.classList.add('is-snapback');
      this.el.packWrapper.style.setProperty('--tear', '0');
      this._updatePeelSvg(0);
      this.el.packTearPct.textContent = '';
      this.el.packHint.classList.remove('is-faded');
      this.el.godRays.classList.remove('is-active');
      return;
    }

    // Snapshot pre-pull counters for No-Spoiler multi-pack reveal!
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
    for (const r of results) {
      const idx = RARITY_ORDER.indexOf(r.rarity);
      if (idx > bestRank) bestRank = idx;
    }
    const bestRarity = RARITY_ORDER[bestRank] || 'N';

    this._stopRafLoop();
    this._session = {
      packId: pack.id,
      results,
      index: 0,
      busy: true,
      leveledUpCount: res.leveledUpCount || 0,
      newlyUnlockedTrophies: res.newlyUnlockedTrophies || [],
      rewardedPacks: res.rewardedPacks || [],
      progCodex: preSnapshot.codexCount,
      progPitySR: preSnapshot.pitySR,
      progPitySSR: preSnapshot.pitySSR,
      revealedUpTo: -1,
    };

    this.el.packTray.classList.add('is-hidden');
    this.el.packCtaRow.style.display = 'none';
    this.el.packHint.classList.add('is-faded');
    this.el.packWrapper.style.setProperty('--tear', '1');
    this._updatePeelSvg(1);
    this.el.packTearPct.textContent = '100%';
    this.el.packWrapper.classList.add('is-tearing');

    this._syncTopbar({
      codexCount: preSnapshot.codexCount,
      pitySR: preSnapshot.pitySR,
      pitySSR: preSnapshot.pitySSR,
    });

    this.sound?.play('packRip');
    this._fireBurstFx(bestRarity, true);
    this.callbacks.onStateSync?.();

    // Stage 1 (170ms): Opened foil pouch begins dropping downward (is-dropping)
    // while card rises continuously out of the pouch mouth!
    this._setTimer(() => {
      if (!this._session) return;
      this.el.packWrapper.classList.add('is-dropping');
    }, 170);

    // Stage 2 (310ms): Swap seamlessly to Reveal Arena with card rising face-down!
    this._setTimer(() => {
      if (!this._session) return;
      this.el.packArena.classList.add('is-hidden');
      this.el.packWrapper.classList.remove('is-tearing', 'is-dropping');
      this.el.revealArena.classList.add('is-active');
      this._showRevealCard(0, true);
    }, 310);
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
      this._syncTopbar();
    } else {
      this._syncTopbar({
        codexCount: sess.progCodex,
        pitySR: sess.progPitySR,
        pitySSR: sess.progPitySSR,
      });
    }
  }

  _showRevealCard(index, risingFromPouch = false) {
    const sess = this._session;
    if (!sess || index >= sess.results.length) return;
    this._stopRafLoop();
    sess.index = index;
    sess.busy = true;

    const item = sess.results[index];
    const total = sess.results.length;
    const rarity = item.rarity || 'N';
    const holdMs = ANTICIPATION_MS[rarity] || 150;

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

    // Hide external heart & bottom actions during extraction + anticipation
    this.el.extFavBtn.classList.add('is-hidden');
    this._syncFavButtonVisual(item.workerId, this.el.extFavBtn);
    this._syncDispatchButtonVisual(item.workerId, this.el.btnDispatchCta);
    this.el.revealActions.classList.add('is-active');
    this.el.revealActions.classList.remove('is-visible');

    const cardEl = this._buildCollectorCardElement(item, { collapseRadar: true, revealStamps: false, popBadgesLater: true });
    const wrap = this.el.cardFlipWrap;
    wrap.className = `gs-card-flip-wrap ${risingFromPouch ? 'is-rising' : 'is-entering'}`;
    wrap.innerHTML = '';
    wrap.appendChild(cardEl);

    this.sound?.play('cardSlide');

    // Step 1: Settle face-down & trigger Rarity Anticipation Hold (glowing card-back aura + anticipationHum!)
    const settleDelay = risingFromPouch ? 60 : 40;
    this._setTimer(() => {
      if (!this._session || this._session.index !== index) return;
      wrap.classList.remove('is-entering', 'is-rising');
      wrap.classList.add('is-back');
      if (rarity === 'SR' || rarity === 'SSR' || rarity === 'UR') {
        wrap.classList.add('is-anticipating', `rarity-${rarity}`);
        this.sound?.play('anticipationHum', rarity);
      }
    }, settleDelay);

    // Step 2: 3D Y-Flip reveal after Rarity Anticipation Hold!
    const flipAt = settleDelay + holdMs;
    this._setTimer(() => {
      if (!this._session || this._session.index !== index) return;
      wrap.classList.remove('is-back', 'is-anticipating', 'rarity-SR', 'rarity-SSR', 'rarity-UR');
      wrap.classList.add('is-revealed');

      this._advanceNoSpoilerCountersUpTo(index);
      this._applySpotlight(rarity);
      this.sound?.play('cardFlip');
      this.sound?.play('rarity', { rarity });

      if (rarity === 'SR' || rarity === 'SSR' || rarity === 'UR' || item.isFoil) {
        this._fireBurstFx(rarity, false);
      }
      if (rarity === 'SSR' || rarity === 'UR') {
        this.el.stage.classList.remove('is-shaking');
        void this.el.stage.offsetWidth;
        this.el.stage.classList.add('is-shaking');
      }
    }, flipAt);

    // Step 3: Elastic Radar Expansion + Sequential Standout Vertex Pop-Ins + Stamps + External Controls!
    const radarAt = flipAt + 270;
    this._setTimer(() => {
      if (!this._session || this._session.index !== index) return;
      const poly = cardEl.querySelector('.gc-radar-poly');
      if (poly) {
        poly.classList.remove('is-collapsed');
        this.sound?.play('radarFill');
      }

      // Sequential standout vertex badge pops (80ms stagger!)
      const popBadges = cardEl.querySelectorAll('.gc-stat-badge-pop');
      popBadges.forEach((b, bi) => {
        this._setTimer(() => {
          b.classList.add('is-popped');
        }, 90 + bi * 80);
      });

      const stamps = cardEl.querySelectorAll('.gc-badge-starup, .gc-badge-new, .gc-foil-badge');
      stamps.forEach((st) => {
        st.style.visibility = 'visible';
        st.classList.add('gc-stamp-bounce');
      });
      if (item.isStarUp) {
        this.sound?.play('starUp');
      }

      this.el.extFavBtn.classList.remove('is-hidden');
      this._updateRevealButtons();
      this.el.revealActions.classList.add('is-visible');
      sess.busy = false;
    }, radarAt);
  }

  _updateRevealButtons() {
    const sess = this._session;
    if (!sess) return;
    const remaining = sess.results.length - sess.index - 1;
    const pack = PACK_MAP[sess.packId] || PACKS[0];
    const stock = this._getPackStock(pack.id);

    if (remaining > 0) {
      this.el.btnNextOrAgain.disabled = false;
      this.el.btnNextOrAgain.classList.remove('is-free-pack');
      this.el.btnNextOrAgain.textContent = `下一张 → (余 ${remaining} 张)`;
      this.el.btnSkipRest.style.display = remaining > 1 ? 'inline-flex' : 'none';
    } else {
      const canAgain = this._canOpenPack(pack);
      this.el.btnNextOrAgain.disabled = !canAgain;
      this.el.btnNextOrAgain.classList.toggle('is-free-pack', stock > 0);
      if (stock > 0) {
        this.el.btnNextOrAgain.textContent = `🎁 免费再抽 (余 ${stock} 包) →`;
      } else if (canAgain) {
        this.el.btnNextOrAgain.textContent = `🎴 再抽一包 (${pack.cost}G) →`;
      } else {
        this.el.btnNextOrAgain.textContent = `金币不足 (${pack.cost}G)`;
      }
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
      this.el.extFavBtn.classList.add('is-hidden');
      this.el.cardFlipWrap.classList.add('is-exiting');
      this._setTimer(() => {
        if (!this._session) return;
        this._showRevealCard(nextIdx, false);
      }, 200);
    } else {
      const pack = PACK_MAP[sess.packId] || PACKS[0];
      if (!this._canOpenPack(pack)) {
        this.sound?.play('error');
        this.callbacks.onToast?.(`金币不足！需要 ${pack.cost}G`, 'warn');
        return;
      }
      this._flushPendingExpCapsules(sess);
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
    this._showRevealCard(sess.results.length - 1, false);
  }

  _returnToAltar(triggerExpCascade = true) {
    const prevSess = this._session;
    this._clearTimers();
    this._stopRafLoop();
    this._session = null;
    this._showPackArenaState();
    if (triggerExpCascade) {
      this._flushPendingExpCapsules(prevSess);
    }
  }

  // ==========================================================================
  // Cascading Floating EXP Capsules & Level-Up Celebration Flywheel
  // ==========================================================================

  _flushPendingExpCapsules(sess = null) {
    const toasts = typeof this.engine.consumePendingExpToasts === 'function'
      ? this.engine.consumePendingExpToasts()
      : [];
    if (!toasts || toasts.length === 0) return;

    const stripRect = this.el.levelStrip?.getBoundingClientRect();
    const targetX = stripRect ? stripRect.left + stripRect.width * 0.5 : window.innerWidth * 0.5;
    const targetY = stripRect ? stripRect.top + stripRect.height * 0.5 : 88;
    const originX = window.innerWidth * 0.5;
    const originY = window.innerHeight * 0.54;

    const visible = toasts.slice(0, 8);
    visible.forEach((t, i) => {
      const delayMs = i * 115;
      const sx = ((i % 3) - 1) * 44;
      const dx = targetX - originX;
      const dy = targetY - originY;

      const pill = document.createElement('div');
      pill.className = `gs-exp-pill tone-${t.tone || 'N'}`;
      pill.innerHTML = `<span>${esc(t.label)}</span><span class="gs-exp-pill-val">exp+${t.exp}</span>`;
      pill.style.setProperty('--delay', `${delayMs}ms`);
      pill.style.setProperty('--sx', `${sx}px`);
      pill.style.setProperty('--dx', `${dx.toFixed(0)}px`);
      pill.style.setProperty('--dy', `${dy.toFixed(0)}px`);
      this.el.expToastLayer.appendChild(pill);

      setTimeout(() => {
        this.sound?.play('expPop', i);
        this.el.levelStrip?.classList.add('is-pulsing');
        setTimeout(() => this.el.levelStrip?.classList.remove('is-pulsing'), 220);
      }, delayMs + 220);

      setTimeout(() => {
        pill.remove();
      }, delayMs + 1220);
    });

    // Update level bar segments & celebrate level-ups / newly unlocked trophies!
    this._syncAltarFlywheel(true);
    this._syncTopbar();
    this._renderPackTray();
    this._renderActivePack();
    this.callbacks.onStateSync?.();

    if (sess && sess.leveledUpCount > 0) {
      setTimeout(() => {
        this.sound?.play('levelUp');
        this.el.levelStrip?.classList.add('is-levelup');
        setTimeout(() => this.el.levelStrip?.classList.remove('is-levelup'), 900);
        this.callbacks.onToast?.(
          `🎉 招募等级提升至 Lv.${this._getGachaMeta().level}！已获赠免费招募包存入背包！`,
          'gold'
        );
      }, Math.min(700, visible.length * 100 + 180));
    }

    if (sess && sess.newlyUnlockedTrophies && sess.newlyUnlockedTrophies.length > 0) {
      const names = sess.newlyUnlockedTrophies.map((tr) => `${tr.icon}${tr.name}`).join('、');
      setTimeout(() => {
        this.callbacks.onToast?.(`🏆 解锁招募奖杯：${names}（奖励卡包已入背包）！`, 'rare');
      }, 360);
    }
  }

  // ==========================================================================
  // Rarity Spotlight, God Rays, Shockwave & Particles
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

  // ==========================================================================
  // External Favorite & Dispatch Controls (Kept Cleanly Outside Cardstock!)
  // ==========================================================================

  _syncFavButtonVisual(workerId, btn) {
    if (!btn) return;
    const isFav = typeof this.engine.isFavoriteWorker === 'function'
      ? this.engine.isFavoriteWorker(workerId)
      : false;
    btn.classList.toggle('is-fav', isFav);
    btn.textContent = isFav ? '♥' : '♡';
  }

  _toggleFavoriteForButton(workerId, btn) {
    if (typeof this.engine.toggleFavoriteWorker !== 'function') return;
    const res = this.engine.toggleFavoriteWorker(workerId);
    const nowFav = !!(res && res.favorited);
    btn.classList.toggle('is-fav', nowFav);
    btn.textContent = nowFav ? '♥' : '♡';
    if (this.activeTab === 'codex') this._renderCodexView();
  }

  _syncDispatchButtonVisual(workerId, btn) {
    if (!btn) return;
    const def = WORKER_MAP[workerId];
    const stationDef = WORK_STATIONS[def?.station] || WORK_STATIONS.farm;
    const ownedWorker = (this.engine.state.workers || []).find((w) => w.workerId === workerId);
    if (!ownedWorker) {
      btn.disabled = true;
      btn.classList.remove('is-dispatched');
      btn.textContent = '尚未拥有';
      return;
    }
    btn.disabled = false;
    const isDispatched = ownedWorker.station && ownedWorker.station !== 'idle';
    const curSt = isDispatched ? WORK_STATIONS[ownedWorker.station] : null;
    btn.classList.toggle('is-dispatched', !!isDispatched);
    btn.textContent = isDispatched
      ? `✓ 在岗：${curSt ? curSt.icon + curSt.name.slice(0, 4) : ownedWorker.station}`
      : `⚡ 派工·${stationDef.icon}${stationDef.name.slice(0, 4)}`;
  }

  _handleDispatchForWorker(workerId, btn) {
    const def = WORKER_MAP[workerId];
    const worker = (this.engine.state.workers || []).find((w) => w.workerId === workerId);
    if (!def || !worker) return;
    if (worker.station && worker.station !== 'idle') {
      this.sound?.play('uiClick');
      this.callbacks.onToast?.(`${def.name} 已在「${WORK_STATIONS[worker.station]?.name || worker.station}」勤奋劳作中！`, 'info');
      return;
    }
    const res = this.engine.assignWorker(worker.uid, def.station);
    if (res && res.ok) {
      this._syncDispatchButtonVisual(workerId, btn);
      this.callbacks.onStateSync?.();
    }
  }

  // ==========================================================================
  // Pure Tactile Linen 3-Ply Collector Card Builder (Zero In-Card UI Clutter!)
  // ==========================================================================

  _buildCollectorCardElement(cardData, opts = {}) {
    const workerId = cardData.workerId || cardData.id;
    const def = cardData.def || WORKER_MAP[workerId];
    if (!def) return document.createElement('div');

    const rarity = def.rarity || 'N';
    const rar = RARITIES[rarity] || RARITIES.N;
    const stationDef = WORK_STATIONS[def.station] || WORK_STATIONS.farm;
    const ownedWorker = (this.engine.state.workers || []).find((w) => w.workerId === workerId);
    const specimen = typeof this.engine.getWorkerSpecimen === 'function'
      ? this.engine.getWorkerSpecimen(workerId)
      : null;

    const stars = cardData.newStars || ownedWorker?.stars || 1;
    const isFoil = !!(cardData.isFoil ?? specimen?.isFoil);
    const rolledStats = cardData.rolledStats || specimen?.stats || def.stats;
    const score = cardData.score || specimen?.score || (typeof this.engine.getWorkerScore === 'function'
      ? this.engine.getWorkerScore(def, stars)
      : 100);
    const serialNo = cardData.serialNo || specimen?.serialNo || cardData.serialText || 'NO. 001-0001';
    const wishText = cardData.wish || specimen?.wish || (def.quips && def.quips[0]) || '在星谷安居乐业，岁岁丰收。';
    const caughtLabel = cardData.caughtLabel || specimen?.caughtLabel || `第${this.engine.state.year || 1}年入谷`;

    const sceneUrl = renderWorkerCardScene(this.atlas, def, 284, 152, { isFoil });
    const portraitUrl = getPortraitUrl(this.atlas, workerId);
    const backUrl = getCardBackUrl(this.atlas);

    // High-contrast gleaming gold stars
    let starsHtml = '';
    for (let i = 1; i <= 5; i++) {
      if (i <= stars) {
        const isFresh = cardData.isStarUp && i === stars;
        starsHtml += `<span class="${isFresh ? 'star-new' : ''}">★</span>`;
      } else {
        starsHtml += `<span class="star-empty">☆</span>`;
      }
    }

    // Top-right clean badge stack (NEW / ★升星 / ✦ 闪卡)
    const hiddenStyle = opts.revealStamps === false ? 'style="visibility:hidden"' : '';
    const badges = [];
    if (cardData.isNew) badges.push(`<span class="gc-badge-new" ${hiddenStyle}>NEW 新入伙</span>`);
    if (cardData.isStarUp) badges.push(`<span class="gc-badge-starup" ${hiddenStyle}>★ 升至 ${stars}★!</span>`);
    if (isFoil) badges.push(`<span class="gc-foil-badge" ${hiddenStyle}>✦ 鎏金闪卡</span>`);
    const badgesHtml = badges.length ? `<div class="gc-scene-badges">${badges.join('')}</div>` : '';

    const bestRollHtml = cardData.isBestRoll
      ? `<span class="gc-best-roll-badge">新高</span>`
      : '';

    const dupNoteHtml = cardData.isMaxDup
      ? `<div class="gc-dup-note">🌟 满星传承：+${cardData.legacyGain || 1} 传承点 · +${cardData.refundGold || 0}G</div>`
      : '';

    // Larger centered 264×150 5-Axis SVG Radar Chart using unique rolled IV stats!
    const radarSvgHtml = this._buildRadarSvg(def, rolledStats, !!opts.collapseRadar, !!opts.popBadgesLater);

    const card = document.createElement('div');
    card.className = `gc-card rarity-${rarity}${isFoil ? ' is-foil' : ''}`;
    card.innerHTML = `
      <i class="gc-edge-1"></i>
      <i class="gc-edge-2"></i>
      <i class="gc-edge-3"></i>

      <div class="gc-card-face gc-card-back">
        <img src="${backUrl}" alt="名士卡背" draggable="false" />
      </div>

      <div class="gc-card-face gc-card-front">
        ${isFoil ? '<div class="gc-foil-layer"></div>' : ''}
        <div class="gc-holo-glare"></div>

        <!-- Tier 0: Pure Full-Bleed Postcard -->
        <div class="gc-scene-box">
          <img class="gc-scene-img" src="${sceneUrl}" alt="${esc(def.name)}场景" draggable="false" />
          <span class="gc-serial">${esc(serialNo)}</span>
          ${badgesHtml}
          <div class="gc-portrait-medallion">
            ${portraitUrl ? `<img src="${portraitUrl}" alt="${esc(def.name)}" draggable="false" />` : ''}
          </div>
        </div>

        <!-- Tier 1: Editorial Header Row + Dotted-Underline Big Score -->
        <div class="gc-header">
          <div class="gc-header-left">
            <div class="gc-name-row">
              <span class="gc-rarity-pill">${rarity}</span>
              <span class="gc-name">${esc(def.name)}</span>
            </div>
          </div>
          <div class="gc-score-inline">
            <span class="gc-score-num">${score}</span>
            <span class="gc-score-unit">分</span>
            ${bestRollHtml}
          </div>
        </div>

        <div class="gc-subtitle">
          <span>${esc(def.title)}</span>
          <span class="gc-subtitle-dot">·</span>
          <span class="gc-caught-date">${esc(caughtLabel)}</span>
          <span class="gc-subtitle-dot">·</span>
          <span class="gc-stars">${starsHtml}</span>
        </div>

        <!-- Tier 2: Airy Personal Wish Quote Block -->
        <div class="gc-wish-box">
          <span class="gc-wish-label">此时的心愿 · ${stationDef.icon} ${esc(stationDef.name)}</span>
          <span class="gc-wish-text">「${esc(wishText)}」</span>
        </div>

        <!-- Tier 3: Larger Centered 264×150 5-Axis SVG Radar Chart -->
        <div class="gc-radar-section">
          <div class="gc-radar-wrap">${radarSvgHtml}</div>
        </div>

        <!-- Tier 4: Flat Archival Trait Plaque -->
        <button type="button" class="gc-trait-plaque" data-gc-trait="1">
          <div class="gc-trait-name">
            <span><span class="gc-trait-kicker">天赋</span>${esc(def.trait.name)}</span>
            <span style="font-size:9.5px;opacity:0.7;font-weight:700">详情▸</span>
          </div>
          <div class="gc-trait-desc">${esc(def.trait.desc)}</div>
        </button>
        ${dupNoteHtml}

        <!-- Crisp Opaque Parchment Detail Popover (zero blur!) -->
        <div class="gc-popover" data-gc-popover="1">
          <div class="gc-popover-title">
            <span data-pop-title></span>
            <button type="button" class="gc-popover-close" data-pop-close>✕</button>
          </div>
          <div class="gc-popover-body" data-pop-body></div>
        </div>
      </div>
    `;

    // Bind silky 60 FPS rAF GPU 3D tilt + sheen
    const glareEl = card.querySelector('.gc-holo-glare');
    this._bindGpuTilt(card, card, glareEl, {
      maxRx: 9,
      maxRy: 11,
      glareMax: isFoil || rarity === 'UR' ? '0.80' : rarity === 'SSR' ? '0.68' : '0.52',
      glareRest: isFoil || rarity === 'UR' ? '0.36' : '0.18',
    });

    // Bind Parchment Stat / Trait Popover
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
        const val = rolledStats[statKey] ?? def.stats[statKey] ?? 0;
        const baseVal = def.stats[statKey] || 0;
        const diff = val - baseVal;
        const diffStr = diff > 0 ? `（基础 ${baseVal} <b style="color:#2d7a42">+${diff} 个体突破!</b>）` : diff < 0 ? `（基础 ${baseVal} ${diff}）` : '';
        const statRank = typeof this.engine.getWorkerArchiveRank === 'function'
          ? this.engine.getWorkerArchiveRank(workerId, statKey, val)
          : null;
        const tierTxt = val >= 112 ? ' 【UR 传说神卷!】' : val >= 96 ? ' 【SSR 超凡特长!】' : val >= 84 ? ' 【SR 优异】' : '';
        const rankTxt = statRank
          ? `全谷档案参考：<b>第 ${statRank.rank} / ${statRank.total} 名</b>（前 ${statRank.topPct}%）<br/>`
          : '';
        openPopover(
          `${meta.name}：${val} 分${tierTxt}`,
          `${diffStr ? diffStr + '<br/>' : ''}${rankTxt}${esc(meta.desc)}`
        );
      });
    });

    card.querySelector('[data-gc-trait]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const foilPerk = isFoil ? '<br/><b style="color:#b86f12">✦ 鎏金闪卡额外加成：工作效率 +10%！</b>' : '';
      openPopover(
        `✦ 天赋特性 · ${def.trait.name}`,
        `<b>效果：</b>${esc(def.trait.desc)}<br/><b>最擅长岗位：</b>${stationDef.icon} ${esc(stationDef.name)}${foilPerk}`
      );
    });

    return card;
  }

  _buildRadarSvg(def, rolledStats, collapsed = false, popBadgesLater = false) {
    const cx = 132;
    const cy = 76;
    const maxR = 45;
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
      const raw = rolledStats[m.key] ?? def.stats[m.key] ?? 0;
      // Scale cleanly up to 120 so God-Roll breakout stats (100..128) visibly poke slightly past outer ring!
      const clampedR = Math.max(10, Math.min(1.06, raw / 108));
      return { raw, base: def.stats[m.key] || 0, xy: pt(i, clampedR * maxR) };
    });
    const polyPts = valCoords.map((v) => `${v.xy[0].toFixed(1)},${v.xy[1].toFixed(1)}`).join(' ');

    const dotsHtml = valCoords.map((v, i) => {
      const key = axes[i].key;
      const isGodRoll = v.raw >= 96 || (v.raw - v.base >= 16);
      return `<circle class="gc-radar-dot ${isGodRoll ? 'is-godroll' : ''}" cx="${v.xy[0].toFixed(1)}" cy="${v.xy[1].toFixed(1)}" r="${isGodRoll ? '4' : '3.3'}" data-gc-stat="${key}" />`;
    }).join('');

    const labelOffsets = [
      { dx: 0,   dy: -12, anchor: 'middle', pillDx: 28,  pillDy: -18 }, // top (frm)
      { dx: 12,  dy: 2,   anchor: 'start',  pillDx: 12,  pillDy: 7   }, // top-right (crf)
      { dx: 11,  dy: 11,  anchor: 'start',  pillDx: 11,  pillDy: 16  }, // bottom-right (fsh)
      { dx: -11, dy: 11,  anchor: 'end',    pillDx: -35, pillDy: 16  }, // bottom-left (biz)
      { dx: -12, dy: 2,   anchor: 'end',    pillDx: -36, pillDy: 7   }, // top-left (lck)
    ];

    const labelsHtml = axes.map((m, i) => {
      const [vx, vy] = pt(i, maxR);
      const off = labelOffsets[i];
      const lx = vx + off.dx;
      const ly = vy + off.dy;
      const val = valCoords[i].raw;

      const tier = val >= 112 ? 'ur' : val >= 96 ? 'ssr' : val >= 84 ? 'sr' : null;
      let pillHtml = '';
      if (tier) {
        const px = vx + off.pillDx;
        const py = vy + off.pillDy;
        const pw = tier === 'ssr' ? 24 : 20;
        const poppedCls = popBadgesLater ? '' : 'is-popped';
        pillHtml = `
          <g class="gc-stat-badge-pop ${poppedCls}" data-gc-stat="${m.key}">
            <rect class="gc-stat-pill-bg ${tier}" x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${pw}" height="12" />
            <text class="gc-stat-pill-txt" x="${(px + pw / 2).toFixed(1)}" y="${(py + 8.6).toFixed(1)}" text-anchor="middle">${tier.toUpperCase()}</text>
          </g>
        `;
      }

      return `
        <text class="gc-radar-label" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${off.anchor}" data-gc-stat="${m.key}">
          ${m.short}<tspan class="gc-radar-val" dx="3">${val}</tspan>
        </text>
        ${pillHtml}
      `;
    }).join('');

    return `
      <svg class="gc-radar-svg" viewBox="0 0 264 150" aria-label="五维能力雷达图">
        ${ringPolys}
        ${axisLines}
        <polygon class="gc-radar-poly ${collapsed ? 'is-collapsed' : ''}" points="${polyPts}" />
        ${dotsHtml}
        ${labelsHtml}
      </svg>
    `;
  }

  // ==========================================================================
  // Codex Gallery, 🏆 Trophy Gallery & Standalone 3D Card Inspector
  // ==========================================================================

  _renderCodexView() {
    const s = this.engine.state;
    const codex = (s.gacha && s.gacha.codex) || {};
    const favs = new Set((s.gacha && s.gacha.favorites) || []);
    const bestSpecs = (s.gacha && s.gacha.bestSpecimens) || {};
    const foilCount = Object.values(bestSpecs).filter((sp) => sp && sp.isFoil).length;

    const filters = [
      { id: 'ALL', label: `全部 (${WORKERS.length})` },
      { id: 'OWNED', label: `已收集 (${Object.keys(codex).length})` },
      { id: 'FOIL', label: `✦ 闪卡 (${foilCount})` },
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
      if (this.codexFilter === 'FOIL') return !!(bestSpecs[w.id] && bestSpecs[w.id].isFoil);
      if (this.codexFilter === 'FAV') return favs.has(w.id);
      if (RARITY_ORDER.includes(this.codexFilter)) return w.rarity === this.codexFilter;
      return true;
    });

    this.el.codexGrid.innerHTML = filtered.map((w) => {
      const entry = codex[w.id];
      const unlocked = !!entry;
      const isFav = favs.has(w.id);
      const spec = bestSpecs[w.id];
      const isFoil = !!(spec && spec.isFoil);
      const pUrl = getPortraitUrl(this.atlas, w.id);
      const st = WORK_STATIONS[w.station];
      const stars = entry?.maxStars || 1;

      return `
        <div class="gs-codex-item rarity-${w.rarity} ${unlocked ? '' : 'locked'} ${isFoil ? 'is-foil' : ''}" data-inspect-worker="${unlocked ? esc(w.id) : ''}">
          ${isFoil ? '<span class="gs-codex-foil-dot" title="已收藏鎏金闪卡">✦</span>' : ''}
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

  _renderTrophyView() {
    const list = typeof this.engine.getTrophyList === 'function'
      ? this.engine.getTrophyList()
      : [];
    const unlockedCount = list.filter((t) => t.unlocked).length;
    this.el.trophySummary.textContent = `已达成 ${unlockedCount} / ${list.length} 座奖杯 · 每达成一座自动获赠经验与免费招募包！`;

    this.el.trophyGrid.innerHTML = list.map((tr) => {
      const packName = PACK_MAP[tr.packRewardId]?.shortName || '招募包';
      const target = Math.max(1, tr.target || 1);
      const prog = Math.min(target, tr.progress || 0);
      const pct = tr.unlocked ? 100 : Math.round((prog / target) * 100);
      return `
        <div class="gs-trophy-card ${tr.unlocked ? 'is-unlocked' : 'is-locked'}">
          <div class="gs-trophy-icon">${esc(tr.icon || '🏆')}</div>
          <div class="gs-trophy-body">
            <div class="gs-trophy-top">
              <span class="gs-trophy-name">${esc(tr.name)}</span>
              <span class="gs-trophy-status">${tr.unlocked ? '✓ 已达成' : `${prog}/${target}`}</span>
            </div>
            <div class="gs-trophy-desc">${esc(tr.desc)}</div>
            <div class="gs-trophy-progress"><div class="gs-trophy-progress-bar" style="width:${pct}%"></div></div>
            <div class="gs-trophy-reward">🎁 奖励：exp+${tr.expReward || 4} · 免费「${esc(packName)}」×${tr.packRewardCount || 1}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  inspectWorker(workerId) {
    const def = WORKER_MAP[workerId];
    if (!def) return;
    this._stopRafLoop();
    this._inspectedWorkerId = workerId;
    this.inspectorOpen = true;

    const owned = (this.engine.state.workers || []).find((w) => w.workerId === workerId);
    const codexEntry = this.engine.state.gacha?.codex?.[workerId];
    const spec = typeof this.engine.getWorkerSpecimen === 'function'
      ? this.engine.getWorkerSpecimen(workerId)
      : null;
    const stars = owned?.stars || codexEntry?.maxStars || 1;

    const cardEl = this._buildCollectorCardElement(
      {
        workerId,
        def,
        newStars: stars,
        isNew: false,
        isStarUp: false,
        isFoil: !!spec?.isFoil,
        rolledStats: spec?.stats || def.stats,
        score: spec?.score,
        serialNo: spec?.serialNo,
        wish: spec?.wish,
        caughtLabel: spec?.caughtLabel,
      },
      { collapseRadar: false, revealStamps: true, popBadgesLater: false }
    );
    this.el.inspectorMount.innerHTML = '';
    this.el.inspectorMount.appendChild(cardEl);
    this._syncFavButtonVisual(workerId, this.el.inspFavBtn);
    this._syncDispatchButtonVisual(workerId, this.el.inspDispatchBtn);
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
