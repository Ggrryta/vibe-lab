// VIBE LAB · 全站三态身份驱动引擎 (Three-Persona Adaptive System)
// 统一管理 explorer / builder / interviewer 三态状态、URL 定向参数、右上角视角切换胶囊 (#persona-pill) 与首次进站「星港身份选择舱」(#vibe-persona-gate)

export const STORAGE_KEY = 'vibe:persona:v1';
export const ONBOARDED_KEY = 'vibe:persona:onboarded:v1';
export const EVENT_NAME = 'vibe:persona-change';
export const DEFAULT_PERSONA = 'explorer';

export const PERSONAS = {
  explorer: {
    id: 'explorer',
    icon: '✦',
    shortLabel: '漫游',
    badge: '✦ 漫游视角 · EXPLORER',
    fullTitle: '✦ 星际漫游者 · 产品与故事体验官',
    cardTitle: '看懂好玩的故事与创意',
    roleHint: '产品经理 / HR / 设计师 / 跨界访客',
    accent: '#38bdf8',
    recommendTag: '推荐初次造访',
    promise:
      '不讲晦涩代码与公式。用电影镜头与“微信记账、群聊抓内鬼”等大白话故事，3 步带你玩懂星辰与分布式集群。',
    previewTags: ['🎬 3步剧情字幕导览', '💬 微信账本/抓内鬼隐喻', '🌌 一键星系导演镜头'],
    ctaLabel: '以漫游者身份进入 →',
    toastText: '已切换至【✦ 漫游视角】· 隐藏底层参数，开启故事导览与大白话隐喻',
    drawerBtnLabel: '💡 核心原理一分钟揭秘',
  },
  builder: {
    id: 'builder',
    icon: '⚡',
    shortLabel: '闯关',
    badge: '⚡ 闯关视角 · BUILDER',
    fullTitle: '⚡ 造物闯关者 · 交互原理学习者',
    cardTitle: '亲手拆解原理与互动闯关',
    roleHint: '开发者 / 计算机学生 / 技术社区读者',
    accent: '#f59e0b',
    recommendTag: '',
    promise:
      '像玩解密游戏一样学技术。给你可分步开关的着色器流水线，以及“3 次点击搞垮集群”的互动破局挑战。',
    previewTags: ['🎯 互动故障破局任务', '🔬 3步着色器分步拆解', '⚡ 实时因果动画批注'],
    ctaLabel: '以闯关者身份进入 →',
    toastText: '已切换至【⚡ 闯关视角】· 开启 3 步原理拆解沙盒与互动破局挑战任务',
    drawerBtnLabel: '📐 交互算法与架构图解',
  },
  interviewer: {
    id: 'interviewer',
    icon: '⌘',
    shortLabel: '验货',
    badge: '⌘ 验货视角 · INTERVIEWER',
    fullTitle: '⌘ 架构检阅官 · 面试官与技术负责人',
    cardTitle: '30 秒硬核验货工程架构',
    roleHint: 'Go 面试官 / 架构师 / Tech Lead',
    accent: '#a855f7',
    recommendTag: '',
    promise:
      '直奔工程底牌。全量展开分布式状态矩阵、网络分区压测台、GPU 零 GC 内存布局与 Go 1.23 生产级源码。',
    previewTags: ['📊 全量状态矩阵 & 压测台', '🔥 面试高频拷问一键复现', '🐹 Go 1.23 核心源码剖析'],
    ctaLabel: '以面试官身份验货 →',
    toastText: '已切换至【⌘ 面试官验货视角】· 全量展开状态矩阵、压测遥测与 Go 1.23 核心源码',
    drawerBtnLabel: '⌘ 架构拆解 & Go 1.23 源码',
  },
};

const ALIAS_MAP = {
  explorer: 'explorer',
  hr: 'explorer',
  pm: 'explorer',
  story: 'explorer',
  '1': 'explorer',
  builder: 'builder',
  dev: 'builder',
  learn: 'builder',
  '2': 'builder',
  interviewer: 'interviewer',
  go: 'interviewer',
  tech: 'interviewer',
  arch: 'interviewer',
  '3': 'interviewer',
};

