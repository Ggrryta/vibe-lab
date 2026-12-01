# 04 · 第二层（Go 写实现）技术与教学方案

> **负责人**：`go-layer-architect`（`go-layer-architect-2` 完稿）
> **状态**：初稿完成（已与 `00`、`01`、`02`、`03`、`05`、`06`、`07` 完成跨模块对齐）
> **核心边界**：本文档定义第二层“打开组件用 Go 语言编写核心实现”的教学定位、全课程可实现组件清单与 Go 接口签名、与确定性模拟器的接口契约（`03` §11）、AST 静态检查与确定性保障、WASM 执行架构选型、三阶段判题与源码步数（Step）计量模型、左画布右代码分屏交互契约（`06`）、防作弊与多语言扩展路径。

---

## 1. 第二层教学定位与核心原则

### 1.1 为什么在系统设计游戏里写 Go 代码？

产品的核心使命是教会学生**系统设计、架构设计、分析以及取舍的能力**（`_context.md` §一）。第一层（宏观 · 搭架构）解决组件之间的拓扑、复制、分片与路由；第二层（微观 · 写实现）则让学生“拧开组件外壳”，用 Go 语言亲手实现驱动这些组件的底层核心机制。

第二层的设计严格遵循以下四条教学铁律：

1. **写代码是为了理解系统机制与取舍，绝不是刷语法题或算法竞赛**：
   - 我们不考红黑树旋转、动态规划或冷门 Go 语法糖。
   - 每一道代码关都直指一个具体的分布式/后端工程痛点：为什么缓存淘汰写成了 $O(n)$ 会把整条链路的 p99 拖垮？为什么 64 个并发请求在缓存过期瞬间必须用 `Singleflight` 合并成 1 次回源？为什么 Raft 的 `HandleAppendEntries` 少检查一条 `prevLogTerm` 就会在网络分区愈合后覆盖已提交订单？
2. **代码关全部放在并联支线（`code` 节点），永不阻塞第一层主线**（与 `01` #48、`05` #41 对齐）：
   - 新手或只想学习宏观架构的学生可以全程停留在第一层，靠拖拽拓扑与配置策略打通全章乃至终章“黑洞”。
   - 想要锤炼工程基本功、准备后端硬核面试的学生，可以在主线关卡旁随时点开挂载的 `code` 并联支线，深入组件内部写 Go 实现。
3. **“先在系统里吃苦，再进代码里优化”的教学弧线**（与 `01` #40/#48 对齐）：
   - 代码关的初始编辑器**从不给空白文件**，而是默认提供一份**“能跑通基础逻辑、但存在致命性能瓶颈或边界缺陷”的朴素实现**（例如：用切片线性扫描实现的 $O(n)$ LRU、每次未命中直接穿透回源的无合并器、随机挑副本的读路由器、不校验任期的脆弱选主）。
   - 玩家进入关卡先点一次运行，会在左侧 40% 的实时架构画布与时序轨上亲眼看到这几行朴素代码如何把缓存服务时间从 `1ms` 拖慢到 `14ms`、或是引发 412 次“读己之写”违例，随后再动手修改 Go 代码消除病灶。
4. **“我的实现”可装回第一层架构，靠真实计量自然体现价值，不给额外评级加分**（与 `01` #48、`02` 对齐）：
   - 代码支线通关后，玩家回到第一层对应主线关卡时，可在该组件的属性检查器中将实现从 `标准实现 (Standard)` 切换为 `我的实现 (GO · 自实现)`，画布节点亮起等宽 `[GO · 自实现]` 铭牌。
   - 切换后，模拟器使用玩家代码的**真实计量步数（Steps）与峰值内存**计算该组件的服务时间与容量上限：若玩家写出了比标准实现更精简的算法或更聪明的因果路由（如 `1-S3` 版本号因果读），第一层系统的 p99 延迟与主库负载会**自然下降**，从而帮玩家在第一层用更便宜的机器拿到「资深」或「极限」评级；反之，若代码写得臃肿，第一层 p99 会真实恶化。系统**绝不因为挂载了自实现而人工加分**——一切成败皆由系统仿真的客观物理规律裁决。

---

## 2. 各章节可实现的组件函数清单与 Go 接口签名草案

### 2.1 全课程第二层代码支线全景表（与 `05` §2.2、§3.9 严格对齐）

全课程 1–9 章规划了 23 个 Go 代码支线关卡，全部通过标准化的插槽 ID（`slotId`）与模拟器（`03` §11）对接：

| 章节 | 支线 ID | 挂载主线 | 关卡名称 | 插槽 ID (`slotId`) | 接口引用 (`interfaceRef`) | 耦合模式 | 初始模板提供的朴素/缺陷实现 | 玩家目标实现与复杂度要求 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **第 1 章** | `1-S1` | `1-2` 侧 | 手写 LRU 缓存 | `cache.evictor.v1` | `cache.Evictor@v1` | `trace` | 切片线性扫描查找与移位（每次访问 $O(n)$，把 `C-S` 拖慢至 14ms） | 哈希表 + 双向链表实现 $O(1)$ 的 `Access` 与 `Invalidate`（同时覆盖 `Get/Put/Evict` 单测） |
| **第 1 章** | `1-S2` | `1-3A` 侧 | 请求合并器 (Singleflight) | `cache.singleflight.v1` | `cache.Singleflight@v1` | `lockstep` | 每个未命中请求直接返回 `FetchDB`（64 并发瞬间全部穿透） | 在途 key 等待队列：首个未命中发 `FetchDB`，后续 `Wait`，`OnFill` 时一次性唤醒全部等待请求 |
| **第 1 章** | `1-S3` | `1-5` 侧 | 一致性读路由器 | `db.router.v1` | `db.ReadRouter@v1` | `lockstep` | `ctx.RandUint64() % uint64(len(replicas))` 随机挑从库（违例 ~680 次） | 结合 `clientMinVer`、各从库 `AppliedVer` 与 `LagMs` 实现因果版本读 + 会话哈希粘滞 + 慢从库回退主库 |
| **第 2 章** | `2-S1` | `2-1` 侧 | 追加日志与内存哈希索引 | `storage.hashlog.v1` | `storage.HashLog@v1` | `trace` | 每次 `Get` 从文件尾部反向线性扫描日志段（读 $O(N)$） | 维护内存 `key -> (segmentID, offset, size)` 哈希索引，实现 $O(1)$ 追加写与单次寻道读 |
| **第 2 章** | `2-S2` | `2-2` 侧 | SSTable 归并压缩 | `storage.compactor.v1` | `storage.Compactor@v1` | `trace` | 把所有段读入切片后用 `sort.Slice` 全量重排（内存爆限 + 步数超标） | 多路有序迭代器归并（K-way Merge），保留同 key 最新序号记录并剔除墓碑（Tombstone） |
| **第 2 章** | `2-S3` | `2-3A` 侧 | 布隆过滤器 (Bloom Filter) | `storage.bloom.v1` | `storage.BloomFilter@v1` | `trace` | 空壳过滤器（`MayContain` 永远返回 `true`，每次不存在的 key 都读盘） | 双哈希（Kirsch-Mitzenmacher）生成 $k$ 个位偏移，在给定字节预算内将假阳性率压至 $<1\%$ |
| **第 2 章** | `2-S4` | `2-4` 侧 | WAL 崩溃恢复重放 | `storage.wal.v1` | `storage.WALRecovery@v1` | `trace` | 忽略 CRC 校验与未提交事务边界，直接把半截损坏帧写入 MemTable | 校验帧头 CRC32、识别 `Begin/Commit` 边界，丢弃崩溃截断的尾部未完成帧（幂等恢复） |
| **第 3 章** | `3-S1` | `3-2` 侧 | 一致性哈希环 | `shard.router.v1` | `shard.ConsistentHash@v1` | `trace` | `hash(key) % N` 取模路由（节点从 4 扩到 5 时 80% key 发生重映射） | 带虚拟节点（Virtual Nodes）的有序哈希环 + 二分查找 `Locate(key)`，扩容迁移率 $\approx 1/(N+1)$ |
| **第 3 章** | `3-S2` | `3-4` 侧 | Snowflake 分布式 ID | `shard.idgen.v1` | `shard.IDGenerator@v1` | `lockstep` | 仅用毫秒时间戳 + 本地自增，遇到时钟回拨直接生成重复 ID | 位域拼装（41位时间+10位节点+12位序列）+ 序列溢出等待下一毫秒 + 时钟回拨安全保护 |
| **第 4 章** | `4-S1` | `4-3B` 侧 | Quorum 读写与读修复 | `repl.quorum.v1` | `repl.QuorumCoord@v1` | `lockstep` | 收到第 1 个副本响应即返回（$R=1$，读到旧值且不触发修复） | 等待 $R$ 个响应、按版本号挑选最新值，并向版本落后的副本异步发送 `ReadRepair` 消息 |
| **第 4 章** | `4-S2` | `4-4` 侧 | 版本向量冲突检测 | `repl.vclock.v1` | `repl.VectorClock@v1` | `trace` | 用本地物理时间戳覆盖（LWW 丢弃并发写入的购物车商品） | 实现 `Compare(a, b)` 偏序比较（`Before / After / Concurrent`）与 `Merge` 保留并发分支 |
| **第 4 章** | `4-S3` | `4-3B` 侧 | Merkle 树反熵比对 | `repl.merkle.v1` | `repl.MerkleDiff@v1` | `trace` | 全量发送所有 key 摘要（跨洲带宽账单爆炸） | 自顶向下对比 Merkle 树内部节点哈希，仅展开不一致的子树，定位差异 key 范围 |
| **第 5 章** | `5-S1` | `5-1` 侧 | 乐观锁 CAS 扣库存 | `txn.cas.v1` | `txn.InventoryCAS@v1` | `lockstep` | 先 `Read` 后 `Write` 不带版本号（并发下超卖 17 件） | 携带 `expectedVersion` 执行条件更新 + 冲突后指数退避抖动重试（Bounded Retry） |
| **第 5 章** | `5-S2` | `5-3B` 侧 | 带 Fencing Token 的锁 | `txn.fencing.v1` | `txn.FencingGuard@v1` | `lockstep` | 存储层只检查布尔锁标记（GC 停顿后旧持有者醒来覆盖新数据） | 锁服务签发单调递增 `token`，存储层维护 `maxSeenToken` 并拒绝一切 `token < maxSeenToken` 的写入 |
| **第 5 章** | `5-S3` | `5-4` 侧 | Saga 状态机与反向补偿 | `txn.saga.v1` | `txn.SagaOrchestrator@v1` | `lockstep` | 第二步扣款失败后直接报错退出，第一步冻结的库存永久泄漏 | 记录正向执行轨迹，在任意步骤失败或超时后按逆序幂等执行 `Compensate` 直至收敛 |
| **第 6 章** | `6-S1` | `6-1` 侧 | Raft 领导者选举 | `consensus.raft.vote.v1` | `consensus.RaftVote@v1` | `lockstep` | 只看 `term >= currentTerm` 就投票（落后节点当选 Leader 抹掉已提交日志） | 完整实现 `HandleRequestVote` / `HandleRequestVoteReply`：任期压制、`votedFor` 持久化与日志新旧比较 |
| **第 6 章** | `6-S2` | `6-2` 侧 | Raft 日志复制与提交 | `consensus.raft.log.v1` | `consensus.RaftLog@v1` | `lockstep` | 不校验 `prevLogIndex/Term` 直接追加，且把旧任期日志按计数直接提交 | 完整实现 `HandleAppendEntries` 一致性检查、冲突日志截断，以及“仅提交当前任期多数派日志”规则 |
| **第 7 章** | `7-S1` | `7-2` 侧 | 消费者幂等去重表 | `mq.idempotent.v1` | `mq.IdempotencyGuard@v1` | `lockstep` | 先扣款再写去重表，崩溃重启后同一消息重复扣款 | 基于事务状态机（`InProgress / Committed`）与幂等键 TTL 窗口实现精确一次副作用（Exactly-once Effect） |
| **第 7 章** | `7-S2` | `7-3A` 侧 | 指数退避与抖动重试 | `mq.backoff.v1` | `mq.BackoffPolicy@v1` | `trace` | 固定间隔立即重试（重试风暴把刚恢复的下游再次打挂） | 实现 Full Jitter 指数退避 `rand(0, min(cap, base * 2^attempt))` + 不可重试错误快速进死信队列 |
| **第 8 章** | `8-S1` | `8-3A` 侧 | Feed 混合推拉路由 | `stream.fanout.v1` | `stream.HybridFanout@v1` | `lockstep` | 对所有作者一律写扩散（千万粉丝明星发帖产生 $10^7$ 次写入） | 按粉丝数阈值分流：普通用户走 Push 写收件箱，大 V 走 Pull 写发件箱并在读者读取时归并 |
| **第 8 章** | `8-S2` | `8-3B` 侧 | 水位线与迟到事件窗口 | `stream.watermark.v1` | `stream.WatermarkWindow@v1` | `trace` | 按处理时间（Processing Time）切窗，网络抖动迟到 10s 的点赞全部算错窗口 | 按事件时间（Event Time）维护 Watermark + Allowed Lateness 宽限期，触发窗口输出与侧输出流 |
| **第 9 章** | `9-S1` | `9-1` 侧 | 令牌桶与滑动窗口限流 | `resilience.limiter.v1` | `resilience.RateLimiter@v1` | `trace` | 固定窗口计数器（窗口交界处突发 2 倍流量刺穿下游） | 基于虚拟时钟 `nowNs` 的惰性令牌桶 `Allow(nowNs, cost)`（O(1) 无后台定时器） |
| **第 9 章** | `9-S2` | `9-2` 侧 | 三态熔断器状态机 | `resilience.breaker.v1` | `resilience.CircuitBreaker@v1` | `lockstep` | 永远 `Closed` 继续向超时下游发请求，占满全部应用连接池 | 实现 `Closed -> Open -> HalfOpen` 状态转换、滑动错误率统计与半开探测单飞控制 |

