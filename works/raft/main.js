import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './style.css';
import { initWork } from '../../src/shared/transition.js';
import { mountTechDrawer } from '../../src/shared/techDrawer.js';
import { initPersona, getPersona, setPersona, onPersonaChange } from '../../src/shared/persona.js';
import { createRaftCluster } from './raftEngine.js';
import { createPaxosCluster, createPbftCluster, createGossipCluster } from './protocols.js';

initWork('raft');

const urlParams = new URLSearchParams(location.search);
const coverMode = urlParams.has('cover');
if (coverMode) {
  document.body.classList.add('ui-hidden');
  const style = document.createElement('style');
  style.textContent = `.topbar, .telemetry-panel, .stage-legend, .node-action-bar, .control-dock, .story-guide-card, .live-subtitle-banner, .interviewer-verify-bar { display: none !important; } .workspace { grid-template-columns: 1fr !important; height: 100vh !important; }`;
  document.head.appendChild(style);
}

const techDrawerCtl = mountTechDrawer({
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

// Raft §5.3 AppendEntries 冲突脏日志截断回滚与 §5.4.2 当前任期提交约束
func (r *RaftNode) OnAppendEntries(m AppendEntriesArgs) AppendEntriesReply {
	if m.Term < r.currentTerm {
		return AppendEntriesReply{Term: r.currentTerm, Success: false}
	}
	if m.Term > r.currentTerm {
		r.becomeFollower(m.Term, m.LeaderID)
	}
	if m.PrevLogIndex > len(r.log) || r.logTerm(m.PrevLogIndex) != m.PrevLogTerm {
		return AppendEntriesReply{Term: r.currentTerm, Success: false}
	}
	// §5.3 Log Matching: 若同位置 Term 冲突，截断未提交旧脏日志并追加新 Leader 日志
	for i, entry := range m.Entries {
		idx := m.PrevLogIndex + 1 + i
		if idx <= len(r.log) && r.log[idx-1].Term != entry.Term {
			r.log = r.log[:idx-1]
		}
		if idx > len(r.log) {
			r.log = append(r.log, entry)
		}
	}
	return AppendEntriesReply{Term: r.currentTerm, Success: true}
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

// 初始化全局三态身份胶囊，挂载到 .topbar 内的 #persona-mount
initPersona({
  mountPill: !coverMode,
  pillContainer: $('#persona-mount'),
  showGateOnFirstVisit: false,
});

const eventListEl = $('#event-list');
const logMatrixEl = $('#log-matrix');
const matrixTitleEl = $('#matrix-title');
const matrixSubEl = $('#matrix-sub');
const legendEl = $('#stage-legend');
const invariantEl = $('#invariant-text');
const streamTitleEl = $('#stream-title');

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

const explorerCapsuleEl = $('#explorer-status-capsule');
const explorerCapsuleTextEl = $('#esc-text');

const lsbBannerEl = $('#live-subtitle-banner');
const lsbBadgeEl = $('#lsb-badge');
const lsbContentEl = $('#lsb-content');

const sgcProtoLabelEl = $('#sgc-proto-label');
const sgcTitleEl = $('#sgc-title');
const sgcDescEl = $('#sgc-desc');
const sgcCtaBtn = $('#sgc-cta-btn');
const sgcPrevBtn = $('#sgc-prev-btn');
const sgcNextBtn = $('#sgc-next-btn');
const sgcNextProtoBtn = $('#sgc-next-proto-btn');
const sgcBridgeBuilderBtn = $('#sgc-bridge-builder');

const bqcCardEl = $('#builder-quest-card');
const bqcBadgeEl = $('#bqc-badge');
const bqcTitleEl = $('#bqc-title');
const bqcDescEl = $('#bqc-desc');
const bqcStepsEl = $('#bqc-steps');
const bqcActionBtn = $('#bqc-action-btn');
const bqcBridgeInterviewerBtn = $('#bqc-bridge-interviewer');
const bcfTitleEl = $('#bcf-title');
const bcfBodyEl = $('#bcf-body');

const ivbCase0Btn = $('#ivb-case-0');
const ivbCase1Btn = $('#ivb-case-1');
const ivbOpenCodeBtn = $('#ivb-open-code');
const ivbProofEl = $('#ivb-proof');

const nabTitle = $('#nab-title');
const nabBtn1 = $('#nab-btn-1');
const nabBtn2 = $('#nab-btn-2');
const btnWriteMinority = $('#btn-write-minority');
const btnSplitBrain = $('#btn-split-brain');
const btnHeal = $('#btn-heal');

let activeProto = urlParams.get('proto') || 'raft'; // 'raft' | 'paxos' | 'pbft' | 'gossip'
let selectedNodeId = 0;
let simSpeed = 1.0;

// 记录各协议当前 Story Step 与完成状态
const storyState = {
  raft: { step: 0, done: [false, false, false], customSubtitle: null, subtitleTone: 'normal' },
  paxos: { step: 0, done: [false, false, false], customSubtitle: null, subtitleTone: 'normal' },
  pbft: { step: 0, done: [false, false, false], customSubtitle: null, subtitleTone: 'normal' },
  gossip: { step: 0, done: [false, false, false], customSubtitle: null, subtitleTone: 'normal' },
};

// 记录 Builder 闯关状态机里程碑
const questProgress = {
  raft: { splitDone: false, minorityDirtyDone: false, rollbackDone: false },
  paxos: { livelockDone: false, multiResolvedDone: false },
  pbft: { poisonBlockedDone: false, viewChangeDone: false },
  gossip: { chaosSurvivedDone: false, convergedDone: false },
};

let latestBuilderCauseText = '';

// 顶部 4 协议 Tab 的三态文案字典
const PROTO_TAB_METAS = {
  explorer: {
    raft: { num: '01', name: '01 微信账本防丢钱 · Raft', tag: '唯一群主 · 断网防错账' },
    paxos: { num: '02', name: '02 双收银员抢麦 · Paxos', tag: '无主竞争 · 无限改口活锁' },
    pbft: { num: '03', name: '03 群聊对账抓内鬼 · PBFT', tag: '交叉核对 · 防黑客假账' },
    gossip: { num: '04', name: '04 八卦传言抗宕机 · Gossip', tag: '一传二扩散 · 抗半数死机' },
  },
  builder: {
    raft: { num: '01', name: '01 强主日志复制 · Raft', tag: '脑裂隔离 · 脏日志回滚' },
    paxos: { num: '02', name: '02 两阶段抢号与活锁 · Paxos', tag: 'Prepare/Accept · 双主抢占' },
    pbft: { num: '03', name: '03 交叉验签抗拜占庭 · PBFT', tag: 'O(N²) 证书 · 视图切换罢免' },
    gossip: { num: '04', name: '04 随机传染最终一致 · Gossip', tag: 'Fanout=2 · 去中心化收敛' },
  },
  interviewer: {
    raft: { num: '01', name: 'RAFT', tag: '强主 CFT · 2f+1' },
    paxos: { num: '02', name: 'PAXOS', tag: '两阶段竞争 · 2f+1' },
    pbft: { num: '03', name: 'PBFT', tag: '拜占庭容错 · 3f+1' },
    gossip: { num: '04', name: 'GOSSIP', tag: '流言传染 · O(N log N)' },
  },
};

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

function handleEngineEvent(proto, e) {
  // 自动检测 Builder 闯关任务进度
  if (proto === 'raft') {
    if (e.text.includes('网络分区已激活')) questProgress.raft.splitDone = true;
    if (e.text.includes('回滚') || e.text.includes('网络分区已愈合')) {
      if (questProgress.raft.minorityDirtyDone || questProgress.raft.splitDone) {
        if (e.text.includes('回滚')) questProgress.raft.rollbackDone = true;
      }
    }
  } else if (proto === 'paxos') {
    if (e.text.includes('双主活锁') || e.text.includes('NACK 抢占冲突')) {
      questProgress.paxos.livelockDone = true;
    }
    if (e.text.includes('Multi-Paxos') && questProgress.paxos.livelockDone) {
      questProgress.paxos.multiResolvedDone = true;
    }
  } else if (proto === 'pbft') {
    if (e.text.includes('屏蔽叛徒毒包') || e.text.includes('拜占庭投毒')) {
      questProgress.pbft.poisonBlockedDone = true;
    }
    if (e.text.includes('VIEW CHANGE 完成') || e.text.includes('罢免主节点')) {
      questProgress.pbft.viewChangeDone = true;
    }
  } else if (proto === 'gossip') {
    if (e.text.includes('极端故障注入')) {
      questProgress.gossip.chaosSurvivedDone = true;
    }
    if (e.text.includes('100% 感染收敛') && engines.gossip.nodes.filter((n) => n.state === 'crashed').length >= 3) {
      questProgress.gossip.chaosSurvivedDone = true;
      questProgress.gossip.convergedDone = true;
    }
  }

  if (proto === activeProto) {
    latestBuilderCauseText = e.text;
    appendEvent(e);
  }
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
  raft: createRaftCluster({ nodeCount: 5, onEvent: (e) => handleEngineEvent('raft', e) }),
  paxos: createPaxosCluster({ nodeCount: 5, onEvent: (e) => handleEngineEvent('paxos', e) }),
  pbft: createPbftCluster({ nodeCount: 5, onEvent: (e) => handleEngineEvent('pbft', e) }),
  gossip: createGossipCluster({ nodeCount: 7, onEvent: (e) => handleEngineEvent('gossip', e) }),
};

function currentEngine() {
  return engines[activeProto];
}

// ============================================================================
// Explorer 模式：四大协议 3 步互动故事剧本 (Story Scripts)
// ============================================================================
const STORY_SCRIPTS = {
  raft: {
    protoLabel: '🎬 第一关 · 微信记账群防丢钱 (Raft)',
    nextProto: 'paxos',
    nextProtoLabel: '👉 下一关：双收银员抢麦 (Paxos)',
    steps: [
      {
        title: 'Step 1 / 3 · 日常记账：为什么必须凑齐 3 个人点头才算数？',
        desc: '现在 <b>S1 是记账群主</b>，所有转账都得找他。点击右侧按钮发起一笔转账，看看群主是怎么通知其他 4 位记账员，并等<b>超过半数（至少 3 人）</b>记好账才正式盖章生效的。',
        cta: '💰 记一笔账：向群主发起转账 ¥100',
        initSubtitle:
          '🎬 <b>【故事开场】</b> 5 台电脑组成微信记账群，<b>S1 是唯一记账群主</b>。点击下方金色脉冲按钮，向群主发起第一笔转账！',
        afterSubtitle:
          '🎬 <b>【定格解说】</b> 看到了吗？群主 S1 发出金色账单后，收到绿色的 <b>👌 已记好!</b> 满 <b>3 票（多数派）</b> 时，全群闪过绿光正式入账——<b>只要多数人记下了，哪怕坏掉 2 台电脑，账本也绝对丢不了！</b>',
        tone: 'aha',
        action: () => {
          if (engines.raft.isPartitioned()) engines.raft.healPartition();
          engines.raft.clientWrite();
          stepEngineFor(0.28);
        },
      },
      {
        title: 'Step 2 / 3 · 突发灾难：机房光缆被挖断，出现“真假双群主”！',
        desc: '假设挖掘机挖断了光缆，5 台电脑被红色激光切成左右两个孤岛：左边只剩 <b>[S1, S2]</b> 两个人，右边有 <b>[S3, S4, S5]</b> 三个人。如果有人趁乱向左边老群主 S1 塞一笔账，系统会让他入账吗？',
        cta: '⚡ 挖断光缆，并向左边老群主塞一笔“悬空账单”',
        initSubtitle:
          '🎬 <b>【第二幕】</b> 如果机房光缆被挖断，群被劈成两半，左边老群主 S1 还能随便给人记账吗？点击下方按钮亲眼见证！',
        afterSubtitle:
          '🎬 <b>【定格解说】</b> 关键的一幕！左边老群主 S1 加上自己只有 <b>2 个人（凑不够 3 票法定多数）</b>，这笔账<b>永远卡在黄色虚线“⏳悬空待作废”状态</b>；而右边 3 人多数派选出了新群主 S3 正常营业，宁可左边拒单也绝不下错账！',
        tone: 'alert',
        action: () => {
          if (!engines.raft.isPartitioned()) {
            engines.raft.triggerSplitBrain();
            stepEngineFor(0.65);
          }
          engines.raft.clientWriteMinority();
          stepEngineFor(0.18);
        },
      },
      {
        title: 'Step 3 / 3 · 破镜重圆：网线修好后，那笔“悬空假账”去哪了？',
        desc: '现在抢修人员把光缆接通了！猜一猜：左边老群主 S1 手里那笔没凑够 3 票的悬空账单，会污染全群，还是会被自动抹掉？',
        cta: '🩹 接通光缆：见证双群主合一与脏账自动抹除',
        initSubtitle:
          '🎬 <b>【终局悬念】</b> 光缆即将接通！左边没满 3 票的“悬空脏账”和右边的新群主正面碰撞，谁会服谁？',
        afterSubtitle:
          '🏆 <b>【Aha! 通关揭秘】</b> 光缆接通瞬间，老群主 S1 发现新群主级别更高，<b>主动退位并直接擦除了那笔没满 3 票的悬空账单</b>，5 本账恢复 100% 一致！这就是微信支付与分布式数据库断网不丢钱的秘密。',
        tone: 'aha',
        action: () => {
          if (!engines.raft.isPartitioned()) {
            engines.raft.triggerSplitBrain();
            stepEngineFor(0.65);
            engines.raft.clientWriteMinority();
            stepEngineFor(0.35);
          }
          engines.raft.healPartition();
          stepEngineFor(0.55);
        },
      },
    ],
  },
  paxos: {
    protoLabel: '🎬 第二关 · 双收银员抢麦惨案 (Paxos)',
    nextProto: 'pbft',
    nextProtoLabel: '👉 下一关：群聊对账抓内鬼 (PBFT)',
    steps: [
      {
        title: 'Step 1 / 3 · 两步记账法：没有固定群主时，大家怎么记账？',
        desc: '在早期的 Paxos 世界里没有固定群主，谁想记账都要走两步：<b>第一步先喊个号码牌（如 2.1号）让大伙答应只听你的，第二步再把账单发给大家记下</b>。先来看看只有 S1 一个人喊话时的和平景象。',
        cta: '📢 让收银员 S1 按“先抢号、再写账”两步法记一笔账',
        initSubtitle:
          '🎬 <b>【故事开场】</b> 如果没有固定群主，收银员 S1 必须先拿喇叭“抢号”，等多数人答应后再“写账”。点击下方按钮试试！',
        afterSubtitle:
          '🎬 <b>【定格解说】</b> 没有固定群主时，S1 必须先发青色光束<b>“📢 我喊2.1号”</b>，等 3 人答应后，再发金色光束<b>“✍️ 写账”</b>——虽然多跑了一趟来回，但只有一个人喊话时还算和平。',
        tone: 'normal',
        action: () => {
          engines.paxos.reset();
          layoutNodes();
          engines.paxos.startProposal();
          stepEngineFor(0.22);
        },
      },
      {
        title: 'Step 2 / 3 · 灾难降临：两位收银员同时拿喇叭抢麦，全店卡死！',
        desc: '如果 <b>S1 和 S2 两位收银员同时拿喇叭抢麦</b>呢？S1 刚抢到 2.1号准备写账，S2 立刻喊出更大的 3.2号截胡；等 S2 准备写账，S1 又喊出 4.1号报复！点击看看什么叫“活锁”。',
        cta: '💥 让 S1 和 S2 同时拿喇叭抢麦抬价 (触发活锁)',
        initSubtitle:
          '🎬 <b>【冲突升级】</b> 当两位收银员 S1 和 S2 互不相让同时拿着大喇叭抬价抢麦时，店里的记账员会听谁的？',
        afterSubtitle:
          '🎬 <b>【定格解说】</b> 满屏红光 <b>❌ 拒收! 有人喊了更高的号</b>！因为记账员“只认更大的号码牌”，S1 刚抢到号准备写账就被 S2 截胡，紧接着 S1 又喊更高号报复——<b>全网疯狂发包却一笔账都记不进去，这就是著名的 Paxos 活锁！</b>',
        tone: 'alert',
        action: () => {
          engines.paxos.triggerLivelock();
          stepEngineFor(0.65);
        },
      },
      {
        title: 'Step 3 / 3 · 终极破局：别抢麦了，选个固定班长吧！',
        desc: '怎么救活这家卡死的收银台？工程界的做法是：<b>让抢麦失败的人退让，并干脆确立 S1 为长期固定班长（Multi-Paxos）</b>，以后省掉第一步抢号，直接一步写账！',
        cta: '👑 开启退让机制并确立 S1 为长期班长 (Multi-Paxos)',
        initSubtitle:
          '🎬 <b>【破局时刻】</b> 既然大家抢麦会卡死，不如让 S2 退让，直接封 S1 当长期固定班长！点击见证活锁瞬间解除。',
        afterSubtitle:
          '🏆 <b>【Aha! 通关揭秘】</b> 一旦确立固定班长 S1，不仅抢麦活锁瞬间消失，连第一步“抢号”都省掉了，一步到位直接记账！<b>其实，加了固定班长的 Paxos，就进化成了你刚才在第一关看到的 Raft。</b>',
        tone: 'aha',
        action: () => {
          engines.paxos.resolveLivelock();
          stepEngineFor(0.25);
        },
      },
    ],
  },
  pbft: {
    protoLabel: '🎬 第三关 · 群聊对账抓内鬼 (PBFT)',
    nextProto: 'gossip',
    nextProtoLabel: '👉 下一关：八卦传言抗宕机 (Gossip)',
    steps: [
      {
        title: 'Step 1 / 3 · 群里有内鬼：S4 被黑客控制，故意群发假账单！',
        desc: '前面两个协议都假设电脑“只会死机、不会撒谎”。但如果在金融或区块链群里，<b>S4 变成了紫色的黑客内鬼 😈，故意群发假账单</b>呢？点击看看 4 个好人怎么靠“互相交叉对账”揪出他。',
        cta: '🔍 发起转账：看 4 个好人如何互相核对揪出内鬼 S4',
        initSubtitle:
          '🎬 <b>【故事开场】</b> 注意右下角紫色的 <b>S4 是潜伏黑客内鬼 😈</b>！当群主发单后，内鬼会故意广播假账单，好人们怎么防？',
        afterSubtitle:
          '🎬 <b>【定格解说】</b> 注意看那张青色交叉大网！收到群主账单后，大家没有盲信，而是<b>每个人向所有人交叉发消息核对</b>。虽然紫色内鬼 S4 狂发 <b>😈 假账单: 偷偷转走¥999</b>，但好人凑齐了 <b>3 张以上一致的真签章</b>，直接把假账当垃圾屏蔽！',
        tone: 'normal',
        action: () => {
          engines.pbft.reset();
          layoutNodes();
          engines.pbft.startTransaction();
          stepEngineFor(0.55);
        },
      },
      {
        title: 'Step 2 / 3 · 最恐怖危机：如果连发号施令的“群主 S1”自己都叛变了？',
        desc: '小内鬼 S4 捣乱不怕，那如果<b>发号施令的群主 S1 亲自叛变</b>呢？他跟左边说“转账100”，却跟右边说“偷转999”！点击看看好人们互相交叉对账时会发生什么。',
        cta: '😈 让群主 S1 亲自叛变，给左右两边发“阴阳假账单”',
        initSubtitle:
          '🎬 <b>【最高危机】</b> 如果连群主 S1 都被黑客收买，给左右两边群友发不一样的“阴阳假账单”，系统会崩溃吗？',
        afterSubtitle:
          '🎬 <b>【定格解说】</b> 抓个正着！好人在互相交叉对账时，发现<b>“为什么群主发给你的金额和发给我的不一样？！”</b> 全群立刻拉响红色警报 <b>🚨 群主发假账，集体罢免他!</b>，把叛徒群主 S1 踢下台，由 S2 接任新群主！',
        tone: 'alert',
        action: () => {
          engines.pbft.triggerPrimaryBetrayal();
          stepEngineFor(0.58);
        },
      },
      {
        title: 'Step 3 / 3 · 安全极限：为什么防内鬼至少要 4 个人（3f+1）？',
        desc: '既然交叉对账这么强，如果我们<b>再策反一个内鬼（5 个人里有 2 个内鬼 vs 3 个好人）</b>，好人还能稳赢吗？点击测试防内鬼的数学安全极限！',
        cta: '⚠️ 再策反一个内鬼（2个内鬼 vs 3个好人），测试安全极限',
        initSubtitle:
          '🎬 <b>【安全边界】</b> 5 个人的群里如果出现第 2 个内鬼，好人还能靠投票压制内鬼吗？点击揭晓黄金定律！',
        afterSubtitle:
          '🏆 <b>【Aha! 通关揭秘】</b> 顶栏警报变红！当 5 人里有 2 个内鬼时，好人随时可能被内鬼联手骗过！<b>黄金定律：防死机只需 2f+1（3台防1台死机），防内鬼撒谎必须 3f+1（至少4台才能防1个内鬼），且要付出全网交叉对账的通信代价。</b>',
        tone: 'aha',
        action: () => {
          engines.pbft.reset();
          layoutNodes();
          // 默认 S4(id=3) 是内鬼，再将 S3(id=2) 设为第二个内鬼
          if (!engines.pbft.nodes[2].isTraitor) {
            engines.pbft.toggleTraitor(2);
          }
          engines.pbft.startTransaction();
          stepEngineFor(0.55);
        },
      },
    ],
  },
  gossip: {
    protoLabel: '🎬 第四关 · 八卦传言抗宕机 (Gossip)',
    nextProto: 'raft',
    nextProtoLabel: '🔄 重新回看第一关 (Raft)',
    steps: [
      {
        title: 'Step 1 / 3 · 一传二，二传四：没有群主的八卦是怎么传遍全场的？',
        desc: '如果全球有上万台电脑，找群主或全员交叉对账早就把网络堵死了。Gossip 像极了办公室传八卦：<b>随便把新消息塞给 G1，每一轮听到消息的人随机拉 2 个邻居咬耳朵</b>。',
        cta: '💬 向 G1 透露一条新八卦，看它“一传二”指数扩散',
        initSubtitle:
          '🎬 <b>【故事开场】</b> 7 台电脑没有任何群主！点击下方按钮，悄悄向 G1 透露一条新八卦，看它如何像流行病一样一传二、二传四！',
        afterSubtitle:
          '🎬 <b>【定格解说】</b> 1 传 2，2 传 4，4 传 7！不需要任何群主指挥，仅仅经历了 <b>3 轮咬耳朵（3 跳）</b>，7 台电脑就全部收到了青色的 <b>💬 听说了吗? 最新消息</b>！',
        tone: 'normal',
        action: () => {
          simSpeed = 1.0;
          $$('.spd-btn').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.speed) === 1));
          engines.gossip.reset();
          layoutNodes();
          engines.gossip.injectRumor(0);
          stepEngineFor(0.22);
        },
      },
      {
        title: 'Step 2 / 3 · 极限破坏：炸掉将近一半服务器，八卦会被掐断吗？',
        desc: '在第一关的 Raft 里，如果死掉一半电脑，群主就因为凑不够多数票而彻底停摆。那在 Gossip 八卦网里，如果我们<b>一口气炸毁 7 台中的 3 台</b>，新八卦还能传过去吗？',
        cta: '💣 一键炸毁 3/7 台电脑，再放出一条新八卦测试绕路',
        initSubtitle:
          '🎬 <b>【极限抗揍】</b> 炸掉将近一半机房（G2、G4、G6 断电死机），没有群主的八卦网会瘫痪还是自动绕路？',
        afterSubtitle:
          '🎬 <b>【定格解说】</b> 太顽强了！哪怕 7 台里炸毁了 3 台（换作第一关的 Raft 早已因凑不够多数票而停摆），活着的人只要<b>随机换个还活着的邻居继续咬耳朵</b>，新八卦依然自动绕过废墟传遍全网！',
        tone: 'aha',
        action: () => {
          engines.gossip.chaosKillThree();
          stepEngineFor(0.25);
        },
      },
      {
        title: 'Step 3 / 3 · 架构师的取舍：既然八卦这么抗揍，为什么不拿它记银行账？',
        desc: '仔细看八卦传播的中途：在“一传二”的路上，<b>G1 已经知道新消息了，而远处的电脑还停留在老黄历</b>。点击 0.5 倍慢动作，亲眼捕捉这几秒钟的“消息时差”！',
        cta: '🔍 0.5倍慢动作重放：观察“有人先知道、有人后知道”的时差',
        initSubtitle:
          '🎬 <b>【终极思考】</b> 既然传八卦又快又抗揍，为什么微信支付和银行不拿 Gossip 来记账？点击慢动作揭晓答案！',
        afterSubtitle:
          '🏆 <b>【Aha! 四大协议终极通关】</b> 破案了！Gossip 在传话中途会有几秒钟<b>“G1 已经是新消息，但远处的 G5 还是老黄历”</b>。所以真实大型系统都是<b>黄金搭档：底层用 Gossip 传服务器死活名单（抗揍高可用），顶层管钱的账本用 Raft 强群主锁死（绝对不错账）！</b>',
        tone: 'aha',
        action: () => {
          simSpeed = 0.5;
          $$('.spd-btn').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.speed) === 0.5));
          engines.gossip.reset();
          layoutNodes();
          engines.gossip.injectRumor(0);
          stepEngineFor(0.22);
        },
      },
    ],
  },
};

