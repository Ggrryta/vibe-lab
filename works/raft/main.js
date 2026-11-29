import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './style.css';
import { initWork } from '../../src/shared/transition.js';
import { mountTechDrawer } from '../../src/shared/techDrawer.js';
import { createRaftCluster } from './raftEngine.js';

initWork('raft');

const coverMode = new URLSearchParams(location.search).has('cover');
if (coverMode) {
  document.body.classList.add('ui-hidden');
  const style = document.createElement('style');
  style.textContent = `.topbar, .telemetry-panel, .stage-legend, .node-action-bar, .control-dock { display: none !important; } .workspace { grid-template-columns: 1fr !important; height: 100vh !important; }`;
  document.head.appendChild(style);
}

mountTechDrawer({
  kicker: 'ENGINEERING BREAKDOWN · WORK 02',
  title: 'Raft Consensus · 分布式一致性与脑裂自愈引擎',
  accent: '#ffb800',
  position: 'bottom: 18px; right: 20px;',
  tags: ['MIT 6.824 Raft', 'Leader Election 选举安全', 'Log Matching 日志匹配', 'Split-Brain 脑裂自愈'],
  metrics: [
    { value: '2f + 1', label: '拜占庭外容错多数派 Quorum' },
    { value: '100% 确定性', label: '单线程事件步进仿真内核' },
    { value: 'Zero Dirty Commit', label: '少数派分区未提交日志自动回滚' },
  ],
  architecture: `[Client Write: SET k=v]
       │
       ▼
[Leader 节点 (Term T)] ──1. 追加本地 Uncommitted 日志──► [Log Slot #N]
       │
       ├──2. 并发广播 AppendEntries(prevIdx, prevTerm, entries, commitIdx)
       │        ├─► (若跨越网络分区防火墙) ──► 丢包拦截 / 少数派无法凑齐 Quorum
       │        └─► Follower 校验 prevLog ──► 截断冲突脏日志 & 追加新日志
       │
       ◄──3. 收到多数派 (≥ 3/5) ACK 确认
       │
       ▼
[推进 commitIndex = N] ──► 状态机应用 & 下轮心跳通知所有 Follower 提交`,
  points: [
    {
      heading: '1. 为什么发生网络分区（脑裂）时会出现两个 Leader，但数据不会不一致？',
      body: '当 5 节点被切分为少数派 [S1, S2] 和多数派 [S3, S4, S5] 时，原 Leader S1 虽然仍自认是 Term 1 的 Leader，但它收到客户端写入后最多只能复制到 S1、S2（2/5 < 3），永远无法推进 commitIndex；而多数派分区选出 Term 2 的新 Leader S3 后能凑齐 3/5 提交。',
    },
    {
      heading: '2. 分区愈合（Heal）时，旧 Leader 上的脏日志是如何被安全擦除的？',
      body: '分区解除后，新 Leader (Term 2) 的 AppendEntries 携带更高任期到达旧 Leader S1 (Term 1)。S1 立即退回 Follower，并在 prevLogIndex / prevLogTerm 一致性校验中定位分叉点，将未提交的 Term 1 脏日志直接截断覆盖，实现全集群状态收敛。',
    },
    {
      heading: '3. 选举安全性限制（Election Restriction §5.4.1）：谁有资格当选 Leader？',
      body: 'Candidate 拉票时必须携带 (lastLogTerm, lastLogIndex)。Follower 只有在该候选人日志“至少和自己一样新”（先比最后一条日志的 Term，同 Term 再比长度）时才投出赞成票，从根本上保证当选 Leader 一定包含所有已提交日志。',
    },
  ],
  codeTitle: 'Go 后端核心实现：基于 Channel 事件循环的 Raft 节点状态机',
  codeLang: 'Go 1.23 · MIT 6.824 Raft Core Loop',
  code: `package raft

import (
	"math/rand/v2"
	"time"
)

type Role uint8
const (
	Follower Role = iota
	Candidate
	Leader
)

type LogEntry struct {
	Term    uint64
	Command []byte
}

type Node struct {
	id          int
	 peers      []int
	role        Role
	currentTerm uint64
	votedFor    int
	log         []LogEntry
	commitIndex int

	rvCh   chan RequestVoteMsg
	aeCh   chan AppendEntriesMsg
	stopCh chan struct{}
}

// Run 单协程无锁状态机主循环：通过 select 串行处理计时器与 RPC 事件，彻底避免锁竞争
func (n *Node) Run() {
	electTimer := time.NewTimer(n.randElectionTimeout())
	hbTicker := time.NewTicker(80 * time.Millisecond)
	defer electTimer.Stop()
	defer hbTicker.Stop()

	for {
		select {
		case <-n.stopCh:
			return
		case <-electTimer.C:
			if n.role != Leader {
				n.startElection()
			}
			electTimer.Reset(n.randElectionTimeout())

		case <-hbTicker.C:
			if n.role == Leader {
				n.broadcastAppendEntries()
			}

		case msg := <-n.aeCh:
			if msg.Term >= n.currentTerm {
				n.currentTerm = msg.Term
				n.role = Follower
				n.votedFor = -1
				electTimer.Reset(n.randElectionTimeout())
			}
			n.handleAppendEntries(msg)

		case msg := <-n.rvCh:
			if n.handleRequestVote(msg) {
				electTimer.Reset(n.randElectionTimeout())
			}
		}
	}
}

func (n *Node) randElectionTimeout() time.Duration {
	return time.Duration(180+rand.IntN(150)) * time.Millisecond
}`,
});

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const eventListEl = $('#event-list');
const logMatrixEl = $('#log-matrix');
const invariantEl = $('#invariant-text');
const statTerm = $('#stat-term');
const statLeader = $('#stat-leader');
const statQuorum = $('#stat-quorum');
const statCommit = $('#stat-commit');
const statNet = $('#stat-net');

