// TRADEOFF · Component Catalog & Economy Pricing (priceTableVersion: "v1.0")
// Aligned with docs/product/02-economy-and-scoring.md & 05-curriculum-and-chapter-1.md

export const PRICE_TABLE_VERSION = 'v1.0';

export const COMPONENT_TYPES = {
  client: {
    type: 'client',
    name: '流量入口',
    shortName: 'Client',
    category: 'ingress',
    removable: false,
    creatable: false,
    portsIn: false,
    portsOut: true,
    tiers: {
      STD: { label: 'CLIENT', price: 0, capacity: Infinity, baseLatencyMs: 0 },
    },
    defaultTier: 'STD',
    defaultConfig: {
      retryCount: 0,
      retryMode: 'immediate', // 'immediate' | 'backoff'
      timeoutMs: 200,
    },
  },
  box: {
    type: 'box',
    name: '单机一体机',
    shortName: 'Box',
    category: 'compute',
    removable: true,
    creatable: false, // Only provided initially in 1-1
    portsIn: true,
    portsOut: false,
    tiers: {
      S: { label: 'Box-S', price: 50, capacity: 300, baseLatencyMs: 8.0, dualProcess: false },
      M: { label: 'Box-M', price: 120, capacity: 600, baseLatencyMs: 8.0, dualProcess: false },
      L: { label: 'Box-L', price: 400, capacity: 1200, baseLatencyMs: 8.0, dualProcess: false },
      XL: { label: 'Box-XL', price: 1600, capacity: 2400, baseLatencyMs: 8.0, dualProcess: true },
    },
    defaultTier: 'S',
    defaultConfig: {},
  },
  lb: {
    type: 'lb',
    name: '负载均衡',
    shortName: 'LB',
    category: 'network',
    removable: true,
    creatable: true,
    portsIn: true,
    portsOut: true,
    tiers: {
      STD: { label: 'LB', price: 20, capacity: 50000, baseLatencyMs: 0.5 },
    },
    defaultTier: 'STD',
    defaultConfig: {
      healthCheck: true,
      algorithm: 'round_robin', // 'round_robin' | 'least_conn'
    },
  },
  app: {
    type: 'app',
    name: '应用服务器',
    shortName: 'App',
    category: 'compute',
    removable: true,
    creatable: true,
    portsIn: true,
    portsOut: true,
    tiers: {
      S: { label: 'App-S', price: 50, capacity: 1000, baseLatencyMs: 2.0 },
      M: { label: 'App-M', price: 120, capacity: 2000, baseLatencyMs: 2.0 },
      L: { label: 'App-L', price: 400, capacity: 4000, baseLatencyMs: 2.0 },
      XL: { label: 'App-XL', price: 1600, capacity: 8000, baseLatencyMs: 2.0 },
    },
    defaultTier: 'S',
    defaultConfig: {
      localCache: false,
      localCacheTtlSec: 2,
      connReuse: false,
      dbReadRoute: 'primary_only', // 'primary_only' | 'split_random' | 'split_sticky'
      pinPrimarySec: 0, // R1: 0 or 3
      causalVersionRead: false, // R3: LSN causal read
    },
  },
  cache: {
    type: 'cache',
    name: '缓存节点',
    shortName: 'Cache',
    category: 'cache',
    removable: true,
    creatable: true,
    portsIn: true,
    portsOut: true,
    tiers: {
      S: { label: 'C-S', price: 30, capacity: 8000, memGb: 2, baseLatencyMs: 1.0, zipfHitRate: 0.85, tailHitRate: 0.48 },
      L: { label: 'C-L', price: 90, capacity: 16000, memGb: 8, baseLatencyMs: 1.0, zipfHitRate: 0.96, tailHitRate: 0.55 },
    },
    defaultTier: 'S',
    defaultConfig: {
      eviction: 'lru', // 'lru' | 'none'
      writePolicy: 'cache_aside', // 'none' | 'cache_aside' | 'write_behind_batch'
      ttlSec: 45,
      ttlJitter: false,
      singleflight: false,
      swr: false,
      hotKeySalt: 1, // 1 = off, 2 = split into 2 replicas
    },
  },
  db_primary: {
    type: 'db_primary',
    name: '数据库主库',
    shortName: 'DB-Primary',
    category: 'database',
    removable: true,
    creatable: true,
    portsIn: true,
    portsOut: true, // can connect to db_replica
    tiers: {
      S: { label: 'DB-S', price: 100, capacity: 1000, readLatencyMs: 4.0, writeLatencyMs: 8.0 },
      M: { label: 'DB-M', price: 240, capacity: 2000, readLatencyMs: 4.0, writeLatencyMs: 8.0 },
      L: { label: 'DB-L', price: 800, capacity: 4000, readLatencyMs: 4.0, writeLatencyMs: 8.0 },
      XL: { label: 'DB-XL', price: 3200, capacity: 8000, readLatencyMs: 4.0, writeLatencyMs: 8.0 },
    },
    defaultTier: 'M',
    defaultConfig: {
      replicationMode: 'async', // 'async' | 'sync' | 'semi_sync'
      lagEvictMs: 0, // 0 = disabled, 500 or 1000 = evict lagging replica
    },
  },
  db_replica: {
    type: 'db_replica',
    name: '只读副本',
    shortName: 'DB-Replica',
    category: 'database',
    removable: true,
    creatable: true,
    portsIn: true,
    portsOut: false,
    tiers: {
      S: { label: 'DB-S', price: 100, capacity: 1000, readLatencyMs: 4.0, writeLatencyMs: 8.0 },
      M: { label: 'DB-M', price: 240, capacity: 2000, readLatencyMs: 4.0, writeLatencyMs: 8.0 },
      L: { label: 'DB-L', price: 800, capacity: 4000, readLatencyMs: 4.0, writeLatencyMs: 8.0 },
      XL: { label: 'DB-XL', price: 3200, capacity: 8000, readLatencyMs: 4.0, writeLatencyMs: 8.0 },
    },
    defaultTier: 'L',
    defaultConfig: {
      baseLagMs: 150,
    },
  },
};