function stepEngineFor(sec) {
  const steps = Math.max(1, Math.ceil(sec / 0.02));
  const eng = currentEngine();
  for (let i = 0; i < steps; i++) {
    eng.step(sec / steps);
  }
}

function runStoryStep(stepIdx = storyState[activeProto].step) {
  const script = STORY_SCRIPTS[activeProto];
  if (!script) return;
  const clamped = Math.max(0, Math.min(script.steps.length - 1, Number(stepIdx) || 0));
  const st = storyState[activeProto];
  st.step = clamped;
  const stepDef = script.steps[clamped];
  stepDef.action();
  st.done[clamped] = true;
  st.customSubtitle = stepDef.afterSubtitle;
  st.subtitleTone = stepDef.tone || 'normal';
  updateTelemetryDom();
  drawCanvas(performance.now());
}

function selectStoryStep(stepIdx) {
  const script = STORY_SCRIPTS[activeProto];
  if (!script) return;
  const clamped = Math.max(0, Math.min(script.steps.length - 1, Number(stepIdx) || 0));
  const st = storyState[activeProto];
  st.step = clamped;
  st.customSubtitle = script.steps[clamped].initSubtitle;
  st.subtitleTone = 'normal';
  updateTelemetryDom();
}

// ============================================================================
// Builder 模式：互动闯关任务卡 & 反事实横向思考配置
// ============================================================================
const BUILDER_QUESTS = {
  raft: {
    title: '挑战 01：亲手制造并回滚一条“幽灵脏日志” (§5.3)',
    desc: '验证 Raft 脑裂安全性：让少数派旧 Leader 写入一条黄色虚线「未提交日志」，再愈合网络看新 Leader 如何强制将其截断回滚。',
    getSteps: () => {
      const p = questProgress.raft;
      const hasUncommitted = engines.raft.nodes.some((n) => n.log.length > n.commitIndex);
      if (engines.raft.isPartitioned()) p.splitDone = true;
      if (engines.raft.isPartitioned() && hasUncommitted) p.minorityDirtyDone = true;
      return [
        { label: '① 点击「激光切开脑裂分区 (2 vs 3)」制造双主隔离', done: p.splitDone },
        { label: '② 点击「! 向旧 Leader 写脏数据」制造黄色虚线未提交日志', done: p.minorityDirtyDone },
        { label: '③ 点击「愈合网络分区」见证旧主退位与脏日志回滚抹除', done: p.rollbackDone },
      ];
    },
    isCompleted: () => questProgress.raft.rollbackDone,
    nextActionLabel: () => {
      const p = questProgress.raft;
      if (!engines.raft.isPartitioned() && !p.minorityDirtyDone) return '⚡ 第一步：切开脑裂分区 (2 vs 3)';
      if (engines.raft.isPartitioned() && !p.minorityDirtyDone) return '⚡ 第二步：向少数派旧 Leader 写脏日志';
      if (engines.raft.isPartitioned()) return '⚡ 第三步：愈合分区触发日志回滚';
      return '🔄 重新演练脑裂脏日志回滚';
    },
    runNextAction: () => {
      const p = questProgress.raft;
      if (!engines.raft.isPartitioned() && !p.minorityDirtyDone) {
        engines.raft.triggerSplitBrain();
        stepEngineFor(0.65);
        p.splitDone = true;
      } else if (engines.raft.isPartitioned() && !p.minorityDirtyDone) {
        engines.raft.clientWriteMinority();
        stepEngineFor(0.25);
        p.minorityDirtyDone = true;
      } else if (engines.raft.isPartitioned()) {
        engines.raft.healPartition();
        stepEngineFor(0.6);
        p.rollbackDone = true;
      } else {
        p.splitDone = false;
        p.minorityDirtyDone = false;
        p.rollbackDone = false;
        engines.raft.reset();
        engines.raft.triggerSplitBrain();
        stepEngineFor(0.65);
        p.splitDone = true;
      }
      updateTelemetryDom();
    },
    counterfactualTitle: '💡 横向思考：为什么其他协议在这里会挂？',
    counterfactualBody:
      'Raft 为了保证绝对不写错账（CP 强一致），宁可让左边 2 台少数派节点（2 < Quorum 3）拒绝提交任何写入；若换成 Gossip（AP 最终一致），两边会各自继续接受写入，但网络恢复后会产生双版本数据冲突。',
  },
  paxos: {
    title: '挑战 02：触发 Basic Paxos 双主抢麦活锁并用 Multi-Paxos 破局',
    desc: '观察右侧 PROMISED (max_n) 列：先触发 S1 与 S2 交替抬高提案号互相打断对方的 Phase 2 Accept，再晋升 Multi-Paxos 消除活锁。',
    getSteps: () => {
      const p = questProgress.paxos;
      if (engines.paxos.isLivelock()) p.livelockDone = true;
      if (engines.paxos.isMultiPaxos() && p.livelockDone) p.multiResolvedDone = true;
      return [
        { label: '① 点击「触发双 Proposer 活锁竞争」观察满屏 NACK 抢占火花', done: p.livelockDone },
        { label: '② 点击「开启随机退避 / 晋升 Multi-Paxos」实现 1-RTT 直接共识', done: p.multiResolvedDone },
      ];
    },
    isCompleted: () => questProgress.paxos.livelockDone && questProgress.paxos.multiResolvedDone,
    nextActionLabel: () => {
      if (!questProgress.paxos.livelockDone || !engines.paxos.isLivelock()) {
        return '⚡ 第一步：触发 S1/S2 双 Proposer 活锁';
      }
      return '⚡ 第二步：晋升 Multi-Paxos 破除活锁';
    },
    runNextAction: () => {
      if (!questProgress.paxos.livelockDone || (!engines.paxos.isLivelock() && !questProgress.paxos.multiResolvedDone)) {
        engines.paxos.triggerLivelock();
        stepEngineFor(0.65);
        questProgress.paxos.livelockDone = true;
      } else {
        engines.paxos.resolveLivelock();
        stepEngineFor(0.45);
        questProgress.paxos.multiResolvedDone = true;
      }
      updateTelemetryDom();
    },
    counterfactualTitle: '💡 横向思考：为什么 Raft 不会出现这种写请求抢麦死循环？',
    counterfactualBody:
      'Basic Paxos 允许任意节点随时发起 Phase 1 Prepare 抢号；而 Raft 强制“先选出唯一 Leader，再由 Leader 单向复制日志”——未当选节点根本无权发起写复制，从根源上砍掉了写路径上的双主活锁。',
  },
  pbft: {
    title: '挑战 03：识破拜占庭内鬼投毒 & 罢免双花叛变主节点',
    desc: '先观察 4 颗诚实节点如何通过 O(N²) 交叉验签屏蔽 S4 叛徒毒包，再触发主节点 S1 亲自叛变双花，触发 VIEW-CHANGE 将其罢免！',
    getSteps: () => {
      const p = questProgress.pbft;
      return [
        { label: '① 点击「发起 PBFT 交易」集齐 ✓3 张一致证书屏蔽 S4 毒包', done: p.poisonBlockedDone },
        { label: '② 点击「让主节点 S1 叛变双花」触发 VIEW-CHANGE 切换至 V02', done: p.viewChangeDone },
      ];
    },
    isCompleted: () => questProgress.pbft.poisonBlockedDone && questProgress.pbft.viewChangeDone,
    nextActionLabel: () => {
      if (!questProgress.pbft.poisonBlockedDone) return '⚡ 第一步：发起 PBFT 交叉验签抗投毒';
      return '⚡ 第二步：让主节点 S1 叛变触发 View Change';
    },
    runNextAction: () => {
      if (!questProgress.pbft.poisonBlockedDone) {
        engines.pbft.startTransaction();
        stepEngineFor(0.95);
        questProgress.pbft.poisonBlockedDone = true;
      } else {
        engines.pbft.triggerPrimaryBetrayal();
        stepEngineFor(1.1);
        questProgress.pbft.viewChangeDone = true;
      }
      updateTelemetryDom();
    },
    counterfactualTitle: '💡 横向思考：为什么 Raft / Paxos 在这里会直接被黑客攻破？',
    counterfactualBody:
      'Raft 和 Paxos 属于 CFT（只防死机不防篡改），Follower 盲目信任 Leader 发来的日志。如果 Raft 的 Leader 被黑客控制发假账，全网会乖乖跟着写假账！只有 PBFT 通过 3f+1 与 O(N²) 全网交叉核对才能防住内鬼。',
  },
  gossip: {
    title: '挑战 04：测试去中心化网络的“半数阵亡”极限绕路收敛',
    desc: '一键击毁 3/7 台节点（或手动点灭第 4 台节点突破半数），验证 Gossip 在无中心主节点下依然能靠随机邻居传染实现 100% 存活收敛。',
    getSteps: () => {
      const p = questProgress.gossip;
      return [
        { label: '① 点击「击毁 3/7 节点测试去中心化绕路收敛」注入极端故障', done: p.chaosSurvivedDone },
        { label: '② 观察流言在 O(log N) 跳内绕过宕机节点覆盖全部存活节点', done: p.convergedDone },
      ];
    },
    isCompleted: () => questProgress.gossip.chaosSurvivedDone && questProgress.gossip.convergedDone,
    nextActionLabel: () => '⚡ 一键击毁 3/7 节点并测试流言绕路收敛',
    runNextAction: () => {
      engines.gossip.chaosKillThree();
      questProgress.gossip.chaosSurvivedDone = true;
      stepEngineFor(1.6);
      questProgress.gossip.convergedDone = true;
      updateTelemetryDom();
    },
    counterfactualTitle: '💡 横向思考：为什么 PBFT 不能用在几千台节点的超大规模集群？',
    counterfactualBody:
      '看顶栏的包数量：5 节点 PBFT 单笔交易就要发 O(N²) ≈ 20~36 个交叉签名包；若是 1000 台节点，单次共识要发 100 万个包！而 Gossip 每轮仅随机挑 K=2 个邻居（O(N log N)），专为万级节点状态同步而生。',
  },
};