const nabTitle = $('#nab-title');
const nabCrashBtn = $('#nab-toggle-crash');
const btnWriteMinority = $('#btn-write-minority');
const btnSplitBrain = $('#btn-split-brain');
const btnHeal = $('#btn-heal');

let selectedNodeId = 0;
let simSpeed = 1.0;

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

function appendEvent({ kind, text, time }) {
  if (!eventListEl) return;
  const li = document.createElement('li');
  const cls =
    kind === 'leader'
      ? 'is-leader'
      : kind === 'commit'
        ? 'is-commit'
        : kind === 'fault'
          ? 'is-fault'
          : 'is-elect';
  li.className = `event-item ${cls}`;
  li.innerHTML = `<span class="ev-time">${formatTime(time)}</span><span>${text}</span>`;
  eventListEl.prepend(li);
  while (eventListEl.children.length > 40) {
    eventListEl.lastElementChild.remove();
  }
}

const cluster = createRaftCluster({
  nodeCount: 5,
  onEvent: appendEvent,
});

// 画布渲染与交互
const canvas = $('#raft-canvas');
const ctx = canvas.getContext('2d');
let cw = 800;
let ch = 600;
let dpr = 1;

function layoutNodes() {
  const rect = canvas.parentElement.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cw = Math.max(320, rect.width);
  ch = Math.max(320, rect.height);
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);

  const cx = cw * 0.5;
  const cy = coverMode ? ch * 0.5 : ch * 0.45;
  const radius = Math.min(cw, ch) * (coverMode ? 0.31 : 0.27);

  // S1, S2 放在左侧（分区 0），S3, S4, S5 放在右侧（分区 1），方便激光竖向切开
  const angles = [
    (-142 * Math.PI) / 180, // S1 左上
    (142 * Math.PI) / 180,  // S2 左下
    (-48 * Math.PI) / 180,  // S3 右上
    (0 * Math.PI) / 180,    // S4 正右
    (48 * Math.PI) / 180,   // S5 右下
  ];

  cluster.nodes.forEach((n, i) => {
    const a = angles[i];
    n.x = cx + Math.cos(a) * radius * 1.12;
    n.y = cy + Math.sin(a) * radius * 0.96;
  });
}

