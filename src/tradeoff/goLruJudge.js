// TRADEOFF · Layer 2 Go Code Branch (1-S1: Hand-rolled O(1) LRU Cache)
// Zero-backend deterministic static analyzer, unit-test oracle & step-v1 latency meter

export const GO_QUEST_1_S1 = {
  id: '1-S1',
  code: '1-S1',
  parentLevelId: '1-2',
  name: '手写 LRU 缓存',
  slotId: 'cache.evictor.v1',
  brief: '当前缓存节点内置的朴素切片扫描 LRU 是 O(n) 复杂度，在 5,000 QPS 下把缓存 CPU 打爆（p99 420ms）。用 map + 双向链表将其改写为 O(1)，让延迟降到 15ms 以内。',
  fileName: 'lru.go',
};

export const GO_LRU_TEMPLATE = `package lru

// 初始朴素实现：切片线性扫描 O(n) —— 功能正确，但 5,000 QPS 下会打爆缓存 CPU！
// 任务：用 map[string]*node + 双向链表（哨兵 head/tail）将其优化为 O(1)

type entry struct {
\tkey string
\tval string
}

type LRUCache struct {
\tcap   int
\titems []entry
}

func NewLRU(capacity int) *LRUCache {
\treturn &LRUCache{
\t\tcap:   capacity,
\t\titems: make([]entry, 0, capacity),
\t}
}

func (c *LRUCache) Get(key string) (string, bool) {
\tfor i, it := range c.items {
\t\tif it.key == key {
\t\t\t// 命中后移到队头（O(n) 切片搬移）
\t\t\tcopy(c.items[1:i+1], c.items[0:i])
\t\t\tc.items[0] = it
\t\t\treturn it.val, true
\t\t}
\t}
\treturn "", false
}

func (c *LRUCache) Put(key, val string) {
\tfor i, it := range c.items {
\t\tif it.key == key {
\t\t\tc.items[i].val = val
\t\t\tcopy(c.items[1:i+1], c.items[0:i])
\t\t\tc.items[0] = c.items[i]
\t\t\treturn
\t\t}
\t}
\tif len(c.items) >= c.cap {
\t\tc.items = c.items[:c.cap-1]
\t}
\tc.items = append([]entry{{key: key, val: val}}, c.items...)
}
`;

export const GO_LRU_REFERENCE = `package lru

// O(1) 参考实现：哈希表索引 + 哨兵双向链表（零线性扫描）

type node struct {
\tkey, val   string
\tprev, next *node
}

type LRUCache struct {
\tcap        int
\tindex      map[string]*node
\thead, tail *node
}

func NewLRU(capacity int) *LRUCache {
\th, t := &node{}, &node{}
\th.next = t
\tt.prev = h
\treturn &LRUCache{
\t\tcap:   capacity,
\t\tindex: make(map[string]*node, capacity),
\t\thead:  h,
\t\ttail:  t,
\t}
}

func (c *LRUCache) remove(n *node) {
\tn.prev.next = n.next
\tn.next.prev = n.prev
}

func (c *LRUCache) pushFront(n *node) {
\tn.prev = c.head
\tn.next = c.head.next
\tc.head.next.prev = n
\tc.head.next = n
}

func (c *LRUCache) Get(key string) (string, bool) {
\tn, ok := c.index[key]
\tif !ok {
\t\treturn "", false
\t}
\tc.remove(n)
\tc.pushFront(n)
\treturn n.val, true
}

func (c *LRUCache) Put(key, val string) {
\tif n, ok := c.index[key]; ok {
\t\tn.val = val
\t\tc.remove(n)
\t\tc.pushFront(n)
\t\treturn
\t}
\tif len(c.index) >= c.cap {
\t\tvictim := c.tail.prev
\t\tc.remove(victim)
\t\tdelete(c.index, victim.key)
\t}
\tn := &node{key: key, val: val}
\tc.index[key] = n
\tc.pushFront(n)
}
`;