// ============================================================================
// Interviewer 模式：画布顶部面试高频拷问速验条配置 (#interviewer-verify-bar)
// ============================================================================
const INTERVIEWER_CASES = {
  raft: [
    {
      btn: '🔥 拷问1: 脑裂下旧 Leader 脏日志如何回滚? (§5.3 实测)',
      proof:
        '【§5.3 Log Matching 实测证明】已自动切开 2 vs 3 脑裂并向旧主 S1(T01) 写入未提交脏日志 #3，随后愈合分区：右侧多数派新主 S3(T02) 发送 AppendEntries，S1 检测到 Term<T02 立即退位，并按 PrevLogIndex/PrevLogTerm 截断未提交脏日志！',
      run: () => {
        engines.raft.reset();
        layoutNodes();
        engines.raft.triggerSplitBrain();
        stepEngineFor(0.65);
        engines.raft.clientWriteMinority();
        stepEngineFor(0.35);
        engines.raft.healPartition();
        stepEngineFor(0.55);
      },
    },
    {
      btn: '🔥 拷问2: 为什么不能直接提交旧 Term 日志? (§5.4.2)',
      proof:
        '【Raft §5.4.2 Safety 铁律】Leader 绝不能仅靠统计“旧 Term 日志已复制到多数派”就直接推进 commitIndex（否则在 Figure 8 连环崩溃下会被后续 Leader 覆盖）——必须等当前新 Term 至少有一条新日志达成多数派，才能连带间接提交旧 Term 日志！',
      run: () => {
        engines.raft.reset();
        layoutNodes();
        engines.raft.clientWrite();
        stepEngineFor(0.45);
      },
    },
  ],
  paxos: [
    {
      btn: '🔥 拷问1: 复现 Dueling Proposers 活锁与 P2c 不变量',
      proof:
        '【Basic Paxos 活锁实测】S1 广播 Prepare(2.1) 获多数派 Promise 后准备发 Accept(2.1)，此时 S2 插队广播更高编号 Prepare(3.2) 刷新了 Acceptor 的 promisedBallot(max_n=3.2)，导致 S1 的 Accept(2.1 < 3.2) 被满屏红色 NACK 拒绝！',
      run: () => {
        engines.paxos.reset();
        layoutNodes();
        engines.paxos.triggerLivelock();
        stepEngineFor(0.75);
      },
    },
    {
      btn: '🔥 拷问2: Basic Paxos (2-RTT) 如何演进为 Multi-Paxos (1-RTT)?',
      proof:
        '【Multi-Paxos 稳态优化】通过引入 Randomized Backoff + Leader 租约，让 S1 一次性预占后续全部实例的 Prepare 承诺权，稳态写请求直接跳过 Phase 1a/1b，仅执行 1-RTT 的 Phase 2a/2b (Accept → Accepted)，消息复杂度与 Raft 等价。',
      run: () => {
        engines.paxos.resolveLivelock();
        stepEngineFor(0.45);
      },
    },
  ],
  pbft: [
    {
      btn: '🔥 拷问1: 推导为什么 BFT 必须是 3f+1 而不是 2f+1?',
      proof:
        '【3f+1 数学下界证明】N 节点容忍 f 个拜占庭故障：因最坏有 f 个诚实节点刚好网络延迟未响应，系统收到 N-f 票就必须决策；但其中可能混入 f 张叛徒假票！要让诚实真票严格多于假票：(N - f) - f > f ⇒ N ≥ 3f + 1（f=1 时至少需 4 节点，Quorum = 2f+1 = 3）。',
      run: () => {
        engines.pbft.reset();
        layoutNodes();
        engines.pbft.startTransaction();
        stepEngineFor(0.65);
      },
    },
    {
      btn: '🔥 拷问2: 主节点 Equivocation 双花与 View Change 罢免流程',
      proof:
        '【Primary 双花罢免实测】主节点 S1 向左半区发 tx#2、向右半区发 FAKE#999。诚实副本在 Phase 2 O(N²) 全连接交叉核对摘要时捕获冲突，立即广播 VIEW-CHANGE 切换至 View V02，由 S2 接任新 Primary 完成自愈。',
      run: () => {
        engines.pbft.reset();
        layoutNodes();
        engines.pbft.triggerPrimaryBetrayal();
        stepEngineFor(0.95);
      },
    },
  ],
  gossip: [
    {
      btn: '🔥 拷问1: Fanout=2 下的 O(log N) 收敛跳数与抗毁性实测',
      proof:
        '【Epidemic 流行病收敛实测】已随机击毁 3/7 节点（43% 战损，CP 协议已因失去多数派停摆）。Gossip 每轮随机抽取 K=2 个存活邻居推送状态，仅用 3 跳（Hops ≤ 3）即绕过故障区实现 100% 存活节点状态收敛。',
      run: () => {
        engines.gossip.chaosKillThree();
        stepEngineFor(0.75);
      },
    },
    {
      btn: '🔥 拷问2: 生产架构如何组合 Gossip (AP) + Raft (CP)?',
      proof:
        '【工业界分层共识架构 (CockroachDB / TiKV / Consul)】底层集群成员存活探测（SWIM）、节点发现与路由表广播采用 Gossip（去中心化、O(N log N)、容忍 N-1 故障）；顶层核心事务与元数据分片（Multi-Raft Group）采用 Raft 保证严格线性一致。',
      run: () => {
        engines.gossip.reset();
        layoutNodes();
        engines.gossip.injectRumor(0);
        stepEngineFor(0.45);
      },
    },
  ],
};

