// MIT 6.824 Raft 分布式共识协议核心状态机（支持网络分区脑裂、日志冲突回滚、多数派提交）

const COMMAND_KEYS = ['x', 'y', 'k', 'cfg', 'shard', 'quota', 'epoch', 'token'];

export function createRaftCluster({ nodeCount = 5, onEvent = () => {} } = {}) {
  const nodes = [];
  const packets = [];
  const sparks = [];
  let partitioned = false;
  let cmdSeq = 3;
  let simTime = 0;

  function randomTimeout(i) {
    // 错开各节点初始选举超时（2.1s ~ 3.6s），防止频繁选票瓜分
    return 2.1 + ((i * 0.37 + Math.random() * 0.7) % 1.5);
  }

  function emit(kind, text) {
    onEvent({ kind, text, time: simTime });
  }

  function reset() {
    nodes.length = 0;
    packets.length = 0;
    sparks.length = 0;
    partitioned = false;
    cmdSeq = 3;
    simTime = 0;

    const initialLog = [
      { index: 1, term: 1, cmd: 'x=10' },
      { index: 2, term: 1, cmd: 'y=24' },
    ];

    for (let i = 0; i < nodeCount; i++) {
      const isLeader = i === 0;
      nodes.push({
        id: i,
        name: `S${i + 1}`,
        state: isLeader ? 'leader' : 'follower', // 'leader' | 'follower' | 'candidate' | 'crashed'
        term: 1,
        votedFor: 0,
        votesReceived: isLeader ? new Set([0, 1, 2, 3, 4]) : new Set(),
        log: initialLog.map((e) => ({ ...e })),
        commitIndex: 2,
        electionElapsed: i * 0.25,
        electionTimeout: randomTimeout(i),
        heartbeatElapsed: 0,
        heartbeatInterval: 0.75,
        nextIndex: Array(nodeCount).fill(3),
        matchIndex: Array(nodeCount).fill(2),
        partition: 0, // 0 或 1（脑裂时 S1,S2 在分区 0；S3,S4,S5 在分区 1）
        pulse: isLeader ? 1 : 0,
        commitFlash: 0,
        x: 0,
        y: 0,
      });
    }

    emit('leader', '[T01] 集群初始化完成：S1 担任 Leader，已提交日志 #1..#2 (Quorum 5/5)');
  }

  function lastLogIndex(node) {
    return node.log.length;
  }

  function lastLogTerm(node) {
    return node.log.length ? node.log[node.log.length - 1].term : 0;
  }

  function logTermAt(node, index) {
    if (index <= 0) return 0;
    if (index > node.log.length) return -1;
    return node.log[index - 1].term;
  }

  function sendPacket(fromId, toId, type, payload) {
    const from = nodes[fromId];
    const to = nodes[toId];
    if (!from || !to || from.state === 'crashed') return;
    const crossPartition = partitioned && from.partition !== to.partition;
    packets.push({
      fromId,
      toId,
      type, // 'RV' | 'VG' | 'AE' | 'ACK'
      payload,
      progress: 0,
      duration: 0.42,
      blockedAt: crossPartition ? 0.48 : null,
    });
  }

  function broadcastHeartbeat(leader, isWrite = false) {
    leader.heartbeatElapsed = 0;
    leader.pulse = 1.0;
    for (let peerId = 0; peerId < nodes.length; peerId++) {
      if (peerId === leader.id) continue;
      const nextIdx = Math.max(1, Math.min(leader.nextIndex[peerId], leader.log.length + 1));
      const prevLogIndex = nextIdx - 1;
      const prevLogTerm = logTermAt(leader, prevLogIndex);
      const entries = leader.log.slice(prevLogIndex).map((e) => ({ ...e }));

      sendPacket(leader.id, peerId, 'AE', {
        term: leader.term,
        leaderId: leader.id,
        prevLogIndex,
        prevLogTerm,
        entries,
        leaderCommit: leader.commitIndex,
        isWrite: isWrite || entries.length > 0,
      });
    }
  }

  function startElection(node) {
    if (node.state === 'crashed') return;
    node.state = 'candidate';
    node.term += 1;
    node.votedFor = node.id;
    node.votesReceived = new Set([node.id]);
    node.electionElapsed = 0;
    node.electionTimeout = randomTimeout(node.id);
    node.pulse = 1.0;

    emit('elect', `[T${String(node.term).padStart(2, '0')}] ${node.name} 选举超时 → 转为 CANDIDATE 并广播 RequestVote`);

    const lastIdx = lastLogIndex(node);
    const lastTerm = lastLogTerm(node);
    for (let peerId = 0; peerId < nodes.length; peerId++) {
      if (peerId === node.id) continue;
      sendPacket(node.id, peerId, 'RV', {
        term: node.term,
        candidateId: node.id,
        lastLogIndex: lastIdx,
        lastLogTerm: lastTerm,
      });
    }
  }

  function stepDown(node, newTerm, reason = '') {
    const wasLeaderOrCand = node.state === 'leader' || node.state === 'candidate';
    node.term = newTerm;
    node.state = 'follower';
    node.votedFor = null;
    node.votesReceived.clear();
    node.electionElapsed = 0;
    if (wasLeaderOrCand && reason) {
      emit('elect', `[T${String(newTerm).padStart(2, '0')}] ${node.name} 发现更高任期 → 退回 FOLLOWER (${reason})`);
    }
  }

  function becomeLeader(node) {
    node.state = 'leader';
    node.heartbeatElapsed = 0;
    node.pulse = 1.2;
    const nextIdx = node.log.length + 1;
    for (let i = 0; i < nodes.length; i++) {
      node.nextIndex[i] = nextIdx;
      node.matchIndex[i] = i === node.id ? node.log.length : 0;
    }
    emit(
      'leader',
      `[T${String(node.term).padStart(2, '0')}] ${node.name} 获得多数派选票 (${node.votesReceived.size}/${nodes.length}) → 当选新 LEADER`
    );
    broadcastHeartbeat(node, false);
  }

  function advanceLeaderCommit(leader) {
    const quorum = Math.floor(nodes.length / 2) + 1;
    for (let N = leader.log.length; N > leader.commitIndex; N--) {
      if (leader.log[N - 1].term !== leader.term) continue;
      let count = 1; // leader 自身
      for (let i = 0; i < nodes.length; i++) {
        if (i !== leader.id && leader.matchIndex[i] >= N) count++;
      }
      if (count >= quorum) {
        leader.commitIndex = N;
        leader.commitFlash = 1.0;
        const entry = leader.log[N - 1];
        emit(
          'commit',
          `[T${String(leader.term).padStart(2, '0')}] 日志 #${N} (${entry.cmd}) 达成多数派 (${count}/${nodes.length}) → 已提交 COMMITTED`
        );
        broadcastHeartbeat(leader, false);
        break;
      }
    }
  }

  function deliverPacket(pkt) {
    const target = nodes[pkt.toId];
    const sender = nodes[pkt.fromId];
    if (!target || target.state === 'crashed') return;

    const m = pkt.payload;

    if (pkt.type === 'RV') {
      if (m.term > target.term) {
        stepDown(target, m.term);
      }
      let granted = false;
      if (m.term === target.term && (target.votedFor === null || target.votedFor === m.candidateId)) {
        // Raft Election Restriction (§5.4.1)：候选人日志必须至少与当前节点一样新
        const myLastTerm = lastLogTerm(target);
        const myLastIdx = lastLogIndex(target);
        const upToDate =
          m.lastLogTerm > myLastTerm || (m.lastLogTerm === myLastTerm && m.lastLogIndex >= myLastIdx);
        if (upToDate) {
          granted = true;
          target.votedFor = m.candidateId;
          target.electionElapsed = 0;
        }
      }
      sendPacket(target.id, pkt.fromId, 'VG', {
        term: target.term,
        voterId: target.id,
        granted,
      });
      return;
    }

    if (pkt.type === 'VG') {
      if (m.term > target.term) {
        stepDown(target, m.term);
        return;
      }
      if (target.state === 'candidate' && m.term === target.term && m.granted) {
        target.votesReceived.add(m.voterId);
        const quorum = Math.floor(nodes.length / 2) + 1;
        if (target.votesReceived.size >= quorum) {
          becomeLeader(target);
        }
      }
      return;
    }

    if (pkt.type === 'AE') {
      if (m.term < target.term) {
        sendPacket(target.id, pkt.fromId, 'ACK', {
          term: target.term,
          followerId: target.id,
          success: false,
          matchIndex: 0,
        });
        return;
      }

      if (m.term > target.term || target.state !== 'follower') {
        stepDown(target, m.term, `收到 Leader ${sender?.name || ''} 心跳`);
      }
      target.electionElapsed = 0;

      // 一致性检查：核对 prevLogIndex 与 prevLogTerm
      if (m.prevLogIndex > target.log.length || logTermAt(target, m.prevLogIndex) !== m.prevLogTerm) {
        sendPacket(target.id, pkt.fromId, 'ACK', {
          term: target.term,
          followerId: target.id,
          success: false,
          matchIndex: 0,
        });
        return;
      }

      // 追加新日志并截断冲突的未提交脏日志 (§5.3)
      let idx = m.prevLogIndex;
      let rolledBack = false;
      for (const entry of m.entries) {
        idx++;
        if (idx <= target.log.length) {
          if (target.log[idx - 1].term !== entry.term) {
            target.log.splice(idx - 1);
            rolledBack = true;
            target.log.push({ ...entry });
          }
        } else {
          target.log.push({ ...entry });
        }
      }
      if (rolledBack) {
        emit(
          'fault',
          `[T${String(target.term).padStart(2, '0')}] ${target.name} 检测到未提交脏日志冲突 → 执行回滚并与新 Leader 对齐`
        );
      }

      if (m.leaderCommit > target.commitIndex) {
        const prevC = target.commitIndex;
        target.commitIndex = Math.min(m.leaderCommit, target.log.length);
        if (target.commitIndex > prevC) target.commitFlash = 1.0;
      }

      sendPacket(target.id, pkt.fromId, 'ACK', {
        term: target.term,
        followerId: target.id,
        success: true,
        matchIndex: target.log.length,
        isWrite: m.isWrite,
      });
      return;
    }

    if (pkt.type === 'ACK') {
      if (m.term > target.term) {
        stepDown(target, m.term);
        return;
      }
      if (target.state === 'leader' && m.term === target.term) {
        if (m.success) {
          target.matchIndex[m.followerId] = Math.max(target.matchIndex[m.followerId], m.matchIndex);
          target.nextIndex[m.followerId] = target.matchIndex[m.followerId] + 1;
          advanceLeaderCommit(target);
        } else {
          target.nextIndex[m.followerId] = Math.max(1, target.nextIndex[m.followerId] - 1);
        }
      }
    }
  }

  function step(dt) {
    if (dt <= 0) return;
    simTime += dt;

    // 1. 推进飞行中的 RPC 消息包
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.progress += dt / p.duration;

      if (p.blockedAt !== null && p.progress >= p.blockedAt) {
        const from = nodes[p.fromId];
        const to = nodes[p.toId];
        if (from && to) {
          const sx = from.x + (to.x - from.x) * p.blockedAt;
          const sy = from.y + (to.y - from.y) * p.blockedAt;
          for (let k = 0; k < 7; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 28 + Math.random() * 65;
            sparks.push({
              x: sx,
              y: sy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 1.0,
            });
          }
        }
        packets.splice(i, 1);
        continue;
      }

      if (p.progress >= 1) {
        packets.splice(i, 1);
        deliverPacket(p);
      }
    }

    // 2. 更新火花粒子
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt * 2.2;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    // 3. 推进各节点计时器
    for (const node of nodes) {
      node.pulse = Math.max(0, node.pulse - dt * 1.8);
      node.commitFlash = Math.max(0, node.commitFlash - dt * 1.5);
      if (node.state === 'crashed') continue;

      if (node.state === 'leader') {
        node.heartbeatElapsed += dt;
        if (node.heartbeatElapsed >= node.heartbeatInterval) {
          broadcastHeartbeat(node, false);
        }
      } else {
        node.electionElapsed += dt;
        if (node.electionElapsed >= node.electionTimeout) {
          startElection(node);
        }
      }
    }
  }

  // 查找当前有效 Leader（若脑裂存在两个 Leader，优先返回最高 Term 的多数派 Leader）
  function getActiveLeaders() {
    return nodes.filter((n) => n.state === 'leader').sort((a, b) => b.term - a.term);
  }

  function clientWrite(targetLeader = null) {
    const leaders = getActiveLeaders();
    const leader = targetLeader || leaders[0];
    if (!leader || leader.state !== 'leader') {
      emit('fault', '[拒绝写入] 当前无可连接的 Leader，请等待新 Leader 选举完成');
      return null;
    }

    const key = COMMAND_KEYS[cmdSeq % COMMAND_KEYS.length];
    const val = (cmdSeq * 17) % 99 + 1;
    const cmd = `${key}=${val}`;
    cmdSeq++;

    const entry = {
      index: leader.log.length + 1,
      term: leader.term,
      cmd,
    };
    leader.log.push(entry);
    leader.matchIndex[leader.id] = leader.log.length;

    emit(
      'elect',
      `[T${String(leader.term).padStart(2, '0')}] 客户端向 ${leader.name} 写入 #${entry.index} (${cmd}) → 广播 AppendEntries`
    );
    broadcastHeartbeat(leader, true);
    return entry;
  }

  function clientWriteMinority() {
    const minorityLeader = nodes.find((n) => n.state === 'leader' && n.partition === 0);
    if (!minorityLeader) return null;
    return clientWrite(minorityLeader);
  }

  function toggleCrash(nodeId) {
    const node = nodes[nodeId];
    if (!node) return;
    if (node.state === 'crashed') {
      node.state = 'follower';
      node.votedFor = null;
      node.votesReceived.clear();
      node.electionElapsed = 0;
      node.electionTimeout = randomTimeout(node.id);
      emit('elect', `[T${String(node.term).padStart(2, '0')}] ${node.name} 已重启恢复 → 以 FOLLOWER 身份加入集群`);
    } else {
      const wasLeader = node.state === 'leader';
      node.state = 'crashed';
      node.votesReceived.clear();
      emit(
        'fault',
        `[T${String(node.term).padStart(2, '0')}] ${node.name} ${wasLeader ? '(原 LEADER) ' : ''}发生宕机离线 CRASHED`
      );
    }
  }

  function forceTimeout(nodeId) {
    const node = nodes[nodeId];
    if (!node || node.state === 'crashed') return;
    startElection(node);
  }

  function killCurrentLeader() {
    const leaders = getActiveLeaders();
    if (!leaders.length) return null;
    toggleCrash(leaders[0].id);
    return leaders[0];
  }

  function triggerSplitBrain() {
    // 确保 S1 为分区 0 的 Leader，把 [S1, S2] 与 [S3, S4, S5] 切开
    for (const n of nodes) {
      if (n.state === 'crashed') {
        n.state = 'follower';
        n.electionElapsed = 0;
      }
      n.partition = n.id < 2 ? 0 : 1;
    }
    if (nodes[0].state !== 'leader') {
      nodes[0].state = 'leader';
      nodes[0].heartbeatElapsed = 0;
    }
    partitioned = true;
    emit(
      'fault',
      '[网络分区已激活] 激光防火墙将集群切割为 少数派 [S1, S2] 与 多数派 [S3, S4, S5]'
    );
    // 让多数派中的 S3 立即触发超时竞选，快速呈现双 Leader 脑裂对比
    nodes[2].electionElapsed = nodes[2].electionTimeout - 0.15;
  }

  function healPartition() {
    if (!partitioned) return;
    partitioned = false;
    for (const n of nodes) n.partition = 0;
    emit('commit', '[网络分区已愈合] 防火墙解除，高任期 Leader 心跳将强制旧 Leader 退位并回滚脏日志');
    for (const l of getActiveLeaders()) {
      broadcastHeartbeat(l, false);
    }
  }

  reset();

  return {
    nodes,
    packets,
    sparks,
    isPartitioned: () => partitioned,
    getActiveLeaders,
    step,
    reset,
    clientWrite,
    clientWriteMinority,
    toggleCrash,
    forceTimeout,
    killCurrentLeader,
    triggerSplitBrain,
    healPartition,
  };
}
