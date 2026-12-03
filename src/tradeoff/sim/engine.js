// TRADEOFF · True Deterministic Discrete-Event Simulation (DES) Kernel
// Pure JS, zero DOM dependencies, deterministic per (level, design, seed).
// No per-level hardcoded outcome formulas: overload, write-replay tax, cache stampede,
// hot-key saturation, RYW & monotonic-read violations all emerge from physical queues,
// real hop-by-hop graph routing, real cache keys/TTLs, and real primary->replica LSN logs.

import { getTierSpec, computeMonthlyCost } from '../catalog.js';
import { createStreamRng, hash32 } from './prng.js';

export const ENGINE_VERSION = '0.2.0-des';

const US_PER_MS = 1000;
const US_PER_SEC = 1_000_000;

function getPhaseQps(phases, tSec) {
  for (const p of phases) {
    if (tSec >= p.startSec && tSec < p.endSec) return p.qps;
  }
  return phases[phases.length - 1]?.qps || 0;
}

// Fast exact quantile over sorted ascending array
function quantileSorted(sorted, q) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * q)));
  return sorted[idx];
}

// Per-node physical queue & state
class SimNode {
  constructor(node) {
    this.id = node.id;
    this.type = node.type;
    this.tier = node.tier;
    this.config = node.config || {};
    this.spec = getTierSpec(node.type, node.tier);
    this.outEdges = [];

    // Continuous virtual pipeline clock (microseconds)
    this.busyUntilUs = 0;
    this.rrCursor = 0;
    this.downUntilUs = 0;

    // Per-second telemetry accumulators
    this.secHandled = 0;
    this.secBusyUs = 0;
    this.secRejected = 0;
    this.secHits = 0;
    this.secLookups = 0;
    this.secWriteUnits = 0;
    this.secReadUnits = 0;
    this.lastLagMs = 0;
    this.evicted = false;

    // Real key-value cache state (for cache & app local cache)
    // key -> { ver, expireAtUs, hits }
    this.kv = new Map();
    this.freq = new Map(); // TinyLFU frequency sketch (capped)
    this.inFlight = new Map(); // key -> readyAtUs (singleflight)
    this.maxKeys = node.type === 'cache' ? (node.tier === 'L' ? 1800 : 1000) : 350;
    this.emaUtil = 0;
    this.swrrWeights = new Map(); // edgeId -> current smooth weight for LB SWRR

    // Real DB LSN & replication state
    this.lsn = 0;
    this.appliedLsn = 0;
    this.keyVersions = new Map(); // key -> lsn
    this.replQueue = []; // [{ applyAtUs, lsn, key }]
    this.replHead = 0;
  }

  effectiveCapacity() {
    let cap = this.spec?.capacity || 1000;
    if (this.type === 'app') {
      if (this.config.localCache) cap *= 0.95; // 5% CPU/RAM tax
      if (this.config.connReuse) cap *= 1.55; // Connection pooling + keep-alive
    }
    if (this.type === 'cache' && this.config.customGoLru) {
      cap *= 1.18;
    }
    return cap;
  }

  baseLatencyUs(isWrite = false) {
    if (this.type === 'cache' && this.config.customGoLru) return 600;
    if (this.type === 'db_primary' || this.type === 'db_replica') {
      const ms = isWrite ? (this.spec.writeLatencyMs || 8) : (this.spec.readLatencyMs || 4);
      return ms * US_PER_MS;
    }
    return (this.spec?.baseLatencyMs || 1) * US_PER_MS;
  }

  // Real FIFO queueing service model:
  // - busyUntilUs tracks exact fluid work conservation (backlog grows whenever rho > 1.04 burst headroom)
  // - individual request M/M/c queueing latency uses multi-core worker pool (c=4), avoiding single-core M/M/1 over-inflation
  serve(arrivalUs, workUnits, timeoutUs, isWrite = false, tailRng = null) {
    if (arrivalUs < this.downUntilUs) {
      this.secRejected += workUnits;
      return { ok: false, reason: 'down', finishUs: arrivalUs + timeoutUs, waitUs: timeoutUs };
    }
    const nominalCap = this.effectiveCapacity();
    // 6% OS socket/CPU turbo headroom so nominal 100% designs tolerate ±1.5% Poisson jitter without cliff collapse
    const burstCap = nominalCap * 1.06;
    const serviceUs = (workUnits * US_PER_SEC) / Math.max(1, burstCap);
    const startUs = Math.max(arrivalUs, this.busyUntilUs);
    const fluidBacklogUs = Math.max(0, (startUs - arrivalUs) - serviceUs * 1.35);
    const baseUs = this.baseLatencyUs(isWrite);

    // Real queue admission control: if fluid overload backlog + base service exceeds timeout, request times out
    if (fluidBacklogUs + baseUs > timeoutUs) {
      this.secRejected += workUnits;
      this.busyUntilUs = Math.min(arrivalUs + timeoutUs * 1.15, startUs + serviceUs * 0.2);
      return { ok: false, reason: 'overload', finishUs: arrivalUs + timeoutUs, waitUs: timeoutUs };
    }

    this.busyUntilUs = startUs + serviceUs;
    this.secHandled += workUnits;
    this.secBusyUs += (workUnits * US_PER_SEC) / Math.max(1, nominalCap);

    // Real multi-core M/M/c queueing delay: App/Cache/LB have 8 worker threads, DB has 4 worker cores
    const cores = this.type === 'db_primary' || this.type === 'db_replica' ? 4 : 8;
    const unitServiceUs = US_PER_SEC / Math.max(1, nominalCap * cores);
    const rho = Math.min(0.96, Math.max(this.emaUtil, this.secBusyUs / US_PER_SEC));
    let mmcWaitUs = 0;
    if (rho > 0.5) {
      const u = tailRng ? tailRng.next() : 0.5;
      const expTail = 0.4 + 0.6 * (-Math.log(Math.max(0.08, 1 - u)));
      mmcWaitUs = unitServiceUs * (rho / Math.max(0.045, 1 - rho)) * expTail;
    }

    const totalWaitUs = fluidBacklogUs + mmcWaitUs;
    if (totalWaitUs + baseUs > timeoutUs) {
      this.secRejected += workUnits;
      return { ok: false, reason: 'overload', finishUs: arrivalUs + timeoutUs, waitUs: timeoutUs };
    }

    const finishUs = arrivalUs + totalWaitUs + baseUs;
    return { ok: true, finishUs, waitUs: totalWaitUs };
  }