addEventListener('resize', layoutNodes);
layoutNodes();

function updateTelemetryDom() {
  const nodes = cluster.nodes;
  const maxTerm = Math.max(...nodes.map((n) => n.term));
  const leaders = cluster.getActiveLeaders();
  const aliveCount = nodes.filter((n) => n.state !== 'crashed').length;
  const maxCommit = Math.max(...nodes.map((n) => n.commitIndex));
  const isPart = cluster.isPartitioned();

  statTerm.textContent = `T${String(maxTerm).padStart(2, '0')}`;
  statLeader.textContent = leaders.length ? leaders.map((l) => `${l.name}(T${l.term})`).join(' / ') : 'NONE';
  statQuorum.textContent = `3 / ${aliveCount} ALIVE`;
  statCommit.textContent = `#${maxCommit}`;
  statNet.textContent = isPart ? 'SPLIT-BRAIN' : 'HEALTHY';
  statNet.className = `s-val ${isPart ? 'is-red' : 'is-green'}`;

  const minorityLeader = isPart ? nodes.find((n) => n.state === 'leader' && n.partition === 0) : null;
  btnWriteMinority.hidden = !minorityLeader;
  btnSplitBrain.hidden = isPart;
  btnHeal.hidden = !isPart;

  // 当前状态机面试解读
  if (isPart) {
    invariantEl.textContent =
      '【脑裂分区激活】集群被激光防火墙切为左 [S1, S2] (2节点 < 多数派3) 与右 [S3, S4, S5] (3节点 ≥ 多数派3)。向旧 Leader S1 写入的数据将永远处于虚线未提交状态；向新 Leader 写入可正常提交。点击「愈合网络分区」观察旧 Leader 退位与脏日志回滚。';
  } else if (!leaders.length) {
    invariantEl.textContent =
      '【无 Leader 竞选期】原 Leader 离线，各 Follower 计时器超时后转为 Candidate 自增 Term 并广播 RequestVote，率先获得 3/5 选票者当选新 Leader。';
  } else {
    invariantEl.textContent = `【共识稳定态】当前由 ${leaders[0].name} (Term ${leaders[0].term}) 统领集群，周期性发送 AppendEntries 心跳压制其他节点选举计时器；所有已提交日志 (#1..#${maxCommit}) 在多数派节点上严格一致。`;
  }

  // 选中节点操作条
  const sel = nodes[selectedNodeId];
  if (sel) {
    nabTitle.textContent = `选中节点: ${sel.name} (${sel.state.toUpperCase()} · T${sel.term})`;
    nabCrashBtn.textContent = sel.state === 'crashed' ? '重启恢复节点 (Recover)' : '击毁节点 (Crash)';
  }

  // 渲染复制日志矩阵 (Slots #1..#7)
  const slotCount = 7;
  logMatrixEl.innerHTML = nodes
    .map((n) => {
      const roleCls =
        n.state === 'leader'
          ? 'is-leader'
          : n.state === 'candidate'
            ? 'is-candidate'
            : n.state === 'crashed'
              ? 'is-crashed'
              : '';
      const roleShort =
        n.state === 'leader' ? 'LDR' : n.state === 'candidate' ? 'CND' : n.state === 'crashed' ? 'OFF' : 'FLW';

      let slotsHtml = '';
      for (let idx = 1; idx <= slotCount; idx++) {
        const entry = n.log[idx - 1];
        if (!entry) {
          slotsHtml += `<div class="log-slot">#${idx}</div>`;
        } else {
          const committed = idx <= n.commitIndex;
          const cls = committed ? 'is-committed' : 'is-uncommitted';
          slotsHtml += `<div class="log-slot ${cls}"><span>T${entry.term}</span><span>${entry.cmd}</span></div>`;
        }
      }

      return `
        <div class="log-row">
          <div class="log-node-tag ${roleCls}">
            <span>${n.name}</span>
            <span>${roleShort}</span>
          </div>
          <div class="log-slots">${slotsHtml}</div>
        </div>
      `;
    })
    .join('');
}

