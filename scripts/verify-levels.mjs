// Automated 6-level 3-seed regression suite for TRADEOFF DES kernel (0.2.0-des)
import { LEVELS, getLevelById } from '../src/tradeoff/levels.js';
import { judgeDesign, runSimulation, ENGINE_VERSION } from '../src/tradeoff/sim/engine.js';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function make1_1_Senior() {
  return {
    nodes: [
      { id: 'client-1', type: 'client', tier: 'STD', x: 72, y: 192, config: { retryCount: 0, retryMode: 'immediate', timeoutMs: 200 } },
      { id: 'lb-1', type: 'lb', tier: 'STD', x: 240, y: 192, config: { healthCheck: true, algorithm: 'round_robin' } },
      { id: 'app-1', type: 'app', tier: 'S', x: 432, y: 96, config: {} },
      { id: 'app-2', type: 'app', tier: 'S', x: 432, y: 192, config: {} },
      { id: 'app-3', type: 'app', tier: 'S', x: 432, y: 288, config: {} },
      { id: 'db-1', type: 'db_primary', tier: 'M', x: 648, y: 192, config: {} },
    ],
    edges: [
      { id: 'e-1', from: 'client-1', to: 'lb-1', extraLagMs: 0, cut: false },
      { id: 'e-2', from: 'lb-1', to: 'app-1', extraLagMs: 0, cut: false },
      { id: 'e-3', from: 'lb-1', to: 'app-2', extraLagMs: 0, cut: false },
      { id: 'e-4', from: 'lb-1', to: 'app-3', extraLagMs: 0, cut: false },
      { id: 'e-5', from: 'app-1', to: 'db-1', extraLagMs: 0, cut: false },
      { id: 'e-6', from: 'app-2', to: 'db-1', extraLagMs: 0, cut: false },
      { id: 'e-7', from: 'app-3', to: 'db-1', extraLagMs: 0, cut: false },
    ],
  };
}

function make1_1_Extreme() {
  return {
    nodes: [
      { id: 'client-1', type: 'client', tier: 'STD', x: 72, y: 192, config: { retryCount: 0, retryMode: 'immediate', timeoutMs: 200 } },
      { id: 'lb-1', type: 'lb', tier: 'STD', x: 240, y: 192, config: { healthCheck: true, algorithm: 'round_robin' } },
      { id: 'app-1', type: 'app', tier: 'S', x: 432, y: 144, config: { connReuse: true } },
      { id: 'app-2', type: 'app', tier: 'S', x: 432, y: 240, config: { connReuse: true } },
      { id: 'db-1', type: 'db_primary', tier: 'M', x: 648, y: 192, config: {} },
    ],
    edges: [
      { id: 'e-1', from: 'client-1', to: 'lb-1', extraLagMs: 0, cut: false },
      { id: 'e-2', from: 'lb-1', to: 'app-1', extraLagMs: 0, cut: false },
      { id: 'e-3', from: 'lb-1', to: 'app-2', extraLagMs: 0, cut: false },
      { id: 'e-4', from: 'app-1', to: 'db-1', extraLagMs: 0, cut: false },
      { id: 'e-5', from: 'app-2', to: 'db-1', extraLagMs: 0, cut: false },
    ],
  };
}

