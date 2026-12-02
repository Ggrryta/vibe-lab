// TRADEOFF · Deterministic Simulation Engine & 3-Seed Scorer
// Pure JS, zero DOM dependencies, deterministic per (level, design, seed)

import { getTierSpec, computeMonthlyCost } from '../catalog.js';
import { createStreamRng, hash32 } from './prng.js';

export const ENGINE_VERSION = '0.1.0-mvp';

function queueingLatencyMs(baseMs, util, timeoutMs = 200) {
  if (util <= 0) return baseMs;
  if (util < 0.65) {
    return baseMs * (1 + util * 0.45);
  }
  if (util < 0.92) {
    const x = (util - 0.65) / 0.27;
    return baseMs * (1.3 + x * x * 3.8);
  }
  if (util < 1.0) {
    const x = (util - 0.92) / 0.08;
    return Math.min(timeoutMs, baseMs * (5.1 + x * x * 12.0));
  }
  // Overload: hockey-stick saturation up to timeout
  return Math.min(timeoutMs, baseMs * 16 + (util - 1.0) * timeoutMs * 1.4);
}

function getPhaseQps(phases, t) {
  for (const p of phases) {
    if (t >= p.startSec && t < p.endSec) return p.qps;
  }
  return phases[phases.length - 1]?.qps || 0;
}

