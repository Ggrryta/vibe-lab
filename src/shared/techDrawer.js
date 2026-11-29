// 通用「技术架构拆解 (Architecture & Specs)」抽屉组件
// 让每个作品既是酷炫交互体验，也是面试中可直接展开讲解的硬核工程文档

const STYLE_ID = 'vibe-tech-drawer-style';

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .vibe-tech-btn {
      position: fixed;
      z-index: 40;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 40px;
      padding: 0 16px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 999px;
      background: rgba(10, 13, 24, 0.78);
      backdrop-filter: blur(12px);
      color: #eef2ff;
      font-family: 'JetBrains Mono', ui-monospace, 'PingFang SC', 'Microsoft YaHei', monospace;
      font-size: 12px;
      letter-spacing: 0.06em;
      cursor: pointer;
      transition: border-color 0.25s, background 0.25s, transform 0.2s;
    }
    .vibe-tech-btn:hover {
      border-color: var(--tech-accent, #ffb800);
      background: rgba(20, 26, 46, 0.92);
      transform: translateY(-1px);
    }
    .vibe-tech-btn .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--tech-accent, #ffb800);
      box-shadow: 0 0 8px var(--tech-accent, #ffb800);
    }
    .ui-hidden .vibe-tech-btn {
      opacity: 0;
      pointer-events: none;
    }

    .vibe-tech-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1100;
      background: rgba(2, 4, 10, 0.58);
      backdrop-filter: blur(4px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.3s ease;
    }
    .vibe-tech-backdrop.is-open {
      opacity: 1;
      pointer-events: auto;
    }

    .vibe-tech-drawer {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 1200;
      width: min(620px, 100vw);
      background: rgba(8, 10, 16, 0.96);
      border-left: 1px solid rgba(235, 240, 255, 0.16);
      backdrop-filter: blur(20px);
      color: #eef1f8;
      font-family: 'JetBrains Mono', ui-monospace, 'PingFang SC', 'Microsoft YaHei', monospace;
      display: flex;
      flex-direction: column;
      transform: translateX(102%);
      transition: transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .vibe-tech-drawer.is-open {
      transform: translateX(0);
    }

    .vibe-tech-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 20px 26px;
      border-bottom: 1px solid rgba(235, 240, 255, 0.12);
    }
    .vibe-tech-head-kicker {
      font-size: 10px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--tech-accent, #ffb800);
    }
    .vibe-tech-head-title {
      margin-top: 4px;
      font-size: 18px;
      font-weight: 700;
      color: #ffffff;
    }
    .vibe-tech-close {
      min-height: 36px;
      padding: 0 12px;
      border: 1px solid rgba(235, 240, 255, 0.18);
      background: transparent;
      color: #eef1f8;
      font-family: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .vibe-tech-close:hover {
      border-color: var(--tech-accent, #ffb800);
    }

    .vibe-tech-body {
      padding: 22px 26px 40px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .vibe-tech-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .vibe-tech-tag {
      padding: 4px 10px;
      border: 1px solid rgba(235, 240, 255, 0.16);
      background: rgba(255, 255, 255, 0.04);
      font-size: 11px;
      color: var(--tech-accent, #ffb800);
    }

    .vibe-tech-sec h3 {
      font-size: 11px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(220, 228, 245, 0.6);
      margin-bottom: 10px;
      padding-bottom: 6px;
      border-bottom: 1px solid rgba(235, 240, 255, 0.1);
    }

    .vibe-tech-metrics {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .vibe-tech-metric {
      padding: 12px;
      border: 1px solid rgba(235, 240, 255, 0.12);
      background: rgba(255, 255, 255, 0.025);
    }
    .vibe-tech-metric .m-val {
      font-size: 16px;
      font-weight: 700;
      color: var(--tech-accent, #ffb800);
      font-variant-numeric: tabular-nums;
    }
    .vibe-tech-metric .m-label {
      margin-top: 4px;
      font-size: 11px;
      color: rgba(220, 228, 245, 0.65);
    }

    .vibe-tech-arch {
      padding: 14px;
      border: 1px solid rgba(235, 240, 255, 0.12);
      background: #05070c;
      font-size: 11.5px;
      line-height: 1.55;
      color: #c8d4f0;
      overflow-x: auto;
      white-space: pre;
    }

    .vibe-tech-points {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .vibe-tech-points li {
      padding: 12px 14px;
      border-left: 2px solid var(--tech-accent, #ffb800);
      background: rgba(255, 255, 255, 0.03);
      font-size: 12.5px;
      line-height: 1.65;
      color: rgba(238, 241, 248, 0.88);
    }
    .vibe-tech-points strong {
      color: #ffffff;
      display: block;
      margin-bottom: 4px;
    }

    .vibe-tech-code-wrap {
      position: relative;
      border: 1px solid rgba(235, 240, 255, 0.14);
      background: #05070c;
    }
    .vibe-tech-code-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 14px;
      border-bottom: 1px solid rgba(235, 240, 255, 0.1);
      background: rgba(255, 255, 255, 0.03);
      font-size: 11px;
      color: rgba(220, 228, 245, 0.65);
    }
    .vibe-tech-copy {
      padding: 3px 10px;
      border: 1px solid rgba(235, 240, 255, 0.2);
      background: transparent;
      color: #eef1f8;
      font-family: inherit;
      font-size: 11px;
      cursor: pointer;
    }
    .vibe-tech-copy:hover {
      border-color: var(--tech-accent, #ffb800);
    }
    .vibe-tech-code {
      padding: 14px;
      font-size: 11.5px;
      line-height: 1.6;
      color: #d7e2ff;
      overflow-x: auto;
      white-space: pre;
      margin: 0;
    }
  `;
  document.head.appendChild(style);
}

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const PERSONA_DRAWER_LABELS = {
  explorer: '💡 核心原理一分钟揭秘',
  builder: '📐 交互算法与架构图解',
  interviewer: '⌘ 架构拆解 & Go 1.23 源码',
};

export function mountTechDrawer(spec) {
  injectStyles();

  const accent = spec.accent || '#ffb800';
  const posStyle = spec.position || 'bottom: 22px; right: 24px;';

  const getBtnLabel = (personaId) => {
    if (spec.personaLabels && spec.personaLabels[personaId]) {
      return spec.personaLabels[personaId];
    }
    return PERSONA_DRAWER_LABELS[personaId] || '技术架构拆解';
  };

  const initialPersona =
    document.documentElement.dataset.persona || document.body?.dataset?.persona || 'explorer';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vibe-tech-btn';
  btn.id = 'tech-drawer-toggle';
  btn.style.cssText = `${posStyle} --tech-accent: ${accent};`;
  btn.innerHTML = `<span class="dot"></span><span class="vibe-tech-btn-label">${esc(getBtnLabel(initialPersona))}</span>`;

  const updateBtnLabel = (personaId) => {
    const labelEl = btn.querySelector('.vibe-tech-btn-label');
    if (labelEl) {
      labelEl.textContent = getBtnLabel(personaId);
    }
  };

  window.addEventListener('vibe:persona-change', (e) => {
    const nextPersona = e.detail?.persona || document.documentElement.dataset.persona || 'explorer';
    updateBtnLabel(nextPersona);
  });

  const backdrop = document.createElement('div');
  backdrop.className = 'vibe-tech-backdrop';

  const drawer = document.createElement('aside');
  drawer.className = 'vibe-tech-drawer';
  drawer.id = 'tech-drawer';
  drawer.style.setProperty('--tech-accent', accent);
  drawer.setAttribute('aria-label', '技术架构拆解');

  drawer.innerHTML = `
    <div class="vibe-tech-head">
      <div>
        <div class="vibe-tech-head-kicker">${esc(spec.kicker || 'ENGINEERING BREAKDOWN')}</div>
        <div class="vibe-tech-head-title">${esc(spec.title)}</div>
      </div>
      <button type="button" class="vibe-tech-close" id="tech-drawer-close">关闭 ESC</button>
    </div>
    <div class="vibe-tech-body">
      <div class="vibe-tech-tags">
        ${(spec.tags || []).map((t) => `<span class="vibe-tech-tag">${esc(t)}</span>`).join('')}
      </div>

      ${
        spec.metrics?.length
          ? `<section class="vibe-tech-sec">
              <h3>核心性能与工程指标</h3>
              <div class="vibe-tech-metrics">
                ${spec.metrics
                  .map(
                    (m) => `
                  <div class="vibe-tech-metric">
                    <div class="m-val">${esc(m.value)}</div>
                    <div class="m-label">${esc(m.label)}</div>
                  </div>`
                  )
                  .join('')}
              </div>
            </section>`
          : ''
      }

      ${
        spec.architecture
          ? `<section class="vibe-tech-sec">
              <h3>系统数据流与架构拓扑</h3>
              <pre class="vibe-tech-arch">${esc(spec.architecture)}</pre>
            </section>`
          : ''
      }

      <section class="vibe-tech-sec">
        <h3>核心技术难点与解决方案（面试要点）</h3>
        <ul class="vibe-tech-points">
          ${(spec.points || [])
            .map(
              (p) => `
            <li>
              <strong>${esc(p.heading)}</strong>
              <span>${esc(p.body)}</span>
            </li>`
            )
            .join('')}
        </ul>
      </section>

      ${
        spec.code
          ? `<section class="vibe-tech-sec">
              <h3>${esc(spec.codeTitle || 'Go 后端核心实现对照')}</h3>
              <div class="vibe-tech-code-wrap">
                <div class="vibe-tech-code-bar">
                  <span>${esc(spec.codeLang || 'Go 1.23 · Core Pattern')}</span>
                  <button type="button" class="vibe-tech-copy" id="tech-copy-btn">复制代码</button>
                </div>
                <pre class="vibe-tech-code">${esc(spec.code)}</pre>
              </div>
            </section>`
          : ''
      }
    </div>
  `;

  document.body.appendChild(btn);
  document.body.appendChild(backdrop);
  document.body.appendChild(drawer);

  const open = () => {
    backdrop.classList.add('is-open');
    drawer.classList.add('is-open');
  };
  const close = () => {
    backdrop.classList.remove('is-open');
    drawer.classList.remove('is-open');
  };

  btn.addEventListener('click', open);
  backdrop.addEventListener('click', close);
  drawer.querySelector('#tech-drawer-close').addEventListener('click', close);

  const copyBtn = drawer.querySelector('#tech-copy-btn');
  if (copyBtn && spec.code) {
    copyBtn.addEventListener('click', () => {
      navigator.clipboard?.writeText(spec.code);
      copyBtn.textContent = '已复制 ✓';
      setTimeout(() => (copyBtn.textContent = '复制代码'), 1500);
    });
  }

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
      e.stopPropagation();
      close();
    }
  });

  return { open, close };
}
