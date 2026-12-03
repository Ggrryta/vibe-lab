import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import './style.css';

import {
  COMPONENT_TYPES,
  getTierSpec,
  getNodeMonthlyCost,
  computeMonthlyCost,
  canConnect,
  formatUsd,
} from '../../src/tradeoff/catalog.js';
import { LEVELS, getLevelById } from '../../src/tradeoff/levels.js';
import { runSimulation, judgeDesign } from '../../src/tradeoff/sim/engine.js';
import {
  getProgress,
  markFirstRunDone,
  isFirstRunDone,
  saveClearResult,
  isLevelUnlocked,
  getInheritedDesign,
  saveCodeDraft,
  getSavedCodeDraft,
  saveCodeClear,
  isCodeCleared,
} from '../../src/tradeoff/storage.js';
import {
  GO_QUEST_1_S1,
  GO_LRU_TEMPLATE,
  GO_LRU_REFERENCE,
  judgeGoLru,
} from '../../src/tradeoff/goLruJudge.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const GRID = 24;
const NODE_W = 138;
const NODE_H = 74;

const state = {
  levelId: new URLSearchParams(location.search).get('level') || '1-1',
  design: null,
  selected: null, // { kind: 'node'|'edge', id }
  mode: 'edit', // 'edit' | 'playing' | 'paused' | 'done'
  lastRun: null,
  lastJudge: null,
  playTime: 0,
  speed: 4,
  revealedHintLevel: 0,
  justUnlockedTypes: new Set(),
  nextIdCounter: 100,
};

let rafId = null;
let lastFrameTs = 0;
let pulsePhase = 0;

// DOM refs
const elLevelCode = $('#level-code');
const elLevelName = $('#level-name');
const elProblemTag = $('#problem-tag');
const elSimState = $('#sim-state-pill');
const elBudgetMeter = $('#budget-meter');
const elBudgetCur = $('#budget-cur');
const elBudgetLimit = $('#budget-limit');
const elHintDot = $('#hint-dot');

const elBriefLines = $('#brief-lines');
const elInheritBlock = $('#inherit-block');
const elSloList = $('#slo-list');
const elPaletteList = $('#palette-list');

const elCanvasStage = $('#canvas-stage');
const elEdgesGroup = $('#edges-group');
const elPulsesGroup = $('#pulses-group');
const elDraftEdge = $('#draft-edge');
const elDraftTip = $('#draft-tip');
const elCtxMenu = $('#ctx-menu');
const elNodesLayer = $('#nodes-layer');
const elWireToast = $('#wire-toast');

const elRtabInspector = $('#rtab-inspector');
const elRtabLogs = $('#rtab-logs');
const elLogBadge = $('#log-badge');
const elPaneInspector = $('#pane-inspector');
const elPaneLogs = $('#pane-logs');
const elRunLogBody = $('#run-log-body');

const elInspectorTitle = $('#inspector-title');
const elInspectorSub = $('#inspector-sub');
const elInspectorBody = $('#inspector-body');

const elRecapStrip = $('#recap-strip');
const elRecapTag = $('#recap-tag');
const elRecapMsg = $('#recap-msg');
const elRecapJump = $('#recap-jump');
const elPlayPause = $('#btn-play-pause');
const elTlClock = $('#tl-clock');
const elTlEnvelope = $('#tl-envelope');
const elTlMarkers = $('#tl-markers');
const elTlRange = $('#tl-range');

const elKpiQps = $('#kpi-qps');
const elKpiP99 = $('#kpi-p99');
const elKpiAvail = $('#kpi-avail');
const elKpiViol = $('#kpi-viol');

const elHintDrawer = $('#hint-drawer');
const elHintBody = $('#hint-body');
const elSettleDrawer = $('#settlement-drawer');
const elSettleBody = $('#settlement-body');
const elDagModal = $('#dag-modal');

function snap(v) {
  return Math.round(v / GRID) * GRID;
}

function cloneDesign(d) {
  return JSON.parse(JSON.stringify(d));
}

function getLevel() {
  return getLevelById(state.levelId);
}

let toastTimer = null;
function showWireToast(msg) {
  elWireToast.textContent = msg;
  elWireToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    elWireToast.hidden = true;
  }, 2200);
}

// ==================== Level Loading ====================
function loadLevel(levelId, useInherited = false) {
  stopPlayback();
  state.levelId = levelId;
  const level = getLevel();
  const inherited = getInheritedDesign(level);

  state.design = cloneDesign(useInherited && inherited ? inherited : level.initialArch);
  state.selected = null;
  state.mode = 'edit';
  state.lastRun = null;
  state.lastJudge = null;
  state.playTime = 0;
  state.revealedHintLevel = 0;
  state.justUnlockedTypes.clear();

  elLevelCode.textContent = level.code;
  elLevelName.textContent = level.name;
  elProblemTag.textContent = level.problemClassLabel;
  elProblemTag.hidden = !getProgress().cleared[level.id];

  elBriefLines.innerHTML = level.brief.map((line) => `<p>${line}</p>`).join('');

  if (inherited) {
    elInheritBlock.hidden = false;
    $('#origin-inherit').checked = useInherited;
    $('#origin-standard').checked = !useInherited;
  } else {
    elInheritBlock.hidden = true;
  }

  elRecapStrip.hidden = true;
  elHintDot.hidden = true;
  elSettleDrawer.hidden = true;
  elHintDrawer.hidden = true;
  elPlayPause.disabled = true;
  elTlRange.disabled = true;
  elTlRange.value = 0;
  elTlClock.textContent = `00.0s / ${level.durationSec.toFixed(1)}s`;
  elTlMarkers.innerHTML = '';
  elTlEnvelope.innerHTML = '';

  renderSloList(null);
  renderPalette();
  renderCanvas();
  renderInspector();
  updateBudgetDisplay();
  updateSimStatePill();
  resetKpis();
}

function updateBudgetDisplay() {
  const level = getLevel();
  const cost = computeMonthlyCost(state.design);
  elBudgetCur.textContent = formatUsd(cost.total);
  const modeText = level.budget.mode === 'hard' ? '硬预算' : '软预算';
  elBudgetLimit.textContent = `${modeText} ${formatUsd(level.budget.amount)}/mo`;
  const over = cost.total > level.budget.amount;
  elBudgetMeter.classList.toggle('is-over', over);
  $('#btn-judge').disabled = level.budget.mode === 'hard' && over;
}

function updateSimStatePill() {
  elSimState.className = 'sim-state-pill';
  if (state.mode === 'edit') {
    elSimState.textContent = '[编辑态]';
  } else if (state.mode === 'playing') {
    elSimState.textContent = '[试跑中]';
    elSimState.classList.add('is-running');
  } else if (state.mode === 'paused') {
    elSimState.textContent = '[回放暂停]';
    elSimState.classList.add('is-running');
  } else if (state.lastRun) {
    if (state.lastRun.passed) {
      elSimState.textContent = '[试跑达标]';
      elSimState.classList.add('is-pass');
    } else {
      elSimState.textContent = '[试跑未过]';
      elSimState.classList.add('is-fail');
    }
  }
}

function renderSloList(run) {
  const level = getLevel();
  if (run) {
    elSloList.innerHTML = run.gateResults
      .map(
        (g) => `
      <li class="slo-item ${g.pass ? 'is-pass' : 'is-fail'}">
        <span>${g.label}</span>
        <span class="slo-status">${g.pass ? '[PASS]' : '[FAIL]'} ${g.actual}</span>
      </li>`
      )
      .join('');
    return;
  }

  const g = level.gates;
  const rows = [
    `可用率 >= ${(g.minAvailability * 100).toFixed(1)}%`,
    `p99 延迟 < ${g.maxP99Ms} ms`,
  ];
  if (g.maxLostWrites !== undefined) rows.push(`已确认写丢失 = ${g.maxLostWrites}`);
  if (g.maxStaleReads !== undefined) rows.push(`过期旧价读取 = ${g.maxStaleReads}`);
  if (g.maxPrimaryUtil !== undefined) rows.push(`主库利用率 < ${Math.round(g.maxPrimaryUtil * 100)}%`);
  if (g.maxRywViolations !== undefined) rows.push(`读己之写违例 = ${g.maxRywViolations}`);
  if (g.maxMonotonicViolations !== undefined) rows.push(`单调读违例 = ${g.maxMonotonicViolations}`);

  elSloList.innerHTML = rows
    .map((label) => `<li class="slo-item"><span>${label}</span><span class="slo-status">[待测]</span></li>`)
    .join('');
}

function renderPalette() {
  const level = getLevel();
  const firstDone = isFirstRunDone(level.id);

  elPaletteList.innerHTML = level.palette
    .map((item) => {
      const def = COMPONENT_TYPES[item.type];
      const spec = getTierSpec(item.type, item.defaultTier);
      const locked = item.revealOn === 'firstRun' && !firstDone;
      const justUnlocked = state.justUnlockedTypes.has(item.type);
      return `
        <div class="palette-card ${locked ? 'is-locked' : ''} ${justUnlocked ? 'is-just-unlocked' : ''}"
             data-type="${item.type}" data-tier="${item.defaultTier}" draggable="${!locked}">
          <div>
            <div class="pal-name">${locked ? '[LOCKED] ' : '+ '}${def.name}</div>
            <div class="pal-meta">${locked ? '运行一次后解锁' : `${spec.label} · ${spec.capacity.toLocaleString()} cap`}</div>
          </div>
          <span class="pal-meta">${locked ? '--' : `${formatUsd(spec.price)}/mo`}</span>
        </div>
      `;
    })
    .join('');

  $$('.palette-card:not(.is-locked)', elPaletteList).forEach((card) => {
    card.addEventListener('click', () => {
      addComponent(card.dataset.type, card.dataset.tier);
    });
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ type: card.dataset.type, tier: card.dataset.tier }));
    });
  });
}

function addComponent(type, tier, dropX = null, dropY = null) {
  const def = COMPONENT_TYPES[type];
  if (!def) return;
  const count = state.design.nodes.filter((n) => n.type === type).length + 1;
  const id = `${def.shortName.toLowerCase()}-${state.nextIdCounter++}`;
  const rect = elCanvasStage.getBoundingClientRect();
  const x = snap(dropX !== null ? dropX - NODE_W / 2 : Math.min(rect.width - 180, 220 + (count % 4) * 168));
  const y = snap(dropY !== null ? dropY - NODE_H / 2 : 72 + ((count * 96) % Math.max(240, rect.height - 120)));

  const node = {
    id,
    type,
    tier: tier || def.defaultTier,
    x: Math.max(24, x),
    y: Math.max(24, y),
    config: JSON.parse(JSON.stringify(def.defaultConfig)),
  };
  state.design.nodes.push(node);
  state.selected = { kind: 'node', id: node.id };
  onDesignMutated();
}