let activeVerifyCaseIdx = -1;

function runVerifyCase(idx = 0) {
  const cases = INTERVIEWER_CASES[activeProto];
  if (!cases || !cases[idx]) return;
  activeVerifyCaseIdx = idx;
  cases[idx].run();
  if (ivbProofEl) {
    ivbProofEl.hidden = false;
    ivbProofEl.textContent = cases[idx].proof;
  }
  if (ivbCase0Btn) ivbCase0Btn.classList.toggle('is-active', idx === 0);
  if (ivbCase1Btn) ivbCase1Btn.classList.toggle('is-active', idx === 1);
  updateTelemetryDom();
  drawCanvas(performance.now());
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

  const persona = getPersona();
  const cx = cw * 0.5;
  const cy = coverMode ? ch * 0.5 : persona === 'explorer' ? ch * 0.45 : ch * 0.48;
  const radius = Math.min(cw, ch) * (coverMode ? 0.31 : persona === 'explorer' ? 0.25 : 0.255);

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
      n.y = cy + Math.sin(a) * radius * 0.94;
    });
  }

  const gNodes = engines.gossip.nodes;
  gNodes.forEach((n, i) => {
    const a = -Math.PI * 0.5 + (i * Math.PI * 2) / gNodes.length;
    n.x = cx + Math.cos(a) * radius * 1.08;
    n.y = cy + Math.sin(a) * radius * 0.94;
  });
}