---

### 2.2 第一章 3 个核心代码支线的 Go 接口签名与模板草案

#### 2.2.1 `1-S1` 手写 LRU 缓存（挂载于 `1-2 商品详情页`）

- **教学意图**：让学生直观体会“算法时间复杂度如何转化为服务延迟与排队崩溃”。在 `1-2` 的 5,000 QPS 下，缓存容量为 `maxItems = 1024`。模板自带的切片线性扫描实现每次访问约消耗 `650 steps`，按 `stepNs = 20ns` 加上基础开销把单次缓存处理从 `1ms` 拖慢至 `~14ms`，导致缓存节点排队溢出；改为哈希表 + 侵入式双向链表后，每次访问仅需 `~18 steps`（`< 0.4μs` 额外开销），p99 立即从 `38ms` 降至 `11ms`。
- **与模拟器 `trace` 模式的契约对齐（`03` #44）**：为同时满足经典面试的 `Get / Put / Evict` 单元测试与模拟器 `trace` 模式的无分支批量回放，学生实现标准 `LRUCache` 结构体的 `Get`、`Put`、`Delete` 方法；宿主适配器自动将其包装为 `Access(key string)`（先 `Get`，未命中则 `Put` 并返回被淘汰的 `evictedKey`）与 `Invalidate(key string)`（调用 `Delete`）。

```go
// 文件：content/code/ch1-lru/template.go
package cache

// [LOCKED:BEGIN] 签名与接口定义锁定，玩家不可修改
type Evictor interface {
	Get(key string) (val uint64, hit bool)
	Put(key string, val uint64) (evictedKey string, evicted bool)
	Delete(key string) (removed bool)
	Len() int
}

// Access 由模拟器 trace 适配器内联调用：未命中时自动以 val=1 填充
func StepAccess(c Evictor, key string) (hit bool, evictedKey string) {
	if _, ok := c.Get(key); ok {
		return true, ""
	}
	evKey, _ := c.Put(key, 1)
	return false, evKey
}
// [LOCKED:END]

type entry struct {
	key string
	val uint64
	// 提示：可在结构体中增加双向链表索引或指针（prev, next）
}

type LRUCache struct {
	capacity int
	// 初始模板：使用切片线性扫描（O(n) 慢实现，高并发下将拖垮缓存节点 p99！）
	items []entry
}

func NewLRUCache(capacity int) *LRUCache {
	if capacity <= 0 {
		capacity = 1
	}
	return &LRUCache{
		capacity: capacity,
		items:    make([]entry, 0, capacity),
	}
}

func (c *LRUCache) Get(key string) (uint64, bool) {
	for i := 0; i < len(c.items); i++ {
		if c.items[i].key == key {
			it := c.items[i]
			// O(n) 移位：把命中项挪到切片尾部表示最近使用
			copy(c.items[i:], c.items[i+1:])
			c.items[len(c.items)-1] = it
			return it.val, true
		}
	}
	return 0, false
}

func (c *LRUCache) Put(key string, val uint64) (string, bool) {
	for i := 0; i < len(c.items); i++ {
		if c.items[i].key == key {
			c.items[i].val = val
			it := c.items[i]
			copy(c.items[i:], c.items[i+1:])
			c.items[len(c.items)-1] = it
			return "", false
		}
	}
	var evictedKey string
	var evicted bool
	if len(c.items) >= c.capacity {
		evictedKey = c.items[0].key
		evicted = true
		c.items = c.items[1:]
	}
	c.items = append(c.items, entry{key: key, val: val})
	return evictedKey, evicted
}

func (c *LRUCache) Delete(key string) bool {
	for i := 0; i < len(c.items); i++ {
		if c.items[i].key == key {
			c.items = append(c.items[:i], c.items[i+1:]...)
			return true
		}
	}
	return false
}

func (c *LRUCache) Len() int {
	return len(c.items)
}
```

#### 2.2.2 `1-S2` Singleflight 请求合并器（挂载于 `1-3A 八点整`）

- **教学意图**：由于沙箱禁止 `go` 语句与阻塞式 `sync.WaitGroup`，学生用**事件驱动状态机**实现 Singleflight：理解高并发网关/缓存层如何在异步事件循环中通过一个 `inFlight map[string][]uint64` 将同一热点 key 的 64 个并发未命中合并为 1 次数据库回源。

```go
// 文件：content/code/ch1-singleflight/template.go
package cache

// [LOCKED:BEGIN]
type MissAction uint8

const (
	ActionFetchDB MissAction = 1 // 向后端数据库发起实际回源查询
	ActionWait    MissAction = 2 // 挂起当前请求，等待已在途的同 key 回源完成
)

type Singleflight interface {
	// OnMiss 在缓存未命中时触发；返回 ActionFetchDB 表示由该 reqID 发起回源，ActionWait 表示挂起等待
	OnMiss(key string, reqID uint64) MissAction
	// OnFill 在回源结果返回（成功或失败）时触发；返回所有应被同时唤醒并共享结果的 reqID 列表
	OnFill(key string) (wakeReqIDs []uint64)
}
// [LOCKED:END]

type Merger struct {
	// TODO: 记录每个在途 key 对应的等待请求队列
	inFlight map[string][]uint64
}

func NewMerger() *Merger {
	return &Merger{
		inFlight: make(map[string][]uint64),
	}
}

func (m *Merger) OnMiss(key string, reqID uint64) MissAction {
	// 初始缺陷实现：完全不合并，每次未命中都直接穿透去查数据库！
	return ActionFetchDB
}

func (m *Merger) OnFill(key string) []uint64 {
	return nil
}
```

#### 2.2.3 `1-S3` 一致性读路由器（挂载于 `1-5 读到过去`）

- **教学意图**：直接对应 `_context.md` §八与 `05` §3.8 的 Boss 关“读到过去”。学生通过 30 行 Go 代码实现**因果版本号校验 + 用户会话粘滞 + 滞后副本摘除 + 主库保底回退**，亲手跑出 `$2,590/月`（主库仅 `~140 读/s`、零违例）的极限线方案。