// 绑定控制按钮
$('#btn-write').addEventListener('click', () => {
  cluster.clientWrite();
  updateTelemetryDom();
});
btnWriteMinority.addEventListener('click', () => {
  cluster.clientWriteMinority();
  updateTelemetryDom();
});
$('#btn-kill-leader').addEventListener('click', () => {
  cluster.killCurrentLeader();
  updateTelemetryDom();
});
btnSplitBrain.addEventListener('click', () => {
  cluster.triggerSplitBrain();
  updateTelemetryDom();
});
btnHeal.addEventListener('click', () => {
  cluster.healPartition();
  updateTelemetryDom();
});
$('#btn-reset').addEventListener('click', () => {
  eventListEl.innerHTML = '';
  cluster.reset();
  layoutNodes();
  updateTelemetryDom();
});
$('#btn-clear-events').addEventListener('click', () => {
  eventListEl.innerHTML = '';
});

nabCrashBtn.addEventListener('click', () => {
  cluster.toggleCrash(selectedNodeId);
  updateTelemetryDom();
});
$('#nab-force-timeout').addEventListener('click', () => {
  cluster.forceTimeout(selectedNodeId);
  updateTelemetryDom();
});

$$('.spd-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    simSpeed = Number(btn.dataset.speed);
    $$('.spd-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  let hit = -1;
  let bestD = 48;
  for (const n of cluster.nodes) {
    const d = Math.hypot(mx - n.x, my - n.y);
    if (d < bestD) {
      bestD = d;
      hit = n.id;
    }
  }
  if (hit >= 0) {
    selectedNodeId = hit;
    updateTelemetryDom();
  }
});