function make1_2_Senior() {
  return {
    nodes: [
      { id: 'client-1', type: 'client', tier: 'STD', x: 48, y: 192, config: { retryCount: 0, retryMode: 'immediate', timeoutMs: 200 } },
      { id: 'lb-1', type: 'lb', tier: 'STD', x: 216, y: 192, config: { healthCheck: true, algorithm: 'round_robin' } },
      { id: 'app-1', type: 'app', tier: 'S', x: 384, y: 48, config: {} },
      { id: 'app-2', type: 'app', tier: 'S', x: 384, y: 120, config: {} },
      { id: 'app-3', type: 'app', tier: 'S', x: 384, y: 192, config: {} },
      { id: 'app-4', type: 'app', tier: 'S', x: 384, y: 264, config: {} },
      { id: 'app-5', type: 'app', tier: 'S', x: 384, y: 336, config: {} },
      { id: 'cache-1', type: 'cache', tier: 'L', x: 576, y: 192, config: { eviction: 'lru', writePolicy: 'cache_aside', ttlSec: 60 } },
      { id: 'db-1', type: 'db_primary', tier: 'M', x: 768, y: 192, config: {} },
    ],
    edges: [
      { id: 'e-1', from: 'client-1', to: 'lb-1', extraLagMs: 0, cut: false },
      { id: 'e-2', from: 'lb-1', to: 'app-1', extraLagMs: 0, cut: false },
      { id: 'e-3', from: 'lb-1', to: 'app-2', extraLagMs: 0, cut: false },
      { id: 'e-4', from: 'lb-1', to: 'app-3', extraLagMs: 0, cut: false },
      { id: 'e-5', from: 'lb-1', to: 'app-4', extraLagMs: 0, cut: false },
      { id: 'e-6', from: 'lb-1', to: 'app-5', extraLagMs: 0, cut: false },
      { id: 'e-7', from: 'app-1', to: 'cache-1', extraLagMs: 0, cut: false },
      { id: 'e-8', from: 'app-2', to: 'cache-1', extraLagMs: 0, cut: false },
      { id: 'e-9', from: 'app-3', to: 'cache-1', extraLagMs: 0, cut: false },
      { id: 'e-10', from: 'app-4', to: 'cache-1', extraLagMs: 0, cut: false },
      { id: 'e-11', from: 'app-5', to: 'cache-1', extraLagMs: 0, cut: false },
      { id: 'e-12', from: 'cache-1', to: 'db-1', extraLagMs: 0, cut: false },
    ],
  };
}

function make1_2_Extreme() {
  const arch = make1_2_Senior();
  for (const n of arch.nodes) {
    if (n.type === 'app') n.config = { localCache: true, localCacheTtlSec: 2 };
    if (n.type === 'cache') {
      n.tier = 'S';
      n.config = { eviction: 'lru', writePolicy: 'write_behind_batch', ttlSec: 60 };
    }
    if (n.type === 'db_primary') n.tier = 'S';
  }
  return arch;
}

function make1_3A_Senior() {
  const arch = clone(getLevelById('1-3A').initialArch);
  const cache = arch.nodes.find((n) => n.type === 'cache');
  cache.config.ttlJitter = true;
  cache.config.singleflight = true;
  cache.config.swr = true;
  return arch;
}

function make1_3B_Senior() {
  const arch = clone(getLevelById('1-3B').initialArch);
  for (const n of arch.nodes) {
    if (n.type === 'app') n.config.localCache = true;
  }
  return arch;
}

function make1_3B_Salt() {
  const arch = clone(getLevelById('1-3B').initialArch);
  for (const n of arch.nodes) {
    if (n.type === 'cache') {
      n.tier = 'L';
      n.config.hotKeySalt = 2;
    }
  }
  return arch;
}

function make1_3B_Blind6Caches() {
  const arch = clone(getLevelById('1-3B').initialArch);
  for (const n of arch.nodes) {
    if (n.type === 'cache') n.tier = 'L';
  }
  for (let i = 3; i <= 6; i++) {
    const id = `cache-${i}`;
    arch.nodes.push({ id, type: 'cache', tier: 'L', x: 600, y: 60 * i, config: { eviction: 'lru', writePolicy: 'cache_aside', ttlSec: 60, hotKeySalt: 1 } });
    arch.edges.push({ id: `e-app-${i}`, from: 'app-1', to: id, extraLagMs: 0, cut: false });
    arch.edges.push({ id: `e-cdb-${i}`, from: id, to: 'db-1', extraLagMs: 0, cut: false });
  }
  return arch;
}