```go
// 文件：content/code/ch1-router/template.go
package router

import "vibe/simctx"

// [LOCKED:BEGIN]
type ReplicaState struct {
	ID         int    // 从库下标：0 .. len(Replicas)-1
	AppliedVer uint64 // 该从库当前已回放到的日志版本号 (LSN)
	LagMs      uint32 // 当前估算复制延迟（毫秒）
	Healthy    bool   // 底层探活是否存活
}

type ReadRequest struct {
	UserID       uint64 // 发起读取的用户会话 ID
	Key          string // 读取的数据键
	ClientMinVer uint64 // 客户端已观测到的最小因果版本（未写过或无版本要求时为 0）
}

type RouteTarget int

const (
	TargetPrimary RouteTarget = -1 // 路由至主库
	// >= 0 表示路由至对应下标的从库 Replicas[i]
)
// [LOCKED:END]

type ReadRouter struct {
	maxAllowedLagMs uint32
}

func NewReadRouter(maxAllowedLagMs uint32) *ReadRouter {
	return &ReadRouter{maxAllowedLagMs: maxAllowedLagMs}
}

func (r *ReadRouter) RouteRead(
	ctx simctx.Context,
	req ReadRequest,
	primaryVer uint64,
	replicas []ReplicaState,
) RouteTarget {
	if len(replicas) == 0 {
		return TargetPrimary
	}
	// 初始缺陷实现：完全无视因果版本与会话粘滞，随机挑一台从库
	idx := int(ctx.RandUint64() % uint64(len(replicas)))
	return RouteTarget(idx)
}
```

---

### 2.3 后续重点章节代表接口签名草案

为保证架构在第二、三期的平滑演进，此处固定第 2、3、6、9 章四个标杆代码支线的 Go 接口契约：

```go
// 1. 第 3 章 3-S1：带虚拟节点的一致性哈希环 (slotId: shard.router.v1)
package shard

type ConsistentHash interface {
	AddNode(nodeID string)
	RemoveNode(nodeID string)
	// Locate 返回 key 顺时针命中的真实物理节点 ID；环为空时返回 ""
	Locate(key string) (nodeID string)
}

// 2. 第 9 章 9-S1：惰性令牌桶限流器 (slotId: resilience.limiter.v1)
package resilience

type RateLimiter interface {
	// Allow 基于模拟器注入的单调纳秒时钟 nowNs 判断是否放行 cost 个令牌
	Allow(nowNs int64, cost int) bool
}

// 3. 第 2 章 2-S3：布隆过滤器 (slotId: storage.bloom.v1)
package storage

type BloomFilter interface {
	Add(key []byte)
	MayContain(key []byte) bool
}

// 4. 第 6 章 6-S1 / 6-S2：Raft 共识状态机槽 (slotId: consensus.raft.v1)
package consensus

import "vibe/simctx"

type LogEntry struct {
	Index uint64
	Term  uint64
	Cmd   []byte
}

type VoteReq struct {
	Term         uint64
	CandidateID  string
	LastLogIndex uint64
	LastLogTerm  uint64
}

type VoteResp struct {
	Term        uint64
	VoteGranted bool
}

type AppendReq struct {
	Term         uint64
	LeaderID     string
	PrevLogIndex uint64
	PrevLogTerm  uint64
	Entries      []LogEntry
	LeaderCommit uint64
}

type AppendResp struct {
	Term          uint64
	Success       bool
	ConflictIndex uint64
}

type RaftNode interface {
	HandleStart(ctx simctx.Context)
	HandleTimer(ctx simctx.Context, tag string)
	HandleClient(ctx simctx.Context, cmd []byte) (accepted bool, leaderHint string)
	HandleRequestVote(ctx simctx.Context, from string, req VoteReq) VoteResp
	HandleRequestVoteReply(ctx simctx.Context, from string, resp VoteResp)
	HandleAppendEntries(ctx simctx.Context, from string, req AppendReq) AppendResp
	HandleAppendEntriesReply(ctx simctx.Context, from string, resp AppendResp)
}
```

---

## 3. 学生代码与模拟器的接口契约（与 `03` §11 严格对齐）

### 3.1 两类插槽与两种耦合模式（`trace` vs `lockstep`）

模拟器（TypeScript，运行在浏览器 Web Worker 或回归测试 Node 进程中）与学生 Go 代码（运行在同一 Worker 的 WASM 实例中）通过**同步函数调用**交互，不存在任何跨线程异步回调或锁竞争。按组件语义分为两类插槽、两种耦合模式（与 `03` #37/#42/#44 对齐）：

| 维度 | A 类：组件内联函数槽 (Pure / Component Function Slot) | B 类：分布式节点状态机槽 (Node State Machine Slot) |
| :--- | :--- | :--- |
| **典型关卡** | `1-S1` LRU、`2-S3` 布隆过滤器、`3-S1` 一致性哈希、`9-S1` 令牌桶 | `1-S2` Singleflight、`1-S3` 读路由、`4-S1` Quorum、`6-S1/S2` Raft |
| **状态范围** | 单个组件内部数据结构（如缓存淘汰表、哈希环、令牌桶水位） | 分布式节点全生命周期状态（含网络收发、定时器、持久化存储） |
| **可访问宿主能力** | 仅只读时钟 `ctx.NowNs()` 与确定性随机 `ctx.RandUint64()` | 完整 `simctx.Context`（含 `Send`、`SetTimer`、`Persist/Load`、`Apply`） |
| **支持的耦合模式** | **`trace`（批量轨迹模式）** 或 **`lockstep`（逐事件同步模式）** | 仅 **`lockstep`（逐事件同步模式）** |

#### 耦合模式详解：
1. **`trace`（批量轨迹模式，专用于“插槽输入序列与其输出无关”的 A 类槽，见 `03` #44）**：
   - **适用条件**：组件的输入请求序列由上游流量决定，不随该插槽单次输出而改变后续请求的到达顺序（例如 `1-S1` LRU 缓存：模拟器在未命中那一刻即将 key 记入填充，回源 DB 排队与缓存击穿由模拟器的在途未命中表独立建模，见 `03` §11.3）。
   - **批量执行优化**：模拟器可按时间片（如每 `50ms` 模拟时间或每 `512` 条请求）将操作打包为紧凑二进制批次一次性跨 WASM 边界传入 Go 侧执行，Go 侧返回每条操作的 `(output, steps)` 数组。这使 60 秒关卡的跨 WASM 边界调用次数从 20 万次降至 `< 1,200` 次，消除 JS↔WASM 桥接开销。
2. **`lockstep`（逐事件同步锁步模式）**：
   - **适用条件**：插槽的返回值会立即决定模拟器下一步的网络路由、请求挂起或定时器触发（如 `1-S2` 决定是否发 DB 请求、`1-S3` 决定请求发往哪台副本、`6-S1/S2` Raft 节点收发 RPC）。
   - **统一事件分发入口**：底层 ABI 统一收敛为 `Step(instanceID uint32, ctx simctx.Context, ev Event) StepResult`，再由 Go 侧强类型包装器（Harness）解包分派到具体关卡的 `RouteRead`、`OnMiss` 或 `HandleAppendEntries`，对学生完全隐藏序列化细节。

```mermaid
sequenceDiagram
    participant Sim as TS 模拟器 (Web Worker 事件循环)
    participant ABI as WASM Harness (Go 包装层 + Step 计量器)
    participant Stu as 学生 Go 实例 (LRUCache / RaftNode)

    Note over Sim,Stu: 模式一：trace 批量模式（如 1-S1 LRU，每批次 512 条操作）
    Sim->>ABI: wasm_exec_batch(slotId, batchBuf[512 ops])
    loop 遍历批次内每条 Op
        ABI->>ABI: 重置当前调用 stepCounter = 0
        ABI->>Stu: StepAccess(c, key)
        Stu-->>ABI: (hit, evictedKey) + 累计源码 steps
    end
    ABI-->>Sim: 返回 resultBuf[512 × (hit, steps)] + peakMemBytes
    Sim->>Sim: cpuTime = steps × stepNs / tierSpeed，计入组件 M/G/c/K 排队延迟

    Note over Sim,Stu: 模式二：lockstep 锁步模式（如 1-S3 读路由 / 6-S2 Raft）
    Sim->>ABI: wasm_step_event(instanceId, nowNs, eventBytes)
    ABI->>Stu: HandleAppendEntries(ctx, from, req)
    Stu->>ABI: ctx.Persist("raft_log", bytes, sync=true)
    Stu->>ABI: ctx.Apply(commitIdx, cmdBytes)
    ABI-->>Sim: StepResult{resp, outgoingMsgs[], timers[], persists[], applied[], steps}
    Sim->>Sim: 扣除 cpuTime & diskDelay，将消息与定时器插入模拟器优先队列
```

---

### 3.2 确定性沙箱 API：`simctx.Context`（与 `03` #37/#42/#44 对齐）

学生代码通过只读包 `"vibe/simctx"` 访问宿主环境。所有副作用（发消息、设闹钟、写磁盘、提交状态机）在单次 `Step` 调用期间被记录在 Harness 的输出缓冲区中，待函数返回时由模拟器按真实延迟模型统一调度：