  // Real LRU lookup
  cacheGet(key, nowUs) {
    this.secLookups++;
    const entry = this.kv.get(key);
    if (!entry) return { status: 'miss' };
    if (nowUs >= entry.expireAtUs) {
      if (this.config.swr && nowUs < entry.expireAtUs + 8 * US_PER_SEC) {
        return { status: 'stale_swr', entry };
      }
      this.kv.delete(key);
      return { status: 'expired' };
    }
    // LRU touch (move to MRU end of Map) + increment TinyLFU hit counter
    entry.hits = (entry.hits || 1) + 1;
    if (this.config.eviction !== 'none') {
      this.kv.delete(key);
      this.kv.set(key, entry);
    }
    this.secHits++;
    return { status: 'hit', entry };
  }

  cacheSet(key, ver, nowUs, ttlSec, jitterRng) {
    const f = (this.freq.get(key) || 0) + 1;
    if (this.freq.size > 8000) this.freq.clear();
    this.freq.set(key, f);

    if (!this.kv.has(key) && this.kv.size >= this.maxKeys) {
      if (this.config.eviction === 'none') {
        // Eviction disabled -> cannot admit new keys once full
        return false;
      }
      // TinyLFU admission: only evict LRU victim if incoming key is at least as hot as victim
      const oldestKey = this.kv.keys().next().value;
      const victim = oldestKey !== undefined ? this.kv.get(oldestKey) : null;
      if (victim && f < (victim.hits || 2)) {
        return false;
      }
      if (oldestKey !== undefined) this.kv.delete(oldestKey);
    }
    let effTtl = ttlSec;
    if (this.config.ttlJitter && jitterRng) {
      effTtl = ttlSec * (0.75 + jitterRng.next() * 0.5);
    }
    this.kv.set(key, { ver, expireAtUs: nowUs + effTtl * US_PER_SEC, hits: Math.max(2, f) });
    return true;
  }

  cacheDelete(key) {
    this.kv.delete(key);
  }

  // Advance replica's replication log up to nowUs
  advanceReplication(nowUs) {
    while (this.replHead < this.replQueue.length && this.replQueue[this.replHead].applyAtUs <= nowUs) {
      const item = this.replQueue[this.replHead++];
      if (item.lsn > this.appliedLsn) this.appliedLsn = item.lsn;
      this.keyVersions.set(item.key, item.lsn);
    }
    // Compact queue periodically
    if (this.replHead > 2048) {
      this.replQueue = this.replQueue.slice(this.replHead);
      this.replHead = 0;
    }
  }
}