function make1_4_Senior() {
  const arch = clone(getLevelById('1-4').initialArch);
  for (const n of arch.nodes) {
    if (n.type === 'app') {
      n.config.localCache = true;
      n.config.dbReadRoute = 'split_random';
    }
  }
  arch.nodes.push({ id: 'cache-2', type: 'cache', tier: 'L', x: 528, y: 288, config: { eviction: 'lru', writePolicy: 'cache_aside', ttlSec: 60, ttlJitter: true, singleflight: true } });
  arch.nodes.push({ id: 'rep-1', type: 'db_replica', tier: 'L', x: 840, y: 192, config: { baseLagMs: 120 } });
  arch.edges.push({ id: 'e-c2-a', from: 'app-1', to: 'cache-2', extraLagMs: 0, cut: false });
  arch.edges.push({ id: 'e-c2-db', from: 'cache-2', to: 'db-1', extraLagMs: 0, cut: false });
  arch.edges.push({ id: 'e-db-rep1', from: 'db-1', to: 'rep-1', extraLagMs: 0, cut: false });
  return arch;
}

function make1_5_3xXL_Fail() {
  const arch = clone(getLevelById('1-5').initialArch);
  for (const n of arch.nodes) {
    if (n.type === 'db_primary' || n.type === 'db_replica') n.tier = 'XL';
  }
  return arch;
}

function make1_5_Senior() {
  const arch = clone(getLevelById('1-5').initialArch);
  for (const n of arch.nodes) {
    if (n.type === 'app') {
      n.config.dbReadRoute = 'split_sticky';
      n.config.pinPrimarySec = 3;
    }
    if (n.type === 'db_primary') {
      n.tier = 'L';
      n.config.lagEvictMs = 1000;
    }
  }
  return arch;
}

function make1_5_Extreme() {
  const arch = clone(getLevelById('1-5').initialArch);
  for (const n of arch.nodes) {
    if (n.type === 'app') {
      n.config.dbReadRoute = 'split_sticky';
      n.config.causalVersionRead = true;
    }
    if (n.type === 'db_primary') {
      n.tier = 'M';
      n.config.lagEvictMs = 0; // LSN causal read keeps rep-2 serving bystander reads without evicting it!
    }
  }
  return arch;
}

const CASES = [
  { levelId: '1-1', name: '1-1 initial (Box-S)', arch: () => clone(getLevelById('1-1').initialArch), expectPass: false },
  { levelId: '1-1', name: '1-1 senior ($410 3xApp-S + DB-M)', arch: make1_1_Senior, expectPass: true },
  { levelId: '1-1', name: '1-1 extreme ($360 2xApp-S connReuse + DB-M)', arch: make1_1_Extreme, expectPass: true },

  { levelId: '1-2', name: '1-2 initial (no cache)', arch: () => clone(getLevelById('1-2').initialArch), expectPass: false },
  { levelId: '1-2', name: '1-2 senior ($600 5xApp-S + C-L + DB-M)', arch: make1_2_Senior, expectPass: true },
  { levelId: '1-2', name: '1-2 extreme ($440 localCache + writeBehind + DB-S)', arch: make1_2_Extreme, expectPass: true },

  { levelId: '1-3A', name: '1-3A initial (avalanche)', arch: () => clone(getLevelById('1-3A').initialArch), expectPass: false },
  { levelId: '1-3A', name: '1-3A senior ($540 jitter+singleflight+swr)', arch: make1_3A_Senior, expectPass: true },

  { levelId: '1-3B', name: '1-3B initial (hot key skew)', arch: () => clone(getLevelById('1-3B').initialArch), expectPass: false },
  { levelId: '1-3B', name: '1-3B anti-pattern (6xC-L blind scale)', arch: make1_3B_Blind6Caches, expectPass: false },
  { levelId: '1-3B', name: '1-3B entry ($2440 2xC-L + salt=2)', arch: make1_3B_Salt, expectPass: true },
  { levelId: '1-3B', name: '1-3B senior ($2320 localCache)', arch: make1_3B_Senior, expectPass: true },

  { levelId: '1-4', name: '1-4 initial (no replica)', arch: () => clone(getLevelById('1-4').initialArch), expectPass: false },
  { levelId: '1-4', name: '1-4 senior (localCache + 2xC-L + DB-M + rep DB-L)', arch: make1_4_Senior, expectPass: true },

  { levelId: '1-5', name: '1-5 initial (async random)', arch: () => clone(getLevelById('1-5').initialArch), expectPass: false, expectViolations: true },
  { levelId: '1-5', name: '1-5 anti-pattern (3xDB-XL async)', arch: make1_5_3xXL_Fail, expectPass: false, expectViolations: true },
  { levelId: '1-5', name: '1-5 senior (DB-L + pinPrimary 3s + sticky + lagEvict)', arch: make1_5_Senior, expectPass: true },
  { levelId: '1-5', name: '1-5 extreme (DB-M + LSN causal + sticky + lagEvict)', arch: make1_5_Extreme, expectPass: true },
];