// 绘制战术拓扑画布
function drawCanvas(now) {
  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. 背景与战术坐标网格
  ctx.fillStyle = '#08090b';
  ctx.fillRect(0, 0, cw, ch);

  const gridStep = 44;
  ctx.strokeStyle = 'rgba(232, 236, 242, 0.035)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = (cw % gridStep) * 0.5; x < cw; x += gridStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ch);
  }
  for (let y = (ch % gridStep) * 0.5; y < ch; y += gridStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(cw, y);
  }
  ctx.stroke();

  const nodes = cluster.nodes;
  const isPart = cluster.isPartitioned();

  // 2. 节点间全连接拓扑线
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const cut = isPart && a.partition !== b.partition;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (cut) {
        ctx.strokeStyle = 'rgba(255, 59, 48, 0.12)';
        ctx.setLineDash([4, 6]);
      } else {
        ctx.strokeStyle = 'rgba(232, 236, 242, 0.11)';
        ctx.setLineDash([]);
      }
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  // 3. 网络分区激光防火墙 (Split-Brain Laser Barrier)
  if (isPart) {
    const cutX = cw * 0.46;
    const topY = 104;
    const botY = ch - 84;

    const grad = ctx.createLinearGradient(cutX - 28, 0, cutX + 28, 0);
    grad.addColorStop(0, 'rgba(255, 59, 48, 0)');
    grad.addColorStop(0.5, 'rgba(255, 59, 48, 0.22)');
    grad.addColorStop(1, 'rgba(255, 59, 48, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cutX - 28, topY, 56, botY - topY);

    ctx.beginPath();
    ctx.moveTo(cutX, topY);
    ctx.lineTo(cutX, botY);
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = -(now * 0.04);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ff3b30';
    ctx.textAlign = 'center';
    ctx.fillText('⚡ NETWORK PARTITION // 脑裂隔离防火墙 ⚡', cutX, topY + 16);
    ctx.fillStyle = 'rgba(255, 184, 0, 0.78)';
    ctx.fillText('PARTITION A (少数派 2/5 · 无法提交)', cutX - 145, topY + 36);
    ctx.fillStyle = 'rgba(0, 230, 118, 0.85)';
    ctx.fillText('PARTITION B (多数派 3/5 · 正常选举提交)', cutX + 165, topY + 36);
  }

  // 4. 飞行中的 RPC 数据包
  for (const p of cluster.packets) {
    const from = nodes[p.fromId];
    const to = nodes[p.toId];
    if (!from || !to) continue;
    const px = from.x + (to.x - from.x) * p.progress;
    const py = from.y + (to.y - from.y) * p.progress;

    let col = '#ffb800';
    let label = '';
    if (p.type === 'RV') {
      col = '#00f0ff';
      label = 'RV';
    } else if (p.type === 'VG') {
      col = p.payload.granted ? '#00e676' : '#ff3b30';
      label = p.payload.granted ? 'VOTE' : 'DENY';
    } else if (p.type === 'AE') {
      col = p.payload.isWrite ? '#ffb800' : 'rgba(255, 184, 0, 0.75)';
      label = p.payload.isWrite ? `AE(#${from.log.length})` : '';
    } else if (p.type === 'ACK') {
      col = p.payload.success ? '#00e676' : '#ff3b30';
      label = p.payload.isWrite ? 'ACK' : '';
    }

    // 尾迹线
    const tailT = Math.max(0, p.progress - 0.12);
    const tx = from.x + (to.x - from.x) * tailT;
    const ty = from.y + (to.y - from.y) * tailT;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(px, py);
    ctx.strokeStyle = col;
    ctx.lineWidth = p.payload?.isWrite || p.type === 'RV' ? 2.4 : 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py, p.payload?.isWrite || p.type === 'RV' ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();

    if (label) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.fillText(label, px, py - 8);
    }
  }

  // 5. 被防火墙拦截的火花
  for (const s of cluster.sparks) {
    ctx.fillStyle = `rgba(255, 80, 60, ${Math.max(0, s.life)})`;
    ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
  }

  // 6. 绘制 Raft 节点星体
  const nodeR = 34;
  for (const n of nodes) {
    const isSel = n.id === selectedNodeId && !coverMode;
    let mainCol = '#00e676';
    if (n.state === 'leader') mainCol = '#ffb800';
    else if (n.state === 'candidate') mainCol = '#00f0ff';
    else if (n.state === 'crashed') mainCol = '#ff3b30';

    // 心跳/竞选扩散脉冲波
    if (n.pulse > 0.01 && n.state !== 'crashed') {
      const pr = nodeR + (1 - n.pulse) * 42;
      ctx.beginPath();
      ctx.arc(n.x, n.y, pr, 0, Math.PI * 2);
      ctx.strokeStyle =
        n.state === 'leader'
          ? `rgba(255, 184, 0, ${n.pulse * 0.55})`
          : `rgba(0, 240, 255, ${n.pulse * 0.55})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 提交闪光环
    if (n.commitFlash > 0.01) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, nodeR + 14, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(0, 230, 118, ${n.commitFlash * 0.8})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // 选中框（工业十字准星角标）
    if (isSel) {
      const b = nodeR + 13;
      const c = 8;
      ctx.strokeStyle = 'rgba(232, 236, 242, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(n.x - b, n.y - b + c);
      ctx.lineTo(n.x - b, n.y - b);
      ctx.lineTo(n.x - b + c, n.y - b);
      ctx.moveTo(n.x + b - c, n.y - b);
      ctx.lineTo(n.x + b, n.y - b);
      ctx.lineTo(n.x + b, n.y - b + c);
      ctx.moveTo(n.x - b, n.y + b - c);
      ctx.lineTo(n.x - b, n.y + b);
      ctx.lineTo(n.x - b + c, n.y + b);
      ctx.moveTo(n.x + b - c, n.y + b);
      ctx.lineTo(n.x + b, n.y + b);
      ctx.lineTo(n.x + b, n.y + b - c);
      ctx.stroke();
    }

    // 外圈计时器进度弧（Follower/Candidate 显示选举超时进度，Leader 显示旋转光环）
    ctx.beginPath();
    ctx.arc(n.x, n.y, nodeR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(232, 236, 242, 0.12)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (n.state === 'leader') {
      const a0 = now * 0.0025;
      ctx.beginPath();
      ctx.arc(n.x, n.y, nodeR + 5, a0, a0 + Math.PI * 1.35);
      ctx.strokeStyle = '#ffb800';
      ctx.lineWidth = 2.8;
      ctx.stroke();
    } else if (n.state !== 'crashed') {
      const ratio = Math.min(1, n.electionElapsed / n.electionTimeout);
      ctx.beginPath();
      ctx.arc(n.x, n.y, nodeR + 5, -Math.PI * 0.5, -Math.PI * 0.5 + ratio * Math.PI * 2);
      ctx.strokeStyle = ratio > 0.75 ? '#ffb800' : mainCol;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // 节点主体圆盘
    ctx.beginPath();
    ctx.arc(n.x, n.y, nodeR, 0, Math.PI * 2);
    ctx.fillStyle = n.state === 'crashed' ? '#110c0d' : '#0e1117';
    ctx.fill();
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = n.state === 'leader' ? 2.4 : 1.5;
    ctx.stroke();

    // 节点文字信息
    ctx.textAlign = 'center';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillStyle = n.state === 'crashed' ? '#ff3b30' : '#ffffff';
    ctx.fillText(n.name, n.x, n.y - 4);

    ctx.font = '400 10px "JetBrains Mono", monospace';
    ctx.fillStyle = mainCol;
    const roleLabel =
      n.state === 'leader'
        ? 'LEADER'
        : n.state === 'candidate'
          ? `CAND(${n.votesReceived.size}/5)`
          : n.state === 'crashed'
            ? 'CRASHED'
            : 'FOLLOWER';
    ctx.fillText(roleLabel, n.x, n.y + 11);

    ctx.font = '400 10px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(232, 236, 242, 0.65)';
    ctx.fillText(`T${String(n.term).padStart(2, '0')} · C#${n.commitIndex}/${n.log.length}`, n.x, n.y + nodeR + 20);
  }

  ctx.restore();
}