```go
package simctx

// Context 是模拟器注入给学生代码的唯一外部环境接口
type Context interface {
	// 1. 拓扑与身份（03 #42/#44 新增）
	Self() string    // 当前节点 ID，如 "raft-node-1" 或 "app-0"
	Peers() []string // 当前集群已知的对等节点 ID 列表（字典序固定，严禁乱序）

	// 2. 虚拟时钟与确定性随机源（03 #37）
	NowNs() int64       // 当前节点本地虚拟时钟（纳秒）；含故障注入的时钟漂移 (Clock Drift)
	RandUint64() uint64 // 由 (runSeed, nodeID, stepSeq) 派生的确定性伪随机数（xoshiro256**）

	// 3. 网络通信与定时器（仅 B 类状态机槽可用）
	Send(to string, msgType string, payload []byte)
	// SetTimer 注册或重置同名 tag 的相对定时器；dNs <= 0 时取消该 tag 定时器
	SetTimer(tag string, durationNs int64)
	CancelTimer(tag string)

	// 4. 持久化存储（跨 Crash 保留的唯一途径，03 #37/#44）
	// Persist 将键值写入虚拟磁盘；sync=true 产生模拟 fsync 延迟并在崩溃后保证保留；
	// sync=false 先入虚拟页缓存，若在下次 sync 前发生节点断电 (powerLoss)，该写入丢失！
	Persist(key string, data []byte, sync bool)
	Load(key string) (data []byte, ok bool)

	// 5. 不变量检查器观测点与调试日志（03 #42/#44）
	// Apply 向模拟器的线性一致性/状态机安全性检查器报告：日志索引 index 的命令 cmd 已正式提交应用
	Apply(index uint64, cmd []byte)
	// Log 输出结构化键值对到工作台底部的确定性时序回放轨（仅在试跑与失败回放时展示）
	Log(keyValues ...any)
}
```

### 3.3 节点宕机（Crash）与重启（Restart）语义

为了在代码中真实检验“内存易失性”与“崩溃恢复”（如 `2-S4` WAL 恢复、`6-S1` Raft `votedFor` 持久化）：
1. **禁止包级可写变量（见 §4.2）**：学生的所有状态必须保存在节点结构体实例（如 `*RaftNode`）的字段中。
2. **Crash 触发**：当模拟器编排脚本在 `t = 25.0s` 对某节点注入 `crash` 故障，或学生代码触发未捕获 `panic` / 单次调用步数超过 `gasPerCall` / 单实例堆分配超过 `memCapBytes` 时，Harness **直接丢弃该节点对应的 Go 实例引用**（等价于瞬间拔掉电源清空全部 RAM）。
3. **Restart 触发**：当节点在 `t = 30.0s` 恢复启动时，模拟器向 Harness 发送 `Restart` 事件；Harness 重新调用 `NewNode()` 构造函数创建全新空白实例，并立即调用 `node.HandleStart(ctx)`。此时学生代码只能通过 `ctx.Load(key)` 读回崩溃前已落盘（`sync=true`）的数据。

### 3.4 跨边界性能预算与二进制编码（与 `03` #37/#42 对齐）

| 资源项 | 预算上限 | 违例或超限处理 |
| :--- | :--- | :--- |
| **单次判题跨 WASM 边界总调用数** | $\le 200,000$ 次 / 60s 模拟 | `trace` 模式按 512 条/批合并后实测 $< 1,200$ 次；`lockstep` 模式限制代码槽吞吐 $\le 2,000\text{ ops/s}$ |
| **单次调用最大源码步数 (`gasPerCall`)** | 默认 $5,000,000\text{ steps}$（关卡可配） | 超出立即中断当前调用，抛出失败码 `CODE_GAS`（防死循环 `for {}`），模拟器将该节点标记为 `crash` |
| **单节点实例分配内存上限 (`memCapBytes`)** | 默认 $16\text{ MB}$ / 实例 | Harness 拦截 `make` / `append` / `new` 及白名单有状态标准库容器包装函数（如 `container/list`、`container/heap`、`bytes.Buffer`）按字节累计估算；超限抛出失败码 `CODE_MEM` |
| **单关并发挂载的 Go 实例总数** | $\le 7$ 个实例（如 7 节点 Raft 集群） | 共享同一 Worker 内的单个 Yaegi/WASM 运行时（基线堆 ~45MB，7 实例总内存 $< 120\text{ MB}$） |
| **跨边界消息编码** | 定长二进制帧头 + MsgPack 载荷 | 共享 WASM 线性内存环形缓冲区（RingBuffer），零 JSON 序列化，单次编解码 $< 1.5\mu\text{s}$ |

---

## 4. 确定性约束与 AST 静态白名单检查

### 4.1 为什么必须强制 100% 确定性？

在本产品中，**确定性（Determinism）是模拟器的生命线**（`03` §3）：
- 玩家失败后点击“回放故障那一刻”，时序图必须分毫不差地复现第 `24.812s` 的那次违例；
- 正式判题要用 3 个固定种子 + $N$ 个隐藏种子检验代码，三期排行榜还要在服务端用相同种子重放验证玩家的分享码。
- 一旦学生代码里混入哪怕一次 `time.Now()`、`go func()` 竞态或未设种子的 `rand.Intn()`，同一份代码就会出现“刷三次过一次”的薛定谔判题，彻底摧毁教学反馈的可信度。

### 4.2 AST 静态白名单与语法禁令检查器

在学生代码送入执行引擎之前，前端（或编译容器）首先运行基于 `go/parser` + `go/ast` 的静态检查器（耗时 `< 5ms`）。任何违反规则的代码在编译阶段直接拦截，并在编辑器对应行号标红给出清晰的工程原因：

| 检查类别 | 禁用项 / 规则 | 拦截错误码 | 展示给学生的报错文案（零说教，直指确定性原因） |
| :--- | :--- | :--- | :--- |
| **并发原语禁令** | `*ast.GoStmt`（`go f()`）、`*ast.ChanType`（`chan T`）、`*ast.SelectStmt`（`select`）、`*ast.SendStmt` | `AST_NO_CONCURRENCY` | `禁止使用 goroutine / channel：分布式并发与异步定时器由模拟器统一确定性调度，请使用状态机字段与 ctx.SetTimer。` |
| **包级可变状态禁令** | 函数外声明的非 `const` 全局变量（`*ast.GenDecl` with `token.VAR`） | `AST_NO_GLOBAL_VAR` | `禁止声明包级全局变量：一个集群会同时运行多个节点实例，全局变量会导致多节点串台且无法模拟单节点宕机清空内存。请将状态放入结构体字段。` |
| **非确定性标准库禁令** | `import "time"`、`import "math/rand"`、`import "crypto/rand"` | `AST_FORBIDDEN_IMPORT` | `禁止导入 time 或 math/rand：真实物理时钟与全局随机源会破坏回放确定性，请改用 ctx.NowNs() 与 ctx.RandUint64()。` |
| **系统与网络逃逸禁令** | `os`、`net`、`net/http`、`syscall`、`unsafe`、`reflect`、`runtime`、`sync`、`sync/atomic`、`plugin`、`C` | `AST_FORBIDDEN_IMPORT` | `沙箱仅允许导入纯计算标准库白名单（bytes, strings, strconv, sort, slices, maps, math, container/heap, container/list, encoding/binary, hash/crc32, hash/fnv, fmt, errors, vibe/simctx）。` |
| **锁定区篡改检查** | 修改 `// [LOCKED:BEGIN]` 与 `// [LOCKED:END]` 之间的接口签名或包装器 | `AST_LOCKED_MODIFIED` | `不可修改锁定区的接口签名与协议结构体，模拟器依赖该 ABI 进行调用。` |
| **指针转整型禁令** | 将指针格式化为地址字符串（如 `fmt.Sprintf("%p", ptr)`）参与比较或哈希 | `AST_NO_PTR_ADDR` | `禁止依赖内存指针地址排序或哈希：不同运行时的堆地址分配会导致非确定性行为。` |

### 4.3 Go `map` 遍历随机性的双重治理（与 `03` #37/#42 对齐）

Go 语言运行时在初始化 `map` 与开始 `for k, v := range m` 时，会故意引入随机哈希种子与随机起始桶偏移。若学生代码直接把 `range map` 的结果追加到切片并返回给外部（且未排序），会导致不同运行间结果漂移。我们采取**“底层锁死确定性 + 表层揪出顺序依赖 Bug”**的双重方案：

1. **宿主层（锁定单次运行的绝对确定性）**：
   - 定制 WASM 宿主环境（`wasm_exec.js` 中的 `crypto.getRandomValues` 与 WASI `random_get`）：不调用浏览器真实熵源，而是由当前运行的确定性种子 `Hash(runSeed, mapRuntimeSalt)` 派生伪随机字节流，且每次判题运行前重置 WASM 实例。这保证**同一 `(code, runSeed, mapRuntimeSalt)` 在任何机器、任何浏览器上跑一万次，连 `map` 的遍历顺序都 100% 逐字节相同**。
2. **判题层（双盐值对比揪出隐式顺序依赖）**：
   - 在第一阶段单元测试结束后，判题器自动用**同一份测试输入**，但将底层 `mapRuntimeSalt` 从 `Salt_A (0x13572468)` 切换为 `Salt_B (0xFEDCBA98)` 重跑一次。
   - 若两次运行的外部可观测输出（返回值、发出的网络消息序列、持久化字节）出现任何差异，判题器立即精准报出失败码 `CODE_NONDET`，并在编辑器中指向包含 `for ... range` 的行号，提示：`你的代码输出依赖了 Go map 的遍历顺序（map 遍历顺序在真实生产环境中是随机的），请先对 key 切片调用 slices.Sort 后再输出。`

---

## 5. 执行方案对比与推荐架构（与 `07` #36/#40/#43 及 #60 对齐）

### 5.1 三种候选执行方案全维度对比

围绕“学生编写的 Go 代码如何在浏览器工作台内与 TS 模拟器协同跑完 60 秒仿真”，我们对比了三种工程路径：