console.log(`=== TRADEOFF DES Verification Suite (${ENGINE_VERSION}) ===\n`);

let failures = 0;
for (const c of CASES) {
  const level = getLevelById(c.levelId);
  const arch = c.arch();
  const t0 = performance.now();
  const res = judgeDesign(level, arch);
  const elapsedMs = (performance.now() - t0).toFixed(1);
  const w = res.representativeRun;

  let ok = res.passed === c.expectPass;
  let extraNote = '';
  if (c.expectViolations) {
    if (w.rywViolations <= 0 || w.monotonicViolations <= 0 || (w.traces || []).length === 0) {
      ok = false;
      extraNote = ` [EXPECTED RYW>0, MONO>0, traces>0]`;
    }
  }
  if (!ok) failures++;

  const status = ok ? 'OK  ' : 'FAIL';
  console.log(
    `[${status}] ${c.name.padEnd(52)} | pass=${String(res.passed).padEnd(5)} | $${String(res.costUsd).padStart(5)} | ` +
    `p99=${res.worstP99Ms.toFixed(1).padStart(5)}ms | avail=${(res.worstAvailability * 100).toFixed(2).padStart(6)}% | ` +
    `ryw=${String(w.rywViolations).padStart(4)} mono=${String(w.monotonicViolations).padStart(4)} stale=${String(w.staleReads).padStart(3)} | ` +
    `score=${String(res.composite).padStart(3)} (${res.rating.padEnd(7)}) | ${elapsedMs}ms${extraNote}`
  );
  if (!ok) {
    console.log('   Gates:', JSON.stringify(w.gateResults));
    if (w.failure) console.log('   Failure:', w.failure.message);
    if (w.traces && w.traces.length) {
      console.log('   Sample trace:', JSON.stringify(w.traces[0]));
    }
  }
}

// Determinism check
const l15 = getLevelById('1-5');
const a1 = runSimulation(l15, clone(l15.initialArch), l15.seeds.main);
const a2 = runSimulation(l15, clone(l15.initialArch), l15.seeds.main);
const detOk = a1.runHash === a2.runHash && a1.p99Ms === a2.p99Ms && a1.rywViolations === a2.rywViolations;
if (!detOk) failures++;
console.log(`\n[${detOk ? 'OK  ' : 'FAIL'}] Determinism check (1-5 seed=${l15.seeds.main}): hash=${a1.runHash} vs ${a2.runHash}, traces=${a1.traces.length}`);
if (a1.traces.length > 0) {
  console.log('   Sample 1-5 trace[0]:', JSON.stringify(a1.traces[0]));
}

console.log(`\nTotal: ${CASES.length + 1 - failures}/${CASES.length + 1} passed.`);
process.exit(failures > 0 ? 1 : 0);
