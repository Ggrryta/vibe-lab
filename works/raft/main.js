import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './style.css';
import { initWork } from '../../src/shared/transition.js';
import { mountTechDrawer } from '../../src/shared/techDrawer.js';
import { createRaftCluster } from './raftEngine.js';
import { createPaxosCluster, createPbftCluster, createGossipCluster } from './protocols.js';

initWork('raft');

const urlParams = new URLSearchParams(location.search);
const coverMode = urlParams.has('cover');
if (coverMode) {
  document.body.classList.add('ui-hidden');
  const style = document.createElement('style');
  style.textContent = `.topbar, .telemetry-panel, .stage-legend, .node-action-bar, .control-dock { display: none !important; } .workspace { grid-template-columns: 1fr !important; height: 100vh !important; }`;
  document.head.appendChild(style);
}

mountTechDrawer({
  kicker: 'ENGINEERING BREAKDOWN · WORK 02',
  title: 'Consensus Arena · 四大分布式共识协议横向解剖',
  accent: '#ffb800',
  position: 'bottom: 18px; right: 20px;',
  tags: ['Raft (2f+1 CFT)', 'Paxos (双主活锁与 Multi-Paxos)', 'PBFT (3f+1 拜占庭容错)', 'Gossip (流行病最终一致)'],
  metrics: [
    { value: 'O(N) vs O(N²)', label: 'CFT 单向复制 vs BFT 全网交叉验签' },
    { value: '2f+1 vs 3f+1', label: '崩溃容错门槛 vs 拜占庭恶意容错门槛' },
    { value: '1~3 RTT', label: 'Multi-Paxos (1) / Paxos (2) / PBFT (3)' },
  ],
  architecture: `┌───────────┬────────────┬──────────────┬────────────────────────────────────────┐
│ 协议      │ 容错模型   │ 消息复杂度   │ 核心机制与面试必考痛点                 │
├───────────┼────────────┼──────────────┼────────────────────────────────────────┤
│ 01. Raft  │ 2f+1 (CFT) │ O(N) · 1 RTT │ 强 Leader 日志复制；脑裂后回滚未提交日志│
│ 02. Paxos │ 2f+1 (CFT) │ O(N) · 2 RTT │ Prepare/Accept 两阶段；双主抢号活锁    │
│ 03. PBFT  │ 3f+1 (BFT) │ O(N²)· 3 RTT │ PrePrepare→Prepare→Commit 交叉验签抗叛徒│
│ 04. Gossip│ N-1 可用   │ O(N log N)   │ 去中心化随机 Fanout=K 传染；最终一致性 │
└───────────┴────────────┴──────────────┴────────────────────────────────────────┘`,
  points: [
    {
      heading: '1. Raft vs Basic Paxos：为什么工业界（etcd / TiKV）普遍偏爱 Raft 或 Multi-Paxos？',
      body: 'Basic Paxos 允许任意 Proposer 并发发起 Phase 1 Prepare(n)，当两个 Proposer 交替发出更高编号时会陷入“活锁（Dueling Proposers）”无法推进 Phase 2。Raft 与 Multi-Paxos 通过选举唯一稳定 Leader，把正常写入从 2 RTT 降至 1 RTT 并彻底消除活锁。',
    },
    {
      heading: '2. CFT (2f+1) vs BFT (3f+1)：为什么防拜占庭恶意节点需要 3f+1 而不是 2f+1？',
      body: '在 N 节点中若最多有 f 个节点故障：可能这 f 个节点刚好掉线，我们必须仅凭剩下 N-f 个节点的响应就做决定；但这 N-f 个响应里还可能混入 f 个恶意说谎的拜占庭叛徒！要让诚实票数严格压过叛徒票数，必须满足 (N - f) - f > f ⇒ N ≥ 3f + 1，且通过 O(N²) 全连接交叉广播收集 2f+1 证书。',
    },
    {
      heading: '3. 强一致 (Raft/Paxos) vs 最终一致 (Gossip)：如何在系统架构中组合使用？',
      body: '在大型分布式后端（如 CockroachDB / Consul / Redis Cluster）中，常采用“Gossip + Raft 分层架构”：底层节点存活探测、集群成员发现与元数据路由使用去中心化 Gossip（高吞吐、无单点瓶颈）；核心分片事务状态机使用 Raft 保证线性一致。',
    },
  ],
  codeTitle: 'Go 后端核心实现：统一共识引擎接口与 Raft / PBFT 状态机骨架',
  codeLang: 'Go 1.23 · Distributed Consensus Architecture',
  code: `package consensus

// Engine 统一抽象四大共识协议的推进与故障注入接口
type Engine interface {
	Propose(cmd []byte) (index uint64, ok bool)
	Step(msg Message) error
	InjectFault(fault FaultType, targetNode int)
}

// PBFT 2f+1 交叉验签核心：统计相同摘要的独立节点签名数，过滤拜占庭伪造毒包
func (n *PBFTNode) OnPrepare(msg PrepareMsg) {
	if !n.verifySignature(msg.Sender, msg.Digest, msg.Sig) {
		return
	}
	n.prepVotes[msg.Seq][msg.Digest] |= (1 << msg.Sender)

	// N = 3f + 1 下，集齐 >= 2f + 1 个一致的 Prepare 投票即达成 Prepared Certificate
	if popcount(n.prepVotes[msg.Seq][msg.Digest]) >= 2*n.f+1 && !n.prepared[msg.Seq] {
		n.prepared[msg.Seq] = true
		n.broadcastCommit(msg.Seq, msg.Digest)
	}
}`,
});

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const eventListEl = $('#event-list');
const logMatrixEl = $('#log-matrix');
const matrixTitleEl = $('#matrix-title');
const matrixSubEl = $('#matrix-sub');
const legendEl = $('#stage-legend');
const invariantEl = $('#invariant-text');