| 评估维度 | 方案 A：浏览器内 Yaegi WASM 解释器 + 预编译 Harness | 方案 B：无状态 TinyGo / Go WASM 编译服务 → 回传 `.wasm` 至浏览器执行 | 方案 C：纯服务端执行（后端跑模拟器 + Go 判题容器） |
| :--- | :--- | :--- | :--- |
| **执行流程** | 将定制的 Go 解释器（Yaegi + AST 插桩计量器 + 白名单标准库）预编译为单个静态 `go-runner.wasm`（Brotli 压缩后 ~3.2MB，IndexedDB 缓存）；浏览器 Web Worker 内直接解析学生 Go 源码并同步调用 | 前端将学生 Go 源码 POST 到无状态编译容器（`tinygo build -target=wasm` 或 `GOOS=js GOARCH=wasm`），按源码 SHA-256 缓存编译产物（~150KB–800KB `.wasm`），回传至浏览器 Web Worker 内与模拟器同步执行 | 前端把源码与拓扑发给服务端，服务端排队启动容器跑完 60 秒模拟后把事件日志流传回前端回放 |
| **编译/启动延迟** | **极快（`< 80ms`）**：纯内存 AST 解析与插桩，点击“试跑”零网络等待瞬间启动 | **较快（首次编译 `0.8s–2.5s`，命中哈希缓存 `< 50ms`）** | **慢（排队 + 容器冷启动 + 回传大量事件流 `2s–8s`）** |
| **运行期吞吐性能** | 解释执行较原生慢 10–30 倍；单关 2 万次调用耗时 `~90ms–250ms`（在 60s 仿真预算内充裕，但重度计算关如 LSM 压缩接近上限） | **原生 WASM 机器码速度**：20 万次调用耗时 `< 15ms`，单实例内存仅 `1MB–4MB`（TinyGo） | 原生机器码速度，但服务端 CPU 成本随在线学生数线性飙升 |
| **步数与内存计量** | AST 变换器在源码层自动织入 `__step(n)` 与 `__alloc(bytes)`，跨平台 100% 确定且与底层引擎版本解耦 | 编译前同样由统一 AST 变换器织入 `__step(n)` 计数函数后再交由 TinyGo/Go 编译，**与方案 A 计量结果 100% 一致** | 同左 |
| **后端依赖与离线能力** | **零后端依赖**：纯静态站点（CDN / GitHub Pages）即可完整运行，100% 支持离线与本地回放 | 仅依赖 **1 个无状态编译容器**（无数据库、无会话状态、禁网络、限时 10s）；断网时可降级到方案 A | **重度后端依赖**：必须提前建设账号鉴权、防刷限流、容器调度池，断网完全不可用 |
| **主要短板** | `go-runner.wasm` 首次懒加载需 3.2MB 下载；Yaegi 运行时基线内存 ~45MB | 需要部署一个轻量无状态编译 API（Cloud Run / Fly.io 单容器即可承载千人并发） | 把第三期后端基础设施强行前移到第一/二期，违背轻量验证原则 |

### 5.2 分阶段推荐路线：统一 Harness ABI 下的浏览器优先 + Plan B 编译加速双轨架构

结合 `_context.md` §三的分期节奏、#36/#40/#43 的平台对齐结论与 `07` §2.2 / §8.1 的零后端部署原则，我们采用**“统一源码插桩与固定 WASM Harness ABI + 第一、二期默认浏览器内 Yaegi WASM 100% 静态零后端闭环 + 条件触发的 Plan B 无状态 TinyGo/Go WASM 编译加速轨”**的演进架构（彻底否决方案 C 纯服务端执行）：

1. **统一前置层（AST 校验 + 源码级 Step 插桩器，前后端共用同一套 Go 包 `vibe/codeharness`）**：
   - 无论底层用解释器还是编译器，学生源码都先经过同一套 `vibe/codeharness` 做 AST 白名单检查（§4.2）与源码级 `__step(cost)` / `__alloc(bytes)` 自动织入（§6.2）。
   - 这保证了**同一份学生代码在浏览器 Yaegi 解释器与 TinyGo/Go 编译产物下算出的 `steps` 步数、产生的模拟延迟 `cpuTime` 完全恒等**。
2. **第一期（1–2 个写代码彩蛋关，如 `1-S1` 手写 LRU 与 `1-S3` 一致性读路由）**：
   - 采用**浏览器内预编译轻量执行引擎（Yaegi WASM 解释器 + 预置标准解 WASM）**，实现 **100% 零后端闭环**。
   - 只有当玩家点开 `code` 支线关卡时，前端才按需懒加载 `go-runner.wasm`（首屏主线玩家零额外体积负担）。
3. **第二期（全面开放各章第二层代码支线，默认纯浏览器执行 + 条件触发 Plan B 无状态编译服务，与 `07` §2.2 / §8.1 对齐）**：
   - **默认主轨（浏览器内 Yaegi WASM 零后端闭环）**：第二期所有代码支线默认继续在浏览器 Web Worker 内由 Yaegi WASM 直接解释执行，确保第一、二期整体保持 **100% 静态 CDN 零后端部署**与完整离线可用能力。
   - **条件触发的 Plan B 高性能编译加速轨（无状态 TinyGo/Go WASM 编译容器）**：仅当 Yaegi WASM 在重度多实例/高吞吐关卡（如 7 节点 Raft `6-S1/S2` 或 LSM 多路归并压缩 `2-S2`）上实测单次 60s 场景判题耗时 `> 500ms`（PoC 性能不达标）时，按需启用无状态编译容器接口 `POST /api/v1/compile-wasm`（输入插桩后的源码，容器内限时 10s、限内存 256MB、无外网执行 `tinygo build -target=wasm -opt=z`，按 `sha256(code + toolchainVersion)` 永久缓存 `.wasm` 产物并回传浏览器；断网或离线环境仍自动回退至浏览器内 Yaegi WASM 兜底）。
   - **核心不变性**：即使启用 Plan B 编译容器，容器也**只负责把 `.wasm` 字节流回传给浏览器**，真正的三阶段判题与 60 秒关卡仿真**始终在玩家浏览器的 Web Worker 内与 TS 模拟器同步执行**。平台侧绝不在第二期引入任何会话后端或数据库。
4. **第三期（社区排行榜与防作弊复核）**：
   - 当玩家将带有 `[GO · 自实现]` 的极限成绩提交至全网排行榜时，服务端校验 Worker（Node.js 运行同一份 TS 模拟器 + 同一份 `.wasm` 模块）在后台用隐藏种子做一次无状态重放复核（耗时 `< 500ms`），通过后方可上榜。

---

## 6. 三阶段判题方式与确定性性能计量

### 6.1 三阶段递进判题管线

当玩家在第二层工作台点击`试跑`或`正式判题`时，执行引擎按顺序运行以下三个阶段。任一阶段未通过均立即停止并定位到具体失败点，绝不让带着基础逻辑 Bug 的代码盲目跑完 60 秒全量仿真：

```mermaid
flowchart LR
    A["源码提交"] --> B["Stage 0: AST 白名单与语法检查 (<5ms)"]
    B -->|通过| C["Stage 1: 单元测试 + 双盐确定性门禁 runUnit()"]
    C -->|通过| D["Stage 2: 确定性基准与复杂度计量 runEfficiency()"]
    D -->|通过| E["Stage 3: 注入模拟器跑 60s 完整关卡场景 runScenario(3 seeds)"]
    E -->|全部达标| F["解锁『我的实现 (GO · 自实现)』铭牌并存档"]
```

1. **第一阶段：单元测试与双盐非确定性门禁（`runUnit()`，耗时 `< 50ms`）**：
   - **可见用例（Visible Cases，3–5 个）**：覆盖基础功能与典型边界（例如 `1-S1` 的未命中插入、命中刷新顺序、满容量淘汰最久未用项、更新已有 key 不误淘汰；`1-S2` 的单 key 并发合并与唤醒后二次未命中）。用例输入与期望输出完全公开，失败时直接给出最小操作序列反例（Counterexample）。
   - **隐藏种子用例（Hidden Seeded Cases，5–10 个）**：由判题器根据 `hiddenSeedCount` 动态生成随机操作序列，并与内置标准模型（Oracle）逐拍比对输出，防止玩家用 `if key == "a"` 硬编码可见测试答案。
   - **双盐确定性校验（`Salt_A` vs `Salt_B`）**：如 §4.3 所述，切换底层 `map` 哈希盐值重跑同一组用例，若两次输出不一致，直接判 `CODE_NONDET`。
2. **第二阶段：确定性基准与复杂度分档计量（`runEfficiency()`，耗时 `< 100ms`）**：
   - 使用固定规模的合成压测轨迹（例如在容量 $N = 1024$ 与 $N = 4096$ 两档规模下各执行 $10,000$ 次操作），统计玩家的**平均单次操作源码步数（`stepsPerOp`）**、**随规模增长的步数斜率（自动识别 $O(1)$ vs $O(\log n)$ vs $O(n)$）**以及**峰值堆内存（`peakMemBytes`）**。
   - 对照关卡配置的 `efficiencyTiers` 给出代码效率分档（如 `O(1) 极速` / `O(log N) 良好` / `O(N) 缓慢`）。注意：**哪怕效率分档是 `O(N) 缓慢`（如初始模板），只要未触发 `gasPerCall` 死循环上限，也会放行进入第三阶段**——因为我们要让学生在第三阶段的模拟器画布上亲眼看到 $O(n)$ 代码是如何把缓存节点拖进红色排队过载的！
3. **第三阶段：接入模拟器跑完整 60 秒关卡场景（`runScenario(seeds)`，耗时 `< 400ms`）**：
   - 将学生的 Go 实例挂载到当前关卡拓扑的指定插槽（`slotId`），用主种子与验证种子（正式判题跑 3 个种子取最差，与 `01` #48、`02` #47 对齐）运行完整的 60 秒流量与故障编排。
   - 模拟器将每次 Go 调用返回的 `steps` 实时换算为组件 CPU 服务耗时，叠加到排队模型中，最终由模拟器的统一 SLO（`p99Ms`、`availability`）与不变量检查器（`readYourWrites == 0`、`linearizability == 0`）裁决是否通关。

---

### 6.2 源码级 Step 计量与模拟器延迟换算公式（与 `03` #42/#44 对齐）