let lastT = performance.now();
let domSyncTimer = 0;

if (coverMode) {
  // 封面模式下预生成一批飞行中的心跳与复制包，画面更具动感
  cluster.clientWrite();
  cluster.step(0.18);
}

updateTelemetryDom();

function loop(now) {
  const rawDt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;

  if (!coverMode) {
    cluster.step(rawDt * simSpeed);
    domSyncTimer += rawDt;
    if (domSyncTimer >= 0.15) {
      domSyncTimer = 0;
      updateTelemetryDom();
    }
  }

  drawCanvas(now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// 暴露测试与调试钩子
window.__raft = {
  writeClient: () => {
    const r = cluster.clientWrite();
    updateTelemetryDom();
    return r;
  },
  writeMinority: () => {
    const r = cluster.clientWriteMinority();
    updateTelemetryDom();
    return r;
  },
  splitBrain: () => {
    cluster.triggerSplitBrain();
    updateTelemetryDom();
  },
  heal: () => {
    cluster.healPartition();
    updateTelemetryDom();
  },
  killLeader: () => {
    cluster.killCurrentLeader();
    updateTelemetryDom();
  },
  stepSeconds: (sec) => {
    const steps = Math.ceil(sec / 0.02);
    for (let i = 0; i < steps; i++) cluster.step(sec / steps);
    updateTelemetryDom();
    drawCanvas(performance.now());
  },
  state: () => ({
    partitioned: cluster.isPartitioned(),
    nodes: cluster.nodes.map((n) => ({
      name: n.name,
      state: n.state,
      term: n.term,
      commitIndex: n.commitIndex,
      logLen: n.log.length,
    })),
  }),
};