function onDesignMutated() {
  state.mode = 'edit';
  stopPlayback();
  updateBudgetDisplay();
  updateSimStatePill();
  renderCanvas();
  renderInspector();
  checkTutorialAdvance('mutate');
}

// ==================== Canvas Rendering & Direct Manipulation ====================
function getNodeCenter(node) {
  return { x: node.x + NODE_W / 2, y: node.y + NODE_H / 2 };
}

function getPortPos(node, side) {
  return {
    x: side === 'out' ? node.x + NODE_W : node.x,
    y: node.y + NODE_H / 2,
  };
}

function makeBezier(p1, p2) {
  const dx = Math.max(48, Math.abs(p2.x - p1.x) * 0.45);
  return `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
}

function getCurrentSnapshot() {
  if (!state.lastRun) return null;
  const idx = Math.max(0, Math.min(state.lastRun.snapshots.length - 1, Math.floor(state.playTime)));
  return state.lastRun.snapshots[idx];
}

function renderCanvas() {
  const snapData = getCurrentSnapshot();
  const nodesById = new Map(state.design.nodes.map((n) => [n.id, n]));

  // 1. Render Edges
  elEdgesGroup.innerHTML = '';
  for (const e of state.design.edges) {
    const fromN = nodesById.get(e.from);
    const toN = nodesById.get(e.to);
    if (!fromN || !toN) continue;
    const p1 = getPortPos(fromN, 'out');
    const p2 = getPortPos(toN, 'in');
    const d = makeBezier(p1, p2);
    const em = snapData?.edgeMetrics?.[e.id];
    const isSel = state.selected?.kind === 'edge' && state.selected.id === e.id;
    const isErr = em && em.errorRate > 0.05;

    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.dataset.edgeId = e.id;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute(
      'class',
      `edge-path ${isSel ? 'is-selected' : ''} ${e.cut ? 'is-cut' : isErr ? 'is-error' : ''}`
    );
    path.setAttribute('marker-end', e.cut || isErr ? 'url(#arrow-err)' : isSel ? 'url(#arrow-active)' : 'url(#arrow-ok)');

    const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hit.setAttribute('d', d);
    hit.setAttribute('class', 'edge-hit');
    hit.addEventListener('click', (ev) => {
      ev.stopPropagation();
      state.selected = { kind: 'edge', id: e.id };
      renderCanvas();
      renderInspector();
    });

    g.appendChild(path);
    g.appendChild(hit);

    // Inline badge if cut or extraLagMs > 0
    if (e.cut || e.extraLagMs > 0) {
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', mx - 28);
      rect.setAttribute('y', my - 9);
      rect.setAttribute('width', 56);
      rect.setAttribute('height', 18);
      rect.setAttribute('rx', 3);
      rect.setAttribute('class', 'edge-badge-bg');
      const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      txt.setAttribute('x', mx);
      txt.setAttribute('y', my);
      txt.setAttribute('class', 'edge-badge-text');
      txt.textContent = e.cut ? 'CUT [X]' : `+${e.extraLagMs}ms`;
      g.appendChild(rect);
      g.appendChild(txt);
    }

    elEdgesGroup.appendChild(g);
  }

  // 2. Render Nodes
  elNodesLayer.innerHTML = '';
  for (const n of state.design.nodes) {
    const def = COMPONENT_TYPES[n.type];
    const spec = getTierSpec(n.type, n.tier);
    const nm = snapData?.nodeMetrics?.[n.id];
    const isSel = state.selected?.kind === 'node' && state.selected.id === n.id;

    const el = document.createElement('div');
    const statusCls = nm?.status && nm.status !== 'ok' ? `is-${nm.status}` : '';
    el.className = `topo-node ${isSel ? 'is-selected' : ''} ${statusCls}`;
    el.dataset.type = n.type;
    el.style.left = `${n.x}px`;
    el.style.top = `${n.y}px`;
    el.dataset.id = n.id;

    const priceLabel = spec.price > 0 ? `${spec.label} · ${formatUsd(spec.price)}` : spec.label;
    const utilPct = nm ? Math.min(100, Math.round(nm.util * 100)) : 0;
    const fillCls = nm?.util > 0.98 ? 'is-overload' : nm?.util > 0.82 ? 'is-warn' : '';
    const midText = nm
      ? nm.status === 'down'
        ? 'DOWN · 进程重启中'
        : nm.note || `${Math.round(nm.util * 100)}% | ${nm.qps.toLocaleString()} qps`
      : n.type === 'client'
        ? `入口 · timeout ${n.config?.timeoutMs || 200}ms`
        : `${def.name} · cap ${spec.capacity.toLocaleString()}`;

    el.innerHTML = `
      <div class="node-top">
        <span class="node-id">${n.id}</span>
        <span class="node-tier">${priceLabel}</span>
      </div>
      <div class="node-mid">${midText}</div>
      <div class="node-bar-track">
        <div class="node-bar-fill ${fillCls}" style="width:${utilPct}%"></div>
      </div>
      ${def.portsIn ? '<div class="node-port port-in" data-port="in" title="输入端口"></div>' : ''}
      ${def.portsOut ? '<div class="node-port port-out" data-port="out" title="拖出连线"></div>' : ''}
    `;

    // Node select & smooth 60fps drag (DO NOT call renderCanvas() inside pointerdown!)
    el.addEventListener('pointerdown', (ev) => {
      if (ev.target.classList.contains('node-port')) return;
      ev.stopPropagation();

      // Lightweight selection update without destroying DOM nodes
      state.selected = { kind: 'node', id: n.id };
      $$('.topo-node.is-selected', elNodesLayer).forEach((nodeEl) => nodeEl.classList.remove('is-selected'));
      $$('.edge-path.is-selected', elEdgesGroup).forEach((pathEl) => pathEl.classList.remove('is-selected'));
      el.classList.add('is-selected');
      switchRightTab('inspector');
      renderInspector();
      checkTutorialAdvance('select_node');

      const startX = ev.clientX;
      const startY = ev.clientY;
      const origX = n.x;
      const origY = n.y;
      const stageRect = elCanvasStage.getBoundingClientRect();
      const maxX = Math.max(24, stageRect.width - NODE_W - 12);
      const maxY = Math.max(24, stageRect.height - NODE_H - 12);
      let moved = false;

      if (typeof el.setPointerCapture === 'function') {
        try {
          el.setPointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
      }

      const onMove = (me) => {
        const dx = me.clientX - startX;
        const dy = me.clientY - startY;
        if (!moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
          moved = true;
          el.classList.add('is-dragging');
        }
        if (!moved) return;
        n.x = Math.min(maxX, Math.max(12, origX + dx));
        n.y = Math.min(maxY, Math.max(12, origY + dy));
        el.style.left = `${n.x}px`;
        el.style.top = `${n.y}px`;
        renderEdgesOnly();
      };

      const onUp = (ue) => {
        removeEventListener('pointermove', onMove);
        removeEventListener('pointerup', onUp);
        removeEventListener('pointercancel', onUp);
        if (typeof el.releasePointerCapture === 'function') {
          try {
            el.releasePointerCapture(ue.pointerId);
          } catch {
            // ignore
          }
        }
        el.classList.remove('is-dragging');
        if (moved) {
          n.x = Math.min(maxX, Math.max(12, snap(n.x)));
          n.y = Math.min(maxY, Math.max(12, snap(n.y)));
          el.style.left = `${n.x}px`;
          el.style.top = `${n.y}px`;
          renderEdgesOnly();
          renderTrafficPulses();
        }
      };
      addEventListener('pointermove', onMove);
      addEventListener('pointerup', onUp);
      addEventListener('pointercancel', onUp);
    });

    // Port wiring drag
    const outPort = $('.port-out', el);
    if (outPort) {
      outPort.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        startWiring(n, ev);
      });
    }

    elNodesLayer.appendChild(el);
  }
}

function renderEdgesOnly() {
  const nodesById = new Map(state.design.nodes.map((n) => [n.id, n]));
  const paths = $$('.edge-path, .edge-hit', elEdgesGroup);
  let idx = 0;
  for (const e of state.design.edges) {
    const fromN = nodesById.get(e.from);
    const toN = nodesById.get(e.to);
    if (!fromN || !toN) continue;
    const d = makeBezier(getPortPos(fromN, 'out'), getPortPos(toN, 'in'));
    if (paths[idx]) paths[idx].setAttribute('d', d);
    if (paths[idx + 1]) paths[idx + 1].setAttribute('d', d);
    idx += 2;
  }
}

function startWiring(fromNode, startEv) {
  const stageRect = elCanvasStage.getBoundingClientRect();
  const p1 = getPortPos(fromNode, 'out');
  elDraftEdge.classList.add('is-active');
  elDraftTip.classList.add('is-active');

  const updateDraft = (ev) => {
    const p2 = { x: ev.clientX - stageRect.left, y: ev.clientY - stageRect.top };
    elDraftEdge.setAttribute('d', makeBezier(p1, p2));
    elDraftTip.setAttribute('cx', p2.x.toFixed(1));
    elDraftTip.setAttribute('cy', p2.y.toFixed(1));
  };
  updateDraft(startEv);

  const onMove = (ev) => updateDraft(ev);
  const onUp = (ev) => {
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onUp);
    elDraftEdge.classList.remove('is-active');
    elDraftTip.classList.remove('is-active');
    elDraftEdge.setAttribute('d', '');

    const targetEl = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.topo-node');
    if (!targetEl) return;
    const toId = targetEl.dataset.id;
    if (!toId || toId === fromNode.id) return;
    const toNode = state.design.nodes.find((n) => n.id === toId);
    if (!toNode) return;

    const check = canConnect(fromNode.type, toNode.type);
    if (!check.ok) {
      showWireToast(`[${check.reason}]`);
      return;
    }
    const exists = state.design.edges.some((e) => e.from === fromNode.id && e.to === toNode.id);
    if (exists) return;

    state.design.edges.push({
      id: `e-${state.nextIdCounter++}`,
      from: fromNode.id,
      to: toNode.id,
      extraLagMs: 0,
      cut: false,
    });
    onDesignMutated();
  };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
}

function renderTrafficPulses() {
  if (!state.lastRun || state.mode === 'edit') {
    elPulsesGroup.innerHTML = '';
    return;
  }
  const snapData = getCurrentSnapshot();
  const nodesById = new Map(state.design.nodes.map((n) => [n.id, n]));
  elPulsesGroup.innerHTML = '';

  for (const e of state.design.edges) {
    if (e.cut) continue;
    const fromN = nodesById.get(e.from);
    const toN = nodesById.get(e.to);
    if (!fromN || !toN) continue;
    const em = snapData?.edgeMetrics?.[e.id];
    if (!em || em.qps <= 0) continue;

    const p1 = getPortPos(fromN, 'out');
    const p2 = getPortPos(toN, 'in');
    const dx = Math.max(48, Math.abs(p2.x - p1.x) * 0.45);
    const c1 = { x: p1.x + dx, y: p1.y };
    const c2 = { x: p2.x - dx, y: p2.y };

    const count = Math.min(4, Math.max(1, Math.ceil(em.qps / 2200)));
    const isErr = em.errorRate > 0.05;
    const lagSlowdown = 1 / (1 + (e.extraLagMs || 0) / 150);

    for (let k = 0; k < count; k++) {
      const t = (pulsePhase * lagSlowdown + k / count) % 1;
      const omt = 1 - t;
      const x = omt * omt * omt * p1.x + 3 * omt * omt * t * c1.x + 3 * omt * t * t * c2.x + t * t * t * p2.x;
      const y = omt * omt * omt * p1.y + 3 * omt * omt * t * c1.y + 3 * omt * t * t * c2.y + t * t * t * p2.y;

      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
      dot.setAttribute('r', isErr ? '3.5' : '3');
      dot.setAttribute('class', `pulse-dot ${isErr ? 'is-err' : ''}`);
      elPulsesGroup.appendChild(dot);
    }
  }
}

// ==================== Right Inspector ====================
function renderInspector() {
  const level = getLevel();
  const firstDone = isFirstRunDone(level.id);

  if (!state.selected) {
    elInspectorTitle.textContent = '实时月账单明细';
    elInspectorSub.textContent = 'COST BREAKDOWN';
    const cost = computeMonthlyCost(state.design);
    elInspectorBody.innerHTML = `
      <div class="cost-table">
        <div class="cost-row"><span>计算实例 (App / Box)</span><span>${formatUsd(cost.compute)}/mo</span></div>
        <div class="cost-row"><span>数据库与副本 (DB)</span><span>${formatUsd(cost.database)}/mo</span></div>
        <div class="cost-row"><span>缓存层 (Cache)</span><span>${formatUsd(cost.cache)}/mo</span></div>
        <div class="cost-row"><span>负载均衡 (LB)</span><span>${formatUsd(cost.network)}/mo</span></div>
        <div class="cost-row is-total"><span>合计月成本</span><span>${formatUsd(cost.total)}/mo</span></div>
      </div>
      <div class="insp-group">
        <div class="insp-label">操作说明</div>
        <div style="font-size:12px;color:var(--text-muted);line-height:1.6;">
          1. 点击或拖拽左侧组件到画布。<br/>
          2. 拖拽节点右侧圆点连到下游左侧圆点。<br/>
          3. 点击任意节点或连线调节规格与机制参数。<br/>
          4. 点击「试跑」观察流量瓶颈，满意后「正式判题」。
        </div>
      </div>
    `;
    return;
  }

  if (state.selected.kind === 'edge') {
    const edge = state.design.edges.find((e) => e.id === state.selected.id);
    if (!edge) {
      state.selected = null;
      return renderInspector();
    }
    elInspectorTitle.textContent = `链路 ${edge.from} -> ${edge.to}`;
    elInspectorSub.textContent = 'EDGE INSPECTOR';
    elInspectorBody.innerHTML = `
      <div class="insp-group">
        <div class="insp-label">混沌故障注入</div>
        <label class="toggle-row">
          <span>剪断此条链路 [X]</span>
          <input type="checkbox" id="edge-cut" ${edge.cut ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>额外网络延迟 (+Lag)</span>
          <span style="font-family:var(--mono);font-size:11px;">+${edge.extraLagMs || 0} ms</span>
        </label>
        <input type="range" id="edge-lag" min="0" max="500" step="10" value="${edge.extraLagMs || 0}" />
      </div>
      <button type="button" class="tb-btn tb-danger" id="btn-del-edge">[删除此连线]</button>
    `;

    $('#edge-cut').addEventListener('change', (ev) => {
      edge.cut = ev.target.checked;
      onDesignMutated();
    });
    $('#edge-lag').addEventListener('input', (ev) => {
      edge.extraLagMs = Number(ev.target.value);
      onDesignMutated();
    });
    $('#btn-del-edge').addEventListener('click', () => {
      state.design.edges = state.design.edges.filter((e) => e.id !== edge.id);
      state.selected = null;
      onDesignMutated();
    });
    return;
  }

  // Node Inspector
  const node = state.design.nodes.find((n) => n.id === state.selected.id);
  if (!node) {
    state.selected = null;
    return renderInspector();
  }
  const def = COMPONENT_TYPES[node.type];
  elInspectorTitle.textContent = `${node.id} · ${def.name}`;
  elInspectorSub.textContent = def.type.toUpperCase();

  let html = '';

  // Tier selector (if multiple tiers)
  const tierKeys = Object.keys(def.tiers);
  if (tierKeys.length > 1) {
    html += `<div class="insp-group"><div class="insp-label">实例规格 (Tier)</div><div class="tier-grid">`;
    for (const tk of tierKeys) {
      const ts = def.tiers[tk];
      html += `
        <button type="button" class="tier-btn ${node.tier === tk ? 'is-active' : ''}" data-tier="${tk}">
          <span class="tier-btn-name">${ts.label} · ${formatUsd(ts.price)}</span>
          <span class="tier-btn-sub">${ts.capacity.toLocaleString()} ${node.type.startsWith('db') ? '单位/s' : 'QPS'}</span>
        </button>
      `;
    }
    html += `</div></div>`;
  }

  // Component-specific controls
  const ctrlAllowed = (key) => {
    if (!level.unlockedControls.includes(key)) return false;
    if (level.firstRunControls?.includes(key) && !firstDone) return false;
    return true;
  };

  if (node.type === 'client' && ctrlAllowed('client_retry')) {
    html += `
      <div class="insp-group">
        <div class="insp-label">客户端重试策略</div>
        <label class="toggle-row">
          <span>超时重试策略</span>
          <select id="cfg-retry-mode">
            <option value="immediate" ${node.config.retryMode === 'immediate' ? 'selected' : ''}>立即重试 (2次)</option>
            <option value="backoff" ${node.config.retryMode === 'backoff' ? 'selected' : ''}>指数退避 + 10%预算</option>
          </select>
        </label>
      </div>
    `;
  }

  if (node.type === 'lb') {
    html += `
      <div class="insp-group">
        <div class="insp-label">负载均衡策略</div>
        <label class="toggle-row">
          <span>健康检查 (1s 探活摘除)</span>
          <input type="checkbox" id="cfg-lb-hc" ${node.config.healthCheck !== false ? 'checked' : ''} />
        </label>
        <label class="toggle-row">
          <span>分发算法</span>
          <select id="cfg-lb-algo">
            <option value="round_robin" ${node.config.algorithm === 'round_robin' ? 'selected' : ''}>轮询 (Round Robin)</option>
            <option value="least_conn" ${node.config.algorithm === 'least_conn' ? 'selected' : ''}>最少连接 (Least Conn)</option>
          </select>
        </label>
      </div>
    `;
  }

  if (node.type === 'app') {
    html += `<div class="insp-group"><div class="insp-label">应用层机制</div>`;
    if (ctrlAllowed('app_conn_reuse')) {
      html += `
        <label class="toggle-row">
          <span>连接复用 (+55% 吞吐)</span>
          <input type="checkbox" id="cfg-app-reuse" ${node.config.connReuse ? 'checked' : ''} />
        </label>`;
    }
    if (ctrlAllowed('app_local_cache')) {
      html += `
        <label class="toggle-row">
          <span>进程内本地缓存 ($0, 占5% CPU)</span>
          <input type="checkbox" id="cfg-app-lc" ${node.config.localCache ? 'checked' : ''} />
        </label>`;
    }
    if (ctrlAllowed('app_read_route')) {
      html += `
        <label class="toggle-row">
          <span>数据库读路由</span>
          <select id="cfg-app-route">
            <option value="primary_only" ${node.config.dbReadRoute === 'primary_only' ? 'selected' : ''}>全部走主库</option>
            <option value="split_random" ${node.config.dbReadRoute === 'split_random' ? 'selected' : ''}>写主读从 (随机)</option>
            <option value="split_sticky" ${node.config.dbReadRoute === 'split_sticky' ? 'selected' : ''}>写主读从 (按userId粘滞)</option>
          </select>
        </label>`;
    }
    if (ctrlAllowed('app_pin_primary')) {
      html += `
        <label class="toggle-row">
          <span>写后粘主窗口 (3s 走主库)</span>
          <input type="checkbox" id="cfg-app-pin" ${(node.config.pinPrimarySec || 0) >= 2 ? 'checked' : ''} />
        </label>`;
    }
    if (ctrlAllowed('app_causal_read')) {
      html += `
        <label class="toggle-row">
          <span>LSN 版本号因果读</span>
          <input type="checkbox" id="cfg-app-causal" ${node.config.causalVersionRead ? 'checked' : ''} />
        </label>`;
    }
    html += `<button type="button" class="tb-btn tb-xs" id="btn-apply-all-apps">[同步配置到全部 App]</button></div>`;
  }

  if (node.type === 'cache') {
    html += `<div class="insp-group"><div class="insp-label">缓存策略配置</div>`;
    html += `
      <label class="toggle-row">
        <span>淘汰策略</span>
        <select id="cfg-cache-evict">
          <option value="lru" ${node.config.eviction === 'lru' ? 'selected' : ''}>LRU 最近最少使用</option>
          <option value="none" ${node.config.eviction === 'none' ? 'selected' : ''}>不淘汰 (写满即拒)</option>
        </select>
      </label>
      <label class="toggle-row">
        <span>写策略</span>
        <select id="cfg-cache-write">
          <option value="cache_aside" ${node.config.writePolicy === 'cache_aside' ? 'selected' : ''}>写后删缓存 (Cache-Aside)</option>
          <option value="write_behind_batch" ${node.config.writePolicy === 'write_behind_batch' ? 'selected' : ''}>改价删缓存 + 计数批量合并写</option>
          <option value="none" ${node.config.writePolicy === 'none' ? 'selected' : ''}>仅依赖 TTL 过期</option>
        </select>
      </label>
      <label class="toggle-row">
        <span>TTL (秒)</span>
        <input type="number" id="cfg-cache-ttl" min="5" max="3600" value="${node.config.ttlSec ?? 45}" style="width:72px;" />
      </label>
    `;
    if (ctrlAllowed('cache_jitter')) {
      html += `
        <label class="toggle-row">
          <span>TTL 随机抖动 (±20%)</span>
          <input type="checkbox" id="cfg-cache-jitter" ${node.config.ttlJitter ? 'checked' : ''} />
        </label>`;
    }
    if (ctrlAllowed('cache_singleflight')) {
      html += `
        <label class="toggle-row">
          <span>单 Key 请求合并 (Singleflight)</span>
          <input type="checkbox" id="cfg-cache-sf" ${node.config.singleflight ? 'checked' : ''} />
        </label>`;
    }
    if (ctrlAllowed('cache_swr')) {
      html += `
        <label class="toggle-row">
          <span>逻辑过期 (SWR 后台刷新)</span>
          <input type="checkbox" id="cfg-cache-swr" ${node.config.swr ? 'checked' : ''} />
        </label>`;
    }
    if (ctrlAllowed('cache_hot_key_salt')) {
      html += `
        <label class="toggle-row">
          <span>热 Key 副本拆分 (k=2)</span>
          <input type="checkbox" id="cfg-cache-salt" ${(node.config.hotKeySalt || 1) >= 2 ? 'checked' : ''} />
        </label>`;
    }
    const lruCleared = isCodeCleared('1-S1');
    if (lruCleared) {
      html += `
        <label class="toggle-row">
          <span>使用我的 Go 实现 [GO · 自实现]</span>
          <input type="checkbox" id="cfg-cache-go-lru" ${node.config.customGoLru ? 'checked' : ''} />
        </label>`;
    }
    html += `<button type="button" class="tb-btn tb-xs tb-go-btn" id="btn-insp-open-go">${lruCleared ? '[编辑 Go 实现 · 1-S1 O(1)]' : '[打开 Go 实现 · 1-S1 手写 LRU]'}</button>`;
    html += `</div>`;
  }

  if (node.type === 'db_primary' && (ctrlAllowed('db_repl_mode') || ctrlAllowed('db_lag_evict'))) {
    html += `<div class="insp-group"><div class="insp-label">主从复制策略</div>`;
    if (ctrlAllowed('db_repl_mode')) {
      html += `
        <label class="toggle-row">
          <span>复制模式</span>
          <select id="cfg-db-repl">
            <option value="async" ${node.config.replicationMode === 'async' ? 'selected' : ''}>异步复制 (Async)</option>
            <option value="semi_sync" ${node.config.replicationMode === 'semi_sync' ? 'selected' : ''}>半同步复制 (Semi-Sync)</option>
            <option value="sync" ${node.config.replicationMode === 'sync' ? 'selected' : ''}>全同步复制 (Sync)</option>
          </select>
        </label>`;
    }
    if (ctrlAllowed('db_lag_evict')) {
      html += `
        <label class="toggle-row">
          <span>滞后从库自动摘除 (&gt;500ms)</span>
          <input type="checkbox" id="cfg-db-evict" ${(node.config.lagEvictMs || 0) > 0 ? 'checked' : ''} />
        </label>`;
    }
    html += `</div>`;
  }

  if (def.removable) {
    html += `<button type="button" class="tb-btn tb-danger" id="btn-del-node">[删除此组件]</button>`;
  }

  elInspectorBody.innerHTML = html;

  // Bind events
  $$('.tier-btn', elInspectorBody).forEach((btn) => {
    btn.addEventListener('click', () => {
      node.tier = btn.dataset.tier;
      onDesignMutated();
    });
  });

  $('#cfg-retry-mode')?.addEventListener('change', (ev) => {
    node.config.retryMode = ev.target.value;
    onDesignMutated();
  });
  $('#cfg-lb-hc')?.addEventListener('change', (ev) => {
    node.config.healthCheck = ev.target.checked;
    onDesignMutated();
  });
  $('#cfg-cache-go-lru')?.addEventListener('change', (ev) => {
    node.config.customGoLru = ev.target.checked;
    onDesignMutated();
  });
  $('#btn-insp-open-go')?.addEventListener('click', () => {
    openCodeBranchPanel();
  });
  $('#cfg-lb-algo')?.addEventListener('change', (ev) => {
    node.config.algorithm = ev.target.value;
    onDesignMutated();
  });
  $('#cfg-app-reuse')?.addEventListener('change', (ev) => {
    node.config.connReuse = ev.target.checked;
    onDesignMutated();
  });
  $('#cfg-app-lc')?.addEventListener('change', (ev) => {
    node.config.localCache = ev.target.checked;
    onDesignMutated();
  });
  $('#cfg-app-route')?.addEventListener('change', (ev) => {
    node.config.dbReadRoute = ev.target.value;
    onDesignMutated();
  });
  $('#cfg-app-pin')?.addEventListener('change', (ev) => {
    node.config.pinPrimarySec = ev.target.checked ? 3 : 0;
    onDesignMutated();
  });
  $('#cfg-app-causal')?.addEventListener('change', (ev) => {
    node.config.causalVersionRead = ev.target.checked;
    onDesignMutated();
  });
  $('#btn-apply-all-apps')?.addEventListener('click', () => {
    for (const a of state.design.nodes) {
      if (a.type === 'app') a.config = JSON.parse(JSON.stringify(node.config));
    }
    onDesignMutated();
  });
  $('#cfg-cache-evict')?.addEventListener('change', (ev) => {
    node.config.eviction = ev.target.value;
    onDesignMutated();
  });
  $('#cfg-cache-write')?.addEventListener('change', (ev) => {
    node.config.writePolicy = ev.target.value;
    onDesignMutated();
  });
  $('#cfg-cache-ttl')?.addEventListener('change', (ev) => {
    node.config.ttlSec = Math.max(5, Number(ev.target.value) || 45);
    onDesignMutated();
  });
  $('#cfg-cache-jitter')?.addEventListener('change', (ev) => {
    node.config.ttlJitter = ev.target.checked;
    onDesignMutated();
  });
  $('#cfg-cache-sf')?.addEventListener('change', (ev) => {
    node.config.singleflight = ev.target.checked;
    onDesignMutated();
  });
  $('#cfg-cache-swr')?.addEventListener('change', (ev) => {
    node.config.swr = ev.target.checked;
    onDesignMutated();
  });
  $('#cfg-cache-salt')?.addEventListener('change', (ev) => {
    node.config.hotKeySalt = ev.target.checked ? 2 : 1;
    onDesignMutated();
  });
  $('#cfg-db-repl')?.addEventListener('change', (ev) => {
    node.config.replicationMode = ev.target.value;
    onDesignMutated();
  });
  $('#cfg-db-evict')?.addEventListener('change', (ev) => {
    node.config.lagEvictMs = ev.target.checked ? 500 : 0;
    onDesignMutated();
  });
  $('#btn-del-node')?.addEventListener('click', () => {
    state.design.nodes = state.design.nodes.filter((n) => n.id !== node.id);
    state.design.edges = state.design.edges.filter((e) => e.from !== node.id && e.to !== node.id);
    state.selected = null;
    onDesignMutated();
  });
}

// ==================== Simulation Playback & Telemetry ====================
function resetKpis() {
  elKpiQps.textContent = '--';
  elKpiP99.textContent = '--';
  elKpiAvail.textContent = '--';
  elKpiViol.textContent = '0';
  elKpiP99.className = 'kpi-val';
  elKpiAvail.className = 'kpi-val';
  elKpiViol.className = 'kpi-val';
  ['#spark-qps', '#spark-p99', '#spark-avail', '#spark-viol'].forEach((id) => {
    $(id).innerHTML = '';
  });
}

function drawSparkline(svgEl, values, color, maxOverride = null) {
  if (!values.length) return;
  const w = 180;
  const h = 26;
  const maxV = maxOverride ?? Math.max(1, ...values);
  const minV = 0;
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(1, values.length - 1)) * w;
      const y = h - 2 - ((Math.min(maxV, v) - minV) / Math.max(1e-6, maxV - minV)) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  svgEl.innerHTML = `<polyline fill="none" stroke="${color}" stroke-width="1.6" points="${pts}" />`;
}

function renderTimelineDecorations(run) {
  const snaps = run.snapshots;
  const maxQps = Math.max(1, ...snaps.map((s) => s.qps));
  const pts = snaps
    .map((s, i) => {
      const x = (i / Math.max(1, snaps.length - 1)) * 100;
      const y = 100 - (s.qps / maxQps) * 80;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  elTlEnvelope.setAttribute('viewBox', '0 0 100 100');
  elTlEnvelope.innerHTML = `<polyline fill="none" stroke="rgba(30,77,123,0.45)" stroke-width="2" points="${pts}" />`;

  elTlMarkers.innerHTML = '';
  for (const s of snaps) {
    if (!s.events.length) continue;
    const m = document.createElement('button');
    m.type = 'button';
    m.className = 'tl-marker';
    m.style.left = `${(s.t / 59) * 100}%`;
    m.textContent = '!';
    m.title = `${s.t}.0s: ${s.events.map((e) => e.label).join(' / ')}`;
    m.addEventListener('click', () => {
      state.playTime = s.t;
      state.mode = 'paused';
      syncFrameUI();
    });
    elTlMarkers.appendChild(m);
  }
}

function syncFrameUI() {
  const level = getLevel();
  const run = state.lastRun;
  if (!run) return;
  const idx = Math.max(0, Math.min(run.snapshots.length - 1, Math.floor(state.playTime)));
  const snapData = run.snapshots[idx];

  elTlRange.value = idx;
  elTlClock.textContent = `${state.playTime.toFixed(1).padStart(4, '0')}s / ${level.durationSec.toFixed(1)}s`;
  elPlayPause.textContent = state.mode === 'playing' ? '[||]' : '[>]';

  elKpiQps.textContent = `${snapData.qps.toLocaleString()} /s`;
  elKpiP99.textContent = `${snapData.p99Ms.toFixed(1)} ms`;
  elKpiP99.className = `kpi-val ${snapData.p99Ms >= level.gates.maxP99Ms ? 'is-bad' : 'is-ok'}`;
  elKpiAvail.textContent = `${snapData.availability.toFixed(2)}%`;
  elKpiAvail.className = `kpi-val ${snapData.availability < level.gates.minAvailability * 100 ? 'is-bad' : 'is-ok'}`;
  elKpiViol.textContent = `${run.totalViolations}`;
  elKpiViol.className = `kpi-val ${run.totalViolations > 0 ? 'is-bad' : 'is-ok'}`;

  const slice = run.snapshots.slice(0, idx + 1);
  drawSparkline($('#spark-qps'), slice.map((s) => s.qps), '#1E4D7B');
  drawSparkline($('#spark-p99'), slice.map((s) => s.p99Ms), snapData.p99Ms >= level.gates.maxP99Ms ? '#C23B22' : '#2E6F4E', Math.max(100, level.gates.maxP99Ms * 2));
  drawSparkline($('#spark-avail'), slice.map((s) => s.availability), snapData.availability < 99.5 ? '#C23B22' : '#2E6F4E', 100);
  drawSparkline($('#spark-viol'), slice.map((s) => s.violations + s.lostWrites), '#C23B22');

  renderCanvas();
  renderTrafficPulses();
  updateSimStatePill();
}

function stopPlayback() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
}

function startPlaybackLoop() {
  stopPlayback();
  lastFrameTs = performance.now();
  const step = (ts) => {
    const dt = Math.min(0.1, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;
    pulsePhase = (pulsePhase + dt * (0.65 + state.speed * 0.12)) % 1;

    if (state.mode === 'playing' && state.lastRun) {
      state.playTime += dt * state.speed;
      if (state.playTime >= state.lastRun.snapshots.length - 1) {
        state.playTime = state.lastRun.snapshots.length - 1;
        state.mode = 'done';
        syncFrameUI();
        return;
      }
      syncFrameUI();
      rafId = requestAnimationFrame(step);
    } else if (state.mode === 'paused') {
      renderTrafficPulses();
    }
  };
  rafId = requestAnimationFrame(step);
}

function checkFirstRunUnlock() {
  const level = getLevel();
  if (!isFirstRunDone(level.id)) {
    markFirstRunDone(level.id);
    for (const p of level.palette) {
      if (p.revealOn === 'firstRun') state.justUnlockedTypes.add(p.type);
    }
    renderPalette();
    renderInspector();
  }
}

function runTrial() {
  const level = getLevel();
  const run = runSimulation(level, state.design, level.seeds.main);
  state.lastRun = run;
  state.playTime = 0;
  state.mode = 'playing';

  checkFirstRunUnlock();
  renderSloList(run);
  renderTimelineDecorations(run);

  elPlayPause.disabled = false;
  elTlRange.disabled = false;

  if (!run.passed && run.failure) {
    elRecapStrip.hidden = false;
    elRecapTag.textContent = `[${run.failure.tag}]`;
    elRecapMsg.textContent = run.failure.message;
    elHintDot.hidden = false;
  } else {
    elRecapStrip.hidden = true;
  }

  renderRunLogs(run, false);
  syncFrameUI();
  startPlaybackLoop();
  checkTutorialAdvance('trial');
}

function runFormalJudge() {
  const level = getLevel();
  const result = judgeDesign(level, state.design);
  state.lastJudge = result;
  state.lastRun = result.representativeRun;
  state.playTime = result.passed ? 59 : (result.representativeRun.failure?.t || 15);
  state.mode = 'done';

  checkFirstRunUnlock();
  renderSloList(result.representativeRun);
  renderTimelineDecorations(result.representativeRun);
  elPlayPause.disabled = false;
  elTlRange.disabled = false;

  if (result.passed) {
    saveClearResult(level.id, result, state.design);
    elProblemTag.hidden = false;
    elRecapStrip.hidden = true;
  } else if (result.representativeRun.failure) {
    elRecapStrip.hidden = false;
    elRecapTag.textContent = `[${result.representativeRun.failure.tag}]`;
    elRecapMsg.textContent = result.representativeRun.failure.message;
    elHintDot.hidden = false;
  }

  renderRunLogs(result.representativeRun, true, result);
  syncFrameUI();
  openSettlementDrawer(result);
  checkTutorialAdvance('judge');
}

// ==================== V4 Settlement & MoneyCurve Drawer ====================
function buildMoneyCurveSvg(level, judgeResult) {
  const pts = [...level.moneyCurve];
  const isCorrectness = level.problemClass === 'correctness';
  const playerY = isCorrectness ? judgeResult.worstViolations : Number(((1 - judgeResult.worstAvailability) * 100).toFixed(2));
  pts.push({
    costUsd: judgeResult.costUsd,
    label: '你的方案',
    badPct: playerY,
    violations: playerY,
    isPlayer: true,
  });

  const maxX = Math.max(...pts.map((p) => p.costUsd)) * 1.12;
  const maxY = Math.max(10, ...pts.map((p) => (isCorrectness ? p.violations : p.badPct))) * 1.15;

  const W = 560;
  const H = 148;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const sx = (x) => padL + (x / maxX) * plotW;
  const sy = (y) => padT + plotH - (y / maxY) * plotH;

  const sortedRef = level.moneyCurve.slice().sort((a, b) => a.costUsd - b.costUsd);
  const poly = sortedRef.map((p) => `${sx(p.costUsd).toFixed(1)},${sy(isCorrectness ? p.violations : p.badPct).toFixed(1)}`).join(' ');

  const circles = pts
    .map((p) => {
      const cx = sx(p.costUsd);
      const cy = sy(isCorrectness ? p.violations : p.badPct);
      const col = p.isPlayer ? '#1E4D7B' : p.highlight ? '#2E6F4E' : '#C23B22';
      const r = p.isPlayer ? 5.5 : 4;
      return `
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${col}" stroke="#FAF6EE" stroke-width="1.8" />
        <text x="${cx.toFixed(1)}" y="${(cy - 8).toFixed(1)}" fill="${col}" font-size="9.5" font-family="JetBrains Mono" font-weight="600" text-anchor="middle">${p.label}</text>
      `;
    })
    .join('');

  return `
    <svg class="money-curve-svg" viewBox="0 0 ${W} ${H}">
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#B8AA92" />
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#B8AA92" />
      <text x="${padL - 6}" y="${padT + 6}" fill="#6B6052" font-size="9" font-family="JetBrains Mono" text-anchor="end">${isCorrectness ? '违例数' : '失败%'}</text>
      <text x="${W - padR}" y="${H - 6}" fill="#6B6052" font-size="9" font-family="JetBrains Mono" text-anchor="end">月成本 ($/mo)</text>
      <polyline fill="none" stroke="rgba(107,96,82,0.45)" stroke-dasharray="3 3" stroke-width="1.5" points="${poly}" />
      ${circles}
    </svg>
  `;
}

function openSettlementDrawer(result) {
  const level = getLevel();
  const nextLevel = LEVELS.find((l) => l.prereqs.includes(level.id) && isLevelUnlocked(l));

  const alertHtml =
    result.passed && result.overSoftBudget
      ? `<div class="cost-alert">
           [超预算通关 · 评级封顶「达标」] 你花了资深参考方案的 ${result.costMultipleVsSenior} 倍（${formatUsd(result.costUsd)} vs ${formatUsd(level.refs.senior.costUsd)}/mo）。试试用一半预算重新打一次！
         </div>`
      : !result.passed && level.problemClass !== 'capacity'
        ? `<div class="cost-alert">
             [${level.problemClassLabel}] 本关不存在硬件平推线，单纯加钱买更大机器无法消除故障。请观察下方成本-效用对照图。
           </div>`
        : '';

  const refRows = [
    level.refs.bruteForce
      ? `<tr><td>平推线 (不计分)</td><td>${formatUsd(level.refs.bruteForce.costUsd)}</td><td>${level.refs.bruteForce.p99Ms} ms</td><td>${level.refs.bruteForce.label}</td></tr>`
      : `<tr><td>平推线</td><td>不存在</td><td>--</td><td>纯加钱无法过关</td></tr>`,
    `<tr><td>入门线 (60分)</td><td>${formatUsd(level.refs.entry.costUsd)}</td><td>${level.refs.entry.p99Ms} ms</td><td>${level.refs.entry.label}</td></tr>`,
    `<tr><td>资深线 (80分)</td><td>${formatUsd(level.refs.senior.costUsd)}</td><td>${level.refs.senior.p99Ms} ms</td><td>${level.refs.senior.label}</td></tr>`,
    `<tr><td>极限线 (100分)</td><td>${formatUsd(level.refs.extreme.costUsd)}</td><td>${level.refs.extreme.p99Ms} ms</td><td>${level.refs.extreme.label}</td></tr>`,
  ].join('');

  const stampText = result.passed ? result.rating : 'REJECTED';
  elSettleBody.innerHTML = `
    <div class="verdict-banner ${result.passed ? 'is-pass' : 'is-fail'}">
      <div>
        <div class="verdict-rating">${result.passed ? `验收通过 · ${result.ratingLabel}` : '正式判题未通过'}</div>
        <div class="verdict-sub">
          3 种子最差值 · 成本 ${formatUsd(result.costUsd)}/mo · p99 ${result.worstP99Ms.toFixed(1)}ms · 可用率 ${(result.worstAvailability * 100).toFixed(2)}% · 违例 ${result.worstViolations}
        </div>
        <div class="verdict-score-line">综合得分：${result.passed ? `${result.composite} / 100` : '--'}</div>
      </div>
      <div class="verdict-stamp ${result.passed ? 'is-pass' : 'is-fail'}">${stampText}</div>
    </div>

    ${alertHtml}

    <div class="insp-group">
      <div class="insp-label">四条参考线对照</div>
      <table class="ref-table">
        <thead><tr><th>档位</th><th>月成本</th><th>参考 p99</th><th>架构要点</th></tr></thead>
        <tbody>${refRows}</tbody>
      </table>
    </div>

    <div class="money-curve-box">
      <div class="insp-label" style="margin-bottom:6px;">成本 vs 故障对照曲线 (moneyCurve)</div>
      ${buildMoneyCurveSvg(level, result)}
    </div>

    <div class="cost-row" style="font-size:11.5px;color:var(--text-muted);">
      <span>${level.ddia}</span>
      <span>高频面试：${level.interview}</span>
    </div>

    <div class="settle-actions">
      ${result.passed && nextLevel ? `<button type="button" class="tb-btn tb-primary" id="btn-next-level">[继续下一关: ${nextLevel.code} ${nextLevel.name} -&gt;]</button>` : ''}
      <button type="button" class="tb-btn" id="btn-stay-opt">[留在当前关优化成本]</button>
      <button type="button" class="tb-btn tb-ghost" id="btn-open-dag-from-settle">[打开章节关卡图]</button>
    </div>
  `;

  elSettleDrawer.hidden = false;

  $('#btn-next-level')?.addEventListener('click', () => {
    elSettleDrawer.hidden = true;
    loadLevel(nextLevel.id, !!nextLevel.serialParent);
  });
  $('#btn-stay-opt')?.addEventListener('click', () => {
    elSettleDrawer.hidden = true;
  });
  $('#btn-open-dag-from-settle')?.addEventListener('click', () => {
    elSettleDrawer.hidden = true;
    openDagModal();
  });
}

// ==================== Tiered Hints Drawer ====================
function renderHintsDrawer() {
  const level = getLevel();
  const shown = level.hints.slice(0, Math.max(1, state.revealedHintLevel));
  const hasMore = shown.length < level.hints.length;

  elHintBody.innerHTML = `
    <div style="font-size:12px;color:var(--text-muted);line-height:1.5;">
      分级提示不扣分：L1 定位瓶颈 -> L2 揭示机制 -> L3 给出做法。
    </div>
    ${shown
      .map(
        (h) => `
      <div class="hint-card">
        <div class="hint-card-head">${h.title}</div>
        <div class="hint-card-text">${h.text}</div>
      </div>`
      )
      .join('')}
    ${hasMore ? `<button type="button" class="tb-btn" id="btn-more-hint">[展开下一级提示 L${shown.length + 1}]</button>` : ''}
  `;

  $('#btn-more-hint')?.addEventListener('click', () => {
    state.revealedHintLevel = Math.min(level.hints.length, Math.max(1, state.revealedHintLevel) + 1);
    renderHintsDrawer();
  });
}

// ==================== V2 Chapter 1 DAG Modal ====================
function openDagModal() {
  const progress = getProgress();
  const svg = $('#dag-edges');
  const container = $('#dag-nodes');
  svg.innerHTML = '';
  container.innerHTML = '';

  const byId = new Map(LEVELS.map((l) => [l.id, l]));

  // Draw DAG edges
  for (const l of LEVELS) {
    for (const pid of l.prereqs) {
      const p = byId.get(pid);
      if (!p) continue;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const p1 = { x: p.dagPos.x + 148, y: p.dagPos.y + 38 };
      const p2 = { x: l.dagPos.x, y: l.dagPos.y + 38 };
      line.setAttribute('d', makeBezier(p1, p2));
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', progress.cleared[pid] ? '#2E6F4E' : '#B8AA92');
      line.setAttribute('stroke-width', '2');
      svg.appendChild(line);
    }
  }

  for (const l of LEVELS) {
    const unlocked = isLevelUnlocked(l, progress);
    const cleared = progress.cleared[l.id];
    const div = document.createElement('div');
    div.className = `dag-node ${l.id === state.levelId ? 'is-current' : ''} ${cleared ? 'is-cleared' : ''} ${!unlocked ? 'is-locked' : ''}`;
    div.style.left = `${l.dagPos.x}px`;
    div.style.top = `${l.dagPos.y}px`;
    div.innerHTML = `
      <div class="dag-node-code">
        <span>${l.code}</span>
        <span>${cleared ? `[${cleared.ratingLabel}]` : unlocked ? '[已解锁]' : '[未解锁]'}</span>
      </div>
      <div class="dag-node-name">${l.name}</div>
      <div class="dag-node-meta">${cleared ? `最佳 ${formatUsd(cleared.bestCostUsd)}/mo` : `预算 ${formatUsd(l.budget.amount)}/mo`}</div>
    `;
    if (unlocked) {
      div.addEventListener('click', () => {
        elDagModal.hidden = true;
        loadLevel(l.id, false);
      });
    }
    container.appendChild(div);
  }

  // Render Layer 2 Go Code Branch node (1-S1) hung below 1-2
  const parent12 = byId.get('1-2');
  if (parent12) {
    const goX = parent12.dagPos.x;
    const goY = 250;
    const goCleared = isCodeCleared('1-S1', progress);
    const goLine = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    goLine.setAttribute('d', `M ${parent12.dagPos.x + 74} ${parent12.dagPos.y + 72} L ${goX + 74} ${goY}`);
    goLine.setAttribute('fill', 'none');
    goLine.setAttribute('stroke', goCleared ? '#2E6F4E' : '#1E4D7B');
    goLine.setAttribute('stroke-width', '2');
    goLine.setAttribute('stroke-dasharray', '4 4');
    svg.appendChild(goLine);

    const goDiv = document.createElement('div');
    goDiv.className = `dag-node is-code-branch ${goCleared ? 'is-cleared' : ''}`;
    goDiv.style.left = `${goX}px`;
    goDiv.style.top = `${goY}px`;
    goDiv.innerHTML = `
      <div class="dag-node-code">
        <span>1-S1 GO</span>
        <span>${goCleared ? '[O(1) 通过]' : '[代码支线]'}</span>
      </div>
      <div class="dag-node-name">手写 LRU 缓存</div>
      <div class="dag-node-meta">永不阻塞主线 · 解锁自实现</div>
    `;
    goDiv.addEventListener('click', () => {
      elDagModal.hidden = true;
      if (state.levelId !== '1-2') loadLevel('1-2', false);
      openCodeBranchPanel();
    });
    container.appendChild(goDiv);
  }

  elDagModal.hidden = false;
}

// ==================== Global Event Bindings ====================
$('#btn-trial').addEventListener('click', runTrial);
$('#btn-judge').addEventListener('click', runFormalJudge);
$('#btn-reset').addEventListener('click', () => loadLevel(state.levelId, false));

$('#btn-chapter-dag').addEventListener('click', openDagModal);
$('#dag-close').addEventListener('click', () => {
  elDagModal.hidden = true;
});

$('#btn-hint').addEventListener('click', () => {
  elHintDrawer.hidden = !elHintDrawer.hidden;
  if (!elHintDrawer.hidden) {
    if (state.revealedHintLevel === 0) state.revealedHintLevel = 1;
    renderHintsDrawer();
  }
});
$('#hint-close').addEventListener('click', () => {
  elHintDrawer.hidden = true;
});
$('#settle-close').addEventListener('click', () => {
  elSettleDrawer.hidden = true;
});

$('#origin-inherit').addEventListener('change', (ev) => {
  if (ev.target.checked) loadLevel(state.levelId, true);
});
$('#origin-standard').addEventListener('change', (ev) => {
  if (ev.target.checked) loadLevel(state.levelId, false);
});

elPlayPause.addEventListener('click', () => {
  if (!state.lastRun) return;
  if (state.mode === 'playing') {
    state.mode = 'paused';
    syncFrameUI();
  } else {
    if (state.playTime >= state.lastRun.snapshots.length - 1) state.playTime = 0;
    state.mode = 'playing';
    syncFrameUI();
    startPlaybackLoop();
  }
});

$$('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.speed = Number(btn.dataset.speed);
    $$('.speed-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

elTlRange.addEventListener('input', (ev) => {
  if (!state.lastRun) return;
  state.playTime = Number(ev.target.value);
  state.mode = 'paused';
  syncFrameUI();
});

elRecapJump.addEventListener('click', () => {
  if (!state.lastRun?.failure) return;
  state.playTime = state.lastRun.failure.t;
  state.mode = 'paused';
  syncFrameUI();
});

// Canvas background click deselect & drag-drop from palette
elCanvasStage.addEventListener('click', () => {
  if (state.selected) {
    state.selected = null;
    renderCanvas();
    renderInspector();
  }
});
elCanvasStage.addEventListener('dragover', (ev) => ev.preventDefault());
elCanvasStage.addEventListener('drop', (ev) => {
  ev.preventDefault();
  try {
    const data = JSON.parse(ev.dataTransfer.getData('text/plain'));
    const rect = elCanvasStage.getBoundingClientRect();
    addComponent(data.type, data.tier, ev.clientX - rect.left, ev.clientY - rect.top);
  } catch {
    // ignore
  }
});

// Keyboard Delete to remove selected node/edge
addEventListener('keydown', (ev) => {
  if (ev.key === 'Delete' || ev.key === 'Backspace') {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (state.selected?.kind === 'edge') {
      state.design.edges = state.design.edges.filter((e) => e.id !== state.selected.id);
      state.selected = null;
      onDesignMutated();
    } else if (state.selected?.kind === 'node') {
      const n = state.design.nodes.find((x) => x.id === state.selected.id);
      if (n && COMPONENT_TYPES[n.type]?.removable) {
        state.design.nodes = state.design.nodes.filter((x) => x.id !== n.id);
        state.design.edges = state.design.edges.filter((e) => e.from !== n.id && e.to !== n.id);
        state.selected = null;
        onDesignMutated();
      }
    }
  }
});

// ==================== Interactive Onboarding Tutorial (6 Steps) ====================
const TUTORIAL_DONE_KEY = 'tradeoff:tutorial:done:v1';
const elTutorialBar = $('#tutorial-bar');
const elTutStepBadge = $('#tut-step-badge');
const elTutText = $('#tut-text');
const elTutNext = $('#tut-next');
const elTutSkip = $('#tut-skip');
const elBtnTutorial = $('#btn-tutorial');

const tutorial = {
  active: false,
  step: 0,
};

const TUTORIAL_STEPS = [
  {
    text: '<strong>第 1 步 · 先看它怎么崩</strong>：别急着改架构，先点上方 <strong>[&gt; 试跑]</strong>，亲眼看看这台 $50 一体机在早高峰和 35s 重启时是怎么崩溃的。',
    focus: '#btn-trial',
  },
  {
    text: '<strong>第 2 步 · 拆掉单点瓶颈</strong>：10s 过载、35s 单机重启全站断网！现在左侧已解锁「负载均衡」。先点中画布上的 <strong>box-1</strong>，按键盘 <strong>Delete</strong>（或在右侧点删除）拆掉一体机。',
    focus: '#palette-list',
  },
  {
    text: '<strong>第 3 步 · 摆放分离架构</strong>：点击或拖入左侧组件，在画布摆出 <strong>1 台负载均衡 (LB)</strong> + <strong>至少 2 台应用服务器 (App)</strong> + <strong>1 台数据库主库 (DB-M)</strong>。节点可自由拖拽摆放。',
    focus: '#palette-list',
  },
  {
    text: '<strong>第 4 步 · 拖拽端口连线</strong>：按住节点<strong>右侧圆点</strong>拖到下游节点松手即可连线！请按 <strong>Client → LB → 每台 App → DB主库</strong> 全部连通（点连线可剪断或加延迟）。',
    focus: '#canvas-stage',
  },
  {
    text: '<strong>第 5 步 · 调规格与控预算</strong>：点击画布上任意节点，在右侧检查器调整规格（如 DB-M、LB 健康检查）。算一笔账：单台 App 重启时，剩余 App 能否扛住 1,500 QPS 且总价 ≤ $450？',
    focus: '#budget-meter',
  },
  {
    text: '<strong>第 6 步 · 提交正式判题</strong>：架构就绪！点击上方 <strong>[&gt;&gt; 正式判题]</strong> 用 3 组随机种子验收。超预算也能过关（拿「达标」），预算内低延迟可盖「资深 / 极限」朱砂印章！',
    focus: '#btn-judge',
  },
];

function clearTutorialFocus() {
  $$('.is-tut-focus').forEach((el) => el.classList.remove('is-tut-focus'));
}

function renderTutorial() {
  clearTutorialFocus();
  if (!tutorial.active) {
    elTutorialBar.hidden = true;
    return;
  }
  const s = TUTORIAL_STEPS[tutorial.step];
  if (!s) {
    closeTutorial(true);
    return;
  }
  elTutorialBar.hidden = false;
  elTutStepBadge.textContent = `新手引导 ${tutorial.step + 1}/${TUTORIAL_STEPS.length}`;
  elTutText.innerHTML = s.text;
  elTutNext.textContent = tutorial.step === TUTORIAL_STEPS.length - 1 ? '[完成]' : '[下一步]';
  if (s.focus) {
    const target = $(s.focus);
    if (target) target.classList.add('is-tut-focus');
  }
}

function openTutorial(step = 0) {
  tutorial.active = true;
  tutorial.step = step;
  renderTutorial();
}

function closeTutorial(markDone = true) {
  tutorial.active = false;
  clearTutorialFocus();
  elTutorialBar.hidden = true;
  if (markDone) {
    try {
      localStorage.setItem(TUTORIAL_DONE_KEY, '1');
    } catch {
      // ignore
    }
  }
}

function hasBasicDistributedTopology() {
  if (!state.design) return false;
  const nodes = state.design.nodes;
  const hasLb = nodes.some((n) => n.type === 'lb');
  const appCount = nodes.filter((n) => n.type === 'app').length;
  const hasDb = nodes.some((n) => n.type === 'db_primary');
  return hasLb && appCount >= 2 && hasDb;
}

function isBasicTopologyWired() {
  if (!hasBasicDistributedTopology()) return false;
  const byId = new Map(state.design.nodes.map((n) => [n.id, n]));
  const edges = state.design.edges.filter((e) => !e.cut);
  const clientToLb = edges.some((e) => byId.get(e.from)?.type === 'client' && byId.get(e.to)?.type === 'lb');
  const lbToApps = new Set(
    edges.filter((e) => byId.get(e.from)?.type === 'lb' && byId.get(e.to)?.type === 'app').map((e) => e.to)
  );
  const appsToDb = new Set(
    edges.filter((e) => byId.get(e.from)?.type === 'app' && byId.get(e.to)?.type === 'db_primary').map((e) => e.from)
  );
  let connectedApps = 0;
  for (const id of lbToApps) {
    if (appsToDb.has(id)) connectedApps++;
  }
  return clientToLb && connectedApps >= 2;
}

function checkTutorialAdvance(trigger) {
  if (!tutorial.active) return;
  if (tutorial.step === 0 && trigger === 'trial') {
    tutorial.step = 1;
    renderTutorial();
  } else if (tutorial.step === 1 && (!state.design.nodes.some((n) => n.type === 'box') || hasBasicDistributedTopology())) {
    tutorial.step = hasBasicDistributedTopology() ? 3 : 2;
    renderTutorial();
  } else if (tutorial.step === 2 && hasBasicDistributedTopology()) {
    tutorial.step = isBasicTopologyWired() ? 4 : 3;
    renderTutorial();
  } else if (tutorial.step === 3 && isBasicTopologyWired()) {
    tutorial.step = 4;
    renderTutorial();
  } else if (tutorial.step === 4 && trigger === 'select_node' && state.selected?.id && state.selected.id !== 'client-1') {
    tutorial.step = 5;
    renderTutorial();
  } else if (trigger === 'judge') {
    closeTutorial(true);
  }
}

elBtnTutorial?.addEventListener('click', () => {
  if (tutorial.active) closeTutorial(false);
  else openTutorial(0);
});
elTutNext?.addEventListener('click', () => {
  if (tutorial.step >= TUTORIAL_STEPS.length - 1) closeTutorial(true);
  else {
    tutorial.step++;
    renderTutorial();
  }
});
elTutSkip?.addEventListener('click', () => closeTutorial(true));

// ==================== Right Panel Tabs & Runtime Diagnostic Log ====================
function switchRightTab(tab) {
  const isLogs = tab === 'logs';
  elRtabInspector?.classList.toggle('is-active', !isLogs);
  elRtabLogs?.classList.toggle('is-active', isLogs);
  if (elPaneInspector) elPaneInspector.hidden = isLogs;
  if (elPaneLogs) elPaneLogs.hidden = !isLogs;
}
elRtabInspector?.addEventListener('click', () => switchRightTab('inspector'));
elRtabLogs?.addEventListener('click', () => switchRightTab('logs'));

function renderRunLogs(run, isFormal = false, judgeResult = null) {
  if (!elRunLogBody || !run) return;
  const entries = [];
  const level = getLevel();
  const snaps = run.snapshots || [];

  entries.push({
    t: 0,
    level: 'info',
    tag: isFormal ? 'JUDGE' : 'TRIAL',
    msg: `${isFormal ? '正式判题 (3 种子)' : '试跑 (主种子)'} 启动 · 节点 ${state.design.nodes.length} 台 · 月成本 ${formatUsd(run.costUsd)}/mo`,
  });

  let prevQps = snaps[0]?.qps || 0;
  const seenOverload = new Set();
  const seenDown = new Set();
  let seenViol = false;

  for (const s of snaps) {
    if (s.t > 0 && Math.abs(s.qps - prevQps) >= Math.max(300, prevQps * 0.45)) {
      entries.push({
        t: s.t,
        level: 'info',
        tag: 'TRAFFIC',
        msg: `流量变化：${prevQps.toLocaleString()} -> ${s.qps.toLocaleString()} QPS`,
      });
      prevQps = s.qps;
    }

    for (const ev of s.events || []) {
      entries.push({
        t: s.t,
        level: ev.type === 'violation' || ev.type === 'fault' ? 'err' : 'warn',
        tag: ev.type === 'violation' ? 'VIOLATION' : 'FAULT',
        msg: ev.label,
      });
    }

    for (const [nid, nm] of Object.entries(s.nodeMetrics || {})) {
      if (nm.status === 'down' && !seenDown.has(nid)) {
        seenDown.add(nid);
        entries.push({
          t: s.t,
          level: 'err',
          tag: 'NODE DOWN',
          nodeId: nid,
          msg: `${nid} 离线（${nm.note || '宕机/重启'}），其余节点需接管流量`,
        });
      } else if (nm.status === 'overload' && !seenOverload.has(nid)) {
        seenOverload.add(nid);
        entries.push({
          t: s.t,
          level: 'err',
          tag: 'OVERLOAD',
          nodeId: nid,
          msg: `${nid} 过载：利用率 ${Math.round(nm.util * 100)}%（吞吐 ${nm.qps.toLocaleString()} QPS，积压 ${nm.queueDepth}）`,
        });
      }
    }

    if (!seenViol && (s.violations > 0 || s.lostWrites > 0)) {
      seenViol = true;
      entries.push({
        t: s.t,
        level: 'err',
        tag: 'INVARIANT',
        msg: `首次检测到一致性违例/丢写（当秒违例 ${s.violations}，丢写 ${s.lostWrites}）`,
      });
    }
  }

  if (run.failure) {
    entries.push({
      t: run.failure.t || 0,
      level: 'err',
      tag: run.failure.tag,
      msg: run.failure.message,
    });
  }

  // Surface real DES single-request violation traces (up to 4 representative samples)
  if (Array.isArray(run.traces) && run.traces.length > 0) {
    const shown = [];
    const seenKinds = { RYW: 0, MONOTONIC: 0 };
    for (const tr of run.traces) {
      const k = tr.kind || 'RYW';
      if ((seenKinds[k] || 0) < 2 && shown.length < 4) {
        seenKinds[k] = (seenKinds[k] || 0) + 1;
        shown.push(tr);
      }
    }
    for (const tr of shown) {
      const desc =
        tr.kind === 'RYW'
          ? `用户#${tr.userId} 写入 v${tr.expectedLsn} 后读到 ${tr.nodeId} 旧版本 v${tr.actualLsn} (lag ${tr.lagMs}ms)`
          : `用户#${tr.userId} 已见 v${tr.expectedLsn} 后落到 ${tr.nodeId} 退回 v${tr.actualLsn} (lag ${tr.lagMs}ms)`;
      entries.push({
        t: tr.t,
        level: 'err',
        tag: `TRACE · ${tr.kind}`,
        nodeId: tr.nodeId,
        msg: `${desc}\n路径: ${tr.path}`,
      });
    }
  }

  const failedGates = (run.gateResults || []).filter((g) => !g.pass);
  if (failedGates.length > 0) {
    entries.push({
      t: snaps.length - 1,
      level: 'err',
      tag: 'FAIL SUMMARY',
      msg: `未达标红线 (${failedGates.length})：` + failedGates.map((g) => `${g.label} [实测 ${g.actual}]`).join('；'),
    });
  } else {
    entries.push({
      t: snaps.length - 1,
      level: 'ok',
      tag: 'ALL PASS',
      msg: judgeResult
        ? `全部 3 种子通过！评级 [${judgeResult.ratingLabel}] · p99 ${judgeResult.worstP99Ms.toFixed(1)}ms · 可用率 ${(judgeResult.worstAvailability * 100).toFixed(2)}%`
        : `主种子全部 SLO 红线通过（p99 ${run.p99Ms.toFixed(1)}ms，可用率 ${(run.availability * 100).toFixed(2)}%），可提交正式判题。`,
    });
  }

  const errCount = entries.filter((e) => e.level === 'err').length;
  if (elLogBadge) {
    elLogBadge.hidden = errCount === 0;
    elLogBadge.textContent = String(errCount);
  }

  elRunLogBody.innerHTML = '';
  for (const item of entries) {
    const div = document.createElement('div');
    div.className = `log-entry ${item.level === 'err' ? 'is-err' : item.level === 'warn' ? 'is-warn' : item.level === 'ok' ? 'is-ok' : ''}`;
    const safeMsg = String(item.msg).replace(/\n/g, '<br>');
    div.innerHTML = `
      <div class="log-entry-head">
        <span class="log-tag">[${item.tag}]</span>
        <span class="log-t">${String(Math.floor(item.t)).padStart(2, '0')}.0s 跳转</span>
      </div>
      <div class="log-msg">${safeMsg}</div>
    `;
    div.addEventListener('click', () => {
      state.playTime = Math.min(snaps.length - 1, Math.max(0, Math.floor(item.t)));
      state.mode = 'paused';
      if (item.nodeId && state.design.nodes.some((n) => n.id === item.nodeId)) {
        state.selected = { kind: 'node', id: item.nodeId };
        renderCanvas();
      }
      syncFrameUI();
    });
    elRunLogBody.appendChild(div);
  }

  // 试跑失败时自动切换到日志 Tab，让玩家一眼看清为什么过不了关
  if (!run.passed && !isFormal) {
    switchRightTab('logs');
  }
}