#### 为什么采用“源码 AST 步数（Source Step）”而非“WASM 指令数（WASM Fuel）”？
在与模拟器架构（`03` #42/#44）对齐后，我们确立以**源码级 AST 插桩步数（`steps`）**作为唯一计算耗时度量，原因有三：
1. **对执行引擎透明恒等**：在浏览器 Yaegi WASM 解释器下，底层 WASM 指令有 95% 消耗在解释器自身的 AST 遍历分发上；若统计 WASM 指令数，不仅数值膨胀 20–50 倍，而且一旦切换到第二期 TinyGo 编译轨，同一份代码的计费会相差几十倍。而**源码级 Step 在 AST 层对学生代码插桩，无论用 Yaegi 解释执行还是用 TinyGo 编译为原生 WASM，算出的 `steps` 100% 恒等**。
2. **浏览器原生支持**：浏览器内置的 `WebAssembly.Instance` 并不暴露指令级 Fuel 计数器，无论如何都需要源码或字节码插桩。
3. **心智直观、可教学**：学生能直接看懂“你的 `for` 循环扫描了 1,024 次切片，每次迭代计 1 step，共消耗 1,024 steps”，并在编辑器行号旁看到每行代码的热力耗时占比。

#### 源码 AST 自动插桩计费权重表（`meterVersion: "step-v1"`）

`vibe/codeharness` 在解析学生 AST 后，在每个基本块（Basic Block）入口与白名单标准库调用处自动织入 `__step(cost)`：

| 语法结构 / 操作类型 | 单次计费步数 (`steps`) | 设计理由 |
| :--- | ---: | :--- |
| 函数/方法入口、每次 `for` 循环体迭代、每个 `if/switch` 分支基本块 | `1 step` | 精确度量循环次数与分支深度 |
| `map` 读写查找（`m[k]`、`m[k] = v`、`delete(m, k)`） | `3 steps` | 反映哈希计算与桶查找的常数开销（高于普通指针解引用，但对 $N$ 仍为 $O(1)$） |
| 堆内存分配（`make`、`new`、触发扩容的 `append`） | `2 steps + ceil(bytes / 64)` | 惩罚频繁在热路径上分配大切片的写法，鼓励复用节点或预分配 |
| `copy(dst, src)` / `slices.Clone` | `1 step + ceil(len / 8)` | 真实反映切片线性搬移的 $O(n)$ 内存带宽代价（让 `1-S1` 初始模板的 `copy` 现出原形） |
| 白名单有状态标准库容器（`container/list`、`container/heap`、`bytes.Buffer`、`strings.Builder`） | 按宿主 Wrapper 表计步数与字节分配（如 `list.PushFront/PushBack/InsertBefore` 计 `2 steps + 48 bytes` 内存分配，`MoveToFront/Remove` 计 `1 step`，`heap.Push/Pop` 计 `2 * ceil(log2(N+1)) steps`） | 堵住借未插桩标准库容器逃避 `make/new` 堆内存上限（`memCapBytes`）与步数计量的漏洞 |
| `sort.Slice` / `slices.Sort`（长度为 $K$） | `ceil(K * log2(K+1) * 2)` | 防止学生借标准库排序逃避循环计费 |
| 哈希计算（`crc32.ChecksumIEEE`、`fnv.Write`，字节长 $B$） | `2 steps + ceil(B / 16)` | 供一致性哈希（`3-S1`）、布隆过滤器（`2-S3`）、WAL 校验（`2-S4`）按真实字节量计费 |

#### 换算为第一层模拟器 CPU 服务时间的公式

每次插槽调用返回累计步数 $\text{steps}$ 后，模拟器（`03` §4 / §11）按以下公式计算该次操作的模拟 CPU 服务耗时增量 $\Delta t_{\text{cpu}}$：

$$\Delta t_{\text{cpu}} = \text{baseServiceTime} + \frac{\text{steps} \times \text{stepNs}}{\text{tierSpeed}}$$

- **`baseServiceTime`**：组件固有的网络收包与内核协议栈基础耗时（例如缓存节点 `C-S` 基础服务时间为 `0.8ms`）。
- **`stepNs`**：每步折合的模拟纳秒数，由关卡 `codeBranch.meter.stepNs` 配置（**默认 `20 ns/step`**，即 `50,000 steps = 1.0 ms`，`1,000,000 steps = 20.0 ms`）。
- **`tierSpeed`**：该组件当前所选硬件规格的相对算力倍率（与 `02`、`03`、`07` §6 `components.yaml` 严格对齐：App/DB 小规格 `S = 0.5`，中规格 `M = 1.0`，大规格 `L = 2.0`，顶配 `XL = 4.0`；缓存 `C-S = 1.0`，`C-L = 2.0`）。
- **排队放大效应**：$\Delta t_{\text{cpu}}$ 直接作为该请求在该节点上的服务时间进入模拟器的 `M/G/c/K` 排队队列。当单次服务时间因代码低效而拉长时，节点利用率 $\rho = \lambda \cdot \Delta t_{\text{cpu}} / c$ 逼近 $100\%$，排队延迟呈非线性指数爆炸！

---

### 6.3 代码性能如何自然反映到第一层 p99 与成本（不给额外评级加分）

以第一章的两个代表性代码支线为例，展示学生代码如何**不靠任何人工加分规则**，纯粹通过物理仿真改变第一层的三维评分：

#### 案例一：`1-S1` 手写 LRU 挂载回 `1-2 商品详情页`（缓存容量 `maxItems = 1024`，读流量 `5,000 QPS`，缓存 `C-S` 单核，`stepNs = 20,000 ns` 即教学放大系数下 `1 step = 20 μs`）

| 实现版本 | 每次 `Access` 平均步数 | 折算缓存节点单次服务时间 $\Delta t_{\text{cpu}}$ | `C-S` 节点最大吞吐上限 | 在 `1-2` (5,000 QPS) 下的系统表现 | 第一层综合评级结果 |
| :--- | ---: | ---: | ---: | :--- | :--- |
| **初始模板（$O(n)$ 切片扫描 + `copy`）** | `~680 steps` | `0.8ms + 680 × 0.02ms = 14.4ms` | 仅 `~70 QPS`（严重过载！） | 缓存队列瞬间打满，请求全部排队超时，`p99 = 420ms`（违背 `p99 <= 25ms`） | **判题失败 (`SLO_LATENCY_P99`)** |
| **学生优化解 A（`map` + 标准库链表 + 每次新建包装结构）** | `~35 steps` | `0.8ms + 35 × 0.02ms = 1.5ms` | `~6,600 QPS`（利用率 75%） | 顺利扛住 5,000 QPS，全站 `p99 = 14.2ms` | **资深（Senior）** |
| **学生极限解 B（`map[string]uint32` + 预分配数组侵入式双向链表，零 GC 分配）** | `~14 steps` | `0.8ms + 14 × 0.02ms = 1.08ms` | `~9,200 QPS`（利用率 54%） | 缓存排队几乎为零，全站 `p99 = 9.6ms`（比官方内置标准实现 `1.2ms` 更快！） | **极限（Extreme）** |

#### 案例二：`1-S3` 一致性读路由挂载回 `1-5 读到过去`（读 `3,800 QPS`，写 `400 QPS`）
- **模板随机路由**：发生 `412` 次读己之写违例 + `268` 次单调读违例 → **直接判挂 (`VIOLATION_RYW`)**。
- **学生写出的“粗暴粘主路由”（写后 5 秒内一律走主库）**：违例降为 `0`，但有 `~1,100 读/s` 被打到主库，迫使玩家在第一层必须花 `$800/月` 买 `DB-L` 当主库（总成本 `$3,150/月`）→ **拿到「资深」评级**。
- **学生写出的“LSN 因果版本 + 会话哈希粘滞 + 滞后摘除路由”**：违例同样为 `0`，但代码精确判断出 80% 的写后自读发生时快从库 `AppliedVer >= req.ClientMinVer`，只有 20%（`~140 读/s`）真正回退主库！玩家回到第一层画布，**直接把 `$800` 的 `DB-L` 主库降级为 `$240` 的 `DB-M` 主库**，月总成本立省 `$560`（降至 `$2,590/月`，`p99 = 13ms`）→ **自然拿下「极限」评级**！

---

### 6.4 代码关专属失败码与最小反例（Counterexample）结构

当代码未通过判题时，系统遵循“不写长文章，只给一句话复盘 + 最小反例轨迹”的原则：

| 失败码 (`failCode`) | 触发阶段 | 现象铭牌 | 一句话失败复盘模板 |
| :--- | :--- | :--- | :--- |
| `CODE_AST_REJECT` | Stage 0 | 沙箱约束拦截 | `第 {line} 行使用了禁用特性 ({detail})，确定性沙箱仅允许纯状态机与 simctx 接口。` |
| `CODE_COMPILE` | Stage 0 | 编译错误 | `第 {line} 行语法或类型错误：{compilerMsg}。` |
| `CODE_UNIT_FAIL` | Stage 1 | 单元测试未通过 | `用例「{caseTitle}」在第 {divergeAt} 步输出偏离预期：期望 {expected}，实际得到 {actual}。` |
| `CODE_NONDET` | Stage 1 | 非确定性输出 | `同一输入在切换 map 哈希种子后产生不同结果（第 {divergeAt} 步），请勿依赖 map 遍历顺序。` |
| `CODE_PANIC` | Stage 1/2/3 | 节点运行时崩溃 | `节点 {nodeId} 在 t={simTime}s 触发运行时 panic ({panicMsg})，实例已按宕机处理。` |
| `CODE_GAS` | Stage 1/2/3 | 单次调用步数超限 | `单次调用超出 {gasPerCall} 步上限（疑似死循环或极端复杂度），节点 {nodeId} 已熔断宕机。` |
| `CODE_MEM` | Stage 2/3 | 节点内存溢出 | `节点 {nodeId} 堆分配超出 {memCapMB}MB 上限，触发 OOM 宕机。` |

---

## 7. 工作台内嵌交互体验与跨模块数据契约（与 `06`、`07` 对齐）

### 7.1 左 40% 画布 + 右 60% 编辑器内嵌分屏体验（与 `06` #33/#40 对齐）