let currentPersona = DEFAULT_PERSONA;
let initialized = false;
let shortcutBound = false;
let toastTimer = null;

function normalizePersona(raw) {
  if (!raw) return null;
  const key = String(raw).trim().toLowerCase();
  return ALIAS_MAP[key] || null;
}

function safeGetStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage errors
  }
}

export function resolveInitialPersona() {
  const params = new URLSearchParams(location.search);
  const fromUrl = normalizePersona(params.get('persona') || params.get('p'));
  if (fromUrl) {
    safeSetStorage(STORAGE_KEY, fromUrl);
    safeSetStorage(ONBOARDED_KEY, '1');
    return { persona: fromUrl, source: 'url', hasUrlOverride: true };
  }

  const fromStorage = normalizePersona(safeGetStorage(STORAGE_KEY));
  if (fromStorage) {
    return { persona: fromStorage, source: 'storage', hasUrlOverride: false };
  }

  return { persona: DEFAULT_PERSONA, source: 'default', hasUrlOverride: false };
}

export function shouldShowOnboarding() {
  const params = new URLSearchParams(location.search);
  if (params.has('cover') || params.has('still')) return false;
  const fromUrl = normalizePersona(params.get('persona') || params.get('p'));
  if (fromUrl) return false;
  if (safeGetStorage(ONBOARDED_KEY) === '1') return false;
  if (normalizePersona(safeGetStorage(STORAGE_KEY))) return false;
  return true;
}

const STYLE_ID = 'vibe-persona-system-style';

function injectPersonaStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    :root {
      --persona-accent: #38bdf8;
    }
    html[data-persona="explorer"] { --persona-accent: #38bdf8; }
    html[data-persona="builder"] { --persona-accent: #f59e0b; }
    html[data-persona="interviewer"] { --persona-accent: #a855f7; }

    /* 声明式三态显隐规则 */
    html[data-persona="explorer"] [data-persona-only]:not([data-persona-only~="explorer"]),
    html[data-persona="builder"] [data-persona-only]:not([data-persona-only~="builder"]),
    html[data-persona="interviewer"] [data-persona-only]:not([data-persona-only~="interviewer"]) {
      display: none !important;
    }

    html[data-persona="explorer"] [data-persona-hide~="explorer"],
    html[data-persona="builder"] [data-persona-hide~="builder"],
    html[data-persona="interviewer"] [data-persona-hide~="interviewer"] {
      display: none !important;
    }

    /* 顶栏常驻三态视角切换胶囊 (#persona-pill) */
    .persona-pill {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 3px;
      border-radius: 999px;
      border: 1px solid rgba(220, 228, 245, 0.2);
      background: rgba(6, 9, 20, 0.82);
      backdrop-filter: blur(14px);
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.42);
      font-family: 'JetBrains Mono', ui-monospace, 'PingFang SC', 'Microsoft YaHei', monospace;
      z-index: 950;
    }
    .persona-pill.is-floating {
      position: fixed;
      top: 14px;
      right: 20px;
    }
    .ui-hidden .persona-pill {
      opacity: 0;
      pointer-events: none;
    }
    .persona-pill button.persona-seg {
      pointer-events: auto;
      min-height: 30px !important;
      padding: 0 11px !important;
      border-radius: 999px;
      border: 1px solid transparent;
      background: transparent;
      color: rgba(220, 228, 245, 0.68);
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 500;
      letter-spacing: 0.04em;
      text-transform: none;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      cursor: pointer;
      transition: color 0.2s, background 0.2s, border-color 0.2s, box-shadow 0.2s;
      white-space: nowrap;
    }
    .persona-pill button.persona-seg:hover {
      color: #ffffff;
      background: rgba(255, 255, 255, 0.06);
    }
    .persona-pill button.persona-seg .p-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
      opacity: 0.55;
      transition: opacity 0.2s, box-shadow 0.2s, background 0.2s;
    }
    .persona-pill button.persona-seg[data-persona-set="explorer"].is-active {
      color: #e0f7ff;
      background: rgba(56, 189, 248, 0.18);
      border-color: rgba(56, 189, 248, 0.55);
      box-shadow: 0 0 14px rgba(56, 189, 248, 0.22);
    }
    .persona-pill button.persona-seg[data-persona-set="explorer"].is-active .p-dot {
      background: #38bdf8;
      opacity: 1;
      box-shadow: 0 0 8px #38bdf8;
    }
    .persona-pill button.persona-seg[data-persona-set="builder"].is-active {
      color: #fff3d6;
      background: rgba(245, 158, 11, 0.18);
      border-color: rgba(245, 158, 11, 0.58);
      box-shadow: 0 0 14px rgba(245, 158, 11, 0.22);
    }
    .persona-pill button.persona-seg[data-persona-set="builder"].is-active .p-dot {
      background: #f59e0b;
      opacity: 1;
      box-shadow: 0 0 8px #f59e0b;
    }
    .persona-pill button.persona-seg[data-persona-set="interviewer"].is-active {
      color: #f3e8ff;
      background: rgba(168, 85, 247, 0.2);
      border-color: rgba(168, 85, 247, 0.58);
      box-shadow: 0 0 14px rgba(168, 85, 247, 0.25);
    }
    .persona-pill button.persona-seg[data-persona-set="interviewer"].is-active .p-dot {
      background: #a855f7;
      opacity: 1;
      box-shadow: 0 0 8px #a855f7;
    }
    .persona-pill button.persona-help {
      pointer-events: auto;
      min-height: 28px !important;
      width: 28px;
      padding: 0 !important;
      border-radius: 50%;
      border: 1px solid rgba(220, 228, 245, 0.16);
      background: rgba(255, 255, 255, 0.04);
      color: rgba(220, 228, 245, 0.72);
      font-family: inherit;
      font-size: 11px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: color 0.2s, border-color 0.2s, background 0.2s;
    }
    .persona-pill button.persona-help:hover {
      color: #ffffff;
      border-color: var(--persona-accent, #38bdf8);
      background: rgba(255, 255, 255, 0.1);
    }

    /* 切换提示 Toast */
    .vibe-persona-toast {
      position: fixed;
      bottom: 74px;
      right: 20px;
      transform: translateY(8px);
      z-index: 1500;
      padding: 8px 16px;
      border-radius: 999px;
      border: 1px solid var(--persona-accent, #38bdf8);
      background: rgba(6, 10, 22, 0.92);
      backdrop-filter: blur(14px);
      box-shadow: 0 10px 32px rgba(0, 0, 0, 0.55);
      color: #eef2ff;
      font-family: 'JetBrains Mono', ui-monospace, 'PingFang SC', 'Microsoft YaHei', monospace;
      font-size: 11.5px;
      letter-spacing: 0.03em;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.24s ease, transform 0.24s ease;
    }
    .vibe-persona-toast.is-show {
      opacity: 1;
      transform: translateY(0);
    }

    /* 进站身份选择舱 (#vibe-persona-gate) */
    .vibe-persona-gate {
      position: fixed;
      inset: 0;
      z-index: 1400;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: radial-gradient(circle at 50% 50%, rgba(4, 7, 18, 0.42) 0%, rgba(2, 4, 10, 0.72) 100%);
      backdrop-filter: blur(8px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
      font-family: 'JetBrains Mono', ui-monospace, 'PingFang SC', 'Microsoft YaHei', monospace;
    }
    .vibe-persona-gate.is-open {
      opacity: 1;
      pointer-events: auto;
    }
    .vibe-gate-dialog {
      width: min(980px, 100%);
      max-height: calc(100vh - 36px);
      overflow-y: auto;
      padding: 28px 30px 24px;
      border-radius: 18px;
      border: 1px solid rgba(220, 228, 245, 0.22);
      background: rgba(7, 10, 22, 0.84);
      backdrop-filter: blur(22px);
      box-shadow: 0 24px 80px rgba(0, 0, 0, 0.68), 0 0 0 1px rgba(255, 255, 255, 0.04) inset;
      color: #eef2ff;
      transform: translateY(14px) scale(0.98);
      transition: transform 0.38s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.32s ease;
    }
    .vibe-persona-gate.is-open .vibe-gate-dialog {
      transform: translateY(0) scale(1);
    }
    .vibe-persona-gate.is-collapsing .vibe-gate-dialog {
      transform: translate(34vw, -38vh) scale(0.16);
      opacity: 0;
    }
    .vibe-gate-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .vibe-gate-kicker {
      font-size: 11px;
      letter-spacing: 0.15em;
      text-transform: uppercase;
      color: #38bdf8;
    }
    .vibe-gate-close {
      min-height: 32px;
      padding: 0 12px;
      border-radius: 999px;
      border: 1px solid rgba(220, 228, 245, 0.2);
      background: rgba(255, 255, 255, 0.04);
      color: rgba(220, 228, 245, 0.78);
      font-family: inherit;
      font-size: 11px;
      cursor: pointer;
      transition: color 0.2s, border-color 0.2s;
    }
    .vibe-gate-close:hover {
      color: #ffffff;
      border-color: rgba(220, 228, 245, 0.5);
    }
    .vibe-gate-title {
      margin-top: 8px;
      font-family: 'Space Grotesk', 'PingFang SC', 'Microsoft YaHei', sans-serif;
      font-size: clamp(22px, 2.8vw, 32px);
      font-weight: 600;
      letter-spacing: 0.02em;
      color: #ffffff;
    }
    .vibe-gate-sub {
      margin-top: 8px;
      font-size: 12.5px;
      line-height: 1.65;
      color: rgba(220, 228, 245, 0.72);
    }
    .vibe-gate-grid {
      margin-top: 22px;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }
    .vibe-gate-card {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 20px 18px 18px;
      border-radius: 14px;
      border: 1px solid rgba(220, 228, 245, 0.16);
      background: rgba(13, 18, 36, 0.72);
      text-align: left;
      color: #eef2ff;
      cursor: pointer;
      transition: transform 0.24s ease, border-color 0.24s ease, background 0.24s ease, box-shadow 0.24s ease;
    }
    .vibe-gate-card:hover,
    .vibe-gate-card.is-selected {
      transform: translateY(-4px);
      border-color: var(--card-accent, #38bdf8);
      background: rgba(18, 25, 48, 0.9);
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.48), 0 0 22px var(--card-glow, rgba(56, 189, 248, 0.18));
    }
    .vibe-gate-recommend {
      position: absolute;
      top: -10px;
      right: 14px;
      padding: 3px 10px;
      border-radius: 999px;
      background: linear-gradient(90deg, #0284c7, #38bdf8);
      color: #02101d;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      box-shadow: 0 4px 12px rgba(56, 189, 248, 0.35);
    }
    .vibe-card-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.08em;
      color: var(--card-accent, #38bdf8);
    }
    .vibe-card-title {
      margin-top: 10px;
      font-family: 'Space Grotesk', 'PingFang SC', 'Microsoft YaHei', sans-serif;
      font-size: 19px;
      font-weight: 600;
      color: #ffffff;
      line-height: 1.3;
    }
    .vibe-card-role {
      margin-top: 6px;
      font-size: 11px;
      color: rgba(220, 228, 245, 0.6);
    }
    .vibe-card-promise {
      margin-top: 12px;
      font-size: 12px;
      line-height: 1.65;
      color: rgba(235, 240, 255, 0.86);
    }
    .vibe-card-tags {
      margin-top: 14px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .vibe-card-tag {
      display: inline-flex;
      align-items: center;
      padding: 5px 9px;
      border-radius: 6px;
      border: 1px solid rgba(220, 228, 245, 0.12);
      background: rgba(255, 255, 255, 0.035);
      font-size: 11px;
      color: rgba(228, 236, 255, 0.9);
    }
    .vibe-card-cta {
      margin-top: 18px;
      padding: 10px 14px;
      border-radius: 8px;
      border: 1px solid var(--card-accent, #38bdf8);
      background: rgba(255, 255, 255, 0.04);
      color: #ffffff;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-align: center;
      transition: background 0.2s, color 0.2s;
    }
    .vibe-gate-card:hover .vibe-card-cta {
      background: var(--card-accent, #38bdf8);
      color: #040814;
    }
    .vibe-gate-foot {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid rgba(220, 228, 245, 0.12);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .vibe-gate-reassure {
      font-size: 11.5px;
      color: rgba(220, 228, 245, 0.68);
    }
    .vibe-gate-skip {
      padding: 6px 14px;
      border-radius: 999px;
      border: 1px solid rgba(220, 228, 245, 0.2);
      background: transparent;
      color: #38bdf8;
      font-family: inherit;
      font-size: 11.5px;
      cursor: pointer;
      transition: background 0.2s, border-color 0.2s;
    }
    .vibe-gate-skip:hover {
      background: rgba(56, 189, 248, 0.12);
      border-color: #38bdf8;
    }

    @media (max-width: 860px) {
      .vibe-gate-grid {
        grid-template-columns: 1fr;
      }
      .vibe-gate-dialog {
        padding: 20px 18px;
      }
      .vibe-persona-toast {
        white-space: normal;
        width: min(92vw, 420px);
        text-align: center;
      }
    }
  `;
  document.head.appendChild(style);
}

function applyRootDataset(id) {
  const meta = PERSONAS[id] || PERSONAS.explorer;
  document.documentElement.dataset.persona = id;
  document.documentElement.style.setProperty('--persona-accent', meta.accent);
  if (document.body) {
    document.body.dataset.persona = id;
  }
}

function syncPillUI(id) {
  const pills = document.querySelectorAll('.persona-pill');
  pills.forEach((pill) => {
    pill.querySelectorAll('button.persona-seg').forEach((btn) => {
      const target = btn.getAttribute('data-persona-set');
      const active = target === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  });
}

function showPersonaToast(id) {
  const meta = PERSONAS[id];
  if (!meta) return;
  let toast = document.getElementById('vibe-persona-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'vibe-persona-toast';
    toast.className = 'vibe-persona-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  toast.textContent = meta.toastText;
  toast.classList.add('is-show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('is-show');
  }, 2200);
}

export function getPersona() {
  return currentPersona;
}

export function getPersonaMeta(id = currentPersona) {
  return PERSONAS[id] || PERSONAS.explorer;
}

export function setPersona(nextRaw, { source = 'api', silentToast = false } = {}) {
  const nextId = normalizePersona(nextRaw) || DEFAULT_PERSONA;
  const prevPersona = currentPersona;
  currentPersona = nextId;

  applyRootDataset(nextId);
  safeSetStorage(STORAGE_KEY, nextId);
  safeSetStorage(ONBOARDED_KEY, '1');
  syncPillUI(nextId);

  try {
    const url = new URL(location.href);
    if (url.searchParams.has('persona') || url.searchParams.has('p')) {
      url.searchParams.set('persona', nextId);
      url.searchParams.delete('p');
      history.replaceState(null, '', url.toString());
    }
  } catch {
    // ignore URL replace errors
  }

  if (!silentToast && source !== 'init' && source !== 'url' && source !== 'storage') {
    showPersonaToast(nextId);
  }

  const detail = {
    persona: nextId,
    prevPersona,
    meta: PERSONAS[nextId],
    source,
  };
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
  return nextId;
}

export function onPersonaChange(callback, { immediate = true } = {}) {
  if (typeof callback !== 'function') return () => {};
  const handler = (e) => {
    callback(e.detail);
  };
  window.addEventListener(EVENT_NAME, handler);
  if (immediate) {
    callback({
      persona: currentPersona,
      prevPersona: currentPersona,
      meta: PERSONAS[currentPersona],
      source: 'immediate',
    });
  }
  return () => window.removeEventListener(EVENT_NAME, handler);
}

export function mountPersonaPill({ container = null, floating = false } = {}) {
  injectPersonaStyles();
  const existing = document.getElementById('persona-pill');
  if (existing) {
    syncPillUI(currentPersona);
    return existing;
  }

  const pill = document.createElement('div');
  pill.className = `persona-pill${floating ? ' is-floating' : ''}`;
  pill.id = 'persona-pill';
  pill.setAttribute('role', 'radiogroup');
  pill.setAttribute('aria-label', '切换阅读视角 (Alt+1/2/3)');

  pill.innerHTML = `
    <button type="button" class="persona-seg" role="radio" data-persona-set="explorer" aria-checked="false" title="漫游者视角：看故事与生活隐喻 (Alt+1)">
      <span class="p-dot"></span><span>✦ 漫游</span>
    </button>
    <button type="button" class="persona-seg" role="radio" data-persona-set="builder" aria-checked="false" title="闯关者视角：分步拆解原理与互动挑战 (Alt+2)">
      <span class="p-dot"></span><span>⚡ 闯关</span>
    </button>
    <button type="button" class="persona-seg" role="radio" data-persona-set="interviewer" aria-checked="false" title="面试官视角：全量遥测矩阵与 Go 1.23 源码验货 (Alt+3)">
      <span class="p-dot"></span><span>⌘ 验货</span>
    </button>
    <button type="button" class="persona-help" id="persona-gate-trigger" aria-label="打开星港身份选择舱" title="重新选择浏览视角">?</button>
  `;

  pill.querySelectorAll('button.persona-seg').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = btn.getAttribute('data-persona-set');
      setPersona(target, { source: 'pill' });
    });
  });

  const helpBtn = pill.querySelector('#persona-gate-trigger');
  if (helpBtn) {
    helpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openOnboardingGate();
    });
  }

  const targetContainer =
    container ||
    document.querySelector('.bar-actions') ||
    document.querySelector('.topbar-right') ||
    document.body;

  if (targetContainer === document.body) {
    pill.classList.add('is-floating');
    document.body.appendChild(pill);
  } else {
    targetContainer.insertBefore(pill, targetContainer.firstChild);
  }

  syncPillUI(currentPersona);
  return pill;
}

function ensureGateDOM() {
  injectPersonaStyles();
  let gate = document.getElementById('vibe-persona-gate');
  if (gate) return gate;

  gate = document.createElement('div');
  gate.id = 'vibe-persona-gate';
  gate.className = 'vibe-persona-gate';
  gate.setAttribute('role', 'dialog');
  gate.setAttribute('aria-modal', 'true');
  gate.setAttribute('aria-labelledby', 'vibe-gate-headline');

  const cardsHtml = ['explorer', 'builder', 'interviewer']
    .map((id) => {
      const p = PERSONAS[id];
      const glow =
        id === 'explorer'
          ? 'rgba(56, 189, 248, 0.22)'
          : id === 'builder'
            ? 'rgba(245, 158, 11, 0.22)'
            : 'rgba(168, 85, 247, 0.24)';
      return `
        <button
          type="button"
          class="vibe-gate-card${currentPersona === id ? ' is-selected' : ''}"
          data-gate-select="${p.id}"
          style="--card-accent: ${p.accent}; --card-glow: ${glow};"
        >
          ${p.recommendTag ? `<span class="vibe-gate-recommend">${p.recommendTag}</span>` : ''}
          <div>
            <div class="vibe-card-badge">${p.badge}</div>
            <div class="vibe-card-title">${p.cardTitle}</div>
            <div class="vibe-card-role">适合：${p.roleHint}</div>
            <p class="vibe-card-promise">${p.promise}</p>
            <div class="vibe-card-tags">
              ${p.previewTags.map((t) => `<span class="vibe-card-tag">[${t}]</span>`).join('')}
            </div>
          </div>
          <div class="vibe-card-cta">${p.ctaLabel}</div>
        </button>
      `;
    })
    .join('');

  gate.innerHTML = `
    <div class="vibe-gate-dialog">
      <div class="vibe-gate-top">
        <div>
          <div class="vibe-gate-kicker">VIBE LAB // 2027 届 Go 后端与产品工程师 · 交互作品星图</div>
          <h2 class="vibe-gate-title" id="vibe-gate-headline">你想以什么视角探索这片星系？</h2>
          <p class="vibe-gate-sub">同一座深空实验室，三种截然不同的信息密度与交互叙事 —— 拒绝千篇一律的硬核劝退（进入后随时可在右上角一键切换）。</p>
        </div>
        <button type="button" class="vibe-gate-close" data-gate-dismiss>ESC 关闭</button>
      </div>
      <div class="vibe-gate-grid">
        ${cardsHtml}
      </div>
      <div class="vibe-gate-foot">
        <span class="vibe-gate-reassure">💡 选错了也没关系 —— 随时可在页面右上角「视角切换胶囊」或按 Alt+1/2/3 一键零刷新切换。</span>
        <button type="button" class="vibe-gate-skip" data-gate-dismiss>先自由逛逛星空 (ESC) →</button>
      </div>
    </div>
  `;

  gate.querySelectorAll('[data-gate-select]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const chosen = btn.getAttribute('data-gate-select');
      setPersona(chosen, { source: 'onboarding' });
      closeOnboardingGate({ animateToPill: true });
    });
  });

  gate.querySelectorAll('[data-gate-dismiss]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      safeSetStorage(ONBOARDED_KEY, '1');
      if (!safeGetStorage(STORAGE_KEY)) {
        setPersona(DEFAULT_PERSONA, { source: 'onboarding-skip', silentToast: true });
      }
      closeOnboardingGate({ animateToPill: true });
    });
  });

  gate.addEventListener('click', (e) => {
    if (e.target === gate) {
      safeSetStorage(ONBOARDED_KEY, '1');
      closeOnboardingGate({ animateToPill: true });
    }
  });

  document.body.appendChild(gate);
  return gate;
}

export function openOnboardingGate() {
  const gate = ensureGateDOM();
  gate.querySelectorAll('.vibe-gate-card').forEach((card) => {
    card.classList.toggle('is-selected', card.getAttribute('data-gate-select') === currentPersona);
  });
  gate.classList.remove('is-collapsing');
  gate.classList.add('is-open');
}

export function closeOnboardingGate({ animateToPill = false } = {}) {
  const gate = document.getElementById('vibe-persona-gate');
  if (!gate || !gate.classList.contains('is-open')) return;
  safeSetStorage(ONBOARDED_KEY, '1');
  if (animateToPill) {
    gate.classList.add('is-collapsing');
    setTimeout(() => {
      gate.classList.remove('is-open', 'is-collapsing');
    }, 340);
  } else {
    gate.classList.remove('is-open', 'is-collapsing');
  }
}

function bindGlobalShortcuts() {
  if (shortcutBound) return;
  shortcutBound = true;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const gate = document.getElementById('vibe-persona-gate');
      if (gate && gate.classList.contains('is-open')) {
        e.stopPropagation();
        safeSetStorage(ONBOARDED_KEY, '1');
        closeOnboardingGate({ animateToPill: true });
        return;
      }
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.key === '1' || e.code === 'Digit1') {
        e.preventDefault();
        setPersona('explorer', { source: 'shortcut' });
      } else if (e.key === '2' || e.code === 'Digit2') {
        e.preventDefault();
        setPersona('builder', { source: 'shortcut' });
      } else if (e.key === '3' || e.code === 'Digit3') {
        e.preventDefault();
        setPersona('interviewer', { source: 'shortcut' });
      }
    }
  });
}

export function initPersona({
  mountPill = true,
  pillContainer = null,
  floatingPill = false,
  showGateOnFirstVisit = false,
  gateDelayMs = 650,
} = {}) {
  injectPersonaStyles();
  const isCover = new URLSearchParams(location.search).has('cover');
  const shouldShowOnboardingNow = showGateOnFirstVisit && !isCover && shouldShowOnboarding();

  if (!initialized) {
    const resolved = resolveInitialPersona();
    currentPersona = resolved.persona;
    applyRootDataset(currentPersona);
    bindGlobalShortcuts();
    initialized = true;
  } else {
    applyRootDataset(currentPersona);
  }

  if (mountPill && !isCover) {
    mountPersonaPill({ container: pillContainer, floating: floatingPill });
  }

  if (shouldShowOnboardingNow) {
    if (gateDelayMs <= 0) {
      openOnboardingGate();
    } else {
      setTimeout(() => {
        if (shouldShowOnboarding()) openOnboardingGate();
      }, gateDelayMs);
    }
  }

  window.__persona = {
    PERSONAS,
    getPersona,
    getPersonaMeta,
    setPersona,
    onPersonaChange,
    openOnboardingGate,
    closeOnboardingGate,
  };

  return currentPersona;
}