const statL1 = $('#stat-l1');
const statL2 = $('#stat-l2');
const statL3 = $('#stat-l3');
const statL4 = $('#stat-l4');
const statL5 = $('#stat-l5');
const statTerm = $('#stat-term');
const statLeader = $('#stat-leader');
const statQuorum = $('#stat-quorum');
const statCommit = $('#stat-commit');
const statNet = $('#stat-net');

const nabTitle = $('#nab-title');
const nabBtn1 = $('#nab-btn-1');
const nabBtn2 = $('#nab-btn-2');
const btnWriteMinority = $('#btn-write-minority');
const btnSplitBrain = $('#btn-split-brain');
const btnHeal = $('#btn-heal');

let activeProto = urlParams.get('proto') || 'raft'; // 'raft' | 'paxos' | 'pbft' | 'gossip'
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

const engines = {
  raft: createRaftCluster({ nodeCount: 5, onEvent: (e) => activeProto === 'raft' && appendEvent(e) }),
  paxos: createPaxosCluster({ nodeCount: 5, onEvent: (e) => activeProto === 'paxos' && appendEvent(e) }),
  pbft: createPbftCluster({ nodeCount: 5, onEvent: (e) => activeProto === 'pbft' && appendEvent(e) }),
  gossip: createGossipCluster({ nodeCount: 7, onEvent: (e) => activeProto === 'gossip' && appendEvent(e) }),
};

function currentEngine() {
  return engines[activeProto];
}

// 画布尺寸与节点环形拓扑布局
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
  const cy = coverMode ? ch * 0.5 : ch * 0.46;
  const radius = Math.min(cw, ch) * (coverMode ? 0.31 : 0.265);

  const angles5 = [
    (-142 * Math.PI) / 180,
    (142 * Math.PI) / 180,
    (-48 * Math.PI) / 180,
    (0 * Math.PI) / 180,
    (48 * Math.PI) / 180,
  ];

  for (const key of ['raft', 'paxos', 'pbft']) {
    engines[key].nodes.forEach((n, i) => {
      const a = angles5[i];
      n.x = cx + Math.cos(a) * radius * 1.12;
      n.y = cy + Math.sin(a) * radius * 0.96;
    });
  }

  const gNodes = engines.gossip.nodes;
  gNodes.forEach((n, i) => {
    const a = -Math.PI * 0.5 + (i * Math.PI * 2) / gNodes.length;
    n.x = cx + Math.cos(a) * radius * 1.08;
    n.y = cy + Math.sin(a) * radius * 0.96;
  });
}

addEventListener('resize', layoutNodes);
layoutNodes();

function switchProtocol(proto) {
  if (!engines[proto]) return;
  activeProto = proto;
  selectedNodeId = 0;

  $$('.proto-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.proto === proto));
  $$('.cmp-card').forEach((c) => c.classList.toggle('is-active', c.dataset.cmp === proto));

  $('#ctrl-raft').hidden = proto !== 'raft';
  $('#ctrl-paxos').hidden = proto !== 'paxos';
  $('#ctrl-pbft').hidden = proto !== 'pbft';
  $('#ctrl-gossip').hidden = proto !== 'gossip';

  eventListEl.innerHTML = '';
  currentEngine().reset();
  layoutNodes();
  updateTelemetryDom();
}

$$('.proto-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchProtocol(btn.dataset.proto));
});
$$('.cmp-card').forEach((card) => {
  card.addEventListener('click', () => switchProtocol(card.dataset.cmp));
});