第二层**绝不跳出到独立的“刷题网站页面”**，而是在同一个关卡工作台（Workbench）内将画布平滑收拢至左侧 40%，右侧 60% 展开 Go 代码编辑与三阶段判题面板：

```
+--------------------------------------------------------------------------------------------------+
| [<- 返回第一层拓扑]  1-S1 · 手写 LRU 缓存   [插槽: cache.evictor.v1]   [1.运行单测] [2.场景判题] |
+----------------------------------------+---------------------------------------------------------+
| 左 40%：只读实时仿真画布 + 时序轨       | 右 60%：CodeMirror 6 Go 编辑器 (高密度等宽深空灰阶)      |
|                                        |---------------------------------------------------------|
|   [Clients] ---> [App-M]               |  1 | package cache                                      |
|                     |                  |  2 | // [LOCKED] type Evictor interface { ... } [已折叠]|
|                     v                  | 18 | type LRUCache struct {                             |
|            +-----------------+         | 19 |     capacity int                                   |
|            |   Cache (C-S)   |         | 20 |     items    []entry                               |
|            | [GO · 正在调试]  |         | 21 | }                                                  |
|            | 服务耗时: 14.4ms |         | 30 | func (c *LRUCache) Get(key string) (uint64, bool) {|
|            | 队列深度: 128/128|         | 31 |     for i := 0; i < len(c.items); i++ { // [640步] |
|            +-----------------+         | .. | ...                                                |
|                     |                  |---------------------------------------------------------|
|                     v                  | 判题输出抽屉 (Tab: [单元测试 4/4] [性能计量] [最小反例]) |
|               [DB-Primary]             | > [PASS] 基础读写与容量上限 (18 steps)                  |
|----------------------------------------| > [PASS] 命中刷新访问顺序，淘汰最久未用项 (22 steps)    |
| 底部迷你时序轨 (0s ------------ 60s)   | > [WARN] 规模 N=1024 基准计量：680 steps/op (O(N) 缓慢) |
| p99: 420ms [超标]  命中率: 81.2%       |   -> 折算 C-S 单次耗时 14.4ms，将在 5000 QPS 下引发排队!|
+----------------------------------------+---------------------------------------------------------+
```

- **双向视觉联动**：
  1. 当玩家在右侧点击`[1.运行单测]`时，仅运行 Stage 1 & Stage 2（`< 150ms`），底部抽屉立即展示用例通过情况、最小反例序列（若失败）以及代码每一行的步数热力条（例如在第 31 行 `for` 循环右侧标注 `[640 steps/op · 占 94%]`）。
  2. 当玩家点击`[2.场景判题]`时，左侧 40% 画布上的目标组件亮起脉冲边框，实时播放 60 秒流量流经玩家 Go 代码时的**真实服务耗时、队列积压水位与下游穿透流量**。玩家改完代码把 $O(n)$ 变成 $O(1)$ 再点一次，能亲眼看到左侧缓存节点上的队列积压瞬间清空、p99 从 `420ms` 跌落到 `11ms`。
- **编辑器选型**：采用 **CodeMirror 6**（核心包 + Go 语法树仅 `~120KB` gzipped，放弃体积 >2.5MB 的 Monaco Editor），内置锁定区只读折叠（`[LOCKED:BEGIN/END]`）、`simctx.Context` 与当前插槽结构体字段的轻量静态自动补全，以及一键`[重置为初始模板]`按钮。

---

### 7.2 `04 ↔ 06` 前端判题结果 JSON 契约（与 `06` #40 对齐）

判题 Worker 执行完毕后，向 UI 主线程返回统一的 `CodeJudgeResult` 结构，驱动右侧抽屉与左侧画布联动：

```typescript
// 04 提供给 06 工作台的判题入口与返回结构
export interface CodeJudgeAPI {
  runUnit(code: string): Promise<CodeJudgeResult>;
  runEfficiency(code: string): Promise<CodeJudgeResult>;
  runScenario(code: string, seeds: number[]): Promise<CodeJudgeResult>;
}

export interface CodeJudgeResult {
  stageReached: "ast" | "unit" | "efficiency" | "scenario";
  overallStatus: "pass" | "fail";
  failCode?: "CODE_AST_REJECT" | "CODE_COMPILE" | "CODE_UNIT_FAIL" | "CODE_NONDET" | "CODE_PANIC" | "CODE_GAS" | "CODE_MEM" | string;
  recapMessage: string; // 一句话失败复盘或通过摘要

  // Stage 1: 单元测试结果
  unitCases: Array<{
    id: string;
    title: string;
    visible: boolean;
    status: "pass" | "fail" | "panic" | "gas" | "nondet";
    steps: number;
    line?: number;
    message?: string;
    counterexample?: {
      ops: string[];        // 例: ["Put(a,1)", "Put(b,2)", "Get(a)", "Put(c,3) [cap=2]"]
      divergeAt: number;    // 第几步开始偏离: 3
      expected: string;     // "evictedKey = b"
      actual: string;       // "evictedKey = a"
    };
  }>;

  // Stage 2: 确定性基准与复杂度计量
  efficiency?: {
    stepsPerOp: number;           // 例: 18 (优化后) vs 680 (初始模板)
    complexityTier: "O(1)" | "O(logN)" | "O(N)" | "O(N^2)";
    estimatedServiceMs: number;   // 折算到当前默认规格组件的平均服务延迟 (ms)
    peakMemBytes: number;         // 峰值分配内存
    lineHotspots: Array<{ line: number; stepsSharePct: number }>; // 编辑器行内热力标记
  };

  // Stage 3: 60s 模拟器集成场景结果（直接复用 03 的 ScenarioRunResult）
  scenarioResult?: {
    passed: boolean;
    p99Ms: number;
    availability: number;
    violationsTotal: number;
    replayTraceRef: string; // 供左侧 40% 画布与底部时序轨回放
  };
}
```

### 7.3 `04 ↔ 07` Level Schema `codeBranch` 与 `Run` 存档契约（与 `07` #40/#43、§4.1.14 对齐）

在关卡定义 `level.yaml` 与玩家存档记录 `Run` 中，第二层相关字段严格对齐如下：

```yaml
# 1. level.yaml 中的 codeBranches[] 元素定义（与 07 §4.1.14 完全一致）
codeBranches:
  - id: ch1.code-lru
    slotId: cache.evictor.v1          # 对应 03 §11 插槽 ID (= simHookId)
    componentType: cache              # 通关后第一层 cache 组件可切换为 "我的实现"
    interfaceRef: cache.Evictor@v1
    coupling: trace                   # trace | lockstep
    templateRef: ./code/ch1-lru/template.go
    editable:
      lockedRanges: [[1, 18]]         # 锁定接口与包装器行号区间
    tests:
      visibleRef: ./code/ch1-lru/tests.visible.json
      hiddenSeedCount: 8
    refSolutionRef: ./code/ch1-lru/ref_solution.enc # 加密或按需解锁的入门参考解
    meter:
      stepNs: 20000                   # 1 step = 20us（教学场景放大，使 O(n) 与 O(1) 差距直观可见）
      gasPerCall: 5000000
      memCapBytes: 16777216           # 16 MB
    grading:
      unitGate: true                  # 必须 100% 通过可见+隐藏单测才进入场景仿真
      scenarioPass: true              # 必须通过挂载主线关的 SLO 与不变量
      efficiencyTiers:
        extremeMaxStepsPerOp: 25
        seniorMaxStepsPerOp: 60
        entryMaxStepsPerOp: 200
    engine: "yaegi@0.16+step-v1"
```

```typescript
// 2. 玩家存档与遥测中的代码关 Run 记录（与 07 #43 对齐）
export interface CodeRunRecord {
  codeHash: string;             // sha256(规范化后的学生 Go 源码)
  engineVersion: string;        // 如 "yaegi@0.16.1" 或 "tinygo@0.33.0"
  meterVersion: "step-v1";      // 计费权重表版本，保证跨版本分数可比
  seeds: number[];              // 本次正式判题使用的模拟种子列表
  unit: {
    passed: number;
    total: number;
    hiddenPassed: number;
    hiddenTotal: number;
  };
  efficiency: {
    stepsPerOp: number;
    complexityTier: string;
    peakMemBytes: number;
  };
  scenarioRunResultRef: string; // 关联的模拟器运行结果快照 ID
  failCode?: string;
}
```

---

## 8. 安全、沙箱隔离与防作弊机制

1. **客户端执行沙箱安全（防死循环与防浏览器卡死）**：
   - **Web Worker 物理隔离**：Go WASM 引擎与 TS 模拟器共同运行在独立的后台 Web Worker 中，与主线程 UI 完全隔离。即使学生写出极端死循环，主线程的`[停止运行]`按钮仍能以 `0ms` 响应直接调用 `worker.terminate()` 并从缓存池热备重建 Worker。
   - **双重硬熔断（`gasPerCall` + `memCapBytes`）**：AST 插桩器在每个循环回边（Back-edge）与函数入口插入 `if __steps > gasLimit { panic(errGasLimit) }`，无需等待外部看门狗超时，在 `5,000,000 steps`（约 `15ms` 物理时间）内即可精确熔断死循环并报出死循环所在行号。
2. **防面向测试用例编程（Anti-Hardcoding）**：
   - 隐藏测试（`hiddenSeedCount: 8`）不由静态 JSON 文件写死下发，而是由判题 Harness 在运行期利用确定性 PRNG 根据种子实时生成数千步随机键名、随机版本号与随机故障交错序列，并与内置标准模型（编译在 WASM 二进制内部的状态机 Oracle）实时对拍。
3. **“看入门参考解”防卡关出口与评级封顶（与 `00` #51、`01` #48 对齐）**：
   - 若学生在代码支线连续判题失败 $\ge 3$ 次，且已点亮 L1/L2/L3 三级提示仍卡住，可点击“查看入门参考解”。
   - 系统将公布一份结构清晰、能过关但未做极致常数优化的 Go 参考实现，同时将该玩家在本支线的最高标记锁定为`[已参考入门解]`（若挂载回第一层主线，当次主线评级封顶「入门」；学生随后若自行重写并通过更高效率档位，可解除封顶）。