addEventListener('resize', layoutNodes);
layoutNodes();

function syncProtoTabTitles(persona = getPersona()) {
  const map = PROTO_TAB_METAS[persona] || PROTO_TAB_METAS.interviewer;
  $$('.proto-tab').forEach((btn) => {
    const p = btn.dataset.proto;
    const m = map[p];
    if (!m) return;
    const numEl = btn.querySelector('.pt-num');
    const nameEl = btn.querySelector('.pt-name');
    const tagEl = btn.querySelector('.pt-tag');
    if (numEl) numEl.textContent = m.num;
    if (nameEl) nameEl.textContent = m.name;
    if (tagEl) tagEl.textContent = m.tag;
  });
}

function switchProtocol(proto) {
  if (!engines[proto]) return;
  activeProto = proto;
  selectedNodeId = 0;
  activeVerifyCaseIdx = -1;
  if (ivbProofEl) ivbProofEl.hidden = true;
  if (ivbCase0Btn) ivbCase0Btn.classList.remove('is-active');
  if (ivbCase1Btn) ivbCase1Btn.classList.remove('is-active');

  $$('.proto-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.proto === proto));
  $$('.cmp-card').forEach((c) => c.classList.toggle('is-active', c.dataset.cmp === proto));

  $('#ctrl-raft').hidden = proto !== 'raft';
  $('#ctrl-paxos').hidden = proto !== 'paxos';
  $('#ctrl-pbft').hidden = proto !== 'pbft';
  $('#ctrl-gossip').hidden = proto !== 'gossip';

  eventListEl.innerHTML = '';
  storyState[proto].customSubtitle = null;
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

function updateExplorerAndBuilderOverlays(persona) {
  // 1. 顶部 Explorer 状态胶囊
  if (explorerCapsuleEl && explorerCapsuleTextEl) {
    let capText = '🟢 账本安全同步中';
    let capCls = 'explorer-status-capsule';
    if (activeProto === 'raft') {
      if (engines.raft.isPartitioned()) {
        capText = '🔴 光缆被挖断隔离中 (左2人 vs 右3人)';
        capCls = 'explorer-status-capsule is-danger';
      } else {
        capText = '🟢 微信记账群安全同步中';
      }
    } else if (activeProto === 'paxos') {
      if (engines.paxos.isLivelock()) {
        capText = '🚨 发现双收银员抢麦活锁警报!';
        capCls = 'explorer-status-capsule is-danger';
      } else if (engines.paxos.isMultiPaxos()) {
        capText = '🟢 固定班长 S1 极速记账中';
      } else {
        capText = '🟢 两步抢号记账就绪';
      }
    } else if (activeProto === 'pbft') {
      const tCount = engines.pbft.getTraitorCount();
      if (tCount > 1) {
        capText = '🚨 警报：内鬼人数超标 (2内鬼 vs 3好人)!';
        capCls = 'explorer-status-capsule is-danger';
      } else {
        capText = '🛡️ 交叉对账护盾开启 (已防住1名内鬼)';
        capCls = 'explorer-status-capsule is-warn';
      }
    } else if (activeProto === 'gossip') {
      const crashed = engines.gossip.nodes.filter((n) => n.state === 'crashed').length;
      if (crashed > 0) {
        capText = `🟡 ${crashed}台电脑死机 · 八卦自动绕路传染中`;
        capCls = 'explorer-status-capsule is-warn';
      } else {
        capText = '🟢 八卦传言网络畅通无阻';
      }
    }
    explorerCapsuleEl.className = capCls;
    explorerCapsuleTextEl.textContent = capText;
  }

  // 2. Explorer 底部 3 步剧情闯关导览卡 & 顶部电影定格字幕
  const script = STORY_SCRIPTS[activeProto];
  const st = storyState[activeProto];
  if (script && st) {
    const stepDef = script.steps[st.step] || script.steps[0];
    if (sgcProtoLabelEl) sgcProtoLabelEl.textContent = script.protoLabel;
    if (sgcTitleEl) sgcTitleEl.textContent = stepDef.title;
    if (sgcDescEl) sgcDescEl.innerHTML = stepDef.desc;
    if (sgcCtaBtn) sgcCtaBtn.textContent = stepDef.cta;
    if (sgcPrevBtn) sgcPrevBtn.disabled = st.step <= 0;
    if (sgcNextBtn) sgcNextBtn.disabled = st.step >= script.steps.length - 1;
    if (sgcNextProtoBtn) {
      sgcNextProtoBtn.hidden = st.step < script.steps.length - 1;
      sgcNextProtoBtn.textContent = script.nextProtoLabel;
    }

    $$('.sgc-step-pill').forEach((pill) => {
      const idx = Number(pill.dataset.step);
      pill.classList.toggle('is-active', idx === st.step);
      pill.classList.toggle('is-done', Boolean(st.done[idx]) && idx !== st.step);
    });

    if (persona === 'explorer' && lsbBannerEl && lsbBadgeEl && lsbContentEl) {
      const subHtml = st.customSubtitle || stepDef.initSubtitle;
      const tone = st.customSubtitle ? st.subtitleTone : 'normal';
      lsbBannerEl.className = `live-subtitle-banner${tone === 'aha' ? ' is-aha' : tone === 'alert' ? ' is-alert' : ''}`;
      lsbBadgeEl.textContent = tone === 'aha' ? '🏆 Aha! 通关揭秘' : tone === 'alert' ? '🚨 冲突定格' : '🎬 定格解说';
      lsbContentEl.innerHTML = subHtml;
    }
  }

  // 3. Builder 顶部因果触发横幅 & 右侧闯关任务卡
  const q = BUILDER_QUESTS[activeProto];
  if (q && bqcCardEl) {
    const steps = q.getSteps();
    const completed = q.isCompleted();
    bqcCardEl.classList.toggle('is-completed', completed);
    if (bqcBadgeEl) bqcBadgeEl.textContent = completed ? '🏆 闯关成功!' : '🎯 闯关进行中';
    if (bqcTitleEl) bqcTitleEl.textContent = q.title;
    if (bqcDescEl) bqcDescEl.textContent = q.desc;
    if (bqcStepsEl) {
      bqcStepsEl.innerHTML = steps
        .map(
          (s) =>
            `<div class="bqc-step-item${s.done ? ' is-done' : ''}"><span>${s.done ? '✅' : '⬜'}</span><span>${s.label}</span></div>`
        )
        .join('');
    }
    if (bqcActionBtn) bqcActionBtn.textContent = q.nextActionLabel();
    if (bcfTitleEl) bcfTitleEl.textContent = q.counterfactualTitle;
    if (bcfBodyEl) bcfBodyEl.textContent = q.counterfactualBody;

    if (persona === 'builder' && lsbBannerEl && lsbBadgeEl && lsbContentEl) {
      lsbBannerEl.className = `live-subtitle-banner${completed ? ' is-aha' : ''}`;
      lsbBadgeEl.textContent = completed ? '🏆 闯关达成' : '⚡ 实时因果规则';
      lsbContentEl.innerHTML = latestBuilderCauseText
        ? `<b>最新状态机跃迁：</b>${latestBuilderCauseText}`
        : `<b>动手破局提示：</b>点击底部沙盒按钮或右侧「${q.nextActionLabel()}」，实时观察画布双语因果气泡与日志矩阵演化。`;
    }
  }

  // 4. Interviewer 顶部高频拷问条按钮文案
  const ivCases = INTERVIEWER_CASES[activeProto];
  if (ivCases) {
    if (ivbCase0Btn && ivCases[0]) ivbCase0Btn.textContent = ivCases[0].btn;
    if (ivbCase1Btn && ivCases[1]) ivbCase1Btn.textContent = ivCases[1].btn;
  }
}

function updateTelemetryDom() {
  const persona = getPersona();
  syncProtoTabTitles(persona);
  updateExplorerAndBuilderOverlays(persona);

  if (streamTitleEl) {
    streamTitleEl.textContent =
      persona === 'builder' ? 'CAUSE & EFFECT TIMELINE · 因果状态时间轴' : 'RPC & STATE STREAM · 协议事件流';
  }

  if (activeProto === 'raft') {
    const nodes = engines.raft.nodes;
    const maxTerm = Math.max(...nodes.map((n) => n.term));
    const leaders = engines.raft.getActiveLeaders();
    const aliveCount = nodes.filter((n) => n.state !== 'crashed').length;
    const maxCommit = Math.max(...nodes.map((n) => n.commitIndex));
    const isPart = engines.raft.isPartitioned();

    statL1.textContent = persona === 'builder' ? '当前任期 TERM' : 'CLUSTER TERM';
    statTerm.textContent = `T${String(maxTerm).padStart(2, '0')}`;
    statL2.textContent = 'LEADER';
    statLeader.textContent = leaders.length ? leaders.map((l) => `${l.name}(T${l.term})`).join(' / ') : 'NONE';
    statL3.textContent = persona === 'builder' ? '法定多数票' : 'QUORUM';
    statQuorum.textContent = `3 / ${aliveCount} ALIVE`;
    statL4.textContent = 'COMMITTED';
    statCommit.textContent = `#${maxCommit} · O(N)`;
    statL5.textContent = persona === 'builder' ? '集群状态' : 'NETWORK';
    statNet.textContent = isPart ? 'SPLIT-BRAIN' : 'HEALTHY';
    statNet.className = `s-val ${isPart ? 'is-red' : 'is-green'}`;

    if (persona === 'explorer') {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>👑 记账群主 (负责发账单)</span>
        <span class="leg-item"><i class="dot follower"></i>📒 记账员 (收到并确认)</span>
        <span class="leg-item"><i class="dot candidate"></i>🙋 竞选群主中</span>
        <span class="leg-item"><i class="dot crashed"></i>💤 拔网线死机中</span>
      `;
    } else if (persona === 'builder') {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>👑 主节点 Leader</span>
        <span class="leg-item"><i class="dot follower"></i>📒 跟随者 Follower</span>
        <span class="leg-item"><i class="dot candidate"></i>🙋 候选人 Candidate</span>
        <span class="leg-item"><i class="dot crashed"></i>💀 宕机 Crashed</span>
      `;
    } else {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>LEADER (心跳/写入口)</span>
        <span class="leg-item"><i class="dot follower"></i>FOLLOWER (跟随者)</span>
        <span class="leg-item"><i class="dot candidate"></i>CANDIDATE (拉票竞选)</span>
        <span class="leg-item"><i class="dot crashed"></i>CRASHED (宕机离线)</span>
      `;
    }

    const sel = nodes[selectedNodeId] || nodes[0];
    nabTitle.textContent = `选中: ${sel.name} (${sel.state.toUpperCase()} · T${sel.term})`;
    nabBtn1.textContent = sel.state === 'crashed' ? '重启节点 (Recover)' : '击毁节点 (Crash)';
    nabBtn2.hidden = false;
    nabBtn2.textContent = '触发超时竞选 (Timeout)';

    const minorityLeader = isPart ? nodes.find((n) => n.state === 'leader' && n.partition === 0) : null;
    btnWriteMinority.hidden = !minorityLeader;
    btnSplitBrain.hidden = isPart;
    btnHeal.hidden = !isPart;

    matrixTitleEl.textContent =
      persona === 'builder' ? 'VISUAL LOG CARDS · 可视化账本状态卡' : 'REPLICATED LOG MATRIX · 复制日志状态机';
    matrixSubEl.textContent = '实线绿=已达成多数派提交 · 虚线黄=未满3票悬空脏日志';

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
          persona === 'builder'
            ? n.state === 'leader'
              ? '👑主'
              : n.state === 'candidate'
                ? '🙋竞'
                : n.state === 'crashed'
                  ? '💀断'
                  : '📒从'
            : n.state === 'leader'
              ? 'LDR'
              : n.state === 'candidate'
                ? 'CND'
                : n.state === 'crashed'
                  ? 'OFF'
                  : 'FLW';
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

    statL1.textContent = persona === 'builder' ? '当前抢号轮次' : 'BALLOT ROUND';
    statTerm.textContent = `R${String(px.getRound()).padStart(2, '0')}`;
    statL2.textContent = 'PROPOSERS';
    statLeader.textContent = isMulti ? 'S1 (MULTI)' : 'S1 & S2';
    statL3.textContent = persona === 'builder' ? '法定多数票' : 'QUORUM';
    statQuorum.textContent = '3 / 5 ACCEPT';
    statL4.textContent = 'RPC COUNT';
    statCommit.textContent = `${px.getRpcCount()} PKTS`;
    statL5.textContent = persona === 'builder' ? '集群状态' : 'STATE';
    statNet.textContent = isLive ? 'LIVELOCK!' : isMulti ? '1-RTT MULTI' : '2-PHASE';
    statNet.className = `s-val ${isLive ? 'is-red' : 'is-green'}`;

    if (persona === 'explorer') {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>📢 抢麦收银员 (喊号+写账)</span>
        <span class="leg-item"><i class="dot follower"></i>📒 听令记账员 (只认更大号码)</span>
        <span class="leg-item"><i class="dot candidate"></i>📢 阶段1: 抢号光束</span>
        <span class="leg-item"><i class="dot crashed"></i>❌ 号码太旧被拒收</span>
      `;
    } else if (persona === 'builder') {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>📢 提案者 Proposer</span>
        <span class="leg-item"><i class="dot follower"></i>🗳️ 接受者 Acceptor</span>
        <span class="leg-item"><i class="dot candidate"></i>阶段1: 抢号 Prepare</span>
        <span class="leg-item"><i class="dot crashed"></i>❌ 拒收 NACK (号太旧)</span>
      `;
    } else {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>PROPOSER (提案发起者)</span>
        <span class="leg-item"><i class="dot follower"></i>ACCEPTOR (投票接受者)</span>
        <span class="leg-item"><i class="dot candidate"></i>PREPARE (阶段1抢号)</span>
        <span class="leg-item"><i class="dot crashed"></i>NACK (编号过期被拒)</span>
      `;
    }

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
        const roleShort = persona === 'builder' ? (n.isProposer ? '📢提' : '🗳️受') : n.isProposer ? 'PRP' : 'ACC';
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

    statL1.textContent = persona === 'builder' ? '当前视图 VIEW' : 'VIEW / SEQ';
    statTerm.textContent = `V0${pb.getView()} · #${pb.getSeq()}`;
    statL2.textContent = 'PRIMARY';
    statLeader.textContent = `${primary.name}${primary.isTraitor ? '(😈)' : ''}`;
    statL3.textContent = persona === 'builder' ? '拜占庭多数派' : 'BFT QUORUM';
    statQuorum.textContent = `2f+1 (3/5) · f=${traitors}`;
    statL4.textContent = 'O(N²) RPC';
    statCommit.textContent = `${pb.getRpcCount()} PKTS`;
    statL5.textContent = persona === 'builder' ? '集群状态' : 'BYZANTINE';
    statNet.textContent = traitors <= 1 ? 'SHIELDED' : 'OVER LIMIT!';
    statNet.className = `s-val ${traitors <= 1 ? 'is-green' : 'is-red'}`;

    if (persona === 'explorer') {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>👑 发单群主</span>
        <span class="leg-item"><i class="dot follower"></i>🛡️ 诚实群友 (交叉对账)</span>
        <span class="leg-item"><i class="dot traitor"></i>😈 潜伏黑客内鬼 (发假账)</span>
        <span class="leg-item"><i class="dot candidate"></i>🔍 互相核对光束</span>
      `;
    } else if (persona === 'builder') {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>👑 主节点 Primary</span>
        <span class="leg-item"><i class="dot follower"></i>🛡️ 诚实副本 Honest</span>
        <span class="leg-item"><i class="dot traitor"></i>😈 拜占庭叛徒 Traitor</span>
        <span class="leg-item"><i class="dot candidate"></i>🔍 O(N²) 交叉验签</span>
      `;
    } else {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot leader"></i>PRIMARY (主节点)</span>
        <span class="leg-item"><i class="dot follower"></i>HONEST (诚实副本)</span>
        <span class="leg-item"><i class="dot traitor"></i>TRAITOR 😈 (拜占庭叛徒)</span>
        <span class="leg-item"><i class="dot candidate"></i>O(N²) 交叉验签光束</span>
      `;
    }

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
        const roleShort = n.isTraitor ? '😈叛' : n.isPrimary ? '👑主' : '🛡️诚';
        return `
          <div class="log-row">
            <div class="log-node-tag ${roleCls}"><span>${n.name}</span><span>${persona === 'interviewer' ? (n.isTraitor ? '😈BFT' : n.isPrimary ? 'PRM' : 'REP') : roleShort}</span></div>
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

    statL1.textContent = persona === 'builder' ? '当前流言版本' : 'RUMOR VER';
    statTerm.textContent = `V0${gs.getVersion()}`;
    statL2.textContent = 'TOPOLOGY';
    statLeader.textContent = 'LEADERLESS';
    statL3.textContent = persona === 'builder' ? '已同步节点数' : 'CONVERGED';
    statQuorum.textContent = `${converged} / ${alive.length} NODES`;
    statL4.textContent = 'HOPS / PKTS';
    statCommit.textContent = `${gs.getHops()}H · ${gs.getRpcCount()}P`;
    statL5.textContent = persona === 'builder' ? '集群状态' : 'CONSISTENCY';
    statNet.textContent = converged === alive.length ? 'CONVERGED' : 'SPREADING';
    statNet.className = `s-val ${converged === alive.length ? 'is-green' : 'is-cyan'}`;

    if (persona === 'explorer') {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot candidate"></i>📣 刚听到新八卦 (正拉2个邻居咬耳朵)</span>
        <span class="leg-item"><i class="dot follower"></i>😎 八卦已听全</span>
        <span class="leg-item"><i class="dot leader"></i>😶 还没听到新消息</span>
        <span class="leg-item"><i class="dot crashed"></i>💤 拔网线死机中</span>
      `;
    } else if (persona === 'builder') {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot candidate"></i>🧬 传染中 Infected</span>
        <span class="leg-item"><i class="dot follower"></i>✅ 已同步 Converged</span>
        <span class="leg-item"><i class="dot leader"></i>⏳ 待传染 Susceptible</span>
        <span class="leg-item"><i class="dot crashed"></i>💀 宕机 Crashed</span>
      `;
    } else {
      legendEl.innerHTML = `
        <span class="leg-item"><i class="dot candidate"></i>INFECTED (正在传播流言)</span>
        <span class="leg-item"><i class="dot follower"></i>CONVERGED (已感染免疫)</span>
        <span class="leg-item"><i class="dot leader"></i>SUSCEPTIBLE (待感染旧版本)</span>
        <span class="leg-item"><i class="dot crashed"></i>CRASHED (宕机节点)</span>
      `;
    }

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
  questProgress.raft.minorityDirtyDone = true;
  updateTelemetryDom();
});
$('#btn-kill-leader').addEventListener('click', () => {
  engines.raft.killCurrentLeader();
  updateTelemetryDom();
});
btnSplitBrain.addEventListener('click', () => {
  engines.raft.triggerSplitBrain();
  questProgress.raft.splitDone = true;
  updateTelemetryDom();
});
btnHeal.addEventListener('click', () => {
  if (questProgress.raft.minorityDirtyDone) questProgress.raft.rollbackDone = true;
  engines.raft.healPartition();
  updateTelemetryDom();
});

$('#btn-paxos-propose').addEventListener('click', () => {
  engines.paxos.startProposal();
  updateTelemetryDom();
});
$('#btn-paxos-livelock').addEventListener('click', () => {
  engines.paxos.triggerLivelock();
  questProgress.paxos.livelockDone = true;
  updateTelemetryDom();
});
$('#btn-paxos-resolve').addEventListener('click', () => {
  if (questProgress.paxos.livelockDone) questProgress.paxos.multiResolvedDone = true;
  engines.paxos.resolveLivelock();
  updateTelemetryDom();
});

$('#btn-pbft-tx').addEventListener('click', () => {
  engines.pbft.startTransaction();
  questProgress.pbft.poisonBlockedDone = true;
  updateTelemetryDom();
});
$('#btn-pbft-betray').addEventListener('click', () => {
  engines.pbft.triggerPrimaryBetrayal();
  questProgress.pbft.viewChangeDone = true;
  updateTelemetryDom();
});

$('#btn-gossip-inject').addEventListener('click', () => {
  engines.gossip.injectRumor(selectedNodeId);
  updateTelemetryDom();
});
$('#btn-gossip-chaos').addEventListener('click', () => {
  engines.gossip.chaosKillThree();
  questProgress.gossip.chaosSurvivedDone = true;
  updateTelemetryDom();
});

$('#btn-reset').addEventListener('click', () => {
  eventListEl.innerHTML = '';
  storyState[activeProto].customSubtitle = null;
  currentEngine().reset();
  layoutNodes();
  updateTelemetryDom();
});
$('#btn-clear-events').addEventListener('click', () => {
  eventListEl.innerHTML = '';
});

// 绑定 Explorer 3-Step Story Card 交互
if (sgcCtaBtn) {
  sgcCtaBtn.addEventListener('click', () => runStoryStep(storyState[activeProto].step));
}
if (sgcPrevBtn) {
  sgcPrevBtn.addEventListener('click', () => selectStoryStep(storyState[activeProto].step - 1));
}
if (sgcNextBtn) {
  sgcNextBtn.addEventListener('click', () => selectStoryStep(storyState[activeProto].step + 1));
}
if (sgcNextProtoBtn) {
  sgcNextProtoBtn.addEventListener('click', () => {
    const nextP = STORY_SCRIPTS[activeProto]?.nextProto;
    if (nextP) switchProtocol(nextP);
  });
}
$$('.sgc-step-pill').forEach((pill) => {
  pill.addEventListener('click', () => selectStoryStep(Number(pill.dataset.step)));
});
if (sgcBridgeBuilderBtn) {
  sgcBridgeBuilderBtn.addEventListener('click', () => {
    setPersona('builder', { source: 'story-bridge' });
  });
}

// 绑定 Builder Challenge Quest Card 交互
if (bqcActionBtn) {
  bqcActionBtn.addEventListener('click', () => {
    const q = BUILDER_QUESTS[activeProto];
    if (q) q.runNextAction();
  });
}
if (bqcBridgeInterviewerBtn) {
  bqcBridgeInterviewerBtn.addEventListener('click', () => {
    setPersona('interviewer', { source: 'quest-bridge' });
  });
}

// 绑定 Interviewer Quick-Verify Bar 交互
if (ivbCase0Btn) {
  ivbCase0Btn.addEventListener('click', () => runVerifyCase(0));
}
if (ivbCase1Btn) {
  ivbCase1Btn.addEventListener('click', () => runVerifyCase(1));
}
if (ivbOpenCodeBtn) {
  ivbOpenCodeBtn.addEventListener('click', () => {
    const toggleBtn = $('#tech-drawer-toggle');
    if (toggleBtn) toggleBtn.click();
    else if (techDrawerCtl && techDrawerCtl.open) techDrawerCtl.open();
  });
}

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

// 监听全局 Persona 切换：零重置无缝热切换 (Zero-Reset Hot-Swap)
onPersonaChange(() => {
  layoutNodes();
  updateTelemetryDom();
  drawCanvas(performance.now());
});

// ============================================================================
// 画布数据包气泡与节点标签三态实时转译器
// ============================================================================
function translatePacketLabel(p, fromNode, persona) {
  let col = '#ffb800';
  let label = '';

  if (p.type === 'RV' || p.type === 'PREPARE') {
    col = '#00f0ff';
    if (p.type === 'RV') {
      label =
        persona === 'explorer'
          ? '🙋 选我当记账群主!'
          : persona === 'builder'
            ? `拉票 RequestVote(T${p.payload?.term || ''})`
            : 'RV';
    } else if (p.payload?.ballotStr) {
      label =
        persona === 'explorer'
          ? `📢 我喊${p.payload.ballotStr}号，别听别人的!`
          : persona === 'builder'
            ? `阶段1:抢号(${p.payload.ballotStr})`
            : `PREP(${p.payload.ballotStr})`;
    } else {
      label =
        persona === 'explorer'
          ? '🔍 互相核对: 账单是真的'
          : persona === 'builder'
            ? '交叉验签 Prepare✓'
            : 'PREPARE';
    }
  } else if (p.type === 'VG' || p.type === 'PROMISE') {
    col = p.type === 'VG' && !p.payload?.granted ? '#ff3b30' : '#00e676';
    if (p.type === 'PROMISE') {
      label =
        persona === 'explorer'
          ? `🤝 行，只听${p.payload?.ballotStr || ''}号的`
          : persona === 'builder'
            ? '承诺认号 Promise✓'
            : 'PROMISE';
    } else {
      const ok = p.payload?.granted;
      label =
        persona === 'explorer'
          ? ok
            ? '👍 投你一票'
            : '✋ 不投你'
          : persona === 'builder'
            ? ok
              ? '赞成票✓'
              : '拒票✗'
            : ok
              ? 'VOTE'
              : 'DENY';
    }
  } else if (p.type === 'AE' || p.type === 'ACCEPT' || p.type === 'PRE-PREPARE') {
    col = '#ffb800';
    if (p.type === 'ACCEPT') {
      label =
        persona === 'explorer'
          ? `✍️ 按${p.payload?.ballotStr || ''}号记下这笔账!`
          : persona === 'builder'
            ? `阶段2:写值(${p.payload?.ballotStr || ''})`
            : `ACC(${p.payload?.ballotStr || ''})`;
    } else if (p.type === 'PRE-PREPARE') {
      label =
        persona === 'explorer'
          ? '📋 群主发账单啦'
          : persona === 'builder'
            ? '主节点提案 Pre-Prep'
            : 'PRE-PREP';
    } else if (p.payload?.isWrite) {
      const idx = fromNode ? fromNode.log.length : 3;
      label =
        persona === 'explorer'
          ? '📝 请记一笔: 转账¥100'
          : persona === 'builder'
            ? `复制日志 #${idx}`
            : `AE(#${idx})`;
    }
  } else if (p.type === 'ACK' || p.type === 'ACCEPTED' || p.type === 'COMMIT') {
    col = '#00e676';
    if (p.type === 'COMMIT') {
      label =
        persona === 'explorer'
          ? '🔒 3人核对一致，盖章!'
          : persona === 'builder'
            ? '全网锁定 Commit✓'
            : 'COMMIT';
    } else if (p.type === 'ACCEPTED') {
      label = persona === 'explorer' ? '✅ 记上啦!' : persona === 'builder' ? '已接受✓' : 'OK';
    } else if (p.payload?.isWrite) {
      label = persona === 'explorer' ? '👌 已记好!' : persona === 'builder' ? '落盘确认 ACK✓' : 'ACK';
    }
  } else if (p.type === 'NACK' || p.type === 'VIEW-CHANGE') {
    col = '#ff3b30';
    if (p.type === 'NACK') {
      label =
        persona === 'explorer'
          ? '❌ 拒收! 号太旧'
          : persona === 'builder'
            ? '拒收 NACK (号太旧)!'
            : 'NACK';
    } else {
      label =
        persona === 'explorer'
          ? '🚨 群主发假账，集体罢免他!'
          : persona === 'builder'
            ? '触发视图切换 View-Change!'
            : 'VIEW-CHANGE';
    }
  } else if (p.type === 'POISON') {
    col = '#c084fc';
    label =
      persona === 'explorer'
        ? '😈 假账单: 偷转¥999'
        : persona === 'builder'
          ? '☠ 伪造冲突摘要'
          : '☠FAKE';
  } else if (p.type === 'GOSSIP') {
    col = '#00f0ff';
    const v = p.payload?.version || 2;
    const h = p.payload?.hop || 1;
    label =
      persona === 'explorer'
        ? `💬 最新八卦v${v}`
        : persona === 'builder'
          ? `传染 v${v} (第${h}跳)`
          : `v${v}`;
  }

  return { col, label };
}

function translateNodeLabels(n, persona) {
  let mainCol = '#00e676';
  let roleLabel = 'FOLLOWER';
  let subLabel = '';

  if (activeProto === 'raft') {
    if (n.state === 'leader') mainCol = '#ffb800';
    else if (n.state === 'candidate') mainCol = '#00f0ff';
    else if (n.state === 'crashed') mainCol = '#ff3b30';

    const pending = Math.max(0, n.log.length - n.commitIndex);
    if (persona === 'explorer') {
      roleLabel =
        n.state === 'leader'
          ? '👑 记账群主'
          : n.state === 'candidate'
            ? '🙋 正在竞选群主'
            : n.state === 'crashed'
              ? '💤 拔网线死机中'
              : '📒 记账员';
      subLabel =
        n.state === 'crashed'
          ? '暂时断联听不到消息'
          : pending > 0
            ? `已入账 ${n.commitIndex} 笔 (⏳${pending}笔悬空待作废)`
            : `已安全入账 ${n.commitIndex} 笔`;
    } else if (persona === 'builder') {
      roleLabel =
        n.state === 'leader'
          ? '👑 主节点 Leader'
          : n.state === 'candidate'
            ? `🙋 候选人 (${n.votesReceived.size}/5票)`
            : n.state === 'crashed'
              ? '💀 宕机离线'
              : '📒 跟随者';
      subLabel = `第${n.term}任期 · 已确认 ${n.commitIndex}/共 ${n.log.length} 笔`;
    } else {
      roleLabel =
        n.state === 'leader'
          ? 'LEADER'
          : n.state === 'candidate'
            ? `CAND(${n.votesReceived.size}/5)`
            : n.state === 'crashed'
              ? 'CRASHED'
              : 'FOLLOWER';
      subLabel = `T${String(n.term).padStart(2, '0')} · C#${n.commitIndex}/${n.log.length}`;
    }
  } else if (activeProto === 'paxos') {
    mainCol = n.state === 'crashed' ? '#ff3b30' : n.isProposer ? '#ffb800' : '#00e676';
    if (persona === 'explorer') {
      roleLabel = n.state === 'crashed' ? '💤 死机中' : n.isProposer ? '📢 抢麦收银员' : '📒 听令记账员';
      subLabel =
        n.promisedStr === '—'
          ? `当前账本: ${n.learnedVal}`
          : `只听 ≥${n.promisedStr}号 · 账:${n.learnedVal}`;
    } else if (persona === 'builder') {
      roleLabel = n.state === 'crashed' ? '💀 宕机' : n.isProposer ? '📢 提案者 Proposer' : '🗳️ 投票者 Acceptor';
      subLabel = `承诺号:${n.promisedStr} · 共识值:${n.learnedVal}`;
    } else {
      roleLabel = n.state === 'crashed' ? 'CRASHED' : n.isProposer ? 'PROPOSER' : 'ACCEPTOR';
      subLabel = `Prom:${n.promisedStr} · ${n.learnedVal}`;
    }
  } else if (activeProto === 'pbft') {
    mainCol = n.isTraitor ? '#c084fc' : n.isPrimary ? '#ffb800' : '#00e676';
    if (persona === 'explorer') {
      roleLabel = n.isTraitor ? '😈 潜伏黑客内鬼' : n.isPrimary ? '👑 发单群主' : '🛡️ 诚实群友';
      subLabel = n.isTraitor
        ? '正在偷偷群发假账单!'
        : `真账✓${n.validPrepares} / 假账☠${n.poisonPrepares} (已屏蔽)`;
    } else if (persona === 'builder') {
      roleLabel = n.isTraitor ? '😈 拜占庭叛徒' : n.isPrimary ? '👑 主节点 Primary' : '🛡️ 诚实节点';
      subLabel = `${n.stage} · 真票✓${n.validPrepares} / 假票☠${n.poisonPrepares}`;
    } else {
      roleLabel = n.isTraitor ? 'TRAITOR 😈' : n.isPrimary ? 'PRIMARY' : 'REPLICA';
      subLabel = `${n.stage} · ✓${n.validPrepares}`;
    }
  } else if (activeProto === 'gossip') {
    mainCol =
      n.state === 'crashed'
        ? '#ff3b30'
        : n.state === 'infected'
          ? '#00f0ff'
          : n.state === 'converged'
            ? '#00e676'
            : '#ffb800';
    if (persona === 'explorer') {
      roleLabel =
        n.state === 'crashed'
          ? '💤 拔网线死机中'
          : n.state === 'infected'
            ? '📣 刚听到新八卦!'
            : n.state === 'converged'
              ? '😎 八卦已听全'
              : '😶 还没听到新消息';
      subLabel =
        n.state === 'crashed'
          ? '已被邻居自动绕过'
          : `消息v${n.version} (第${n.hop}轮传到)`;
    } else if (persona === 'builder') {
      roleLabel =
        n.state === 'crashed'
          ? '💀 宕机离线'
          : n.state === 'infected'
            ? '🧬 传播中 Infected'
            : n.state === 'converged'
              ? '✅ 已同步 Converged'
              : '⏳ 待传染旧节点';
      subLabel = `${n.val} · 第${n.hop}跳`;
    } else {
      roleLabel = n.state.toUpperCase();
      subLabel = `${n.val} (Hop ${n.hop})`;
    }
  }

  return { mainCol, roleLabel, subLabel };
}

// 绘制战术拓扑画布（兼容 Raft / Paxos / PBFT / Gossip 四大协议及三态实时语言切换）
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

  const persona = getPersona();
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
    const topY = 128;
    const botY = ch - 110;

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
    if (persona === 'explorer') {
      ctx.fillText('⚡ 机房光缆被挖断 // 左右两边无法通信 ⚡', cutX, topY + 14);
      ctx.fillStyle = 'rgba(255, 184, 0, 0.85)';
      ctx.fillText('左边孤岛: 仅2人 (凑不够3票 · 账单永远悬空)', cutX - 155, topY + 34);
      ctx.fillStyle = 'rgba(0, 230, 118, 0.9)';
      ctx.fillText('右边多数派: 有3人 (满3票选出新群主正常记账)', cutX + 170, topY + 34);
    } else {
      ctx.fillText('⚡ NETWORK PARTITION // 脑裂隔离防火墙 ⚡', cutX, topY + 14);
      ctx.fillStyle = 'rgba(255, 184, 0, 0.78)';
      ctx.fillText('PARTITION A (少数派 2/5 · 无法提交)', cutX - 145, topY + 34);
      ctx.fillStyle = 'rgba(0, 230, 118, 0.85)';
      ctx.fillText('PARTITION B (多数派 3/5 · 正常选举提交)', cutX + 165, topY + 34);
    }
  }

  // 3. 飞行中的协议数据包（气泡随 persona 实时翻译）
  for (const p of eng.packets) {
    const from = nodes[p.fromId];
    const to = nodes[p.toId];
    if (!from || !to) continue;
    const px = from.x + (to.x - from.x) * p.progress;
    const py = from.y + (to.y - from.y) * p.progress;

    const { col, label } = translatePacketLabel(p, from, persona);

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
    ctx.arc(px, py, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();

    if (label) {
      ctx.font =
        persona === 'interviewer'
          ? '700 9.5px "JetBrains Mono", monospace'
          : '700 10.5px "JetBrains Mono", "PingFang SC", "Microsoft YaHei", sans-serif';
      if (persona !== 'interviewer') {
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(8, 10, 16, 0.82)';
        ctx.fillRect(px - tw * 0.5 - 5, py - 21, tw + 10, 15);
      }
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.fillText(label, px, py - 9);
    }
  }

  // 4. 拦截火花
  for (const s of eng.sparks || []) {
    ctx.fillStyle = `rgba(255, 80, 60, ${Math.max(0, s.life)})`;
    ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
  }

  // 5. 绘制节点
  const nodeR = activeProto === 'gossip' ? 30 : persona === 'explorer' ? 38 : 34;
  for (const n of nodes) {
    const isSel = n.id === selectedNodeId && !coverMode && persona !== 'explorer';
    const { mainCol, roleLabel, subLabel } = translateNodeLabels(n, persona);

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

    ctx.font =
      persona === 'interviewer'
        ? '400 9.5px "JetBrains Mono", monospace'
        : '700 10px "JetBrains Mono", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = mainCol;
    ctx.fillText(roleLabel, n.x, n.y + 11);

    ctx.font =
      persona === 'interviewer'
        ? '400 9.5px "JetBrains Mono", monospace'
        : '400 10.5px "JetBrains Mono", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(232, 236, 242, 0.82)';
    ctx.fillText(subLabel, n.x, n.y + nodeR + 20);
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
  setPersona: (p) => setPersona(p, { source: 'automation' }),
  getPersona: () => getPersona(),
  runStoryStep: (stepIdx) => runStoryStep(stepIdx),
  runVerifyCase: (idx) => runVerifyCase(idx),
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
    stepEngineFor(sec);
    updateTelemetryDom();
    drawCanvas(performance.now());
  },
  state: () => ({
    persona: getPersona(),
    proto: activeProto,
    storyStep: storyState[activeProto]?.step,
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