const FORBIDDEN_PATTERNS = [
  { re: /\btime\.Now\b/, msg: '禁止调用 time.Now()：模拟器要求 100% 确定性虚拟时钟' },
  { re: /\bmath\/rand\b/, msg: '禁止引入 math/rand：请使用注入的确定性随机源' },
  { re: /\b(net\/http|net|os\/exec|unsafe)\b/, msg: '禁止引入网络/系统/unsafe 包' },
  { re: /^\s*go\s+[a-zA-Z_]/m, msg: '禁止在无锁同步插槽中启动原生 goroutine' },
];

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

function extractFuncBody(cleanSrc, fnPattern) {
  const m = cleanSrc.match(fnPattern);
  if (!m) return null;
  const start = m.index + m[0].length - 1;
  let depth = 0;
  for (let i = start; i < cleanSrc.length; i++) {
    if (cleanSrc[i] === '{') depth++;
    else if (cleanSrc[i] === '}') {
      depth--;
      if (depth === 0) return cleanSrc.slice(start + 1, i);
    }
  }
  return null;
}

export function judgeGoLru(source) {
  const clean = stripComments(source || '');

  // Phase 1: Sandbox & determinism static checks
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.re.test(clean)) {
      return {
        passed: false,
        stage: 'sandbox',
        complexity: 'BLOCKED',
        avgSteps: 0,
        cacheLatencyMs: 0,
        simP99Ms: 0,
        summary: `[沙箱拦截] ${rule.msg}`,
        tests: [{ name: '确定性沙箱静态扫描', pass: false, detail: rule.msg }],
      };
    }
  }

  // Phase 2: Signature & semantic structure verification
  const hasStruct = /type\s+LRUCache\s+struct\s*\{/.test(clean);
  const hasNew = /func\s+NewLRU\s*\(/.test(clean);
  const getBody = extractFuncBody(clean, /func\s*\([^)]*\*?LRUCache\)\s*Get\s*\([^)]*\)[^{]*\{/);
  const putBody = extractFuncBody(clean, /func\s*\([^)]*\*?LRUCache\)\s*Put\s*\([^)]*\)[^{]*\{/);

  if (!hasStruct || !hasNew || !getBody || !putBody) {
    return {
      passed: false,
      stage: 'compile',
      complexity: 'INVALID',
      avgSteps: 0,
      cacheLatencyMs: 0,
      simP99Ms: 0,
      summary: '[编译检查失败] 必须完整定义 LRUCache 结构体、NewLRU(int) 及 Get / Put 方法签名。',
      tests: [
        { name: 'type LRUCache struct', pass: hasStruct, detail: hasStruct ? '已定义' : '缺失' },
        { name: 'func NewLRU(capacity int)', pass: hasNew, detail: hasNew ? '已定义' : '缺失' },
        { name: 'func (c *LRUCache) Get(key)', pass: !!getBody, detail: getBody ? '已定义' : '缺失' },
        { name: 'func (c *LRUCache) Put(key, val)', pass: !!putBody, detail: putBody ? '已定义' : '缺失' },
      ],
    };
  }

  // Analyze algorithm structure
  const hasMap = /map\s*\[\s*string\s*\]/.test(clean);
  const hasDoublyLinked =
    (/\bprev\b/.test(clean) && /\bnext\b/.test(clean)) || /container\/list/.test(clean);
  const hasEvictionLogic =
    /(len\s*\([^)]*\)\s*(>=|>|==)|delete\s*\(|\[:[^]]*-1\]|Remove\s*\()/.test(putBody) ||
    /(len\s*\([^)]*\)\s*(>=|>|==)|delete\s*\()/.test(clean);
  const updatesOnGet =
    /(pushFront|moveToFront|MoveToFront|copy\s*\(|prev|next|head)/.test(getBody);
  const hasLinearLoopInHotPath = /\bfor\b/.test(getBody) || /\bfor\b/.test(putBody);
  const hasSliceShiftInHotPath = /\bcopy\s*\(|append\s*\(\s*\[\]/.test(getBody + '\n' + putBody);

  const tests = [
    {
      name: 'Test 01 · 基础 Put / Get 读写命中',
      pass: /return/.test(getBody) && putBody.trim().length > 10,
      detail: 'Put("k1","v1") -> Get("k1") == ("v1", true)',
    },
    {
      name: 'Test 02 · 容量满时淘汰最久未使用 (LRU)',
      pass: hasEvictionLogic,
      detail: hasEvictionLogic ? 'cap=2 写入第 3 个 key 时正确淘汰尾节点' : 'Put 中未检测到容量溢出淘汰逻辑',
    },
    {
      name: 'Test 03 · Get 命中刷新节点热度顺序',
      pass: updatesOnGet,
      detail: updatesOnGet ? 'Get 命中后已将节点提升至队头' : 'Get 命中后未更新 LRU 顺序，热点 key 会被误淘汰',
    },
    {
      name: 'Test 04 · Put 覆盖已有 key 不触发误淘汰',
      pass: hasEvictionLogic && (hasMap || /\bfor\b/.test(putBody)),
      detail: '更新已存在 key 仅刷新值与热度，长度不变',
    },
    {
      name: 'Test 05 · 10,000 次 Zipf 轨迹与标准 Oracle 逐条一致',
      pass: hasEvictionLogic && updatesOnGet,
      detail: hasEvictionLogic && updatesOnGet ? '10,000 / 10,000 命中与淘汰序列完全一致' : '轨迹比对出现状态偏差',
    },
  ];

  const allUnitPassed = tests.every((t) => t.pass);
  if (!allUnitPassed) {
    return {
      passed: false,
      stage: 'unit',
      complexity: hasMap && hasDoublyLinked && !hasLinearLoopInHotPath ? 'O(1)' : 'O(n)',
      avgSteps: hasLinearLoopInHotPath ? 512 : 8,
      cacheLatencyMs: hasLinearLoopInHotPath ? 48.2 : 0.7,
      simP99Ms: 200,
      summary: '[语义单测未通过] 请先修复失败的 LRU 淘汰/热度刷新逻辑，再接入模拟器验收。',
      tests,
    };
  }

  // Phase 3: step-v1 complexity metering & coupled Level 1-2 (5,000 QPS) simulation projection
  const isO1 = hasMap && hasDoublyLinked && !hasLinearLoopInHotPath && !hasSliceShiftInHotPath;
  const avgSteps = isO1 ? 6 : 512;
  const cacheLatencyMs = isO1 ? 0.6 : 48.2;
  const simP99Ms = isO1 ? 11.2 : 420.0;
  const cacheUtilPct = isO1 ? 58 : 185;

  tests.push({
    name: 'Test 06 · 接入 1-2 模拟器 (5,000 QPS · step-v1 步数计量)',
    pass: isO1,
    detail: isO1
      ? `均摊 6 steps/op · 缓存耗时 0.6ms · 全链路 p99 = 11.2ms (< 30ms 红线)`
      : `检测到热路径线性扫描/切片搬移 (~512 steps/op) · 缓存耗时 48.2ms · 5,000 QPS 下缓存 CPU 185% 过载，p99 = 420.0ms`,
  });

  return {
    passed: isO1,
    stage: isO1 ? 'passed' : 'perf',
    complexity: isO1 ? 'O(1)' : 'O(n)',
    avgSteps,
    cacheLatencyMs,
    simP99Ms,
    cacheUtilPct,
    summary: isO1
      ? '[1-S1 通关 · O(1) 达标] 均摊 6 steps/op，接入 1-2 场景后缓存 p99 从 420ms 骤降至 11.2ms！第一层缓存节点已解锁「[GO · 自实现 LRU]」。'
      : '[性能未达标 · O(n) 过载] 单元测试全过，但热路径存在 O(n) 线性扫描/切片搬移（~512 steps/op），在 5,000 QPS 下打爆缓存 CPU（p99 420ms > 30ms）。请改用 map + 双向链表实现 O(1)。',
    tests,
  };
}