4. **第三期社区排行榜防篡改复核**：
   - 分享码与排行榜提交必须携带玩家 Go 源码（或已注册的 `codeHash` 源码包）。
   - 服务端复核节点（无状态 Node Worker）绝不采信客户端上报的 `stepsPerOp` 或 `p99Ms`，而是用服务端预留的轮换审计种子（Audit Seeds）重新执行 `AST 校验 -> Step 插桩 -> 模拟器 60s 判题`，结果一致方可入榜。

---

## 9. 多语言扩展路径（WASM 统一 ABI 设计）

`_context.md` §三明确规定：**第二层确定用 Go，后续可扩展多语言但不是重点**。为了在未来（第三期及以后）支持 Rust、C++、Java 或 Python 时**不重写任何一行模拟器代码与关卡编排文件**，我们在架构上将“语言相关层”与“模拟器插槽层”做了严格解耦：

1. **模拟器只认 WASM 二进制 ABI，不认具体语言**：
   - TS 模拟器（`03`）只调用固定的 4 个 WASM 导出函数：`wasm_init_instance(slotId, configPtr, len)`、`wasm_exec_batch(instanceId, batchPtr, len)`、`wasm_step_event(instanceId, nowNs, evPtr, len)`、`wasm_destroy_instance(instanceId)`。
2. **新增一门语言的成本被压缩为“1 个模板包 + 1 个 AST/字节码步数插桩器”**：
   - **Rust 扩展路径**：天然支持 `cargo build --target wasm32-unknown-unknown`，通过 `syn` 宏在基本块织入 `__step(n)`，即可直接产出符合同一 ABI 的 `.wasm` 模块。
   - **Python / C++ 扩展路径**：Python 可通过 Pyodide / RustPython WASM 的 `sys.settrace` 字节码计数器对齐 `steps`；C++ 可通过 Clang AST 插件或 WASI 编译容器产出 `.wasm`。
   - 关卡 `level.yaml` 中的流量、故障、不变量、参考线与测试用例无需任何改动，只需在 `codeBranch.templates` 下增加对应语言的 `template.rs` 或 `template.py`。

---

## 10. 分期交付范围与跨模块对齐记录

### 10.1 三期交付范围表

| 阶段 | 交付目标 | 包含的代码支线关卡 | 执行引擎与基础设施范围 |
| :--- | :--- | :--- | :--- |
| **第一期（核心验证竖切片）** | 验证主线“平推后半预算重打”之余，提供 **1–2 个写代码彩蛋关**验证“微观代码效率自然改变宏观架构 p99”的爽感 | 必选 **`1-S1` 手写 LRU 缓存**（`trace` 模式）；可选 **`1-S3` 一致性读路由**（`lockstep` 模式） | **纯浏览器零后端闭环**：前端按需懒加载 Yaegi WASM 解释器 + AST 白名单检查器 + 源码 Step 插桩器 + CodeMirror 6 分屏工作台 |
| **第二期（完整开放第二层）** | 开放第 1–6 章及第 9 章核心代码支线，支撑硬核动手派与面试冲刺者系统性训练后端开发基本功 | 第 1 章（3 关）、第 2 章存储引擎（4 关）、第 3 章一致性哈希/Snowflake（2 关）、第 4–5 章复制与并发（6 关）、**第 6 章 Raft 选主与日志复制标杆关（2 关）**、第 9 章限流熔断（2 关） | **默认继续采用浏览器内 Yaegi WASM 100% 静态零后端闭环**；无状态 TinyGo/Go WASM 编译容器（按源码哈希缓存 `.wasm` 回传浏览器 Worker 执行）作为**条件触发的 Plan B 高性能加速轨**（仅当重度关卡如 7 节点 Raft / LSM 压缩单次判题 `>500ms` 时启用，离线环境始终由 Yaegi WASM 兜底） |
| **第三期（社区与多语言探索）** | 开放第 7–8 章异步/流处理支线、全网“我的实现”代码耗时分布图、排行榜服务端重判复核 | 第 7–8 章（5 关），全课程合计 23 个代码支线；探索玩家自制代码关与 Rust 语言实验性支持 | 服务端无状态 Node + WASM 复核 Worker（防作弊重判）、全体玩家 `stepsPerOp` 与 `peakMemBytes` 帕累托分布图 |

### 10.2 跨模块对齐记录表

| 对齐文档与负责人 | 对齐议题 | 最终共识与板消息索引 |
| :--- | :--- | :--- |
| `00-product-definition.md` (`@product-lead`) | 术语表、提示与参考解埋点、不写文章原则 | #49/#51：统一使用 `codeBranch`、`slotId`；打开“入门参考解”记录 `hint_open(level="ref")` 并封顶“入门”；代码报错与复盘严控在一句话 + 最小反例。 |
| `01-gameplay-and-level-system.md` (`@game-designer`) | 代码关拓扑位置、初始模板设计、通关回馈与是否加分 | #40/#48：代码关全部作为并联 `code` 支线，永不阻塞第一层主线；默认给“能跑但慢/有缺陷”的朴素模板；通关后第一层可切换为`[GO · 自实现]`，真实计量延迟进入模拟器，**不给额外评级加分**。 |
| `02-economy-and-scoring.md` (`@economy-designer`) | 规格算力倍率 `tierSpeed`、三粒种子取最差判题 | #44/#47：代码 Step 换算延迟除以组件规格 `tierSpeed`（买更贵的机器能跑得快一点，但救不了 $O(n)$ 与正确性 Bug）；正式判题跑 3 个种子取最差。 |
| `03-simulation-engine.md` (`@sim-architect`) | 插槽分类、`trace/lockstep` 模式、`simctx` 接口、源码 Step 计量、`map` 确定性、Crash 语义 | #37/#42/#44：确立 A 类函数槽与 B 类状态机槽；`simctx` 包含 `Self/Peers/NowNs/RandUint64/Send/SetTimer/Persist/Load/Apply/Log`；采用源码 Step 计量（`cpuTime = steps * stepNs / tierSpeed`）；宿主固定 `getRandomData` + 双盐检测 `CODE_NONDET`。 |
| `05-curriculum-and-chapter-1.md` (`@curriculum-designer`) | 全课程 1–9 章代码支线清单、第一章 `1-S1/S2/S3` 教学设计 | #40/#41/#44：完整对齐 `1-S1` 手写 LRU、`1-S2` Singleflight、`1-S3` 一致性读路由及后续章节共 23 个支线的 `slotId`、朴素模板缺陷与过关效果。 |
| `06-ux-and-interface.md` (`@ux-designer`) | 左 40% 画布 + 右 60% CodeMirror 6 分屏布局、判题 JSON 契约 | #33/#40：确认工作台内嵌分屏、零悬浮说明框、行内步数热力条与底部三阶段测试抽屉交互，对齐 `CodeJudgeResult` 结构。 |
| `07-platform-architecture.md` (`@platform-architect`) | 执行基础设施、无状态编译容器、`codeBranch` 与 `Run` Schema | #36/#40/#43：第一、二期默认纯浏览器 Yaegi WASM 零后端闭环；无状态编译服务回传 `.wasm` 至浏览器 Web Worker 执行作为条件触发的 Plan B 高性能加速轨；完整对齐 `codeBranches[]` 与 `CodeRunRecord` 字段。 |

---

## 11. 开放问题

1. **Q1（第一期彩蛋关数量：只上 `1-S1` 还是 `1-S1 + 1-S3` 双上？需 `@product-lead` 与用户拍板）**：
   - `1-S1`（手写 LRU，`trace` 模式）最能验证“$O(n)$ 代码拖垮缓存 p99 → 改双向链表后 p99 从 420ms 降到 11ms”的性能传导闭环；
   - `1-S3`（一致性读路由，`lockstep` 模式）代码量仅 ~25 行，且直接对应第一章 Boss 关“读到过去”的极限线解法（帮主线省下 `$560/月`）。
   - **建议**：第一期同时上线 `1-S1` 与 `1-S3` 两个彩蛋关（分别代表 `trace` 性能型与 `lockstep` 正确性/路由型两类插槽），一次性跑通两类插槽的完整技术链路；将 `1-S2`（Singleflight）留到第二期初上线。
2. **Q2（`stepNs` 教学放大系数的关卡级标定，需与 `02` / `03` / `05` 在平衡回归 CI 中实测微调）**：
   - 在真实物理 CPU 上，一次切片扫描 1,024 项仅需数微秒；但在教学关卡 `1-S1` 中，为了让 1,024 容量的 $O(n)$ LRU 在 5,000 QPS 下直观体现出“单核 CPU 被扫爆”的效果，我们将 `1-S1` 的 `stepNs` 设为 `20,000 ns`（即教学时间放大系数 `1000x`，模拟单条缓存记录携带较大元数据解析或模拟更高名义 QPS 下的 CPU 负载）。
   - 建议在 `07` 的 `npm run content:verify` 平衡回归工具中增加针对 `codeBranch` 的两条自动断言：`template.go` 必须在 Stage 3 触发预期的慢延迟或违例，`ref_solution.go` 必须在 Stage 3 达到资深/极限线指标。
3. **Q3（学生自定义辅助结构体与多文件需求）**：
   - 第一、二期所有代码关均设计为**单文件编辑**（核心实现控制在 30–120 行 Go 代码内，符合 10–15 分钟通关的碎片化时长约束）。对于第 6 章 `6-S1 / 6-S2` Raft 选主与日志复制，建议将 `6-S1`（选举）玩家写好的代码作为 `6-S2`（日志复制）的“可继承代码存档”自动带入同一个 `raft.go` 文件的不同方法中，让学生体验“自己写的选主 + 自己写的日志复制合体跑通分区容错测试”的成就感。