export function runSimulation(level, design, seed) {
  const rngTraffic = createStreamRng(seed, 'traffic');
  const rngJitter = createStreamRng(seed, 'jitter');

  const duration = level.durationSec || 60;
  const cost = computeMonthlyCost(design);
  const nodesById = new Map(design.nodes.map((n) => [n.id, n]));
  const activeEdges = design.edges.filter((e) => !e.cut && nodesById.has(e.from) && nodesById.has(e.to));

  // Adjacency helpers
  const outEdges = new Map();
  for (const n of design.nodes) outEdges.set(n.id, []);
  for (const e of activeEdges) outEdges.get(e.from).push(e);

  const clientNode = design.nodes.find((n) => n.type === 'client');
  const timeoutMs = clientNode?.config?.timeoutMs || 200;
  const retryCount = clientNode?.config?.retryCount || 0;
  const retryMode = clientNode?.config?.retryMode || 'immediate';

  // Reachability analysis
  const reachableFromClient = new Set();
  const bfsQueue = clientNode ? [clientNode.id] : [];
  while (bfsQueue.length) {
    const cur = bfsQueue.shift();
    if (reachableFromClient.has(cur)) continue;
    reachableFromClient.add(cur);
    for (const e of outEdges.get(cur) || []) {
      bfsQueue.push(e.to);
    }
  }

  const reachableNodes = design.nodes.filter((n) => reachableFromClient.has(n.id));
  const boxes = reachableNodes.filter((n) => n.type === 'box');
  const lbs = reachableNodes.filter((n) => n.type === 'lb');
  const apps = reachableNodes.filter((n) => n.type === 'app');
  const caches = reachableNodes.filter((n) => n.type === 'cache');
  const primaries = reachableNodes.filter((n) => n.type === 'db_primary');
  const replicas = reachableNodes.filter((n) => n.type === 'db_replica');

  // Check if client connects directly to cache (E4 in 1-2: LOST_WRITE)
  const clientDirectToCache = clientNode
    ? (outEdges.get(clientNode.id) || []).some((e) => nodesById.get(e.to)?.type === 'cache')
    : false;

  // Compute extra network lag along active edges
  const avgExtraLagMs = activeEdges.length
    ? activeEdges.reduce((acc, e) => acc + (e.extraLagMs || 0), 0) / Math.max(1, Math.min(activeEdges.length, 4))
    : 0;

  // Determine whether apps can reach primary DB (either directly or via cache)
  const appCanReachDb = apps.some((a) => {
    const visited = new Set([a.id]);
    const q = [a.id];
    while (q.length) {
      const cur = q.shift();
      for (const e of outEdges.get(cur) || []) {
        const target = nodesById.get(e.to);
        if (!target) continue;
        if (target.type === 'db_primary') return true;
        if (target.type === 'cache' && !visited.has(target.id)) {
          visited.add(target.id);
          q.push(target.id);
        }
      }
    }
    return false;
  });

  // Determine active replicas attached to primary
  const attachedReplicas = replicas.filter((r) =>
    activeEdges.some((e) => nodesById.get(e.from)?.type === 'db_primary' && e.to === r.id)
  );

  // Determine if apps have LB in front
  const lbConnectedApps = new Set();
  for (const lb of lbs) {
    for (const e of outEdges.get(lb.id) || []) {
      if (nodesById.get(e.to)?.type === 'app') lbConnectedApps.add(e.to);
    }
  }
  const hasLb = lbs.length > 0 && lbConnectedApps.size > 0;
  const lbHealthCheck = lbs.some((lb) => lb.config?.healthCheck !== false);
  const lbLeastConn = lbs.some((lb) => lb.config?.algorithm === 'least_conn');

  // Aggregate App settings
  const localCacheEnabled = apps.length > 0 && apps.every((a) => a.config?.localCache);
  const partialLocalCache = apps.some((a) => a.config?.localCache);
  const appConnReuse = apps.length > 0 && apps.every((a) => a.config?.connReuse);
  const appReadRoute = apps[0]?.config?.dbReadRoute || 'primary_only';
  const appPinPrimarySec = Math.max(0, ...apps.map((a) => Number(a.config?.pinPrimarySec || 0)));
  const appCausalRead = apps.some((a) => a.config?.causalVersionRead);

  // Aggregate Cache settings
  const cacheEvictionNone = caches.some((c) => c.config?.eviction === 'none');
  const cacheWritePolicy = caches[0]?.config?.writePolicy || 'cache_aside';
  const cacheTtlSec = caches[0]?.config?.ttlSec ?? 45;
  const cacheTtlJitter = caches.some((c) => c.config?.ttlJitter);
  const cacheSingleflight = caches.some((c) => c.config?.singleflight);
  const cacheSwr = caches.some((c) => c.config?.swr);
  const cacheHotKeySalt = Math.max(1, ...caches.map((c) => Number(c.config?.hotKeySalt || 1)));

  // Primary DB settings
  const primaryNode = primaries[0] || null;
  const replMode = primaryNode?.config?.replicationMode || 'async';
  const lagEvictMs = Number(primaryNode?.config?.lagEvictMs || 0);

  // Restart fault target (busiest compute node)
  const computeTargets = boxes.length > 0 ? boxes : apps;
  const restartTargetId = computeTargets[0]?.id || null;

  const snapshots = [];
  let totalReqs = 0;
  let okReqs = 0;
  let lostWrites = 0;
  let staleReads = 0;
  let rywViolations = 0;
  let monotonicViolations = 0;
  let maxPrimaryUtil = 0;
  let maxWindowP99 = 0;
  const p99Series = [];
  let retryAmplification = 1.0;

  let primaryFailure = null; // { code, tag, message, t }
  function recordFailure(code, tag, message, t) {
    if (!primaryFailure) {
      primaryFailure = { code, tag, message, t };
    }
  }

  let runHash = hash32(`${level.id}:${seed}:${ENGINE_VERSION}`);

  for (let t = 0; t < duration; t++) {
    const baseQps = getPhaseQps(level.scenario.phases, t);
    const noiseFactor = 1 + (rngTraffic.next() - 0.5) * 0.04;
    const rawQps = Math.round(baseQps * noiseFactor);
    const effectiveQps = Math.round(rawQps * retryAmplification);
    const readQps = effectiveQps * level.scenario.readRatio;
    const writeQps = effectiveQps * level.scenario.writeRatio;

    const nodeMetrics = {};
    const edgeMetrics = {};
    const events = [];

    for (const n of design.nodes) {
      nodeMetrics[n.id] = { util: 0, qps: 0, queueDepth: 0, status: 'ok', lagMs: 0, hitRate: null, note: '' };
    }

    let secAvailability = 1.0;
    let secP99Ms = 4.0 + avgExtraLagMs;
    let secViolations = 0;
    let secLostWrites = 0;

    // 0. Basic connectivity check
    const hasValidPath = boxes.length > 0 || (apps.length > 0 && primaries.length > 0 && appCanReachDb);
    if (!hasValidPath) {
      secAvailability = 0;
      secP99Ms = timeoutMs;
      recordFailure('DISCONNECTED', '链路中断', `${t.toFixed(1)}s 流量无法抵达完整的计算与数据库路径，请求全部失败。`, t);
      events.push({ type: 'fault', label: '链路未连通' });
    } else if (clientDirectToCache) {
      secLostWrites = Math.round(writeQps);
      lostWrites += secLostWrites;
      secAvailability = 1 - level.scenario.writeRatio;
      secP99Ms = 15;
      recordFailure('LOST_WRITE', '写请求被吞', `缓存放在 LB/应用前方拦截了写请求，${Math.round(writeQps)}/s 的写入未到达主库。`, t);
      events.push({ type: 'violation', label: '写请求丢失' });
    } else if (boxes.length > 0) {
      // --- Monolith Box Path (Level 1-1) ---
      const box = boxes[0];
      const spec = getTierSpec('box', box.tier);
      const restartFault = level.scenario.faults.find((f) => f.type === 'restart_busiest_compute');
      const isRestarting = restartFault && t >= restartFault.startSec && t < restartFault.startSec + restartFault.durationSec;

      if (isRestarting && !spec.dualProcess) {
        nodeMetrics[box.id] = { util: 0, qps: 0, queueDepth: effectiveQps, status: 'down', lagMs: 0, note: '进程重启中' };
        secAvailability = 0;
        secP99Ms = timeoutMs;
        events.push({ type: 'fault', label: `${box.id} 进程重启` });
        recordFailure(
          'SPOF_CRASH',
          '单点故障',
          `${restartFault.startSec.toFixed(1)}s ${spec.label} 进程重启的 ${restartFault.durationSec} 秒内没有任何备用节点，期间请求全部失败。`,
          t
        );
      } else {
        const util = effectiveQps / spec.capacity;
        let lat = queueingLatencyMs(spec.baseLatencyMs, util, timeoutMs);
        if (isRestarting && spec.dualProcess) {
          // Box-XL dual process: 200ms failover blip only at t=35
          if (t === restartFault.startSec) {
            secAvailability = 0.85;
            lat += 22;
            events.push({ type: 'fault', label: '双进程热备切换 (200ms)' });
          }
        }
        if (util > 1.0) {
          secAvailability = Math.min(secAvailability, Math.max(0.05, spec.capacity / effectiveQps));
          recordFailure(
            'OVERLOAD_CPU',
            '单点过载',
            `${t.toFixed(1)}s 起 ${spec.label} 利用率达到 100%（${effectiveQps} QPS > 容量 ${spec.capacity}），大量请求超时。`,
            t
          );
          if (t === 10 || t === 11) events.push({ type: 'fault', label: `${spec.label} 饱和过载` });
        }
        secP99Ms = lat + avgExtraLagMs;
        nodeMetrics[box.id] = {
          util,
          qps: Math.min(effectiveQps, spec.capacity),
          queueDepth: util > 1 ? Math.round((util - 1) * spec.capacity) : 0,
          status: util > 0.98 ? 'overload' : util > 0.82 ? 'warn' : 'ok',
          lagMs: 0,
          note: `${Math.round(util * 100)}%`,
        };
      }
    } else {
      // --- Distributed Path: Client -> (LB) -> App -> (Cache) -> DB Primary / Replicas ---
      let pathLatency = avgExtraLagMs;

      // 1. LB layer
      for (const lb of lbs) {
        const spec = getTierSpec('lb', lb.tier);
        const lbQps = effectiveQps / lbs.length;
        const util = lbQps / spec.capacity;
        nodeMetrics[lb.id] = { util, qps: lbQps, queueDepth: 0, status: util > 0.9 ? 'warn' : 'ok', note: `${Math.round(util * 100)}%` };
        pathLatency += spec.baseLatencyMs;
      }

      // 2. App layer (check restart fault in 1-1)
      const restartFault = level.scenario.faults.find((f) => f.type === 'restart_busiest_compute');
      const isRestarting = restartFault && t >= restartFault.startSec && t < restartFault.startSec + restartFault.durationSec;

      let totalAppCap = 0;
      let downedAppCount = 0;
      const activeApps = [];
      for (const app of apps) {
        const spec = getTierSpec('app', app.tier);
        const isDown = isRestarting && app.id === restartTargetId;
        if (isDown) {
          downedAppCount++;
          nodeMetrics[app.id] = { util: 0, qps: 0, queueDepth: 0, status: 'down', note: '进程重启中' };
          if (t === restartFault.startSec) events.push({ type: 'fault', label: `${app.id} 重启中` });
          continue;
        }
        let cap = spec.capacity;
        if (app.config?.localCache) cap *= 0.95; // 5% capacity tax for local cache
        if (app.config?.connReuse) cap *= 1.55; // Connection pooling + keep-alive: +55% throughput (enables $360 2xApp-S extreme solution under N-1 failover)
        totalAppCap += cap;
        activeApps.push({ node: app, cap, baseLat: spec.baseLatencyMs });
      }

      if (downedAppCount > 0 && activeApps.length === 0) {
        secAvailability = 0;
        secP99Ms = timeoutMs;
        recordFailure('SPOF_CRASH', '单点故障', `${t.toFixed(1)}s 唯一的应用服务器重启，期间无备用节点接管流量。`, t);
      } else {
        // Blind routing if LB has no healthCheck or no LB
        if (downedAppCount > 0 && (!hasLb || !lbHealthCheck)) {
          const lostFrac = downedAppCount / apps.length;
          secAvailability *= 1 - lostFrac;
          recordFailure(
            'LB_BLIND_ROUTE',
            '盲目转发',
            `${restartFault.startSec.toFixed(1)}s 应用节点重启期间，LB 未开启健康检查，仍将 ${Math.round(lostFrac * 100)}% 请求发往宕机节点。`,
            t
          );
          if (t === restartFault.startSec) events.push({ type: 'fault', label: 'LB 盲目转发至宕机节点' });
        }

        const appUtil = effectiveQps / Math.max(1, totalAppCap);
        const appBaseLat = activeApps[0]?.baseLat || 2.0;
        const appLat = queueingLatencyMs(appBaseLat, appUtil * (lbLeastConn ? 0.94 : 1.0), timeoutMs);
        pathLatency += appLat;

        if (appUtil > 1.0) {
          secAvailability *= Math.max(0.1, totalAppCap / effectiveQps);
          recordFailure(
            'OVERLOAD_APP',
            '应用层过载',
            `${t.toFixed(1)}s 应用集群总容量 ${Math.round(totalAppCap)} QPS 无法承受 ${effectiveQps} QPS，队列积压超时。`,
            t
          );
        }

        for (const a of activeApps) {
          const share = (a.cap / Math.max(1, totalAppCap)) * effectiveQps;
          const u = share / a.cap;
          nodeMetrics[a.node.id] = {
            util: u,
            qps: Math.round(share),
            queueDepth: u > 1 ? Math.round((u - 1) * a.cap) : 0,
            status: u > 0.98 ? 'overload' : u > 0.85 ? 'warn' : 'ok',
            note: `${Math.round(u * 100)}%`,
          };
        }

        // 3. Local Cache interception (at App layer)
        let remainingReads = readQps;
        let localCacheHotIntercept = 0;
        if (level.scenario.type === '1-3B') {
          const hotQps = level.scenario.hotKeyQps * noiseFactor;
          if (localCacheEnabled) {
            localCacheHotIntercept = hotQps * 0.95;
            remainingReads -= localCacheHotIntercept;
          } else if (partialLocalCache) {
            const ratio = apps.filter((a) => a.config?.localCache).length / apps.length;
            localCacheHotIntercept = hotQps * 0.95 * ratio;
            remainingReads -= localCacheHotIntercept;
          }
        } else if (localCacheEnabled) {
          // General local cache intercepts ~18% of hot reads
          const intercept = remainingReads * 0.18;
          remainingReads -= intercept;
        }

        // 4. Distributed Cache layer
        let dbReads = remainingReads;
        let dbWrites = writeQps;
        let cacheLatAvg = 0;

        if (caches.length > 0) {
          // Calculate hit rate per scenario
          let hitRate = 0.85;
          const hasLargeCache = caches.some((c) => c.tier === 'L');
          const totalCacheMemGb = caches.reduce((s, c) => s + (getTierSpec('cache', c.tier)?.memGb || 2), 0);

          if (level.scenario.type === '1-2') {
            hitRate = totalCacheMemGb >= 8 ? 0.96 : 0.85;
            if (cacheEvictionNone && t >= 18) {
              hitRate = 0.31;
              if (t === 18) events.push({ type: 'fault', label: '缓存写满无法淘汰' });
              recordFailure('CACHE_FULL_BYPASS', '缓存写满失效', `18.0s 后缓存内存写满且未开启 LRU 淘汰，命中率跌至 31%，数据库过载。`, t);
            }
            if (cacheWritePolicy === 'none' && cacheTtlSec > 60 && t >= 12) {
              const stale = Math.round(readQps * 0.012);
              staleReads += stale;
              secViolations += stale;
              if (t === 12) events.push({ type: 'violation', label: '读到过期旧价格' });
              recordFailure('STALE_PRICE_READ', '脏缓存', `卖家改价后未删除缓存且 TTL(${cacheTtlSec}s) > 60s，买家持续读到旧价格。`, t);
            }
            if (cacheWritePolicy === 'write_behind_batch') {
              // Compress 150/s view counter writes to 20/s; keep 100/s price writes
              dbWrites = effectiveQps * (level.scenario.priceWriteRatio || 0.02) + 20;
            }
          } else if (level.scenario.type === '1-3A') {
            hitRate = hasLargeCache ? 0.94 : 0.88;
            // t=20s Avalanche + Stampede
            if (t >= 20 && t < 26) {
              if (!cacheTtlJitter && !cacheSwr) {
                hitRate = 0.1;
                if (t === 20) events.push({ type: 'fault', label: '20.0s 10,000 Key 集体过期 (雪崩)' });
                recordFailure(
                  'CACHE_AVALANCHE',
                  '缓存雪崩 + 重试风暴',
                  `20.0s 10,000 个预热 key 同时过期，命中率跌至 10%，大量读穿透直接打穿主库。`,
                  t
                );
              } else if (cacheTtlJitter && !cacheSingleflight && !cacheSwr && t >= 22 && t <= 24) {
                // Stampede on item:8848
                hitRate = 0.58;
                if (t === 23) events.push({ type: 'fault', label: '23.0s 爆款 item:8848 缓存击穿' });
                recordFailure(
                  'CACHE_STAMPEDE',
                  '缓存击穿',
                  `雪崩已消除，但 23.0s 爆款 item:8848 到期瞬间大量并发穿透主库，引发 p99 尖峰。`,
                  t
                );
              } else if (cacheSwr) {
                hitRate = 0.96;
              } else if (cacheSingleflight) {
                hitRate = 0.87;
              }
            }
          } else if (level.scenario.type === '1-3B') {
            const hotQpsRemaining = Math.max(0, level.scenario.hotKeyQps * noiseFactor - localCacheHotIntercept);
            const normalQps = level.scenario.normalReadQps * noiseFactor;
            // Mod-N rehash storm if cache count changed from 2
            const rehashPenalty = caches.length !== level.scenario.initialCacheCount && t < 10
              ? (caches.length - 1) / caches.length
              : 0;
            if (rehashPenalty > 0 && t === 0) {
              events.push({ type: 'fault', label: `mod-${caches.length} 重映射 ${Math.round(rehashPenalty * 100)}% Key 失效` });
            }
            const normalHitRate = Math.max(0.08, 0.9 * (1 - rehashPenalty));
            const hotHitRate = 0.99;

            // Distribute hot key across `min(cacheHotKeySalt, caches.length)` nodes
            const saltSpread = Math.min(cacheHotKeySalt, caches.length);
            const hotPerTarget = hotQpsRemaining / saltSpread;
            const normalPerNode = normalQps / caches.length;

            let cacheAvail = 1.0;
            let worstCacheLat = 1.0;

            caches.forEach((c, idx) => {
              const spec = getTierSpec('cache', c.tier);
              const getsHot = idx < saltSpread;
              const nodeOps = normalPerNode + (getsHot ? hotPerTarget : 0);
              const u = nodeOps / spec.capacity;
              const cLat = queueingLatencyMs(spec.baseLatencyMs, u, timeoutMs);
              worstCacheLat = Math.max(worstCacheLat, cLat);
              if (u > 1.0) {
                cacheAvail = Math.min(cacheAvail, Math.max(0.25, spec.capacity / nodeOps));
                if (rehashPenalty > 0) {
                  recordFailure(
                    'REHASH_STORM',
                    '扩容悖论 · 重映射雪崩',
                    `缓存节点从 2 扩至 ${caches.length} 台触发 mod-N 重映射（${Math.round(rehashPenalty * 100)}% 失效），且 post:1 仍锁死单节点过载。`,
                    t
                  );
                } else {
                  recordFailure(
                    'HOT_KEY_SINGLE_NODE',
                    '单点热点饱和',
                    `post:1 的 ${Math.round(hotPerTarget)}/s 请求全部哈希到 ${c.id}（上限 ${spec.capacity}/s），其余节点空闲。`,
                    t
                  );
                }
              }
              nodeMetrics[c.id] = {
                util: u,
                qps: Math.round(nodeOps),
                queueDepth: u > 1 ? Math.round((u - 1) * spec.capacity) : 0,
                status: u > 0.98 ? 'overload' : u > 0.85 ? 'warn' : 'ok',
                hitRate: normalHitRate,
                note: `${Math.round(u * 100)}%`,
              };
            });

            secAvailability *= cacheAvail;
            cacheLatAvg = worstCacheLat;
            dbReads = normalQps * (1 - normalHitRate) + hotQpsRemaining * (1 - hotHitRate);
          } else if (level.scenario.type === '1-4') {
            hitRate = caches.length >= 2 && hasLargeCache ? level.scenario.longTailCapMulti : level.scenario.longTailCapSingle;
          } else if (level.scenario.type === '1-5') {
            hitRate = level.scenario.cacheHitCap;
          }

          if (level.scenario.type !== '1-3B') {
            const opsPerCache = remainingReads / caches.length;
            let worstCacheLat = 1.0;
            for (const c of caches) {
              const spec = getTierSpec('cache', c.tier);
              const isGo = !!c.config?.customGoLru;
              const effCap = isGo ? spec.capacity * 1.18 : spec.capacity;
              const effBaseLat = isGo ? 0.6 : spec.baseLatencyMs;
              const u = opsPerCache / effCap;
              const cLat = queueingLatencyMs(effBaseLat, u, timeoutMs);
              worstCacheLat = Math.max(worstCacheLat, cLat);
              if (u > 1.0) {
                secAvailability *= Math.max(0.2, effCap / opsPerCache);
                recordFailure('OVERLOAD_CACHE', '缓存节点过载', `${c.id} 请求量 ${Math.round(opsPerCache)} ops/s 超过上限 ${Math.round(effCap)}。`, t);
              }
              nodeMetrics[c.id] = {
                util: u,
                qps: Math.round(opsPerCache),
                queueDepth: u > 1 ? Math.round((u - 1) * effCap) : 0,
                status: u > 0.98 ? 'overload' : u > 0.85 ? 'warn' : 'ok',
                hitRate,
                note: `${Math.round(u * 100)}% · hit ${Math.round(hitRate * 100)}%${isGo ? ' · GO' : ''}`,
              };
            }
            cacheLatAvg = worstCacheLat;
            dbReads = remainingReads * (1 - hitRate);
          }

          // Weighted path latency for cache hit vs miss
          const missFrac = remainingReads > 0 ? Math.min(1, dbReads / remainingReads) : 0;
          pathLatency += cacheLatAvg;
          // Note: DB latency added below weighted by miss / write ratio or tail p99
          var dbMissTailFactor = missFrac > 0.02 || writeQps > 0 ? 1.0 : 0.25;
        } else {
          var dbMissTailFactor = 1.0;
        }

        // 5. Database Primary & Read Replicas
        const writeUnits = dbWrites * 4;
        const primarySpec = getTierSpec('db_primary', primaryNode.tier);

        // Compute replica lag & eviction status
        const lagSpikeFault = level.scenario.faults.find((f) => f.type === 'replica_lag_spike');
        const healthyReplicas = [];
        const replicaStates = attachedReplicas.map((r, idx) => {
          const baseLag = Number(r.config?.baseLagMs || (idx === 0 ? 150 : 450));
          const inSpike = lagSpikeFault && idx === lagSpikeFault.targetIndex && t >= lagSpikeFault.startSec && t < lagSpikeFault.startSec + lagSpikeFault.durationSec;
          const lagMs = inSpike ? lagSpikeFault.lagMs : baseLag;
          const evicted = lagEvictMs > 0 && lagMs > lagEvictMs;
          if (inSpike && t === lagSpikeFault.startSec) {
            events.push({ type: 'fault', label: `${r.id} 复制延迟飙至 ${lagMs}ms` });
          }
          const state = { node: r, spec: getTierSpec('db_replica', r.tier), lagMs, evicted };
          if (!evicted) healthyReplicas.push(state);
          return state;
        });

        // Route reads between Primary and Replicas
        let primaryReads = dbReads;
        let replicaTotalReads = 0;

        const useReplicasForReads = attachedReplicas.length > 0 && appReadRoute !== 'primary_only';
        if (useReplicasForReads && healthyReplicas.length > 0) {
          if (level.scenario.type === '1-5') {
            const postWriteReads = level.scenario.sessionPostWriteReads;
            const bystanderReads = Math.max(0, dbReads - postWriteReads);
            if (appCausalRead) {
              // R3: Only ~18% of post-write reads miss replica LSN and fall back to primary
              primaryReads = Math.round(postWriteReads * 0.18);
              replicaTotalReads = dbReads - primaryReads;
            } else if (appPinPrimarySec >= 2) {
              // R1: All post-write reads go to primary
              primaryReads = postWriteReads;
              replicaTotalReads = bystanderReads;
            } else {
              primaryReads = 0;
              replicaTotalReads = dbReads;
            }
          } else {
            // Level 1-4: keep a small share on primary if primary has headroom, send rest to replicas
            const primaryHeadroom = Math.max(0, primarySpec.capacity * 0.78 - writeUnits);
            primaryReads = Math.min(dbReads, Math.max(0, primaryHeadroom * 0.6));
            replicaTotalReads = Math.max(0, dbReads - primaryReads);
          }
        }

        // Primary DB load
        const primaryUnits = writeUnits + primaryReads;
        const primaryUtil = primaryUnits / primarySpec.capacity;
        maxPrimaryUtil = Math.max(maxPrimaryUtil, primaryUtil);
        let primaryLat = queueingLatencyMs(
          writeQps > readQps ? primarySpec.writeLatencyMs : primarySpec.readLatencyMs + 1.5,
          primaryUtil,
          timeoutMs
        );

        // Sync / Semi-Sync replication write stall
        if (attachedReplicas.length > 0 && replMode === 'sync') {
          const maxLag = Math.max(...replicaStates.map((s) => s.lagMs));
          if (maxLag > 500) {
            primaryLat = Math.max(primaryLat, Math.min(2400, maxLag * 0.85));
            secAvailability *= 0.45;
            recordFailure(
              'SYNC_REPL_STALL',
              '同步复制拖死写入',
              `${t.toFixed(1)}s 从库复制延迟升至 ${maxLag}ms，全同步复制迫使主库写入全部阻塞超时。`,
              t
            );
          } else {
            primaryLat += 24;
          }
        } else if (attachedReplicas.length > 0 && replMode === 'semi_sync') {
          primaryLat += 11;
        }

        if (primaryUtil > 1.0) {
          secAvailability *= Math.max(0.12, primarySpec.capacity / primaryUnits);
          recordFailure(
            'OVERLOAD_DB',
            level.scenario.type === '1-2' ? '数据库读饱和' : '主库过载',
            `主库 ${primarySpec.label} 负载 ${Math.round(primaryUnits)} 单位/s 超过容量 ${primarySpec.capacity} 单位/s，请求严重排队。`,
            t
          );
          if (t === 6 || t === 21) events.push({ type: 'fault', label: `主库 ${primarySpec.label} 饱和` });
        }

        nodeMetrics[primaryNode.id] = {
          util: primaryUtil,
          qps: Math.round(primaryUnits),
          queueDepth: primaryUtil > 1 ? Math.round((primaryUtil - 1) * primarySpec.capacity) : 0,
          status: primaryUtil > 0.98 ? 'overload' : primaryUtil > 0.85 ? 'warn' : 'ok',
          note: `${Math.round(primaryUtil * 100)}% (${Math.round(writeUnits)}W+${Math.round(primaryReads)}R)`,
        };

        // Replicas load (EVERY replica pays 100% writeUnits replay tax!)
        let worstReplicaLat = 0;
        const totalHealthyNetReadCap = healthyReplicas.reduce(
          (s, r) => s + Math.max(1, r.spec.capacity - writeUnits),
          0
        );

        for (const rs of replicaStates) {
          if (rs.evicted) {
            nodeMetrics[rs.node.id] = {
              util: writeUnits / rs.spec.capacity,
              qps: Math.round(writeUnits),
              queueDepth: 0,
              status: 'evicted',
              lagMs: rs.lagMs,
              note: `已摘除 · lag ${rs.lagMs}ms`,
            };
            continue;
          }
          const netReadCap = Math.max(0, rs.spec.capacity - writeUnits);
          const shareReads = replicaTotalReads * (Math.max(1, netReadCap) / Math.max(1, totalHealthyNetReadCap));
          const repUnits = writeUnits + shareReads;
          const repUtil = repUnits / rs.spec.capacity;
          const repLat = queueingLatencyMs(rs.spec.readLatencyMs, repUtil, timeoutMs);
          worstReplicaLat = Math.max(worstReplicaLat, repLat);

          if (writeUnits >= rs.spec.capacity) {
            secAvailability *= 0.45;
            recordFailure(
              'REPLICA_WRITE_TAX',
              '副本被写回放压垮',
              `主库 ${Math.round(dbWrites)} 写/s 需要 ${Math.round(writeUnits)} 单位回放开销，已超 ${rs.spec.label}(${rs.spec.capacity}) 上限，净读容量为 0。`,
              t
            );
          } else if (repUtil > 1.0) {
            secAvailability *= Math.max(0.25, rs.spec.capacity / repUnits);
            recordFailure('OVERLOAD_REPLICA', '只读副本过载', `${rs.node.id} 负载 ${Math.round(repUnits)} 单位/s 超过容量 ${rs.spec.capacity}。`, t);
          }

          nodeMetrics[rs.node.id] = {
            util: repUtil,
            qps: Math.round(repUnits),
            queueDepth: repUtil > 1 ? Math.round((repUtil - 1) * rs.spec.capacity) : 0,
            status: repUtil > 0.98 ? 'overload' : repUtil > 0.85 ? 'warn' : 'ok',
            lagMs: rs.lagMs,
            note: `${Math.round(repUtil * 100)}% · lag ${rs.lagMs}ms`,
          };
        }

        // 6. Level 1-5 Invariant Checkers (readYourWrites & monotonicReads)
        if (level.scenario.type === '1-5' && useReplicasForReads && healthyReplicas.length > 0) {
          const rywProtected =
            appPinPrimarySec >= 2 ||
            appCausalRead ||
            (replMode === 'semi_sync' && lagEvictMs > 0) ||
            replMode === 'sync';

          if (!rywProtected) {
            const v = 7 + (t % 2 === 0 ? 0 : 1); // ~412 over 60s
            rywViolations += v;
            secViolations += v;
            if (t === 5) events.push({ type: 'violation', label: '[!] 读己之写违例' });
            recordFailure(
              'VIOLATION_RYW',
              cost.total > 5000 ? '钱解决不了 · 读到过去' : '读不到自己刚写的',
              cost.total > 5000
                ? `你花了 $${cost.total.toLocaleString()}/月，但异步复制延迟与硬件规格无关，仍发生大量「读己之写」违例。`
                : `用户写完主库后立即刷新落到异步从库（延迟 ${healthyReplicas[0].lagMs}ms），读不到自己刚发的评论。`,
              t
            );
          }

          const hasLagSpread = healthyReplicas.length >= 2 && Math.abs(healthyReplicas[0].lagMs - healthyReplicas[1].lagMs) >= 150;
          const stickyEnabled = appReadRoute === 'split_sticky';
          const lagSpikeUnprotected = lagSpikeFault && t >= lagSpikeFault.startSec && t < lagSpikeFault.startSec + lagSpikeFault.durationSec && lagEvictMs === 0;

          if ((!stickyEnabled && hasLagSpread) || (lagSpikeUnprotected && !stickyEnabled)) {
            const v = lagSpikeUnprotected ? 12 : 3;
            monotonicViolations += v;
            secViolations += v;
            if (t === 26) events.push({ type: 'violation', label: '[!] 单调读违例 (时间倒流)' });
            recordFailure(
              'VIOLATION_MONOTONIC',
              '时间倒流（单调读违例）',
              `围观用户第一次刷新落到快从库，第二次随机轮询落到慢从库（延迟 ${Math.max(...healthyReplicas.map((r) => r.lagMs))}ms），评论又消失了。`,
              t
            );
          }
        }

        const dbLat = Math.max(primaryLat, worstReplicaLat);
        secP99Ms = pathLatency + dbLat * dbMissTailFactor + rngJitter.range(-0.6, 0.8);
        if (level.scenario.type === '1-3A' && cacheSingleflight && !cacheSwr && t >= 22 && t <= 24) {
          secP99Ms += 6.5; // Singleflight waiters wait ~5ms for single DB fetch
        }
        if (secAvailability < 0.995) {
          // Anti-cheat p99: timed-out requests push p99 up
          secP99Ms = Math.max(secP99Ms, Math.min(timeoutMs * 1.4, secP99Ms + (1 - secAvailability) * timeoutMs * 2.2));
        }
      }
    }

    // Retry storm metastable feedback (Level 1-3A)
    if (retryCount > 0 && retryMode === 'immediate') {
      if (secP99Ms > timeoutMs * 0.9 || secAvailability < 0.92) {
        retryAmplification = Math.min(2.35, retryAmplification + 0.35);
      } else {
        retryAmplification = Math.max(1.0, retryAmplification - 0.08);
      }
    } else if (retryCount > 0 && retryMode === 'backoff') {
      retryAmplification = secAvailability < 0.95 ? 1.08 : 1.0;
    }

    // Populate edge metrics
    for (const e of design.edges) {
      const targetM = nodeMetrics[e.to];
      edgeMetrics[e.id] = {
        qps: e.cut ? 0 : Math.round((targetM?.qps || effectiveQps) / Math.max(1, activeEdges.filter((x) => x.to === e.to).length)),
        errorRate: e.cut ? 1 : Math.max(0, 1 - secAvailability),
        cut: !!e.cut,
        extraLagMs: e.extraLagMs || 0,
      };
    }

    const secOk = Math.round(rawQps * secAvailability);
    totalReqs += rawQps;
    okReqs += secOk;
    const clampedP99 = Math.max(1, Number(secP99Ms.toFixed(1)));
    p99Series.push(clampedP99);

    if (t >= 20 && t <= 30) {
      maxWindowP99 = Math.max(maxWindowP99, clampedP99);
    }

    snapshots.push({
      t,
      qps: effectiveQps,
      rawQps,
      p99Ms: clampedP99,
      availability: Number((secAvailability * 100).toFixed(2)),
      violations: secViolations,
      lostWrites: secLostWrites,
      nodeMetrics,
      edgeMetrics,
      events,
    });

    runHash = hash32(`${runHash}:${t}:${clampedP99}:${secOk}:${secViolations}`);
  }

  // Compute aggregate metrics (p99 = 95th percentile of 1s p99s + worst spike weighting)
  const sortedP99 = [...p99Series].sort((a, b) => a - b);
  const overallP99Ms = Number(sortedP99[Math.min(sortedP99.length - 1, Math.floor(sortedP99.length * 0.92))].toFixed(1));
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

  // Fallback failure recap if a gate failed without a specific fault trigger
  if (!passed && !primaryFailure) {
    const failedGate = gateResults.find((g) => !g.pass);
    primaryFailure = {
      code: 'SLO_FAILED',
      tag: '指标未达标',
      message: `${failedGate.label} 未通过（实测 ${failedGate.actual}），请检查瓶颈节点利用率与配置。`,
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
    snapshots,
  };
}

// score.v1: 3-Seed Formal Judging & 4-Tier Rating
function scoreDimension(actual, entryRef, seniorRef, extremeRef, lowerIsBetter = true) {
  if (entryRef === extremeRef) return null; // Tied dimension -> redistribute weight
  const norm = (val, a, b) => (lowerIsBetter ? (a - val) / (a - b) : (val - a) / (b - a));
  if ((lowerIsBetter && actual <= extremeRef) || (!lowerIsBetter && actual >= extremeRef)) return 100;
  if ((lowerIsBetter && actual <= seniorRef) || (!lowerIsBetter && actual >= seniorRef)) {
    return 80 + 20 * Math.max(0, Math.min(1, norm(actual, seniorRef, extremeRef)));
  }
  if ((lowerIsBetter && actual <= entryRef) || (!lowerIsBetter && actual >= entryRef)) {
    return 60 + 20 * Math.max(0, Math.min(1, norm(actual, entryRef, seniorRef)));
  }
  const drop = Math.max(0, Math.min(60, 60 * (1 - Math.abs(norm(actual, entryRef, seniorRef)) * 0.5)));
  return drop;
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