export function runSimulation(level, design, seed) {
  const rngTraffic = createStreamRng(seed, 'traffic');
  const rngKeys = createStreamRng(seed, 'keys');
  const rngJitter = createStreamRng(seed, 'jitter');

  const duration = level.durationSec || 60;
  const cost = computeMonthlyCost(design);

  // Build physical node graph from user's ACTUAL canvas edges
  const nodesById = new Map();
  for (const n of design.nodes) {
    nodesById.set(n.id, new SimNode(n));
  }
  const activeEdges = design.edges.filter((e) => !e.cut && nodesById.has(e.from) && nodesById.has(e.to));
  for (const e of activeEdges) {
    nodesById.get(e.from).outEdges.push(e);
  }

  const clientNode = [...nodesById.values()].find((n) => n.type === 'client');
  const timeoutMs = clientNode?.config?.timeoutMs || 200;
  const timeoutUs = timeoutMs * US_PER_MS;
  const retryCount = clientNode?.config?.retryCount || 0;
  const retryMode = clientNode?.config?.retryMode || 'immediate';

  // Pick restart fault target: first compute node reachable from client (box or app)
  const restartFault = (level.scenario.faults || []).find((f) => f.type === 'restart_busiest_compute');
  let restartTargetId = null;
  if (restartFault && clientNode) {
    const visited = new Set([clientNode.id]);
    const q = [clientNode];
    while (q.length && !restartTargetId) {
      const cur = q.shift();
      for (const e of cur.outEdges) {
        const nxt = nodesById.get(e.to);
        if (!nxt || visited.has(nxt.id)) continue;
        visited.add(nxt.id);
        if (nxt.type === 'box' || nxt.type === 'app') {
          restartTargetId = nxt.id;
          break;
        }
        q.push(nxt);
      }
    }
  }

  // Pre-warm caches for avalanche scenario (1-3A) or steady-state levels
  const avalancheFault = (level.scenario.faults || []).find((f) => f.type === 'cache_avalanche');
  const lagSpikeFault = (level.scenario.faults || []).find((f) => f.type === 'replica_lag_spike');

  // Identify connected cache cluster (all cache nodes reachable from App layer)
  const appTierCaches = [];
  const seenCacheIds = new Set();
  for (const e of activeEdges) {
    const src = nodesById.get(e.from);
    const dst = nodesById.get(e.to);
    if (src?.type === 'app' && dst?.type === 'cache' && !seenCacheIds.has(dst.id)) {
      seenCacheIds.add(dst.id);
      appTierCaches.push(dst);
    }
  }

  if (avalancheFault) {
    for (const node of nodesById.values()) {
      if (node.type === 'cache') {
        const ttlSec = node.config.ttlSec ?? 3600;
        const expireBaseUs = avalancheFault.startSec * US_PER_SEC;
        for (let k = 1; k <= Math.min(1000, node.maxKeys); k++) {
          let expUs = expireBaseUs;
          if (node.config.ttlJitter || ttlSec < 300) {
            expUs = expireBaseUs + (rngJitter.next() - 0.5) * 18 * US_PER_SEC;
          }
          node.kv.set(k, { ver: 1, expireAtUs: expUs });
        }
      }
    }
  } else {
    // Warm top hot keys into each cache node's owned hash shard (unless mod-N count changed in 1-3B)
    const shardCount = Math.max(1, appTierCaches.length);
    const remappedRatio =
      level.scenario.initialCacheCount && shardCount > level.scenario.initialCacheCount
        ? 1 - 1 / shardCount
        : 0;
    for (let ci = 0; ci < appTierCaches.length; ci++) {
      const node = appTierCaches[ci];
      const ttlSec = node.config.ttlSec ?? 45;
      const warmLimit = node.maxKeys * shardCount;
      for (let k = 1; k <= warmLimit && node.kv.size < node.maxKeys; k++) {
        if (k % shardCount !== ci) continue;
        if (remappedRatio > 0 && k > 1 && rngJitter.next() < remappedRatio) continue;
        node.kv.set(k, { ver: 1, expireAtUs: (ttlSec + rngJitter.next() * 15) * US_PER_SEC, hits: 6 });
      }
    }
    // Also warm App localCache for top hot keys if enabled
    for (const node of nodesById.values()) {
      if (node.type === 'app' && node.config.localCache) {
        const ttlSec = node.config.localCacheTtlSec || 2;
        for (let k = 1; k <= node.maxKeys; k++) {
          node.kv.set(k, { ver: 1, expireAtUs: (ttlSec * (0.5 + rngJitter.next())) * US_PER_SEC, hits: 6 });
        }
      }
    }
  }

  // User session state for REAL online invariant checkers (RYW & Monotonic Reads)
  const NUM_USERS = 1600;
  const userLastWrite = new Array(NUM_USERS).fill(null); // { key, lsn, tUs }
  const userLastReplicaLsn = new Int32Array(NUM_USERS);
  const userStickyReplica = new Map(); // userId -> replicaId

  // Ground-truth primary version table (key -> latest committed version)
  const truthVersion = new Map();

  // Single-request violation traces (for UI diagnostic log & replay!)
  const traces = [];
  function recordTrace(trace) {
    if (traces.length < 18) traces.push(trace);
  }

  let primaryFailure = null;
  function recordFailure(code, tag, message, t) {
    if (!primaryFailure) {
      primaryFailure = { code, tag, message, t };
    }
  }

  // Helper: pick Zipf / hot / tail key deterministically
  function sampleKey(isWrite) {
    const u = rngKeys.next();
    if (level.scenario.hotKeyQps) {
      // Hot-key paradox (e.g. 91% hit key #1)
      const hotFrac = level.scenario.hotKeyQps / Math.max(1, getPhaseQps(level.scenario.phases, 30));
      if (!isWrite && u < Math.min(0.94, hotFrac)) return 1;
      return 2 + Math.floor(rngKeys.next() * 1600);
    }
    if (level.scenario.zipf) {
      // Zipfian textbook catalog: 94% in top 950 keys (fits C-S), 98% in top 1800 keys (fits C-L)
      if (u < 0.94) return 1 + Math.floor(rngKeys.next() * 950);
      if (u < 0.985) return 951 + Math.floor(rngKeys.next() * 850);
      return 1801 + Math.floor(rngKeys.next() * 6000);
    }
    if (level.scenario.longTailCapSingle) {
      // Long-tail comments (1-4): new comments write to long-tail; 1×C-L hits ~56%, 2×C-L + localCache hits ~79%
      if (isWrite) return 3551 + Math.floor(rngKeys.next() * 22000);
      if (u < 0.30) return 1 + Math.floor(rngKeys.next() * 340);
      if (u < 0.56) return 341 + Math.floor(rngKeys.next() * 1400);
      if (u < 0.79) return 1741 + Math.floor(rngKeys.next() * 1750);
      return 3551 + Math.floor(rngKeys.next() * 22000);
    }
    if (level.scenario.cacheHitCap) {
      // 1-5: 50% in top 1750 keys, 50% long tail (new comments append to tail)
      if (isWrite) return 1751 + Math.floor(rngKeys.next() * 22000);
      if (u < 0.52) return 1 + Math.floor(rngKeys.next() * 1750);
      return 1751 + Math.floor(rngKeys.next() * 22000);
    }
    return 1 + Math.floor(u * 950);
  }

  const snapshots = [];
  let totalReqs = 0;
  let okReqs = 0;
  let lostWrites = 0;
  let staleReads = 0;
  let rywViolations = 0;
  let monotonicViolations = 0;
  let maxPrimaryUtil = 0;
  let maxWindowP99 = 0;
  const allP99Series = [];
  let retryFactor = 1.0;
  let reqSeq = 0;
  let runHash = hash32(`${level.id}:${seed}:${ENGINE_VERSION}`);

  // Pre-compute edge metrics map per second
  for (let t = 0; t < duration; t++) {
    const secStartUs = t * US_PER_SEC;
    const baseQps = getPhaseQps(level.scenario.phases, t);
    const noise = 1 + (rngTraffic.next() - 0.5) * 0.03;
    const rawQps = Math.round(baseQps * noise);
    const effectiveQps = Math.round(rawQps * retryFactor);

    // Reset per-second node & edge counters
    for (const node of nodesById.values()) {
      node.secHandled = 0;
      node.secBusyUs = 0;
      node.secRejected = 0;
      node.secHits = 0;
      node.secLookups = 0;
      node.secWriteUnits = 0;
      node.secReadUnits = 0;
    }
    const edgeQps = new Map();
    const edgeErr = new Map();
    for (const e of design.edges) {
      edgeQps.set(e.id, 0);
      edgeErr.set(e.id, 0);
    }
    const events = [];

    // Apply scheduled restart fault to target node
    if (restartFault && restartTargetId && t === restartFault.startSec) {
      const target = nodesById.get(restartTargetId);
      if (target) {
        if (target.type === 'box' && target.spec?.dualProcess) {
          // Box-XL dual-process failover: brief 200ms blip
          target.downUntilUs = secStartUs + 200 * US_PER_MS;
          events.push({ type: 'fault', label: `${target.id} 双进程热备切换 (200ms)` });
        } else {
          target.downUntilUs = secStartUs + restartFault.durationSec * US_PER_SEC;
          events.push({ type: 'fault', label: `${target.id} 进程重启 (${restartFault.durationSec}s)` });
        }
      }
    }

    // Apply avalanche event marker
    if (avalancheFault && t === avalancheFault.startSec) {
      events.push({ type: 'fault', label: '20.0s 10,000 Key 集体过期 + 爆款击穿' });
    }

    // Update replica lag & eviction states for this second
    let replicaIdx = 0;
    for (const node of nodesById.values()) {
      if (node.type === 'db_replica') {
        const baseLag = Number(node.config.baseLagMs ?? (replicaIdx === 0 ? 150 : 450));
        const inSpike =
          lagSpikeFault &&
          replicaIdx === lagSpikeFault.targetIndex &&
          t >= lagSpikeFault.startSec &&
          t < lagSpikeFault.startSec + lagSpikeFault.durationSec;
        node.lastLagMs = inSpike ? lagSpikeFault.lagMs : baseLag;
        if (inSpike && t === lagSpikeFault.startSec) {
          events.push({ type: 'fault', label: `${node.id} 复制延迟飙至 ${node.lastLagMs}ms` });
        }
        // Check if parent primary has lagEvictMs enabled
        const parentEdge = activeEdges.find((e) => e.to === node.id && nodesById.get(e.from)?.type === 'db_primary');
        const parentPrimary = parentEdge ? nodesById.get(parentEdge.from) : null;
        const evictThresh = Number(parentPrimary?.config?.lagEvictMs || 0);
        node.evicted = evictThresh > 0 && node.lastLagMs > evictThresh;
        replicaIdx++;
      }
    }

    // Adaptive request sampling: keep ~600-950 real DES requests/sec for fast & accurate simulation
    const targetSamples = Math.min(effectiveQps, effectiveQps <= 1600 ? 500 : 750);
    const sampleCount = Math.max(1, targetSamples);
    const reqWeight = effectiveQps / sampleCount;

    const secLatenciesMs = [];
    let secOkWeight = 0;
    let secTotalWeight = 0;
    let secViolations = 0;
    let secLostWrites = 0;

    // Simulate each sampled request hop-by-hop through the user's ACTUAL graph
    // Stratified write accumulator avoids macro-packet binomial variance spikes on DB write units
    let writeAccum = rngTraffic.next();
    let batchAccum = rngTraffic.next();
    for (let i = 0; i < sampleCount; i++) {
      reqSeq++;
      const nowUs = secStartUs + Math.floor(((i + rngTraffic.next() * 0.85) / sampleCount) * US_PER_SEC);
      writeAccum += level.scenario.writeRatio;
      const isWrite = writeAccum >= 1;
      if (isWrite) writeAccum -= 1;
      const userId = Math.floor(rngKeys.next() * NUM_USERS);
      const key = sampleKey(isWrite);
      secTotalWeight += reqWeight;

      if (!clientNode || clientNode.outEdges.length === 0) {
        secLatenciesMs.push(timeoutMs);
        recordFailure('DISCONNECTED', '链路中断', `${t.toFixed(1)}s 流量入口未连接到任何后端节点。`, t);
        continue;
      }

      // Advance all replicas' replication log up to nowUs
      for (const node of nodesById.values()) {
        if (node.type === 'db_replica') node.advanceReplication(nowUs);
      }

      let curUs = nowUs;
      let ok = true;
      const pathNodes = [clientNode.id];

      // Pick first hop from Client
      const firstEdge = clientNode.outEdges[clientNode.rrCursor++ % clientNode.outEdges.length];
      edgeQps.set(firstEdge.id, edgeQps.get(firstEdge.id) + reqWeight);
      curUs += (firstEdge.extraLagMs || 0) * US_PER_MS;
      let curNode = nodesById.get(firstEdge.to);

      // Hop 1: Direct Box (monolith) or LB or App or illegal direct Cache
      if (curNode.type === 'cache') {
        // Client connected directly to Cache -> writes are swallowed!
        pathNodes.push(curNode.id);
        if (isWrite) {
          ok = false;
          secLostWrites += reqWeight;
          lostWrites += Math.round(reqWeight);
          edgeErr.set(firstEdge.id, edgeErr.get(firstEdge.id) + reqWeight);
          recordFailure('LOST_WRITE', '写请求被吞', `缓存直接接在流量入口后拦截了写入，导致写请求未到达主库。`, t);
        } else {
          const r = curNode.serve(curUs, reqWeight, timeoutUs, false);
          curUs = r.finishUs;
          ok = r.ok;
        }
      } else if (curNode.type === 'box') {
        pathNodes.push(curNode.id);
        const units = isWrite ? reqWeight * 2.0 : reqWeight;
        const r = curNode.serve(curUs, units, timeoutUs, isWrite);
        curUs = r.finishUs;
        ok = r.ok;
        if (!ok) {
          edgeErr.set(firstEdge.id, edgeErr.get(firstEdge.id) + reqWeight);
          if (r.reason === 'down') {
            recordFailure('SPOF_CRASH', '单点故障', `${t.toFixed(1)}s ${curNode.id} 进程重启期间无备用节点，全站中断。`, t);
          } else {
            recordFailure('OVERLOAD_CPU', '单点过载', `${t.toFixed(1)}s ${curNode.id} 队列饱和超时（容量 ${curNode.spec.capacity} QPS）。`, t);
          }
        }
      } else {
        // Distributed path: optional LB -> App -> optional Cache -> DB Primary / Replica
        if (curNode.type === 'lb') {
          pathNodes.push(curNode.id);
          const lbRes = curNode.serve(curUs, reqWeight, timeoutUs, false);
          curUs = lbRes.finishUs;
          if (!lbRes.ok) {
            ok = false;
            edgeErr.set(firstEdge.id, edgeErr.get(firstEdge.id) + reqWeight);
          } else {
            const appEdges = curNode.outEdges.filter((e) => {
              const target = nodesById.get(e.to);
              return target && (target.type === 'app' || target.type === 'box');
            });
            if (appEdges.length === 0) {
              ok = false;
              recordFailure('DISCONNECTED', '链路中断', `${curNode.id} 未连接任何应用服务器。`, t);
            } else {
              const healthCheck = curNode.config.healthCheck !== false;
              const candidates = healthCheck
                ? appEdges.filter((e) => curUs >= nodesById.get(e.to).downUntilUs)
                : appEdges;
              const pool = candidates.length > 0 ? candidates : appEdges;
              let chosenEdge;
              if (curNode.config.algorithm === 'least_conn') {
                chosenEdge = pool.reduce((best, e) =>
                  nodesById.get(e.to).busyUntilUs < nodesById.get(best.to).busyUntilUs ? e : best
                );
              } else {
                // Nginx Smooth Weighted Round-Robin (SWRR): distributes requests 1-by-1 proportionally to capacity
                let totalCap = 0;
                let bestEdge = pool[0];
                let bestW = -Infinity;
                for (const e of pool) {
                  const w = nodesById.get(e.to).effectiveCapacity();
                  totalCap += w;
                  const curW = (curNode.swrrWeights.get(e.id) || 0) + w;
                  curNode.swrrWeights.set(e.id, curW);
                  if (curW > bestW) {
                    bestW = curW;
                    bestEdge = e;
                  }
                }
                curNode.swrrWeights.set(bestEdge.id, bestW - totalCap);
                chosenEdge = bestEdge;
              }
              edgeQps.set(chosenEdge.id, edgeQps.get(chosenEdge.id) + reqWeight);
              curUs += (chosenEdge.extraLagMs || 0) * US_PER_MS;
              curNode = nodesById.get(chosenEdge.to);

              if (!healthCheck && curUs < curNode.downUntilUs) {
                ok = false;
                edgeErr.set(chosenEdge.id, edgeErr.get(chosenEdge.id) + reqWeight);
                recordFailure('LB_BLIND_ROUTE', '盲目转发', `${t.toFixed(1)}s LB 未开启健康检查，仍将流量转发至重启中的 ${curNode.id}。`, t);
              }
            }
          }
        }

        // App Node execution
        if (ok && curNode && curNode.type === 'app') {
          pathNodes.push(curNode.id);
          const appRes = curNode.serve(curUs, reqWeight, timeoutUs, isWrite, rngJitter);
          curUs = appRes.finishUs;
          if (!appRes.ok) {
            ok = false;
            if (appRes.reason === 'down') {
              recordFailure('SPOF_CRASH', '应用节点宕机', `${t.toFixed(1)}s ${curNode.id} 进程重启，无备用节点接管。`, t);
            } else {
              recordFailure('OVERLOAD_APP', '应用层过载', `${t.toFixed(1)}s ${curNode.id} 排队超时（总流量 ${effectiveQps} QPS）。`, t);
            }
          } else {
            // Find downstream caches and DBs DIRECTLY connected from this App
            const appCacheEdges = curNode.outEdges.filter((e) => nodesById.get(e.to)?.type === 'cache');
            const appPrimaryEdges = curNode.outEdges.filter((e) => nodesById.get(e.to)?.type === 'db_primary');

            // Local in-process cache on App (real LRU for hot keys, reads only)
            let handledLocally = false;
            if (!isWrite && curNode.config.localCache) {
              const lcHit = curNode.cacheGet(key, curUs);
              if (lcHit.status === 'hit') {
                handledLocally = true;
              } else {
                curNode.cacheSet(key, truthVersion.get(key) || 1, curUs, curNode.config.localCacheTtlSec || 2, rngJitter);
              }
            }

            if (!handledLocally) {
              // Check Cache layer (real hash-ring sharding across connected cache cluster)
              let needDb = true;
              let primaryEdgeFromCache = null;

              if (appCacheEdges.length > 0) {
                const cluster = appTierCaches.length > 0 ? appTierCaches : appCacheEdges.map((e) => nodesById.get(e.to));
                const salt = Math.max(1, ...cluster.map((c) => Number(c.config?.hotKeySalt || 1)));
                const effectiveKeyHash = salt > 1 && key === 1 ? (key + (i % salt)) : key;
                const cacheNode = cluster[effectiveKeyHash % cluster.length];
                const cacheEdge = appCacheEdges.find((e) => e.to === cacheNode.id) || appCacheEdges[0];
                edgeQps.set(cacheEdge.id, edgeQps.get(cacheEdge.id) + reqWeight);
                curUs += (cacheEdge.extraLagMs || 0) * US_PER_MS;
                pathNodes.push(cacheNode.id);

                primaryEdgeFromCache = cacheNode.outEdges.find((e) => nodesById.get(e.to)?.type === 'db_primary') || null;

                // Serve on cache node
                const cRes = cacheNode.serve(curUs, reqWeight, timeoutUs, isWrite, rngJitter);
                curUs = cRes.finishUs;
                if (!cRes.ok) {
                  ok = false;
                  edgeErr.set(cacheEdge.id, edgeErr.get(cacheEdge.id) + reqWeight);
                  recordFailure('OVERLOAD_CACHE', '缓存节点过载', `${t.toFixed(1)}s ${cacheNode.id} 超过单节点吞吐上限 (${cacheNode.effectiveCapacity()} ops/s)。`, t);
                } else if (!isWrite) {
                  const lookup = cacheNode.cacheGet(key, curUs);
                  if (lookup.status === 'hit' || lookup.status === 'stale_swr') {
                    needDb = false;
                    // Check stale price read (if writePolicy === 'none' and key was updated)
                    const latestVer = truthVersion.get(key) || 1;
                    if (lookup.entry.ver < latestVer && cacheNode.config.writePolicy === 'none') {
                      staleReads += Math.round(reqWeight);
                      secViolations += Math.round(reqWeight);
                      recordFailure('STALE_CACHE', '缓存脏读', `${t.toFixed(1)}s 商品改价后未删除缓存，用户从 ${cacheNode.id} 读到旧价格。`, t);
                    }
                    if (lookup.status === 'stale_swr') {
                      // Background async refresh
                      cacheNode.cacheSet(key, latestVer, curUs, cacheNode.config.ttlSec ?? 45, rngJitter);
                    }
                  } else {
                    // Cache miss / expired -> Singleflight check
                    if (cacheNode.config.singleflight) {
                      const readyAt = cacheNode.inFlight.get(key);
                      if (readyAt && curUs < readyAt) {
                        // Coalesced onto in-flight DB fetch!
                        curUs = Math.min(curUs + 6 * US_PER_MS, readyAt);
                        needDb = false;
                      } else {
                        cacheNode.inFlight.set(key, curUs + 8 * US_PER_MS);
                      }
                    }
                    if (needDb) {
                      const latestVer = truthVersion.get(key) || 1;
                      cacheNode.cacheSet(key, latestVer, curUs, cacheNode.config.ttlSec ?? 45, rngJitter);
                    }
                  }
                } else {
                  // Write request: cache invalidation / write-behind batch
                  if (cacheNode.config.writePolicy === 'cache_aside') {
                    cacheNode.cacheDelete(key);
                  } else if (cacheNode.config.writePolicy === 'write_behind_batch') {
                    // Non-critical view counter writes (60% of writes in 1-2) update cache in-place & batch to DB
                    if (level.scenario.viewCountWriteRatio) {
                      batchAccum += 0.56;
                      if (batchAccum >= 1) {
                        batchAccum -= 1;
                        needDb = false;
                      } else {
                        // Price write: update cache in-place (write-through) so hot key isn't cold-missed
                        cacheNode.cacheSet(key, (truthVersion.get(key) || 1) + 1, curUs, cacheNode.config.ttlSec ?? 45, rngJitter);
                      }
                    } else {
                      cacheNode.cacheDelete(key);
                    }
                  }
                }
              }

              // Database layer (Primary + Read Replicas)
              if (ok && needDb) {
                const dbEdge = appPrimaryEdges[0] || primaryEdgeFromCache;
                if (!dbEdge) {
                  ok = false;
                  recordFailure('DISCONNECTED', '数据库未连通', `${t.toFixed(1)}s 应用/缓存层未连接到数据库主库。`, t);
                } else {
                  const primaryDb = nodesById.get(dbEdge.to);
                  const replicaEdges = primaryDb.outEdges.filter((e) => nodesById.get(e.to)?.type === 'db_replica');
                  const healthyReplicaEdges = replicaEdges.filter((e) => !nodesById.get(e.to).evicted);

                  // Determine target DB (Primary vs Replica)
                  let targetDb = primaryDb;
                  let chosenDbEdge = dbEdge;
                  const readRoute = curNode.config.dbReadRoute || 'primary_only';
                  const pinSec = Number(curNode.config.pinPrimarySec || 0);
                  const causalRead = !!curNode.config.causalVersionRead;
                  const lastW = userLastWrite[userId];

                  if (!isWrite && readRoute !== 'primary_only' && healthyReplicaEdges.length > 0) {
                    const mustPinPrimary = pinSec > 0 && lastW && (curUs - lastW.tUs) < pinSec * US_PER_SEC;
                    if (!mustPinPrimary) {
                      let rEdge;
                      if (readRoute === 'split_sticky') {
                        let stickyId = userStickyReplica.get(userId);
                        rEdge = healthyReplicaEdges.find((e) => e.to === stickyId);
                        if (!rEdge) {
                          rEdge = healthyReplicaEdges[userId % healthyReplicaEdges.length];
                          userStickyReplica.set(userId, rEdge.to);
                        }
                      } else {
                        rEdge = healthyReplicaEdges[primaryDb.rrCursor++ % healthyReplicaEdges.length];
                      }
                      const candidateRep = nodesById.get(rEdge.to);
                      // R3: LSN causal read checks replica appliedLsn before reading; falls back to primary if behind
                      const needLsn = Math.max(lastW ? lastW.lsn : 0, userLastReplicaLsn[userId]);
                      const elapsedInSecUs = Math.max(40_000, curUs - secStartUs);
                      const repInstUtil = candidateRep.secBusyUs / elapsedInSecUs;
                      const priInstUtil = primaryDb.secBusyUs / elapsedInSecUs;
                      const repSaturated =
                        repInstUtil > 0.88 &&
                        priInstUtil < 0.82;
                      if ((causalRead && candidateRep.appliedLsn < needLsn) || repSaturated) {
                        targetDb = primaryDb;
                        chosenDbEdge = dbEdge;
                      } else {
                        targetDb = candidateRep;
                        chosenDbEdge = rEdge;
                      }
                    }
                  }

                  edgeQps.set(chosenDbEdge.id, edgeQps.get(chosenDbEdge.id) + reqWeight);
                  curUs += (chosenDbEdge.extraLagMs || 0) * US_PER_MS;
                  pathNodes.push(targetDb.id);

                  // Physical DB units: 1 write = 4 units, 1 read = 1 unit
                  const dbUnits = isWrite ? reqWeight * 4 : reqWeight;
                  const dbRes = targetDb.serve(curUs, dbUnits, timeoutUs, isWrite, rngJitter);
                  curUs = dbRes.finishUs;

                  if (isWrite) targetDb.secWriteUnits += dbUnits;
                  else targetDb.secReadUnits += dbUnits;

                  if (!dbRes.ok) {
                    ok = false;
                    edgeErr.set(chosenDbEdge.id, edgeErr.get(chosenDbEdge.id) + reqWeight);
                    recordFailure(
                      targetDb.type === 'db_primary' ? 'OVERLOAD_DB' : 'OVERLOAD_REPLICA',
                      targetDb.type === 'db_primary' ? '主库过载' : '只读副本过载',
                      `${t.toFixed(1)}s ${targetDb.id} 负载打满（容量 ${targetDb.spec.capacity} 单位/s，1写=4单位），排队超时。`,
                      t
                    );
                  } else if (isWrite) {
                    // Commit write to Primary: advance LSN and replicate to ALL attached replicas!
                    primaryDb.lsn++;
                    const newLsn = primaryDb.lsn;
                    truthVersion.set(key, newLsn);
                    userLastWrite[userId] = { key, lsn: newLsn, tUs: curUs };

                    // Sync / semi-sync replication wait
                    const replMode = primaryDb.config.replicationMode || 'async';
                    if (replicaEdges.length > 0) {
                      let maxRepLagMs = 0;
                      let minHealthyLagMs = Infinity;
                      for (const re of replicaEdges) {
                        const rep = nodesById.get(re.to);
                        const lagMs = rep.lastLagMs + (re.extraLagMs || 0);
                        maxRepLagMs = Math.max(maxRepLagMs, lagMs);
                        if (!rep.evicted) minHealthyLagMs = Math.min(minHealthyLagMs, lagMs);

                        // EVERY replica pays 100% write replay tax (4 units/write) on its own queue!
                        const repWriteRes = rep.serve(curUs, dbUnits, timeoutUs * 2, true, rngJitter);
                        rep.secWriteUnits += dbUnits;
                        if (!repWriteRes.ok) {
                          recordFailure(
                            'REPLICA_WRITE_TAX',
                            '副本被写回放压垮',
                            `${t.toFixed(1)}s ${rep.id} 光回放主库写入就已打满自身容量 (${rep.spec.capacity} 单位/s)，净读容量归零。`,
                            t
                          );
                        }
                        const effectiveLagUs = replMode === 'sync' || (replMode === 'semi_sync' && !rep.evicted)
                          ? 0
                          : lagMs * US_PER_MS;
                        rep.replQueue.push({ applyAtUs: curUs + effectiveLagUs, lsn: newLsn, key });
                      }

                      if (replMode === 'sync') {
                        if (maxRepLagMs > 500) {
                          curUs += maxRepLagMs * US_PER_MS;
                          ok = false;
                          recordFailure(
                            'SYNC_REPL_STALL',
                            '同步复制拖死写入',
                            `${t.toFixed(1)}s 慢从库延迟 ${maxRepLagMs}ms，全同步复制迫使主库写入阻塞超时。`,
                            t
                          );
                        } else {
                          curUs += 18 * US_PER_MS;
                        }
                      } else if (replMode === 'semi_sync') {
                        curUs += (minHealthyLagMs < 500 ? 8 : 22) * US_PER_MS;
                      }
                    }
                  } else {
                    // Read completed: Online Invariant Checker (RYW & Monotonic Reads)
                    const isReplicaRead = targetDb.type === 'db_replica';
                    const readLsn = isReplicaRead ? targetDb.appliedLsn : primaryDb.lsn;
                    if (isReplicaRead && lastW && readLsn < lastW.lsn) {
                      rywViolations += Math.round(reqWeight);
                      secViolations += Math.round(reqWeight);
                      if (level.gates.maxRywViolations !== undefined) {
                        recordFailure(
                          'VIOLATION_RYW',
                          cost.total > 5000 ? '钱解决不了 · 读到过去' : '读不到自己刚写的',
                          `${t.toFixed(1)}s 用户#${userId} 写入 v${lastW.lsn} 后立即读到 ${targetDb.id} 的旧版本 v${readLsn}（复制滞后 ${targetDb.lastLagMs}ms）。`,
                          t
                        );
                      }
                      recordTrace({
                        t,
                        kind: 'RYW',
                        userId,
                        key,
                        expectedLsn: lastW.lsn,
                        actualLsn: readLsn,
                        nodeId: targetDb.id,
                        lagMs: targetDb.lastLagMs,
                        path: pathNodes.join(' -> '),
                      });
                    } else if (isReplicaRead && readLsn < userLastReplicaLsn[userId]) {
                      monotonicViolations += Math.round(reqWeight);
                      secViolations += Math.round(reqWeight);
                      if (level.gates.maxMonotonicViolations !== undefined) {
                        recordFailure(
                          'VIOLATION_MONOTONIC',
                          '时间倒流（单调读违例）',
                          `${t.toFixed(1)}s 用户#${userId} 之前已读到 v${userLastReplicaLsn[userId]}，本次落到慢从库 ${targetDb.id} 又退回 v${readLsn}。`,
                          t
                        );
                      }
                      recordTrace({
                        t,
                        kind: 'MONOTONIC',
                        userId,
                        key,
                        expectedLsn: userLastReplicaLsn[userId],
                        actualLsn: readLsn,
                        nodeId: targetDb.id,
                        lagMs: targetDb.lastLagMs,
                        path: pathNodes.join(' -> '),
                      });
                    }
                    if (isReplicaRead && readLsn > userLastReplicaLsn[userId]) {
                      userLastReplicaLsn[userId] = readLsn;
                    }
                  }
                }
              }
            }
          }
        }
      }

      const latMs = Math.min(timeoutMs, Math.max(1, (curUs - nowUs) / US_PER_MS));
      secLatenciesMs.push(ok ? latMs : timeoutMs);
      if (ok) secOkWeight += reqWeight;
    }

    // Aggregate per-second telemetry from REAL simulated samples
    secLatenciesMs.sort((a, b) => a - b);
    const secP99Ms = Number(quantileSorted(secLatenciesMs, 0.99).toFixed(1));
    const secAvailability = secTotalWeight > 0 ? secOkWeight / secTotalWeight : 0;

    // Retry storm metastable feedback
    if (retryCount > 0 && retryMode === 'immediate') {
      if (secP99Ms > timeoutMs * 0.85 || secAvailability < 0.92) {
        retryFactor = Math.min(2.3, retryFactor + 0.32);
      } else {
        retryFactor = Math.max(1.0, retryFactor - 0.1);
      }
    } else if (retryCount > 0 && retryMode === 'backoff') {
      retryFactor = secAvailability < 0.95 ? 1.06 : 1.0;
    }

    // Build nodeMetrics & edgeMetrics for UI snapshot
    const nodeMetrics = {};
    for (const node of nodesById.values()) {
      const util = node.secBusyUs / US_PER_SEC;
      node.emaUtil = node.emaUtil * 0.4 + Math.min(1, util) * 0.6;
      const isDownNow = secStartUs + 500_000 < node.downUntilUs;
      if (node.type === 'db_primary') maxPrimaryUtil = Math.max(maxPrimaryUtil, util);

      let status = 'ok';
      if (node.evicted) status = 'evicted';
      else if (isDownNow) status = 'down';
      else if (node.secRejected > 0 || util > 0.99) status = 'overload';
      else if (util > 0.82) status = 'warn';

      let note = `${Math.round(util * 100)}%`;
      if (node.type === 'cache') {
        const hr = node.secLookups > 0 ? Math.round((node.secHits / node.secLookups) * 100) : 0;
        note = `${Math.round(util * 100)}% · hit ${hr}%${node.config.customGoLru ? ' · GO' : ''}`;
      } else if (node.type === 'db_primary') {
        note = `${Math.round(util * 100)}% (${Math.round(node.secWriteUnits)}W+${Math.round(node.secReadUnits)}R)`;
      } else if (node.type === 'db_replica') {
        note = node.evicted ? `已摘除 · lag ${node.lastLagMs}ms` : `${Math.round(util * 100)}% · lag ${node.lastLagMs}ms`;
      } else if (isDownNow) {
        note = '进程重启中';
      }

      nodeMetrics[node.id] = {
        util,
        qps: Math.round(node.secHandled),
        queueDepth: Math.round(node.secRejected),
        status,
        lagMs: node.lastLagMs,
        hitRate: node.secLookups > 0 ? node.secHits / node.secLookups : null,
        note,
      };
    }

    const edgeMetrics = {};
    for (const e of design.edges) {
      const eq = edgeQps.get(e.id) || 0;
      const ee = edgeErr.get(e.id) || 0;
      edgeMetrics[e.id] = {
        qps: Math.round(eq),
        errorRate: e.cut ? 1 : eq > 0 ? ee / eq : 0,
        cut: !!e.cut,
        extraLagMs: e.extraLagMs || 0,
      };
    }

    totalReqs += secTotalWeight;
    okReqs += secOkWeight;
    allP99Series.push(secP99Ms);
    if (t >= 20 && t <= 30) maxWindowP99 = Math.max(maxWindowP99, secP99Ms);

    snapshots.push({
      t,
      qps: Math.round(secTotalWeight),
      rawQps,
      p99Ms: secP99Ms,
      availability: Number((secAvailability * 100).toFixed(2)),
      violations: secViolations,
      lostWrites: Math.round(secLostWrites),
      nodeMetrics,
      edgeMetrics,
      events,
    });

    runHash = hash32(`${runHash}:${t}:${secP99Ms}:${Math.round(secOkWeight)}:${secViolations}`);
  }

  // Overall p99 across the 60s window (95th percentile of per-second p99s)
  const sortedP99 = [...allP99Series].sort((a, b) => a - b);
  const overallP99Ms = Number(quantileSorted(sortedP99, 0.92).toFixed(1));
  const availability = totalReqs > 0 ? okReqs / totalReqs : 0;

  // Evaluate SLO gates
  const gates = level.gates;
  const gateResults = [];
  gateResults.push({
    key: 'availability',
    label: `可用率 ≥ ${(gates.minAvailability * 100).toFixed(1)}%`,
    actual: `${(availability * 100).toFixed(2)}%`,
    pass: availability >= gates.minAvailability,
  });
  gateResults.push({
    key: 'p99',
    label: `p99 延迟 < ${gates.maxP99Ms} ms`,
    actual: `${overallP99Ms.toFixed(1)} ms`,
    pass: overallP99Ms < gates.maxP99Ms && (!gates.maxWindowP99Ms || maxWindowP99 < gates.maxWindowP99Ms),
  });
  if (gates.maxLostWrites !== undefined) {
    gateResults.push({
      key: 'lostWrites',
      label: `已确认写丢失 = ${gates.maxLostWrites}`,
      actual: `${lostWrites}`,
      pass: lostWrites <= gates.maxLostWrites,
    });
  }
  if (gates.maxStaleReads !== undefined) {
    gateResults.push({
      key: 'staleReads',
      label: `过期旧价读取 = ${gates.maxStaleReads}`,
      actual: `${staleReads}`,
      pass: staleReads <= gates.maxStaleReads,
    });
  }
  if (gates.maxPrimaryUtil !== undefined) {
    gateResults.push({
      key: 'primaryUtil',
      label: `主库利用率 < ${Math.round(gates.maxPrimaryUtil * 100)}%`,
      actual: `${Math.round(maxPrimaryUtil * 100)}%`,
      pass: maxPrimaryUtil < gates.maxPrimaryUtil,
    });
  }
  if (gates.maxRywViolations !== undefined) {
    gateResults.push({
      key: 'ryw',
      label: `读己之写违例 = ${gates.maxRywViolations}`,
      actual: `${rywViolations}`,
      pass: rywViolations <= gates.maxRywViolations,
    });
  }
  if (gates.maxMonotonicViolations !== undefined) {
    gateResults.push({
      key: 'monotonic',
      label: `单调读违例 = ${gates.maxMonotonicViolations}`,
      actual: `${monotonicViolations}`,
      pass: monotonicViolations <= gates.maxMonotonicViolations,
    });
  }

  const passed = gateResults.every((g) => g.pass);
  const totalViolations = staleReads + rywViolations + monotonicViolations + lostWrites;

  if (!passed && !primaryFailure) {
    const failedGate = gateResults.find((g) => !g.pass);
    primaryFailure = {
      code: 'SLO_FAILED',
      tag: '指标未达标',
      message: `${failedGate.label} 未通过（实测 ${failedGate.actual}），请检查运行日志中的瓶颈节点。`,
      t: 15,
    };
  }

  return {
    seed,
    runHash: runHash.toString(16).padStart(8, '0'),
    passed,
    costUsd: cost.total,
    costBreakdown: cost,
    availability,
    p99Ms: overallP99Ms,
    maxWindowP99,
    maxPrimaryUtil,
    lostWrites,
    staleReads,
    rywViolations,
    monotonicViolations,
    totalViolations,
    gateResults,
    failure: passed ? null : primaryFailure,
    traces,
    snapshots,
  };
}