function updateTelemetryDom() {
  if (activeProto === 'raft') {
    const nodes = engines.raft.nodes;
    const maxTerm = Math.max(...nodes.map((n) => n.term));
    const leaders = engines.raft.getActiveLeaders();
    const aliveCount = nodes.filter((n) => n.state !== 'crashed').length;
    const maxCommit = Math.max(...nodes.map((n) => n.commitIndex));
    const isPart = engines.raft.isPartitioned();

    statL1.textContent = 'CLUSTER TERM';
    statTerm.textContent = `T${String(maxTerm).padStart(2, '0')}`;
    statL2.textContent = 'LEADER';
    statLeader.textContent = leaders.length ? leaders.map((l) => `${l.name}(T${l.term})`).join(' / ') : 'NONE';
    statL3.textContent = 'QUORUM';
    statQuorum.textContent = `3 / ${aliveCount} ALIVE`;
    statL4.textContent = 'COMMITTED';
    statCommit.textContent = `#${maxCommit} · O(N)`;
    statL5.textContent = 'NETWORK';
    statNet.textContent = isPart ? 'SPLIT-BRAIN' : 'HEALTHY';
    statNet.className = `s-val ${isPart ? 'is-red' : 'is-green'}`;

    legendEl.innerHTML = `
      <span class="leg-item"><i class="dot leader"></i>LEADER (心跳/写入口)</span>
      <span class="leg-item"><i class="dot follower"></i>FOLLOWER (跟随者)</span>
      <span class="leg-item"><i class="dot candidate"></i>CANDIDATE (拉票竞选)</span>
      <span class="leg-item"><i class="dot crashed"></i>CRASHED (宕机离线)</span>
    `;

    const sel = nodes[selectedNodeId] || nodes[0];
    nabTitle.textContent = `选中: ${sel.name} (${sel.state.toUpperCase()} · T${sel.term})`;
    nabBtn1.textContent = sel.state === 'crashed' ? '重启节点 (Recover)' : '击毁节点 (Crash)';
    nabBtn2.hidden = false;
    nabBtn2.textContent = '触发超时竞选 (Timeout)';

    const minorityLeader = isPart ? nodes.find((n) => n.state === 'leader' && n.partition === 0) : null;
    btnWriteMinority.hidden = !minorityLeader;
    btnSplitBrain.hidden = isPart;
    btnHeal.hidden = !isPart;

    matrixTitleEl.textContent = 'REPLICATED LOG MATRIX · 复制日志状态机';
    matrixSubEl.textContent = '实线绿=已提交 · 虚线黄=未提交';

    invariantEl.textContent = isPart
      ? '【Raft 脑裂防护】激光防火墙将集群切为左 [S1, S2] (2<3) 与右 [S3, S4, S5] (3≥3)。少数派旧 Leader 写入永远卡在虚线未提交；多数派选出新 Leader 正常提交，愈合后旧 Leader 自动回滚脏日志。'
      : `【Raft 强主复制】${leaders[0]?.name || '候选人'} 统领集群，所有写请求单向从 Leader 复制到 Follower，单次共识仅需 O(N) 消息与 1 RTT。`;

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
            slotsHtml += `<div class="log-slot ${committed ? 'is-committed' : 'is-uncommitted'}"><span>T${entry.term}</span><span>${entry.cmd}</span></div>`;
          }
        }
        return `<div class="log-row"><div class="log-node-tag ${roleCls}"><span>${n.name}</span><span>${roleShort}</span></div><div class="log-slots">${slotsHtml}</div></div>`;
      })
      .join('');
    return;
  }

  if (activeProto === 'paxos') {
    const px = engines.paxos;
    const nodes = px.nodes;
    const isLive = px.isLivelock();
    const isMulti = px.isMultiPaxos();

    statL1.textContent = 'BALLOT ROUND';
    statTerm.textContent = `R${String(px.getRound()).padStart(2, '0')}`;
    statL2.textContent = 'PROPOSERS';
    statLeader.textContent = isMulti ? 'S1 (MULTI)' : 'S1 & S2';
    statL3.textContent = 'QUORUM';
    statQuorum.textContent = '3 / 5 ACCEPT';
    statL4.textContent = 'RPC COUNT';
    statCommit.textContent = `${px.getRpcCount()} PKTS`;
    statL5.textContent = 'STATE';
    statNet.textContent = isLive ? 'LIVELOCK!' : isMulti ? '1-RTT MULTI' : '2-PHASE';
    statNet.className = `s-val ${isLive ? 'is-red' : 'is-green'}`;

    legendEl.innerHTML = `
      <span class="leg-item"><i class="dot leader"></i>PROPOSER (提案发起者)</span>
      <span class="leg-item"><i class="dot follower"></i>ACCEPTOR (投票接受者)</span>
      <span class="leg-item"><i class="dot candidate"></i>PREPARE (阶段1抢号)</span>
      <span class="leg-item"><i class="dot crashed"></i>NACK (编号过期被拒)</span>
    `;

    const sel = nodes[selectedNodeId] || nodes[0];
    nabTitle.textContent = `选中: ${sel.name} (Promised: ${sel.promisedStr})`;
    nabBtn1.textContent = sel.state === 'crashed' ? '重启节点 (Recover)' : '击毁节点 (Crash)';
    nabBtn2.hidden = false;
    nabBtn2.textContent = '从该节点发起 Prepare';

    matrixTitleEl.textContent = 'PAXOS ACCEPTOR MATRIX · 两阶段提案状态表';
    matrixSubEl.textContent = '最高承诺号 max_n · 已接受提案 (acc_n, acc_v) · 最终共识值';

    invariantEl.textContent = isLive
      ? '【Basic Paxos 活锁 (Dueling Proposers)】S1 与 S2 交替用更高 Ballot 编号发起 Phase 1 Prepare，导致对方在 Phase 2 Accept 时因编号小于 max_n 被 NACK 拒绝！点击「开启随机退避 / 晋升 Multi-Paxos」破除活锁。'
      : isMulti
        ? '【Multi-Paxos 稳态优化】通过确立稳定 Leader S1 持有提案号租约，省去 Phase 1 Prepare，直接执行 1-RTT Phase 2 Accept，性能与 Raft 等价。'
        : '【Basic Paxos 两阶段】Phase 1 Prepare(n) 抢占多数派承诺并回收已接受的最大提案值；Phase 2 Accept(n, v) 落盘多数派达成共识。';

    logMatrixEl.innerHTML = nodes
      .map((n) => {
        const roleCls = n.isProposer ? 'is-leader' : n.state === 'crashed' ? 'is-crashed' : '';
        const roleShort = n.isProposer ? 'PRP' : 'ACC';
        const accText = n.acceptedVal ? `${n.acceptedStr}:${n.acceptedVal}` : '—';
        return `
          <div class="log-row">
            <div class="log-node-tag ${roleCls}"><span>${n.name}</span><span>${roleShort}</span></div>
            <div class="log-slots is-cols-3">
              <div class="log-slot is-cyan"><span>PROMISED</span><span>n=${n.promisedStr}</span></div>
              <div class="log-slot ${n.acceptedVal ? 'is-uncommitted' : ''}"><span>ACCEPTED</span><span>${accText}</span></div>
              <div class="log-slot is-committed"><span>LEARNED</span><span>${n.learnedVal}</span></div>
            </div>
          </div>
        `;
      })
      .join('');
    return;
  }

  if (activeProto === 'pbft') {
    const pb = engines.pbft;
    const nodes = pb.nodes;
    const traitors = pb.getTraitorCount();
    const primary = nodes.find((n) => n.isPrimary) || nodes[0];

    statL1.textContent = 'VIEW / SEQ';
    statTerm.textContent = `V0${pb.getView()} · #${pb.getSeq()}`;
    statL2.textContent = 'PRIMARY';
    statLeader.textContent = `${primary.name}${primary.isTraitor ? '(😈)' : ''}`;
    statL3.textContent = 'BFT QUORUM';
    statQuorum.textContent = `2f+1 (3/5) · f=${traitors}`;
    statL4.textContent = 'O(N²) RPC';
    statCommit.textContent = `${pb.getRpcCount()} PKTS`;
    statL5.textContent = 'BYZANTINE';
    statNet.textContent = traitors <= 1 ? 'SHIELDED' : 'OVER LIMIT!';
    statNet.className = `s-val ${traitors <= 1 ? 'is-green' : 'is-red'}`;

    legendEl.innerHTML = `
      <span class="leg-item"><i class="dot leader"></i>PRIMARY (主节点)</span>
      <span class="leg-item"><i class="dot follower"></i>HONEST (诚实副本)</span>
      <span class="leg-item"><i class="dot traitor"></i>TRAITOR 😈 (拜占庭叛徒)</span>
      <span class="leg-item"><i class="dot candidate"></i>O(N²) 交叉验签光束</span>
    `;

    const sel = nodes[selectedNodeId] || nodes[0];
    nabTitle.textContent = `选中: ${sel.name} (${sel.isTraitor ? '😈 拜占庭叛徒' : '诚实节点'})`;
    nabBtn1.textContent = sel.isTraitor ? '✓ 恢复为诚实节点' : '😈 设为拜占庭叛徒';
    nabBtn2.hidden = true;

    matrixTitleEl.textContent = 'PBFT 3-PHASE CERTIFICATE · 拜占庭交叉验签表';
    matrixSubEl.textContent = 'Pre-Prepare → Prepare(2f+1) → Commit(2f+1)';

    invariantEl.textContent =
      '【PBFT 拜占庭容错 (N ≥ 3f+1)】即使叛徒节点 S4 故意向全网广播伪造冲突摘要 (FAKE#666)，其余 4 颗诚实节点通过 Phase 2 与 Phase 3 的 O(N²) 全连接交叉广播，集齐 2f+1 (≥3) 张一致证书即可直接屏蔽叛徒毒包！';

    logMatrixEl.innerHTML = nodes
      .map((n) => {
        const roleCls = n.isTraitor ? 'is-traitor' : n.isPrimary ? 'is-leader' : '';
        const roleShort = n.isTraitor ? '😈BFT' : n.isPrimary ? 'PRM' : 'REP';
        return `
          <div class="log-row">
            <div class="log-node-tag ${roleCls}"><span>${n.name}</span><span>${roleShort}</span></div>
            <div class="log-slots is-cols-3">
              <div class="log-slot ${n.isTraitor ? 'is-poison' : 'is-cyan'}"><span>STAGE</span><span>${n.stage}</span></div>
              <div class="log-slot ${n.validPrepares >= 3 ? 'is-uncommitted' : ''}"><span>PREPARE 证书</span><span>✓${n.validPrepares} / ☠${n.poisonPrepares}</span></div>
              <div class="log-slot ${n.validCommits >= 3 ? 'is-committed' : ''}"><span>COMMIT 证书</span><span>✓${n.validCommits} (#${n.committedSeq})</span></div>
            </div>
          </div>
        `;
      })
      .join('');
    return;
  }

  if (activeProto === 'gossip') {
    const gs = engines.gossip;
    const nodes = gs.nodes;
    const alive = nodes.filter((n) => n.state !== 'crashed');
    const converged = alive.filter((n) => n.version === gs.getVersion()).length;

    statL1.textContent = 'RUMOR VER';
    statTerm.textContent = `V0${gs.getVersion()}`;
    statL2.textContent = 'TOPOLOGY';
    statLeader.textContent = 'LEADERLESS';
    statL3.textContent = 'CONVERGED';
    statQuorum.textContent = `${converged} / ${alive.length} NODES`;
    statL4.textContent = 'HOPS / PKTS';
    statCommit.textContent = `${gs.getHops()}H · ${gs.getRpcCount()}P`;
    statL5.textContent = 'CONSISTENCY';
    statNet.textContent = converged === alive.length ? 'CONVERGED' : 'SPREADING';
    statNet.className = `s-val ${converged === alive.length ? 'is-green' : 'is-cyan'}`;

    legendEl.innerHTML = `
      <span class="leg-item"><i class="dot candidate"></i>INFECTED (正在传播流言)</span>
      <span class="leg-item"><i class="dot follower"></i>CONVERGED (已感染免疫)</span>
      <span class="leg-item"><i class="dot leader"></i>SUSCEPTIBLE (待感染旧版本)</span>
      <span class="leg-item"><i class="dot crashed"></i>CRASHED (宕机节点)</span>
    `;

    const sel = nodes[selectedNodeId] || nodes[0];
    nabTitle.textContent = `选中: ${sel.name} (v${sel.version} · ${sel.state.toUpperCase()})`;
    nabBtn1.textContent = sel.state === 'crashed' ? '重启节点' : '击毁节点';
    nabBtn2.hidden = false;
    nabBtn2.textContent = '🧬 从该节点注入新流言';

    matrixTitleEl.textContent = 'GOSSIP EPIDEMIC MATRIX · 流言传染收敛表';
    matrixSubEl.textContent = '每轮随机抽取 Fanout K=2 个邻居呈指数级传染';

    invariantEl.textContent =
      '【Gossip 流行病最终一致性】无中心 Leader、无多数派锁等待。即使随机击毁 3/7 节点（强一致协议已因失去多数派而停摆），Gossip 依然能在 O(log N) 轮（约 3 跳）内绕过故障节点将最新状态传遍全网所有存活节点。';

    logMatrixEl.innerHTML = nodes
      .map((n) => {
        const roleCls =
          n.state === 'infected' ? 'is-candidate' : n.state === 'crashed' ? 'is-crashed' : 'is-leader';
        const roleShort =
          n.state === 'infected' ? 'INF' : n.state === 'crashed' ? 'OFF' : n.state === 'converged' ? 'OK' : 'OLD';
        return `
          <div class="log-row">
            <div class="log-node-tag ${roleCls}"><span>${n.name}</span><span>${roleShort}</span></div>
            <div class="log-slots is-cols-3">
              <div class="log-slot ${n.state === 'infected' ? 'is-cyan' : ''}"><span>STATE</span><span>${n.state.toUpperCase()}</span></div>
              <div class="log-slot ${n.version === gs.getVersion() ? 'is-committed' : 'is-uncommitted'}"><span>PAYLOAD</span><span>${n.val}</span></div>
              <div class="log-slot"><span>HOP 跳数</span><span>Hop #${n.hop}</span></div>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

// 绑定四大协议控制按钮
$('#btn-write').addEventListener('click', () => {
  engines.raft.clientWrite();
  updateTelemetryDom();
});
btnWriteMinority.addEventListener('click', () => {
  engines.raft.clientWriteMinority();
  updateTelemetryDom();
});
$('#btn-kill-leader').addEventListener('click', () => {
  engines.raft.killCurrentLeader();
  updateTelemetryDom();
});
btnSplitBrain.addEventListener('click', () => {
  engines.raft.triggerSplitBrain();
  updateTelemetryDom();
});
btnHeal.addEventListener('click', () => {
  engines.raft.healPartition();
  updateTelemetryDom();
});

$('#btn-paxos-propose').addEventListener('click', () => {
  engines.paxos.startProposal();
  updateTelemetryDom();
});
$('#btn-paxos-livelock').addEventListener('click', () => {
  engines.paxos.triggerLivelock();
  updateTelemetryDom();
});
$('#btn-paxos-resolve').addEventListener('click', () => {
  engines.paxos.resolveLivelock();
  updateTelemetryDom();
});

$('#btn-pbft-tx').addEventListener('click', () => {
  engines.pbft.startTransaction();
  updateTelemetryDom();
});
$('#btn-pbft-betray').addEventListener('click', () => {
  engines.pbft.triggerPrimaryBetrayal();
  updateTelemetryDom();
});

$('#btn-gossip-inject').addEventListener('click', () => {
  engines.gossip.injectRumor(selectedNodeId);
  updateTelemetryDom();
});
$('#btn-gossip-chaos').addEventListener('click', () => {
  engines.gossip.chaosKillThree();
  updateTelemetryDom();
});

$('#btn-reset').addEventListener('click', () => {
  eventListEl.innerHTML = '';
  currentEngine().reset();
  layoutNodes();
  updateTelemetryDom();
});
$('#btn-clear-events').addEventListener('click', () => {
  eventListEl.innerHTML = '';
});

nabBtn1.addEventListener('click', () => {
  if (activeProto === 'raft') engines.raft.toggleCrash(selectedNodeId);
  else if (activeProto === 'paxos') {
    const n = engines.paxos.nodes[selectedNodeId];
    if (n) n.state = n.state === 'crashed' ? (n.isProposer ? 'proposer' : 'acceptor') : 'crashed';
  } else if (activeProto === 'pbft') {
    engines.pbft.toggleTraitor(selectedNodeId);
  } else if (activeProto === 'gossip') {
    const n = engines.gossip.nodes[selectedNodeId];
    if (n) n.state = n.state === 'crashed' ? 'converged' : 'crashed';
  }
  updateTelemetryDom();
});

nabBtn2.addEventListener('click', () => {
  if (activeProto === 'raft') engines.raft.forceTimeout(selectedNodeId);
  else if (activeProto === 'paxos') engines.paxos.startProposal();
  else if (activeProto === 'gossip') engines.gossip.injectRumor(selectedNodeId);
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
  const nodes = currentEngine().nodes;
  let hit = -1;
  let bestD = 48;
  for (const n of nodes) {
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

// 绘制战术拓扑画布（兼容 Raft / Paxos / PBFT / Gossip 四大协议）
function drawCanvas(now) {
  ctx.save();
  ctx.scale(dpr, dpr);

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

  const eng = currentEngine();
  const nodes = eng.nodes;
  const isPart = activeProto === 'raft' && engines.raft.isPartitioned();

  // 1. 节点间拓扑连线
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
        ctx.strokeStyle = activeProto === 'pbft' ? 'rgba(0, 240, 255, 0.12)' : 'rgba(232, 236, 242, 0.11)';
        ctx.setLineDash([]);
      }
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  // 2. Raft 网络分区激光防火墙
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

  // 3. 飞行中的协议数据包
  for (const p of eng.packets) {
    const from = nodes[p.fromId];
    const to = nodes[p.toId];
    if (!from || !to) continue;
    const px = from.x + (to.x - from.x) * p.progress;
    const py = from.y + (to.y - from.y) * p.progress;

    let col = '#ffb800';
    let label = '';

    if (p.type === 'RV' || p.type === 'PREPARE') {
      col = '#00f0ff';
      label =
        p.type === 'PREPARE'
          ? p.payload?.ballotStr
            ? `PREP(${p.payload.ballotStr})`
            : 'PREPARE'
          : 'RV';
    } else if (p.type === 'VG' || p.type === 'PROMISE') {
      col = '#00e676';
      label = p.type === 'PROMISE' ? 'PROMISE' : p.payload.granted ? 'VOTE' : 'DENY';
    } else if (p.type === 'AE' || p.type === 'ACCEPT' || p.type === 'PRE-PREPARE') {
      col = '#ffb800';
      label =
        p.type === 'ACCEPT'
          ? `ACC(${p.payload.ballotStr})`
          : p.type === 'PRE-PREPARE'
            ? 'PRE-PREP'
            : p.payload.isWrite
              ? `AE(#${from.log.length})`
              : '';
    } else if (p.type === 'ACK' || p.type === 'ACCEPTED' || p.type === 'COMMIT') {
      col = '#00e676';
      label = p.type === 'COMMIT' ? 'COMMIT' : p.type === 'ACCEPTED' ? 'OK' : p.payload?.isWrite ? 'ACK' : '';
    } else if (p.type === 'NACK' || p.type === 'VIEW-CHANGE') {
      col = '#ff3b30';
      label = p.type;
    } else if (p.type === 'POISON') {
      col = '#c084fc';
      label = '☠FAKE';
    } else if (p.type === 'GOSSIP') {
      col = '#00f0ff';
      label = `v${p.payload.version}`;
    }

    const tailT = Math.max(0, p.progress - 0.14);
    const tx = from.x + (to.x - from.x) * tailT;
    const ty = from.y + (to.y - from.y) * tailT;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(px, py);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();

    if (label) {
      ctx.font = '700 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.fillText(label, px, py - 8);
    }
  }

  // 4. 拦截火花
  for (const s of eng.sparks || []) {
    ctx.fillStyle = `rgba(255, 80, 60, ${Math.max(0, s.life)})`;
    ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
  }

  // 5. 绘制节点
  const nodeR = activeProto === 'gossip' ? 29 : 34;
  for (const n of nodes) {
    const isSel = n.id === selectedNodeId && !coverMode;
    let mainCol = '#00e676';
    let roleLabel = 'FOLLOWER';
    let subLabel = '';

    if (activeProto === 'raft') {
      if (n.state === 'leader') mainCol = '#ffb800';
      else if (n.state === 'candidate') mainCol = '#00f0ff';
      else if (n.state === 'crashed') mainCol = '#ff3b30';
      roleLabel =
        n.state === 'leader'
          ? 'LEADER'
          : n.state === 'candidate'
            ? `CAND(${n.votesReceived.size}/5)`
            : n.state === 'crashed'
              ? 'CRASHED'
              : 'FOLLOWER';
      subLabel = `T${String(n.term).padStart(2, '0')} · C#${n.commitIndex}/${n.log.length}`;
    } else if (activeProto === 'paxos') {
      mainCol = n.state === 'crashed' ? '#ff3b30' : n.isProposer ? '#ffb800' : '#00e676';
      roleLabel = n.state === 'crashed' ? 'CRASHED' : n.isProposer ? 'PROPOSER' : 'ACCEPTOR';
      subLabel = `Prom:${n.promisedStr} · ${n.learnedVal}`;
    } else if (activeProto === 'pbft') {
      mainCol = n.isTraitor ? '#c084fc' : n.isPrimary ? '#ffb800' : '#00e676';
      roleLabel = n.isTraitor ? 'TRAITOR 😈' : n.isPrimary ? 'PRIMARY' : 'REPLICA';
      subLabel = `${n.stage} · ✓${n.validPrepares}`;
    } else if (activeProto === 'gossip') {
      mainCol =
        n.state === 'crashed'
          ? '#ff3b30'
          : n.state === 'infected'
            ? '#00f0ff'
            : n.state === 'converged'
              ? '#00e676'
              : '#ffb800';
      roleLabel = n.state.toUpperCase();
      subLabel = `${n.val} (Hop ${n.hop})`;
    }

    if (n.pulse > 0.01 && n.state !== 'crashed') {
      const pr = nodeR + (1 - n.pulse) * 40;
      ctx.beginPath();
      ctx.arc(n.x, n.y, pr, 0, Math.PI * 2);
      ctx.strokeStyle = mainCol;
      ctx.globalAlpha = n.pulse * 0.5;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (n.commitFlash > 0.01) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, nodeR + 13, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(0, 230, 118, ${n.commitFlash * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    if (isSel) {
      const b = nodeR + 12;
      const c = 8;
      ctx.strokeStyle = 'rgba(232, 236, 242, 0.7)';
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

    // 外圈轨道弧
    ctx.beginPath();
    ctx.arc(n.x, n.y, nodeR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(232, 236, 242, 0.12)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    if (activeProto === 'raft' && n.state !== 'leader' && n.state !== 'crashed') {
      const ratio = Math.min(1, n.electionElapsed / n.electionTimeout);
      ctx.beginPath();
      ctx.arc(n.x, n.y, nodeR + 5, -Math.PI * 0.5, -Math.PI * 0.5 + ratio * Math.PI * 2);
      ctx.strokeStyle = ratio > 0.75 ? '#ffb800' : mainCol;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (n.state !== 'crashed') {
      const a0 = now * 0.0024 + n.id;
      ctx.beginPath();
      ctx.arc(n.x, n.y, nodeR + 5, a0, a0 + Math.PI * 1.25);
      ctx.strokeStyle = mainCol;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(n.x, n.y, nodeR, 0, Math.PI * 2);
    ctx.fillStyle = n.state === 'crashed' ? '#110c0d' : '#0e1117';
    ctx.fill();
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillStyle = n.state === 'crashed' ? '#ff3b30' : '#ffffff';
    ctx.fillText(n.name, n.x, n.y - 4);

    ctx.font = '400 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = mainCol;
    ctx.fillText(roleLabel, n.x, n.y + 10);

    ctx.font = '400 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(232, 236, 242, 0.68)';
    ctx.fillText(subLabel, n.x, n.y + nodeR + 19);
  }

  ctx.restore();
}

let lastT = performance.now();
let domSyncTimer = 0;

if (activeProto !== 'raft') {
  switchProtocol(activeProto);
} else {
  updateTelemetryDom();
}

if (coverMode) {
  engines.raft.clientWrite();
  engines.raft.step(0.18);
}

function loop(now) {
  const rawDt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;

  if (!coverMode) {
    currentEngine().step(rawDt * simSpeed);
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

// 暴露自动化测试与调试钩子
window.__raft = {
  switchProtocol: (p) => switchProtocol(p),
  setSpeed: (s) => {
    simSpeed = s;
  },
  writeClient: () => {
    const r = engines.raft.clientWrite();
    updateTelemetryDom();
    return r;
  },
  writeMinority: () => {
    const r = engines.raft.clientWriteMinority();
    updateTelemetryDom();
    return r;
  },
  splitBrain: () => {
    engines.raft.triggerSplitBrain();
    updateTelemetryDom();
  },
  heal: () => {
    engines.raft.healPartition();
    updateTelemetryDom();
  },
  paxosPropose: () => {
    engines.paxos.startProposal();
    updateTelemetryDom();
  },
  paxosLivelock: () => {
    engines.paxos.triggerLivelock();
    updateTelemetryDom();
  },
  paxosResolve: () => {
    engines.paxos.resolveLivelock();
    updateTelemetryDom();
  },
  pbftTx: () => {
    engines.pbft.startTransaction();
    updateTelemetryDom();
  },
  pbftBetray: () => {
    engines.pbft.triggerPrimaryBetrayal();
    updateTelemetryDom();
  },
  gossipInject: () => {
    engines.gossip.injectRumor(0);
    updateTelemetryDom();
  },
  gossipChaos: () => {
    engines.gossip.chaosKillThree();
    updateTelemetryDom();
  },
  stepSeconds: (sec) => {
    const steps = Math.ceil(sec / 0.02);
    const eng = currentEngine();
    for (let i = 0; i < steps; i++) eng.step(sec / steps);
    updateTelemetryDom();
    drawCanvas(performance.now());
  },
  state: () => ({
    proto: activeProto,
    partitioned: engines.raft.isPartitioned(),
    nodes: currentEngine().nodes.map((n) => ({
      name: n.name,
      state: n.state,
      term: n.term,
      commitIndex: n.commitIndex,
      logLen: n.log?.length,
      learnedVal: n.learnedVal,
      stage: n.stage,
      version: n.version,
    })),
  }),
};