// ==================== Custom Clean Codex Context Menu (Disable Browser Right-Click) ====================
function closeCtxMenu() {
  if (elCtxMenu) elCtxMenu.hidden = true;
}

function openCtxMenu(clientX, clientY, title, items) {
  if (!elCtxMenu) return;
  const rect = elCanvasStage.getBoundingClientRect();
  elCtxMenu.innerHTML = `<div class="ctx-title">${title}</div>`;
  for (const it of items) {
    if (it.sep) {
      const sep = document.createElement('div');
      sep.className = 'ctx-sep';
      elCtxMenu.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ctx-item ${it.danger ? 'is-danger' : ''}`;
    btn.innerHTML = `<span>${it.label}</span>${it.hint ? `<span style="color:var(--text-dim);font-size:10px">${it.hint}</span>` : ''}`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeCtxMenu();
      it.onClick();
    });
    elCtxMenu.appendChild(btn);
  }

  elCtxMenu.hidden = false;
  const x = Math.min(rect.width - 185, Math.max(8, clientX - rect.left));
  const y = Math.min(rect.height - elCtxMenu.offsetHeight - 8, Math.max(8, clientY - rect.top));
  elCtxMenu.style.left = `${x}px`;
  elCtxMenu.style.top = `${y}px`;
}

addEventListener('pointerdown', (ev) => {
  if (elCtxMenu && !elCtxMenu.hidden && !ev.target.closest('#ctx-menu')) {
    closeCtxMenu();
  }
});

// 拦截整个工作台原生右键菜单，并在画布内弹出羊皮纸快捷菜单
$('.app-shell')?.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  if (!ev.target.closest('#canvas-stage')) {
    closeCtxMenu();
    return;
  }

  const nodeEl = ev.target.closest('.topo-node');
  if (nodeEl) {
    const n = state.design.nodes.find((x) => x.id === nodeEl.dataset.id);
    if (!n) return;
    const def = COMPONENT_TYPES[n.type];
    state.selected = { kind: 'node', id: n.id };
    $$('.topo-node.is-selected', elNodesLayer).forEach((el) => el.classList.remove('is-selected'));
    nodeEl.classList.add('is-selected');
    switchRightTab('inspector');
    renderInspector();

    const items = [];
    if (def?.creatable) {
      items.push({
        label: '复制同规格节点',
        hint: `+${formatUsd(getNodeMonthlyCost(n))}`,
        onClick: () => addComponent(n.type, n.tier, n.x + 24, n.y + 84),
      });
    }
    items.push({
      label: '断开该节点全部连线',
      onClick: () => {
        state.design.edges = state.design.edges.filter((e) => e.from !== n.id && e.to !== n.id);
        onDesignMutated();
      },
    });
    if (def?.removable) {
      items.push({ sep: true });
      items.push({
        label: '删除此节点',
        hint: 'Del',
        danger: true,
        onClick: () => {
          state.design.nodes = state.design.nodes.filter((x) => x.id !== n.id);
          state.design.edges = state.design.edges.filter((e) => e.from !== n.id && e.to !== n.id);
          state.selected = null;
          onDesignMutated();
        },
      });
    }
    openCtxMenu(ev.clientX, ev.clientY, `节点 · ${n.id}`, items);
    return;
  }

  const edgeGroup = ev.target.closest('g[data-edge-id]');
  if (edgeGroup) {
    const edge = state.design.edges.find((e) => e.id === edgeGroup.dataset.edgeId);
    if (!edge) return;
    openCtxMenu(ev.clientX, ev.clientY, `链路 · ${edge.from} -> ${edge.to}`, [
      {
        label: edge.cut ? '恢复此网线' : '剪断此网线 (故障注入)',
        onClick: () => {
          edge.cut = !edge.cut;
          onDesignMutated();
        },
      },
      {
        label: edge.extraLagMs > 0 ? '清除注入延迟' : '注入 +150ms 网络延迟',
        onClick: () => {
          edge.extraLagMs = edge.extraLagMs > 0 ? 0 : 150;
          onDesignMutated();
        },
      },
      { sep: true },
      {
        label: '删除此连线',
        hint: 'Del',
        danger: true,
        onClick: () => {
          state.design.edges = state.design.edges.filter((e) => e.id !== edge.id);
          state.selected = null;
          onDesignMutated();
        },
      },
    ]);
    return;
  }

  // 空白画布右键：快速添加当前已解锁组件
  const level = getLevel();
  const rect = elCanvasStage.getBoundingClientRect();
  const dropX = ev.clientX - rect.left;
  const dropY = ev.clientY - rect.top;
  const firstRunDone = isFirstRunDone(level.id);
  const availItems = level.palette
    .filter((p) => p.revealOn !== 'firstRun' || firstRunDone)
    .map((p) => {
      const def = COMPONENT_TYPES[p.type];
      const spec = getTierSpec(p.type, p.defaultTier);
      return {
        label: `+ 添加 ${def.name}`,
        hint: `${spec.label} · ${formatUsd(spec.price)}`,
        onClick: () => addComponent(p.type, p.defaultTier, dropX, dropY),
      };
    });
  if (availItems.length) {
    openCtxMenu(ev.clientX, ev.clientY, '画布快捷添加', availItems);
  }
});

// ==================== V5 Layer 2 Go Code Branch (1-S1 LRU) ====================
const elCodePanel = $('#code-split-panel');
const elCodeBrief = $('#code-brief-strip');
const elCodeGutter = $('#code-gutter');
const elCodeTextarea = $('#code-textarea');
const elCodeSummary = $('#code-result-summary');
const elCodeMetrics = $('#code-metrics-row');
const elCodeTests = $('#code-tests-list');
const elBtnGoBranch = $('#btn-open-go-branch');

function syncGoBranchBadge() {
  if (!elBtnGoBranch) return;
  const cleared = isCodeCleared('1-S1');
  elBtnGoBranch.classList.toggle('is-cleared', cleared);
  elBtnGoBranch.textContent = cleared ? '[GO · 1-S1 已通关]' : '[GO · 1-S1 LRU]';
}

function updateCodeGutter() {
  if (!elCodeTextarea || !elCodeGutter) return;
  const lineCount = Math.max(1, elCodeTextarea.value.split('\n').length);
  let nums = '';
  for (let i = 1; i <= lineCount; i++) nums += `${i}\n`;
  elCodeGutter.textContent = nums;
}

function openCodeBranchPanel() {
  if (!elCodePanel) return;
  elCodeBrief.textContent = GO_QUEST_1_S1.brief;
  const saved = getSavedCodeDraft('1-S1');
  elCodeTextarea.value = saved || GO_LRU_TEMPLATE;
  updateCodeGutter();
  elCodePanel.hidden = false;
}

function closeCodeBranchPanel() {
  if (elCodePanel) elCodePanel.hidden = true;
}

elCodeTextarea?.addEventListener('input', () => {
  updateCodeGutter();
  saveCodeDraft('1-S1', elCodeTextarea.value);
});
elCodeTextarea?.addEventListener('scroll', () => {
  if (elCodeGutter) elCodeGutter.scrollTop = elCodeTextarea.scrollTop;
});
elCodeTextarea?.addEventListener('keydown', (ev) => {
  if (ev.key === 'Tab') {
    ev.preventDefault();
    const s = elCodeTextarea.selectionStart;
    const e = elCodeTextarea.selectionEnd;
    elCodeTextarea.value = elCodeTextarea.value.slice(0, s) + '\t' + elCodeTextarea.value.slice(e);
    elCodeTextarea.selectionStart = elCodeTextarea.selectionEnd = s + 1;
    updateCodeGutter();
    saveCodeDraft('1-S1', elCodeTextarea.value);
  }
});

$('#btn-open-go-branch')?.addEventListener('click', openCodeBranchPanel);
$('#btn-code-close')?.addEventListener('click', closeCodeBranchPanel);
$('#btn-code-reset')?.addEventListener('click', () => {
  elCodeTextarea.value = GO_LRU_TEMPLATE;
  updateCodeGutter();
  saveCodeDraft('1-S1', elCodeTextarea.value);
});
$('#btn-code-ref')?.addEventListener('click', () => {
  elCodeTextarea.value = GO_LRU_REFERENCE;
  updateCodeGutter();
  saveCodeDraft('1-S1', elCodeTextarea.value);
});
$('#btn-code-run')?.addEventListener('click', () => {
  const src = elCodeTextarea.value;
  saveCodeDraft('1-S1', src);
  const res = judgeGoLru(src);

  elCodeSummary.className = `code-result-summary ${res.passed ? 'is-pass' : 'is-fail'}`;
  elCodeSummary.textContent = res.summary;

  if (res.avgSteps > 0) {
    elCodeMetrics.hidden = false;
    elCodeMetrics.innerHTML = `
      <div class="code-metric-pill ${res.passed ? 'is-good' : 'is-bad'}">
        <span class="cm-k">算法复杂度</span>
        <span class="cm-v">${res.complexity}</span>
      </div>
      <div class="code-metric-pill ${res.passed ? 'is-good' : 'is-bad'}">
        <span class="cm-k">step-v1 均摊步数</span>
        <span class="cm-v">${res.avgSteps} steps/op</span>
      </div>
      <div class="code-metric-pill ${res.passed ? 'is-good' : 'is-bad'}">
        <span class="cm-k">单次缓存耗时</span>
        <span class="cm-v">${res.cacheLatencyMs} ms</span>
      </div>
      <div class="code-metric-pill ${res.passed ? 'is-good' : 'is-bad'}">
        <span class="cm-k">接入 1-2 全链路 p99</span>
        <span class="cm-v">${res.simP99Ms.toFixed(1)} ms</span>
      </div>
    `;
  } else {
    elCodeMetrics.hidden = true;
  }

  elCodeTests.innerHTML = (res.tests || [])
    .map(
      (t) => `
      <li class="code-test-row ${t.pass ? '' : 'is-fail'}">
        <span>[${t.pass ? 'PASS' : 'FAIL'}] ${t.name}</span>
        <span class="code-test-detail">${t.detail}</span>
      </li>`
    )
    .join('');

  if (res.passed) {
    saveCodeClear('1-S1', src, res);
    syncGoBranchBadge();
    renderInspector();
  }
});

// Boot
syncGoBranchBadge();
loadLevel(state.levelId, false);
if (state.levelId === '1-1' && !localStorage.getItem(TUTORIAL_DONE_KEY)) {
  openTutorial(0);
}