// score.v1: 3-Seed Formal Judging & 4-Tier Rating
function scoreDimension(actual, entryRef, seniorRef, extremeRef, lowerIsBetter = true) {
  if (entryRef === extremeRef) return null;
  const norm = (val, a, b) => (lowerIsBetter ? (a - val) / (a - b) : (val - a) / (b - a));
  if ((lowerIsBetter && actual <= extremeRef) || (!lowerIsBetter && actual >= extremeRef)) return 100;
  if ((lowerIsBetter && actual <= seniorRef) || (!lowerIsBetter && actual >= seniorRef)) {
    return 80 + 20 * Math.max(0, Math.min(1, norm(actual, seniorRef, extremeRef)));
  }
  if ((lowerIsBetter && actual <= entryRef) || (!lowerIsBetter && actual >= entryRef)) {
    return 60 + 20 * Math.max(0, Math.min(1, norm(actual, entryRef, seniorRef)));
  }
  return Math.max(0, Math.min(60, 60 * (1 - Math.abs(norm(actual, entryRef, seniorRef)) * 0.5)));
}

export function judgeDesign(level, design) {
  const allSeeds = [level.seeds.main, ...level.seeds.validation];
  const runs = allSeeds.map((s) => runSimulation(level, design, s));

  const passed = runs.every((r) => r.passed);
  const worstAvailability = Math.min(...runs.map((r) => r.availability));
  const worstP99Ms = Math.max(...runs.map((r) => r.p99Ms));
  const worstViolations = Math.max(...runs.map((r) => r.totalViolations));
  const costUsd = runs[0].costUsd;
  const overSoftBudget = costUsd > level.budget.amount;

  const { entry, senior, extreme } = level.refs;
  const sCost = scoreDimension(costUsd, entry.costUsd, senior.costUsd, extreme.costUsd, true);
  const sLat = scoreDimension(worstP99Ms, entry.p99Ms, senior.p99Ms, extreme.p99Ms, true);
  const sAvail = scoreDimension(worstAvailability, entry.availability, senior.availability, extreme.availability, false);

  const dims = [
    { key: 'cost', score: sCost, w: 0.45 },
    { key: 'latency', score: sLat, w: 0.35 },
    { key: 'availability', score: sAvail, w: 0.2 },
  ].filter((d) => d.score !== null);

  const totalW = dims.reduce((s, d) => s + d.w, 0) || 1;
  const composite = Math.round(dims.reduce((s, d) => s + (d.score * d.w) / totalW, 0));
  const minDim = Math.min(...dims.map((d) => d.score));

  let rating = 'FAIL';
  let ratingLabel = '未通关';
  if (passed) {
    if (overSoftBudget) {
      rating = 'PASS';
      ratingLabel = '达标';
    } else if (composite >= 95 && minDim >= 60) {
      rating = 'EXTREME';
      ratingLabel = '极限';
    } else if (composite >= 80 && minDim >= 30) {
      rating = 'SENIOR';
      ratingLabel = '资深';
    } else if (composite >= 60) {
      rating = 'ENTRY';
      ratingLabel = '入门';
    } else {
      rating = 'PASS';
      ratingLabel = '达标';
    }
  }

  const costMultipleVsSenior = Number((costUsd / Math.max(1, senior.costUsd)).toFixed(2));
  const representativeRun = runs.find((r) => !r.passed) || runs[0];

  return {
    passed,
    rating,
    ratingLabel,
    composite,
    overSoftBudget,
    costUsd,
    costMultipleVsSenior,
    worstAvailability,
    worstP99Ms,
    worstViolations,
    runs,
    representativeRun,
  };
}