export function getTierSpec(type, tier) {
  const def = COMPONENT_TYPES[type];
  if (!def) return null;
  return def.tiers[tier] || def.tiers[def.defaultTier];
}

export function getNodeMonthlyCost(node) {
  const spec = getTierSpec(node.type, node.tier);
  return spec ? spec.price : 0;
}

export function computeMonthlyCost(design) {
  const breakdown = {
    compute: 0,
    database: 0,
    cache: 0,
    network: 0,
    total: 0,
  };
  for (const n of design.nodes) {
    const def = COMPONENT_TYPES[n.type];
    if (!def) continue;
    const price = getNodeMonthlyCost(n);
    if (def.category === 'compute') breakdown.compute += price;
    else if (def.category === 'database') breakdown.database += price;
    else if (def.category === 'cache') breakdown.cache += price;
    else if (def.category === 'network') breakdown.network += price;
    breakdown.total += price;
  }
  return breakdown;
}

// Legal directed connections between component types
const ALLOWED_EDGES = {
  client: ['box', 'lb', 'app', 'cache'], // client->cache allowed so E4 error in 1-2 can happen naturally
  lb: ['app', 'box'],
  app: ['cache', 'db_primary', 'db_replica'],
  cache: ['db_primary', 'db_replica'],
  db_primary: ['db_replica'],
};

export function canConnect(fromType, toType) {
  const list = ALLOWED_EDGES[fromType];
  if (!list) return { ok: false, reason: '该组件无下游输出端口' };
  if (fromType === 'client' && toType === 'db_replica') {
    return { ok: false, reason: '禁止客户端直连只读从库' };
  }
  if (fromType === 'client' && toType === 'db_primary') {
    return { ok: false, reason: '禁止客户端直连数据库主库' };
  }
  if (!list.includes(toType)) {
    return { ok: false, reason: `不支持 ${COMPONENT_TYPES[fromType]?.shortName} → ${COMPONENT_TYPES[toType]?.shortName}` };
  }
  return { ok: true };
}

export function formatUsd(n) {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}
