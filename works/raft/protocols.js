// Paxos (Basic / Multi-Paxos)、PBFT (拜占庭容错 3f+1)、Gossip (流言传染最终一致) 三大协议仿真内核
// 与 raftEngine.js 共同组成「Consensus Arena · 四大分布式共识全谱实验室」

const CMD_POOL = ['x=42', 'k=108', 'bal=900', 'shard=7', 'cfg=v3', 'tx=0x8F', 'quota=64'];

// ============================================================================
// 1. PAXOS 引擎：Phase 1 (Prepare/Promise) + Phase 2 (Accept/Accepted) + 双主活锁演示
// ============================================================================
export function createPaxosCluster({ nodeCount = 5, onEvent = () => {} } = {}) {
  const nodes = [];
  const packets = [];
  const sparks = [];
  let simTime = 0;
  let roundSeq = 1;
  let cmdSeq = 0;
  let rpcCount = 0;
  let livelockMode = false;
  let livelockTimer = 0;
  let livelockTurn = 0; // 0 -> S1 抢占, 1 -> S2 抢占
  let multiPaxosLeader = null;

  function emit(kind, text) {
    onEvent({ kind, text, time: simTime });
  }

  function reset() {
    nodes.length = 0;
    packets.length = 0;
    sparks.length = 0;
    simTime = 0;
    roundSeq = 1;
    cmdSeq = 0;
    rpcCount = 0;
    livelockMode = false;
    livelockTimer = 0;
    multiPaxosLeader = null;

    for (let i = 0; i < nodeCount; i++) {
      nodes.push({
        id: i,
        name: `S${i + 1}`,
        isProposer: i === 0 || i === 1,
        state: i === 0 ? 'proposer' : 'acceptor', // 'proposer' | 'acceptor' | 'crashed'
        promisedBallot: 0,
        promisedStr: '—',
        acceptedBallot: 0,
        acceptedStr: '—',
        acceptedVal: null,
        learnedVal: 'x=10',
        activeBallot: 0,
        activeBallotStr: '—',
        proposalVal: null,
        phase: 'IDLE', // 'IDLE' | 'PHASE 1 (PREPARE)' | 'PHASE 2 (ACCEPT)' | 'CHOSEN' | 'PREEMPTED'
        promises: new Map(),
        acceptAcks: new Set(),
        pulse: 0,
        commitFlash: 0,
        x: 0,
        y: 0,
      });
    }
    emit('leader', '[PAXOS 初始化] S1、S2 为 Proposer，S1..S5 均为 Acceptor (多数派 Quorum = 3/5)');
  }

  function formatBallot(round, nodeId) {
    return `${round}.${nodeId + 1}`;
  }

  function ballotNum(round, nodeId) {
    return round * 10 + (nodeId + 1);
  }

  function sendPacket(fromId, toId, type, payload) {
    const from = nodes[fromId];
    const to = nodes[toId];
    if (!from || !to || from.state === 'crashed') return;
    rpcCount++;
    packets.push({
      fromId,
      toId,
      type, // 'PREPARE' | 'PROMISE' | 'ACCEPT' | 'ACCEPTED' | 'NACK'
      payload,
      progress: 0,
      duration: 0.4,
    });
  }

  function startProposal(proposerId = 0, customVal = null) {
    const p = nodes[proposerId];
    if (!p || p.state === 'crashed') return;
    roundSeq++;
    const bNum = ballotNum(roundSeq, proposerId);
    const bStr = formatBallot(roundSeq, proposerId);
    const val = customVal || `${p.name}:${CMD_POOL[cmdSeq++ % CMD_POOL.length]}`;

    p.state = 'proposer';
    p.activeBallot = bNum;
    p.activeBallotStr = bStr;
    p.proposalVal = val;
    p.promises.clear();
    p.acceptAcks.clear();
    p.pulse = 1.0;

    // Multi-Paxos 稳态优化：若已有稳定 Leader 租约，直接跳过 Phase 1 进入 Phase 2 (1 RTT)
    if (multiPaxosLeader === proposerId) {
      p.phase = 'PHASE 2 (MULTI)';
      emit('leader', `[Multi-Paxos 稳态] ${p.name} 复用 Leader 租约跳过 Phase 1 → 直接广播 ACCEPT(${bStr}, ${val})`);
      for (const peer of nodes) {
        sendPacket(p.id, peer.id, 'ACCEPT', { ballot: bNum, ballotStr: bStr, val });
      }
      return;
    }

    p.phase = 'PHASE 1 (PREPARE)';
    emit('elect', `[Phase 1a] ${p.name} 生成提案号 Ballot(${bStr}) → 向全网广播 PREPARE(${bStr})`);
    for (const peer of nodes) {
      sendPacket(p.id, peer.id, 'PREPARE', { ballot: bNum, ballotStr: bStr });
    }
  }

  function deliverPacket(pkt) {
    const target = nodes[pkt.toId];
    const sender = nodes[pkt.fromId];
    if (!target || target.state === 'crashed') return;
    const m = pkt.payload;

    if (pkt.type === 'PREPARE') {
      if (m.ballot > target.promisedBallot) {
        target.promisedBallot = m.ballot;
        target.promisedStr = m.ballotStr;
        sendPacket(target.id, pkt.fromId, 'PROMISE', {
          ballot: m.ballot,
          ballotStr: m.ballotStr,
          accBallot: target.acceptedBallot,
          accVal: target.acceptedVal,
        });
      } else {
        sendPacket(target.id, pkt.fromId, 'NACK', {
          ballot: m.ballot,
          promisedStr: target.promisedStr,
          stage: 'PREPARE',
        });
      }
      return;
    }

    if (pkt.type === 'PROMISE') {
      if (target.activeBallot !== m.ballot || target.phase !== 'PHASE 1 (PREPARE)') return;
      target.promises.set(pkt.fromId, { accBallot: m.accBallot, accVal: m.accVal });
      const quorum = Math.floor(nodes.length / 2) + 1;

      if (target.promises.size >= quorum) {
        // 采纳已接受的最大编号提案值（Paxos 安全性核心 P2c）
        let maxAccB = -1;
        let chosenV = target.proposalVal;
        for (const pr of target.promises.values()) {
          if (pr.accVal && pr.accBallot > maxAccB) {
            maxAccB = pr.accBallot;
            chosenV = pr.accVal;
          }
        }
        target.proposalVal = chosenV;
        target.phase = 'PHASE 2 (ACCEPT)';
        target.pulse = 1.0;

        emit(
          'elect',
          `[Phase 2a] ${target.name} 收齐多数派 PROMISE (${target.promises.size}/5) → 广播 ACCEPT(${target.activeBallotStr}, ${chosenV})`
        );

        // 若处于双 Proposer 活锁演示模式，在对方进入 Phase 2 时立刻让另一位 Proposer 用更高提案号插队抢占！
        if (livelockMode) {
          livelockTimer = 0.14;
          livelockTurn = target.id === 0 ? 1 : 0;
        }

        for (const peer of nodes) {
          sendPacket(target.id, peer.id, 'ACCEPT', {
            ballot: target.activeBallot,
            ballotStr: target.activeBallotStr,
            val: chosenV,
          });
        }
      }
      return;
    }

    if (pkt.type === 'ACCEPT') {
      if (m.ballot >= target.promisedBallot) {
        target.promisedBallot = m.ballot;
        target.promisedStr = m.ballotStr;
        target.acceptedBallot = m.ballot;
        target.acceptedStr = m.ballotStr;
        target.acceptedVal = m.val;
        sendPacket(target.id, pkt.fromId, 'ACCEPTED', {
          ballot: m.ballot,
          ballotStr: m.ballotStr,
          val: m.val,
        });
      } else {
        // 被更高提案号抢占拒绝！迸发红色火花
        for (let k = 0; k < 6; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 25 + Math.random() * 55;
          sparks.push({ x: target.x, y: target.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1.0 });
        }
        sendPacket(target.id, pkt.fromId, 'NACK', {
          ballot: m.ballot,
          ballotStr: m.ballotStr,
          promisedStr: target.promisedStr,
          stage: 'ACCEPT',
        });
      }
      return;
    }

    if (pkt.type === 'ACCEPTED') {
      if (target.activeBallot !== m.ballot) return;
      target.acceptAcks.add(pkt.fromId);
      const quorum = Math.floor(nodes.length / 2) + 1;
      if (target.acceptAcks.size >= quorum && target.phase !== 'CHOSEN') {
        target.phase = 'CHOSEN';
        for (const n of nodes) {
          if (n.state !== 'crashed') {
            n.learnedVal = m.val;
            n.commitFlash = 1.0;
          }
        }
        emit(
          'commit',
          `[CHOSEN 达成共识] 提案 (${m.ballotStr}, ${m.val}) 获多数派 ACCEPTED (${target.acceptAcks.size}/5) → 全网 Learner 确认`
        );
      }
      return;
    }

    if (pkt.type === 'NACK') {
      if (target.activeBallot === m.ballot && target.phase !== 'PREEMPTED') {
        target.phase = 'PREEMPTED';
        emit(
          'fault',
          `[NACK 抢占冲突] ${target.name} 的 ${m.stage}(${m.ballotStr || ''}) 被 ${sender?.name || ''} 拒绝（已承诺更高编号 ${m.promisedStr}）`
        );
      }
    }
  }

  function triggerLivelock() {
    livelockMode = true;
    multiPaxosLeader = null;
    packets.length = 0;
    nodes[0].state = 'proposer';
    nodes[1].state = 'proposer';
    emit(
      'fault',
      '[双主活锁实验启动] S1 与 S2 并发争抢更高 Ballot 提案号，互相在 Phase 1 打断对方的 Phase 2 (Dueling Proposers)'
    );
    startProposal(0, 'S1:v=Alpha');
  }

  function resolveLivelock() {
    livelockMode = false;
    multiPaxosLeader = 0;
    packets.length = 0;
    nodes[1].state = 'acceptor';
    nodes[1].phase = 'IDLE';
    emit(
      'commit',
      '[引入随机退避 & Multi-Paxos 选主] S2 退避，S1 确立稳定 Leader 租约并直接执行 1-RTT Phase 2 提交'
    );
    startProposal(0, 'S1:v=Resolved');
  }

  function step(dt) {
    if (dt <= 0) return;
    simTime += dt;

    if (livelockMode && livelockTimer > 0) {
      livelockTimer -= dt;
      if (livelockTimer <= 0) {
        const nextId = livelockTurn;
        startProposal(nextId, nextId === 0 ? 'S1:v=Alpha' : 'S2:v=Beta');
      }
    }

    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.progress += dt / p.duration;
      if (p.progress >= 1) {
        packets.splice(i, 1);
        deliverPacket(p);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt * 2.2;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    for (const n of nodes) {
      n.pulse = Math.max(0, n.pulse - dt * 1.8);
      n.commitFlash = Math.max(0, n.commitFlash - dt * 1.5);
    }
  }

  reset();

  return {
    nodes,
    packets,
    sparks,
    step,
    reset,
    startProposal: () => startProposal(0),
    triggerLivelock,
    resolveLivelock,
    isLivelock: () => livelockMode,
    isMultiPaxos: () => multiPaxosLeader !== null,
    getRpcCount: () => rpcCount,
    getRound: () => roundSeq,
  };
}

// ============================================================================
// 2. PBFT 引擎：Pre-Prepare -> Prepare O(N^2) -> Commit O(N^2) + 拜占庭叛徒投毒与视图切换
// ============================================================================
export function createPbftCluster({ nodeCount = 5, onEvent = () => {} } = {}) {
  const nodes = [];
  const packets = [];
  const sparks = [];
  let simTime = 0;
  let viewNum = 1;
  let seqNum = 1;
  let rpcCount = 0;
  let primaryEquivocate = false;

  function emit(kind, text) {
    onEvent({ kind, text, time: simTime });
  }

  function reset() {
    nodes.length = 0;
    packets.length = 0;
    sparks.length = 0;
    simTime = 0;
    viewNum = 1;
    seqNum = 1;
    rpcCount = 0;
    primaryEquivocate = false;

    for (let i = 0; i < nodeCount; i++) {
      const isPrimary = i === 0;
      const isTraitor = i === 3; // 默认 S4 为拜占庭恶意叛徒节点
      nodes.push({
        id: i,
        name: `S${i + 1}`,
        isPrimary,
        isTraitor,
        state: isPrimary ? 'primary' : 'replica',
        stage: 'COMMITTED', // 'IDLE' | 'PRE-PREPARE' | 'PREPARE (2f+1)' | 'COMMIT (2f+1)' | 'COMMITTED' | 'VIEW-CHANGE'
        digest: 'tx#1:ok',
        validPrepares: 4,
        poisonPrepares: 1,
        validCommits: 4,
        committedSeq: 1,
        pulse: 0,
        commitFlash: 0,
        x: 0,
        y: 0,
      });
    }
    emit(
      'leader',
      '[PBFT 初始化] N=5, 容忍拜占庭恶意节点 f=1 (3f+1≤5)，S1 为主节点 Primary，S4 为潜伏拜占庭叛徒 😈'
    );
  }

  function sendPacket(fromId, toId, type, payload) {
    const from = nodes[fromId];
    const to = nodes[toId];
    if (!from || !to) return;
    rpcCount++;
    packets.push({
      fromId,
      toId,
      type, // 'PRE-PREPARE' | 'PREPARE' | 'POISON' | 'COMMIT' | 'VIEW-CHANGE'
      payload,
      progress: 0,
      duration: 0.44,
    });
  }

  function getPrimary() {
    return nodes.find((n) => n.isPrimary) || nodes[0];
  }

  function startTransaction() {
    packets.length = 0;
    seqNum++;
    const primary = getPrimary();
    const cleanVal = `tx#${seqNum}:${CMD_POOL[seqNum % CMD_POOL.length]}`;
    primary.pulse = 1.0;

    for (const n of nodes) {
      n.stage = 'PRE-PREPARE';
      n.validPrepares = n.id === primary.id && !primary.isTraitor ? 1 : 0;
      n.poisonPrepares = 0;
      n.validCommits = 0;
      n.digest = cleanVal;
    }

    if (primary.isTraitor || primaryEquivocate) {
      emit(
        'fault',
        `[主节点叛变双花!] Primary ${primary.name} 向 S2,S3 发送 (${cleanVal})，却向 S4,S5 发送伪造交易 (FAKE#999)!`
      );
    } else {
      emit(
        'elect',
        `[Phase 1: PRE-PREPARE] 主节点 ${primary.name} (View ${viewNum}) 广播提案 ${cleanVal}`
      );
    }

    for (const peer of nodes) {
      if (peer.id === primary.id) continue;
      const forged = (primary.isTraitor || primaryEquivocate) && peer.id >= 3;
      const val = forged ? `FAKE#${seqNum}:999` : cleanVal;
      sendPacket(primary.id, peer.id, forged ? 'POISON' : 'PRE-PREPARE', {
        seq: seqNum,
        val,
        forged,
      });
    }
  }

  function deliverPacket(pkt) {
    const target = nodes[pkt.toId];
    const sender = nodes[pkt.fromId];
    if (!target) return;
    const m = pkt.payload;

    if (pkt.type === 'PRE-PREPARE' || pkt.type === 'POISON') {
      if (pkt.type === 'PRE-PREPARE' || target.stage === 'PRE-PREPARE') {
        target.digest = m.val;
        target.stage = 'PREPARE';
        target.pulse = 0.85;

        // 进入 Phase 2：全网 O(N^2) 交叉广播 PREPARE（叛徒节点故意广播伪造毒包！）
        const sendForge = target.isTraitor || m.forged;
        const outVal = target.isTraitor ? `FAKE#${m.seq}:666` : m.val;
        if (target.isTraitor) {
          emit(
            'fault',
            `[拜占庭投毒 😈] 叛徒 ${target.name} 在 Phase 2 向全网交叉广播伪造摘要 (${outVal}) 企图篡改共识`
          );
        }
        for (const peer of nodes) {
          if (peer.id === target.id) continue;
          sendPacket(target.id, peer.id, sendForge ? 'POISON' : 'PREPARE', {
            seq: m.seq,
            val: outVal,
            forged: sendForge,
            phase: 2,
          });
        }
      }
      return;
    }

    if (pkt.type === 'PREPARE' || (pkt.type === 'POISON' && m.phase === 2)) {
      if (m.forged) {
        target.poisonPrepares++;
        // 诚实节点验签拦截毒包火花
        for (let k = 0; k < 5; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 25 + Math.random() * 50;
          sparks.push({ x: target.x, y: target.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1.0 });
        }
        // 若主节点自身叛变导致全网收到的摘要分裂，触发 View Change 罢免主节点
        if (primaryEquivocate && target.poisonPrepares >= 2 && target.stage !== 'VIEW-CHANGE') {
          target.stage = 'VIEW-CHANGE';
          emit(
            'fault',
            `[交叉验签报警] ${target.name} 发现主节点发送冲突双花摘要 → 广播 VIEW-CHANGE 罢免主节点`
          );
          for (const peer of nodes) {
            if (peer.id !== target.id) {
              sendPacket(target.id, peer.id, 'VIEW-CHANGE', { newView: viewNum + 1 });
            }
          }
        }
        return;
      }

      target.validPrepares++;
      // 集齐 2f+1 = 3 张一致的诚实 PREPARE 证书，进入 Phase 3 COMMIT 全网广播
      if (target.validPrepares >= 3 && target.stage === 'PREPARE') {
        target.stage = 'COMMIT';
        target.validCommits = 1;
        for (const peer of nodes) {
          if (peer.id === target.id) continue;
          if (target.isTraitor) {
            sendPacket(target.id, peer.id, 'POISON', { seq: m.seq, forged: true, phase: 3 });
          } else {
            sendPacket(target.id, peer.id, 'COMMIT', { seq: m.seq, val: target.digest });
          }
        }
      }
      return;
    }

    if (pkt.type === 'COMMIT') {
      target.validCommits++;
      if (target.validCommits >= 3 && target.stage !== 'COMMITTED') {
        target.stage = 'COMMITTED';
        target.committedSeq = m.seq;
        target.commitFlash = 1.0;
        if (target.id === getPrimary().id || target.id === 1) {
          emit(
            'commit',
            `[Phase 3: BFT COMMITTED] ${target.name} 集齐 2f+1 (≥3/5) 诚实 COMMIT 证书 → 屏蔽叛徒毒包，安全提交 ${m.val}`
          );
        }
      }
      return;
    }

    if (pkt.type === 'VIEW-CHANGE') {
      if (primaryEquivocate) {
        primaryEquivocate = false;
        const oldP = getPrimary();
        oldP.isPrimary = false;
        oldP.isTraitor = true;
        oldP.state = 'replica';
        viewNum = m.newView;
        const newP = nodes[1];
        newP.isPrimary = true;
        newP.isTraitor = false;
        newP.state = 'primary';
        emit(
          'leader',
          `[VIEW CHANGE 完成] 叛变主节点 ${oldP.name} 被隔离，集群切换至 View V0${viewNum}，由 ${newP.name} 接任新 Primary`
        );
        startTransaction();
      }
    }
  }

  function toggleTraitor(nodeId) {
    const n = nodes[nodeId];
    if (!n) return;
    n.isTraitor = !n.isTraitor;
    emit(
      n.isTraitor ? 'fault' : 'commit',
      `[节点身份变更] ${n.name} 已设为 ${n.isTraitor ? '😈 拜占庭恶意叛徒 (发送伪造冲突摘要)' : '✓ 诚实副本节点'}`
    );
  }

  function triggerPrimaryBetrayal() {
    primaryEquivocate = true;
    startTransaction();
  }

  function step(dt) {
    if (dt <= 0) return;
    simTime += dt;

    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.progress += dt / p.duration;
      if (p.progress >= 1) {
        packets.splice(i, 1);
        deliverPacket(p);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt * 2.2;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    for (const n of nodes) {
      n.pulse = Math.max(0, n.pulse - dt * 1.8);
      n.commitFlash = Math.max(0, n.commitFlash - dt * 1.5);
    }
  }

  reset();

  return {
    nodes,
    packets,
    sparks,
    step,
    reset,
    startTransaction,
    toggleTraitor,
    triggerPrimaryBetrayal,
    getView: () => viewNum,
    getSeq: () => seqNum,
    getRpcCount: () => rpcCount,
    getTraitorCount: () => nodes.filter((n) => n.isTraitor).length,
  };
}

// ============================================================================
// 3. GOSSIP 引擎：去中心化流言传染 (Epidemic Fanout=2) + 指数级收敛与极端宕机容错
// ============================================================================
export function createGossipCluster({ nodeCount = 7, onEvent = () => {} } = {}) {
  const nodes = [];
  const packets = [];
  let simTime = 0;
  let versionSeq = 1;
  let rpcCount = 0;
  let hopCount = 0;
  let gossipTimer = 0;
  let activeRumor = 'v1:init';

  function emit(kind, text) {
    onEvent({ kind, text, time: simTime });
  }

  function reset() {
    nodes.length = 0;
    packets.length = 0;
    simTime = 0;
    versionSeq = 1;
    rpcCount = 0;
    hopCount = 0;
    gossipTimer = 0;
    activeRumor = 'v1:cfg=0x1A';

    for (let i = 0; i < nodeCount; i++) {
      nodes.push({
        id: i,
        name: `G${i + 1}`,
        state: 'converged', // 'susceptible' | 'infected' | 'converged' | 'crashed'
        version: 1,
        val: activeRumor,
        roundsLeft: 0,
        hop: 0,
        pulse: 0,
        commitFlash: 0,
        x: 0,
        y: 0,
      });
    }
    emit(
      'leader',
      '[GOSSIP 初始化] 7 节点去中心化流言网络（无 Leader，每轮随机传染 Fanout K=2 个邻居，最终一致）'
    );
  }

  function injectRumor(sourceId = 0) {
    let src = nodes[sourceId];
    if (!src || src.state === 'crashed') {
      src = nodes.find((n) => n.state !== 'crashed');
    }
    if (!src) return;

    versionSeq++;
    hopCount = 0;
    activeRumor = `v${versionSeq}:${CMD_POOL[versionSeq % CMD_POOL.length]}`;

    for (const n of nodes) {
      if (n.state !== 'crashed') {
        n.state = 'susceptible';
      }
    }

    src.state = 'infected';
    src.version = versionSeq;
    src.val = activeRumor;
    src.roundsLeft = 3;
    src.hop = 0;
    src.pulse = 1.0;
    gossipTimer = 0.08;

    emit(
      'elect',
      `[流言注入 🧬] 新状态 ${activeRumor} 注入节点 ${src.name} → 开始以 Fanout=2 指数级传染扩散`
    );
  }

  function spreadRound() {
    const infectedNodes = nodes.filter((n) => n.state === 'infected' && n.roundsLeft > 0);
    if (!infectedNodes.length) return;

    hopCount++;
    const alivePeers = nodes.filter((n) => n.state !== 'crashed');

    for (const src of infectedNodes) {
      src.roundsLeft--;
      src.pulse = 0.9;
      const candidates = alivePeers.filter((p) => p.id !== src.id);
      // 随机挑选 K = 2 个邻居推送流言
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      const targets = candidates.slice(0, 2);
      for (const t of targets) {
        rpcCount++;
        packets.push({
          fromId: src.id,
          toId: t.id,
          type: 'GOSSIP',
          payload: { version: src.version, val: src.val, hop: hopCount },
          progress: 0,
          duration: 0.36,
        });
      }
      if (src.roundsLeft <= 0) {
        src.state = 'converged';
      }
    }
  }

  function deliverPacket(pkt) {
    const target = nodes[pkt.toId];
    if (!target || target.state === 'crashed') return;
    const m = pkt.payload;

    if (m.version > target.version || target.state === 'susceptible') {
      target.version = m.version;
      target.val = m.val;
      target.state = 'infected';
      target.roundsLeft = 2;
      target.hop = m.hop;
      target.commitFlash = 1.0;

      const alive = nodes.filter((n) => n.state !== 'crashed');
      const done = alive.every((n) => n.version === versionSeq);
      if (done) {
        for (const n of alive) n.state = 'converged';
        emit(
          'commit',
          `[100% 感染收敛] 状态 ${m.val} 已覆盖全部 ${alive.length} 颗存活节点（经历 ${hopCount} 轮传染，累计 ${rpcCount} 个流言包）`
        );
      }
    }
  }

  function chaosKillThree() {
    // 即使随机击毁 3/7 节点（超过半数或接近半数，强一致协议已瘫痪），Gossip 依然能绕路收敛
    for (const n of nodes) n.state = 'susceptible';
    nodes[1].state = 'crashed';
    nodes[3].state = 'crashed';
    nodes[5].state = 'crashed';
    emit(
      'fault',
      '[极端故障注入] 已击毁 G2、G4、G6 三颗节点！在无主去中心化拓扑下自动绕过故障节点传染'
    );
    injectRumor(0);
  }

  function step(dt) {
    if (dt <= 0) return;
    simTime += dt;

    if (nodes.some((n) => n.state === 'infected')) {
      gossipTimer -= dt;
      if (gossipTimer <= 0) {
        gossipTimer = 0.48;
        spreadRound();
      }
    }

    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.progress += dt / p.duration;
      if (p.progress >= 1) {
        packets.splice(i, 1);
        deliverPacket(p);
      }
    }

    for (const n of nodes) {
      n.pulse = Math.max(0, n.pulse - dt * 1.8);
      n.commitFlash = Math.max(0, n.commitFlash - dt * 1.5);
    }
  }

  reset();

  return {
    nodes,
    packets,
    sparks: [],
    step,
    reset,
    injectRumor,
    chaosKillThree,
    getVersion: () => versionSeq,
    getHops: () => hopCount,
    getRpcCount: () => rpcCount,
    getActiveRumor: () => activeRumor,
  };
}
