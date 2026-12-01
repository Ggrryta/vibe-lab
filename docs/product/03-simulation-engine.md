# 03 · 模拟引擎（Simulation Engine）

> 负责人：sim-architect ｜ 状态：初稿 v0.1 ｜ 必读前置：`_context.md`
> 本文定义模拟器的内部模型、确定性、组件/网络/流量/故障模型、不变量检查器、指标与判题输出、事件日志与回放、性能预算、运行位置与实现语言，以及第二层 Go 代码的接入契约（与 04 对齐）。
> 关卡数据格式（Level Schema）的**容器**归 07；本文只定义 Schema 中 `sim / traffic / faults / invariants / metrics / slots` 等块的**字段语义与枚举**，07 引用。价格与组件性能**数值**归 02，本文只定义参数语义并给出“建议初值”（以 02 为准）。

---

## 0. 结论摘要

| 决策 | 结论 | 一句话理由 |
| :--- | :--- | :--- |
| 引擎模型 | **离散事件模拟（DES）**，整数微秒虚拟时钟 | 延迟是判题核心指标，要亚毫秒精度；成本只和事件数成正比，可无限快进 |
| 确定性 | 种子 + 分流 PRNG + 全序事件键 `(t, class, seq)` + 自实现 `ln/exp` | 同一种子、同一架构 → 逐事件一致的结果与 `runHash`，跨浏览器、跨 Node |
| 公平性 | **公共随机数**：流量随机流与玩家架构无关 | 不同方案吃的是同一份流量，比较才公平 |
| 组件模型 | 统一的 **M/G/c/K 服务节点** + 组件特有状态（key 级版本、LRU、复制日志…） | 容量问题、正确性问题、扩容悖论都能从模型里**自然涌现**，不靠脚本演 |
| 数据模型 | 只追踪 **key → 版本号（LSN）**，不存业务值 | 一致性检查只需要版本；内存可控（1e6 key ≈ 8 MB/存储） |
| 运行位置 | **TypeScript，跑在 Web Worker**；同一份代码可在 Node 跑 | 第一期无 Go；主线程只渲染；Node 用于关卡回归测试与三期服务端复核 |
| Go 接入 | Yaegi（wasm）放同一 Worker，**同步调用**；源码 step 计量 → 模拟 CPU 时间 | 与 04 对齐（板 #39 #42 #44） |
| 回放 | **重新模拟**而非存全量事件：输入清单 + 关键事件 + 采样请求轨迹 + 5 s 检查点 | 全量事件 60 s 可达 300 MB；确定性让重放几 KB 即可 |
| 性能预算 | ≥1.5M 事件/秒；单关 ≤64 组件、≤20k 模拟请求/秒、≤5M 事件/次 | 60 s 关卡单种子判题 ≤3 s，主种子 + 2 验证种子 ≤10 s |
| 复用现有共识引擎 | 协议**处理逻辑**复用约 30%（作参考实现与 TS 预言机）；**内核架构不复用** | 现有代码是 rAF 固定步长、`Math.random`、渲染状态与模型混写、分区硬编码 |

---

## 1. 目标与非目标

### 1.1 目标（按优先级）

1. **教对知识**：模拟的现象必须与真实系统同向、同量级（排队延迟曲棍球棒、缓存命中率随容量的边际递减、复制延迟随写入堆积、热点 key 无法靠加分片解决、Raft 节点越多写越慢）。错误的模拟会教错东西，这一条压倒一切。
2. **可判题**：同一输入必然得到同一结果；判题输出是结构化数据（§10），可被 02 的评分公式直接消费。
3. **可解释**：每次失败都能回放到“第一次违例”的那一刻，看到是哪个请求、经过哪些节点、读到了哪个版本（§12）。
4. **够快**：判题要快到学生愿意改一个参数就重跑（目标单种子 ≤3 s）。
5. **数据驱动**：关卡只写配置（§16），不写代码；新组件/新故障才需要改引擎。

### 1.2 非目标

- 不模拟 CPU 指令、操作系统调度、TCP 拥塞控制细节、真实 SQL 执行计划。粒度停在“请求/消息/锁/版本”。
- 不追求某个云厂商的精确延迟；追求**相对关系正确**（同机房 ≪ 跨可用区 ≪ 跨地域；缓存 ≪ 数据库读 < 数据库写）。
- 不在第一期支持任意拓扑的任意组合正确性；组件之间的合法连接由组件目录定义（§4.1）。

---

## 2. 引擎模型：离散事件模拟（DES）

### 2.1 选择与理由

| 维度 | 固定步长（现有共识实验室的做法） | 离散事件模拟（选用） |
| :--- | :--- | :--- |
| 时间精度 | 等于步长；1 ms 步长下 p99 < 50 ms 的判定误差达 2%，0.2 ms 的缓存访问无法表达 | 微秒级精确，延迟是“事件时间差”，无量化误差 |
| 计算量 | 与“步数 × 组件数”成正比，空闲也要算；60 s / 0.1 ms = 60 万步 × 64 组件 | 与“事件数”成正比；空闲时间直接跳过 |
| 快进 | 加速 = 每帧多跑步数，帧率相关 → 不确定 | 判题时不渲染，按事件跑到底；渲染时按墙钟采样虚拟时钟 |
| 排队模型 | 需要在每步检查队列，近似 | 到达、开始服务、完成都是事件，排队论精确成立 |
| 实现难度 | 低 | 中：需要优先队列、请求续体（continuation）建模 |

**结论**：DES。周期性行为（心跳、健康检查、指标采样、TTL 扫描、自动扩缩容控制回路）一律建模为**自调度的定时事件**，不需要混合步长。

### 2.2 内核结构

```mermaid
flowchart LR
  subgraph Kernel["内核（无 DOM 依赖）"]
    Q["事件队列 4 叉堆<br/>键 (t, class, seq)"] --> L["主循环 pop → dispatch"]
    L --> C["组件处理器<br/>(LB/App/Cache/DB/...)"]
    C -->|schedule| Q
    L --> N["网络层<br/>延迟/丢包/分区"]
    N -->|schedule deliver| Q
  end
  T["流量生成器"] -->|arrival 事件| Q
  F["故障编排器"] -->|fault 事件| Q
  L --> O["观测总线"]
  O --> M["指标聚合"]
  O --> I["不变量检查器"]
  O --> D["现象检测器"]
  O --> R["轨迹采样/关键事件日志"]
```

- 主循环：`while (q.peek().t <= until) { e = q.pop(); now = e.t; handlers[e.type](e); }`。
- **所有引擎状态必须是纯数据**（数组、TypedArray、普通对象），请求的“下一步”用 `{planId, stepIndex, ctx}` 表示，**禁止闭包与 Promise 作续体**。这是检查点/回放（§12.4）的前提。
- 事件对象来自对象池，热路径不分配。

### 2.3 请求的生命周期（续体模型）

一个读请求在“客户端 → LB → 应用 → 缓存 → (未命中) DB 副本 → 应用 → 客户端”中产生的事件：

| # | 事件 | 说明 |
| :--- | :--- | :--- |
| 1 | `ARRIVAL@client` | 流量生成器产生，分配 `reqId`、`sessionId`、`key`、`endpoint` |
| 2 | `DELIVER@lb` | 网络一跳（发送与到达合并为一个事件） |
| 3 | `DELIVER@app` | LB 选择后端后转发 |
| 4 | `SVC_DONE@app`（前半段） | 应用 CPU 前处理完成，按端点管线（§4.4）进入下一步 |
| 5 | `DELIVER@cache` → 6 `SVC_DONE@cache` | 缓存查询 |
| 7 | `DELIVER@app` | 缓存响应回到应用（未命中） |
| 8 | `DELIVER@replica` → 9 `SVC_DONE@replica` | 读副本，返回该副本当前已应用的版本 |
| 10 | `DELIVER@app` → 11 `SVC_DONE@app` | 回填缓存（异步发出，不阻塞）并组装响应 |
| 12 | `DELIVER@client` | 客户端记录延迟、版本，交给检查器 |

平均每请求 **8–14 个事件**（命中缓存时更少）。这是 §13 性能预算的基础。

---

## 3. 确定性保证

### 3.1 规则清单（引擎代码的硬约束，CI lint 强制）

| 编号 | 规则 | 为什么 |
| :--- | :--- | :--- |
| D1 | 虚拟时钟为**整数微秒**（JS number，安全上限 2^53 µs ≈ 285 年） | 浮点时间累加会产生顺序相关误差 |
| D2 | 事件全序键 `(t, class, seq)`：`seq` 为全局单调计数器 | 同一微秒内的事件顺序完全确定，同类 FIFO |
| D3 | 禁用 `Math.random`、`Date.now`、`performance.now`、`crypto.getRandomValues`（引擎包内 ESLint 报错） | 唯一熵源是种子 |
| D4 | 禁用 `Math.log/exp/pow/sin/cos/tanh` 等超越函数，改用自实现 `detMath`（移植 musl/fdlibm，纯 `+−×÷` 与位运算） | ECMAScript 只保证 `+−×÷√` 正确舍入；超越函数在 V8/SpiderMonkey/JSC 之间可能差 1 ulp，分布采样会因此分叉 |
| D5 | 只用数组、`Map`、`Set`（插入序遍历）；禁止依赖对象数字键遍历顺序；排序比较器必须全序（并列时以 id 断开） | 遍历顺序稳定 |
| D6 | 引擎不读取墙钟；渲染速度由主线程决定，与模拟结果无关 | 1×、16×、判题“尽快”三种速度结果逐事件一致 |
| D7 | 玩家在试跑中的手动操作（注入故障、改参数）作为**带虚拟时间戳的输入命令**进入事件队列并记入输入清单 | 试跑也可完全重放 |
| D8 | 第二层 Go 代码的时间、随机数、map 顺序全部由宿主注入（§11.4） | 用户代码不可成为熵源 |

### 3.2 随机数：分流 PRNG

- 算法：**PCG32**（`Math.imul` 实现 64 位状态的 32 位输出变体）或 xoshiro128**，二者均只用 32 位整数运算，跨引擎一致。选 xoshiro128**（实现最短）。
- **分流**：每个随机消费者有独立的流，流种子 = `splitmix32(hash32(levelSeed) ^ hash32(streamName))`。

| 流名 | 消费者 | 与架构是否相关 |
| :--- | :--- | :--- |
| `traffic` | 到达时刻、端点、key、会话脚本 | **否**（公共随机数，见 3.3） |
| `fault` | 故障窗口内的随机时刻、随机目标 | 否（目标选择器在触发时解析，见 §7.3） |
| `net:<linkId>` | 每条链路的抖动、丢包 | 是（链路由玩家建立；以稳定 id 命名，增删别的链路不影响它） |
| `svc:<nodeId>` | 每个节点的服务时间采样 | 是（同上） |
| `lb:<nodeId>` | 随机负载均衡、随机副本选择 | 是 |
| `go:<nodeId>` | 注入给 Go 代码的 `ctx.Rand()` 与运行时 `getRandomData` | 是 |

- 节点 id 是存档中的**稳定 id**（创建时分配，不随画布排序变化）。玩家在一个方案上加一台缓存，不会让其余节点的随机序列改变——这样“我只改了一个参数”带来的结果差异才是真实差异而不是随机噪声。

### 3.3 公共随机数（Common Random Numbers）

流量生成器在**进入任何组件之前**就把请求序列确定下来（到达时刻、会话、key、端点、会话内后续动作的计划时刻）。同一关卡、同一种子，所有玩家方案看到的是**完全相同的请求序列**。这带来两点：

1. 方案之间的成本/延迟比较是配对比较，噪声小，参考线可靠。
2. 第三期全体玩家分布图的口径天然一致。

> 例外：客户端重试、会话中“写完再读”的读请求的**发出时刻**依赖上一个响应何时返回，这部分属于闭环流量，按会话内的 `traffic` 子流派生（`traffic:session:<id>`），保证同一会话的随机抽样序列不变。

### 3.4 可复现性验证

- 每次运行维护 `runHash = xxhash32(runHash, t, type, nodeId, reqId)`，对每个处理的事件滚动更新。RunResult 带 `runHash`。
- CI：同一组 `(level, arch, seed)` 在 Chrome、Firefox、Safari（Playwright）与 Node 中运行，`runHash` 必须一致。任何不一致都是 P0 缺陷。
- 版本：`engineVersion` 采用语义化版本；**任何可能改变事件序列的修改都必须升次版本号**。存档/回放/排行榜记录携带 `engineVersion`，旧记录用旧版本引擎回放（引擎按版本打包为独立 chunk 懒加载，至少保留最近 2 个次版本）。

---

## 4. 组件模型

### 4.1 通用模型：服务节点

所有组件共享同一个服务节点骨架，组件只定义自己的**特有状态**和**处理逻辑**。

```mermaid
flowchart LR
  In["到达"] --> A{"节点存活且未暂停?"}
  A -- 否 --> Drop["连接拒绝/超时<br/>(调用方计时器触发)"]
  A -- 是 --> B{"空闲并发槽?"}
  B -- 有 --> S["服务<br/>服务时间 ~ 分布"]
  B -- 无 --> Q{"队列 < K ?"}
  Q -- 是 --> W["FIFO 排队<br/>可设排队超时"]
  Q -- 否 --> R["快速拒绝 503"]
  W --> S
  S --> Out["完成 → 下一步/回复"]
```

| 通用参数 | 含义 | 来源 |
| :--- | :--- | :--- |
| `c` 并发槽 | 线程池/连接池/工作进程数 | 由 02 的规格容量反推：`c = ceil(capacityQps × E[S])`（Little 定律） |
| `serviceTime[op]` | 每类操作的服务时间分布 | 02 给中位数；03 用对数正态，`σ = ln(p99/p50)/2.326`，默认 `p99/p50 = 3` |
| `K` 队列上限 | 超出即 503 | 组件默认值，玩家可调（太大 → 延迟爆，太小 → 错误率高，本身就是取舍） |
| `queueTimeoutMs` | 排队超时丢弃 | 默认无 |
| `tierSpeed` | 相对算力（中档 = 1.0） | 02 规格表；用于 Go 代码 CPU 时间换算 |
| `region / az` | 所在地域/可用区 | 画布放置决定，影响网络延迟与跨区计费 |

**为什么这个骨架能“教对”**：M/G/c/K 下利用率 ρ → 1 时等待时间非线性爆炸（排队延迟曲棍球棒），玩家把机器从 80% 利用率推到 95% 会直观看到 p99 翻几倍；这是容量问题的本质。§18 用排队论解析解校验引擎。

**通用失效模式**（所有组件都适用，具体见 §7）：`crash`（不处理、在途请求丢失）、`gcPause`（暂停处理 X ms，在途与新到请求都排队）、`slow`（服务时间 ×k）、`diskFull`（写失败）、`clockSkew`（本地时钟偏移/漂移）。

### 4.2 组件目录（第一期 `[P1]` / 第二期 `[P2]` / 第三期 `[P3]`）

| 组件 | 期 | 特有状态 | 排队/容量（与 02/05 对齐） | 基础服务延迟（与 02/05/07 对齐） | 特有失效模式 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 流量源 / 客户端 `client` | `[P1]` | 会话表：`sessionId → {lastWriteLSN, maxReadLSN[key]}`；在途请求与超时计时器 | 无上限（外部世界） | — | 无（只产生流量） |
| 负载均衡 `lb` | `[P1]` | 后端列表、健康状态、每后端在途连接数、粘滞表 | `c` 大（托管 LB 5 万 QPS） | +0.5 ms | `crash`（单点）、健康检查误判 |
| 应用服务器 `app` | `[P1]` | 端点管线配置（§4.4）、本地缓存（可选，占 5% 容量）、到下游的连接池 | M/G/c/K，S/M/L/XL 容量 `1k/2k/4k/8k QPS` | CPU 中位 2 ms/请求 | `crash`、`gcPause`、`slow`、连接池耗尽 |
| 一体机 `monolith` | `[P1]` | 应用 + DB 共享一份 CPU 预算 | 共享 `c`，S/M/L/XL 容量 `300/600/1200/2400 QPS` | 中位 8 ms/请求（含本地 DB 访问） | 同上 |
| 缓存 `cache` | `[P1]` | key → `{lsn, expireAt, softExpireAt}`；LRU/LFU 结构；在途未命中表（singleflight） | 单线程模型 `c=1`，C-S `8k ops/s` (2GB) / C-L `16k ops/s` (8GB)；内存 = 最大条目数 | 1 ms | `crash`（重启后**冷缓存**）、`evict` 风暴、`flush` |
| 缓存集群 `cacheCluster` | `[P1]` | 分片函数（mod-N / 一致性哈希 + 虚节点）、成员表 | 每节点独立；**单 key 上限 = 单节点 ops/s（8k 或 16k）** | 1 ms | 节点增删 → key 重映射 → 命中率塌方 |
| 数据库主库 `db` | `[P1]` | key → `{lsn, writtenAt}`；全局 LSN；行锁表；复制日志；磁盘用量 | **读写单位模型**：S/M/L/XL 容量 `1k/2k/4k/8k 单位/s`；**1 读 = 1 单位，1 写 = 4 单位**（`writeUnitCost = 4`）；**写同一 key 互斥** | 读 4 ms，写 8 ms（含 fsync） | `crash`、`diskFull`、`slow`、锁争用 |
| 只读副本 `replica` | `[P1]` | 已应用 LSN、待应用复制日志队列、`applyRate` | 同 DB 规格容量 $C$（`1k/2k/4k/8k 单位/s`）；**必须 100% 回放主库全部写入并扣除 $4W$ 写单位/s**，净余可用读容量 $C_{\text{net\_read}} = \max(0, C - 4W)$ | 读 4 ms；复制回放写 8 ms（4 单位/写）；复制延迟 = 网络 + 积压/applyRate | `crash`、`lagSpike`（回放变慢）、`diskFull`、写税饱和（$4W \ge C$） |
| 消息队列 `mq` | `[P2]` | topic → 分区 → `{offsets, log}`；消费组提交位点 | 每分区单写者顺序追加；吞吐上限 / 分区 | 生产 2–5 ms（acks=all 更高） | broker `crash`、消费者在“处理后提交前”崩溃 → 重复消费 |
| 消费者 `worker` | `[P2]` | 已处理消息 id、提交策略 | M/G/c | 业务处理时间 | `crash`、`slow` → 积压 |
| 分片路由 `shardRouter` | `[P2]` | 路由规则（hash-mod / 一致性哈希 / range）、迁移状态 | 无状态转发 | +0.2 ms | 迁移期间双写/读旧分片 |
| 共识组 `raftGroup` | `[P2]` | 每节点 term/log/commitIndex（复用现有逻辑改写，§15） | 领导者每 follower 有 CPU 与带宽开销 | 提交 = 多数派确认 | 宕机、分区、脑裂（租约+时钟漂移） |
| 限流器/熔断器 `limiter` | `[P2]` | 令牌桶 / 滑动窗口 / 熔断状态机 | 内联在 app 或 lb | 0 | 本地时钟漂移导致限流失准 |
| CDN / 对象存储 / 搜索 | `[P3]` | — | — | — | — |

### 4.3 数据模型：只追踪版本

- **key**：整数 `0..N-1`（N = `keyspace.size` ≤ 1e6），显示为 `comment:123` 等。key 的编号即其 Zipf 排名（0 最热），便于热点可视化。
- **版本**：主库为每次成功写入分配全局递增 `LSN`（类 MySQL GTID），key 的版本 = 最近一次写它的 LSN。业务值不存储。
- **存储结构**：每个存储用 `Float64Array(N)` 存 `lsn`，按需惰性分配；1e6 key ≈ 8 MB / 存储。主库、每个副本、每个缓存节点各一份（缓存用稀疏结构，只存驻留 key）。
- **一致性判断全部基于 LSN 比较**（§8），O(1)。
- 库存类场景（“无超卖”）：key 额外带 `int32 stock`，写操作为“条件扣减”（§4.5）。

### 4.4 应用服务器的端点管线（玩家配置的落点）

应用服务器处理请求的步骤由**端点管线**决定。关卡定义端点（如 `GET /comment`, `POST /comment`），玩家通过组件检查器选择策略；策略枚举由本文定义，关卡用 `palette` 控制哪些策略可用（“痛点先于工具”）。

| 管线位置 | 策略枚举 | 行为 |
| :--- | :--- | :--- |
| `read.cache` | `none` / `cacheAside` / `readThrough` | 先查缓存，未命中读库后回填 |
| `read.cacheFill` | `direct` / `singleflight` / `lockWithWait` | 同 key 并发未命中：各自打库 / 合并为一次 / 加锁等待 |
| `read.expiry` | `hardTTL` / `softTTL(SWR)` | 过期即未命中 / 逻辑过期：返回旧值并后台异步刷新 |
| `read.ttl` | `ttlSec`, `ttlJitterPct` | TTL 与抖动（抖动消除同时过期） |
| `read.route` | `primary` / `replicaRandom` / `replicaRoundRobin` / `sessionSticky` / `readYourWritesToken` / `primaryAfterWrite(ms)` | 读路由：见下 |
| `write.cache` | `invalidate` / `update` / `none` / `delayedDoubleDelete(ms)` | 写后对缓存的处理 |
| `write.replication` | 由 db 组件的 `replicationMode` 决定 | — |
| `client.timeoutMs` / `retry` | `maxRetries`, `backoff: none|fixed|exponential`, `jitter: bool` | 超时与重试（重试风暴的来源） |
| `deadlinePropagation` | `bool` | 调用方超时后下游是否放弃在途工作；默认 `false`（真实系统常见），这正是亚稳态崩溃的放大器 |

读路由细节：

- `readYourWritesToken`：会话携带 `lastWriteLSN`；路由选择 `appliedLSN ≥ token` 的副本，没有则回落主库（或等待 `waitMs` 后重试，由参数决定）。即示例关卡中的“版本号读取”。
- `sessionSticky`：按 `sessionId` 一致性哈希到固定副本——**不保证**读己之写（写在主库，副本仍有延迟），但保证单调读。这一点必须如实模拟，否则会教错。
- `primaryAfterWrite(ms)`：写后 ms 毫秒内该会话读主库。延迟尖峰超过 ms 时仍会违例——这是一个“看起来对，偶尔错”的方案，判题的多种子设计（§7.4）用来抓它。

### 4.5 数据库主库细节

- **读写单位换算模型（与 02/05/07 对齐）**：数据库 S/M/L/XL 的标称容量 $C \in \{1000, 2000, 4000, 8000\}$ 为**每秒读单位（Read Units/s）**。
  - **读**：服务时间中位数 `serviceTime.read = 4 ms`；每次读操作消耗 **1 个单位**（占用 1 个并发槽 4 ms）。
  - **写**：服务时间中位数 `serviceTime.write = 8 ms`（含 WAL fsync 与索引维护）；每次写操作消耗 **`writeUnitCost = 4` 个单位**（等价于占用 2 个并发槽 8 ms，或单槽权重 $\times 4$）。当主库承受读吞吐 $R$、写吞吐 $W$ 时，其实际负载为 $R + 4W$ 单位/s，利用率 $\rho = (R + 4W) / C$。
  - **行锁互斥**：写操作必须先获取该 key 的**行锁**（锁表 `Map<key, {holder, waitQueue}>`），持锁时间 = 写服务时间（8 ms）+（同步复制时）等待副本确认的时间。因此**单个热点 key 的写吞吐上限 = 1 / 持锁时间**（8 ms 下单 key 最高 125 writes/s），与机器规格无关——这是“单热点 key 加分片/加机器无效”的机理来源，而且同步复制会进一步拉长持锁时间（越追求一致越慢）。
- **复制模式** `replicationMode`：
  - `async`：本地提交即确认；复制日志异步发送。主库宕机时，未送达副本的 LSN **丢失**（触发“无数据丢失”检查器）。
  - `semiSync(k)`：至少 k 个副本**收到**（未必应用）后确认。
  - `sync`：所有（或 `quorum`）副本**应用**后确认；副本慢/宕会拖住所有写（可用性代价）。
- **条件写**（库存）：`decrementIfPositive`（原子，安全）与 `readThenWrite`（先读后写，两步之间释放锁；并发下会超卖）两种实现，由玩家选择的策略决定。`selectForUpdate` 选项让 `readThenWrite` 持锁跨两步。
- **磁盘**：`diskUsedGB` 随写入增长（每写 `bytesPerWrite`）；达到 `diskGB` → `diskFull`：写失败返回错误，读正常。
- **故障转移** `failover`：`manual` / `auto(detectSec)`。自动模式下检测超时后提升 LSN 最高的副本；**原主恢复后若仍认为自己是主（无 fencing）会产生双主**——第二期配合租约与时钟漂移出关卡。

### 4.6 副本的复制延迟与“写回放税”模型

```
replicaLag(t) = 网络单程延迟 + 待应用日志条数 / applyRate + 注入的额外延迟
```

- **副本写回放税（Write Replay Tax，与 02/05 §3.7 对齐）**：每台只读副本都必须 **100% 回放主库的全部写入流 $W$**。每次写回放与主库写一样消耗副本自身的 **`writeUnitCost = 4` 个单位容量**。
  - 因此，一台总容量为 $C$ 单位/s 的只读副本，在主库写入速率为 $W$ writes/s 时，被写回放固定吃掉 $4W$ 单位/s，**净剩余可服务读流量上限为**：
    $$C_{\text{net\_read}} = \max(0,\; C - 4W)$$
  - **教学涌现（1-4「评论区开了」的核心陷阱）**：当主库有 $W = 300\text{ writes/s}$ 时，写回放固定消耗 $4 \times 300 = 1,200\text{ 单位/s}$。若玩家贪便宜购买 5 台 `DB-S`（每台容量 $C = 1,000\text{ 单位/s}$）作只读副本，每台 `DB-S` 光回放主库写入就处于 $1200 / 1000 = 120\%$ 饱和状态（$C_{\text{net\_read}} = 0$），待应用日志无限积压，1 个读请求都接不动（触发失败码 `REPLICA_WRITE_TAX`）。这从物理模型上自然逼迫玩家理解“只读副本不是免费水平扩展，副本规格必须先扛住主库写流”。
- **只读保护**：若玩家错误地将客户端写请求直接路由到只读副本（`replica`），副本立即拒绝并返回 `READONLY_ERROR`（触发失败码 `WRITE_TO_READONLY`）。
- `lagSpike` 故障在窗口内把 `applyRate` 降到 `factor` 倍或附加固定延迟（支持“基线 + 尖峰到 3 s”）。
- 副本健康检查可配置 `maxLagMs`：超过即从读池摘除（摘除后读压力转移到其他副本或主库——可能引发连锁过载，如实模拟）。

### 4.7 缓存细节

- 驻留结构：容量 `maxItems`（由内存规格 / `bytesPerItem` 得出）；淘汰策略 `lru` / `lfu` / `ttlOnly`。用侵入式双向链表（TypedArray 实现）保证 O(1)。
- **命中率不是参数，是结果**：由 key 分布（Zipf s）、缓存容量、TTL、写失效频率共同决定。Zipf(1.0)、1e6 key 下缓存 1% 的 key 约得 60% 命中率，加到 10% 约 80%——边际递减自然出现。
- **在途未命中表**：记录每个 key 当前在途的回源请求。策略 `direct` 下 N 个并发未命中产生 N 次回源（**缓存击穿**）；`singleflight` 下后续未命中挂在第一次回源上。
- **同时过期**：关卡可设“批量预热”于同一时刻写入全部热 key，配合统一 TTL → 同一时刻集体过期（**缓存雪崩**）。`ttlJitterPct` 打散。
- **旧值回填**：`cacheAside + 读副本` 时，一次未命中可能从落后副本读到旧版本并回填，而对应写的失效已经先发生 → 缓存里留下旧值直到 TTL。检查器见 §8.1 `staleCacheFill`。
- 重启后全部数据丢失（冷缓存），后端立刻承受全部读压力。

### 4.8 消息队列与分片（第二期，仅列模型要点）

- MQ：分区内严格有序；生产 `acks: 0|1|all`；消费语义由“处理与提交位点的顺序”决定：先提交后处理 = 至多一次，先处理后提交 = 至少一次（崩溃后重复）。检查器 `exactlyOnceEffect`（§8.1）。
- 分片：`hashMod(N)` 扩容时约 `1 − 1/(N+1)` 的 key 迁移；一致性哈希约 `1/(N+1)`；`range` 分片对顺序写产生尾部热点。迁移期间的读写行为由迁移策略（`stopTheWorld` / `dualWrite` / `copyThenSwitch`）决定。

---

## 5. 网络模型

### 5.1 链路延迟

每次消息投递时间：

```
deliverAt = now + base(regionA, azA, regionB, azB) + jitter + size / bandwidth
jitter ~ LogNormal(μ, σ)，默认中位 = 0.2 × base，σ = 0.5
```

| 路径 | 单程基础延迟（建议初值） | 计费 |
| :--- | :--- | :--- |
| 同节点（一体机内部） | 0 | 免费 |
| 同可用区 | 0.1 ms | 免费 |
| 跨可用区（同地域） | 0.6 ms | 按 GB 计（02 定价） |
| 跨地域（例：华东 ↔ 华北） | 15 ms | 按 GB 计，更贵 |
| 跨大洲（例：华东 ↔ 美西） | 80 ms | 同上 |

- 关卡可用 `sim.regions[]` 与 `sim.netOverrides[]` 覆盖默认矩阵。
- **顺序**：默认链路 FIFO（TCP 语义：`deliverAt = max(deliverAt, lastDeliverAt(link))`）；Gossip 等 UDP 语义链路可设 `ordered: false`，允许乱序。
- 消息大小：请求/响应默认 1 KB，复制日志条目 `bytesPerWrite`，批量消息按条数累加。用于带宽排队与跨区流量计费。

### 5.2 丢包与超时

- 每条链路 `lossRate`（默认 0）；丢失的消息不投递，调用方只能通过**超时**感知——和真实世界一样，“慢”与“丢”在调用方看来无法区分。
- 所有 RPC 由调用方设置超时计时器；超时后按重试策略处理。

### 5.3 分区

- 分区规则是一组**有向**链路阻断：`{from: selector, to: selector, mode: drop|delay(ms)}`，可表达对称分区、非对称分区（A 能发到 B，B 发不回 A）、单节点隔离、整个地域断开。
- 分区开始时**已在飞行中**的消息：若投递时刻落在分区期间则丢弃（模拟中间路由器丢包）。
- 现有共识实验室只支持硬编码的二分区（`partition: 0|1`），新模型是其超集。

---

## 6. 流量模型

### 6.1 结构

```yaml
traffic:
  arrival: poisson            # poisson | bursty（ON-OFF 马尔可夫调制泊松，参数 burstFactor, meanOnSec, meanOffSec）
  segments:                   # 分段 QPS 曲线，按时间拼接
    - { from: 0,  to: 20, shape: const, qps: 3000 }
    - { from: 20, to: 25, shape: ramp,  qpsFrom: 3000, qpsTo: 8000 }
    - { from: 25, to: 60, shape: sine,  base: 5000, amplitude: 1000, periodSec: 20 }
    - { at: 40, shape: spike, qps: 20000, durationSec: 2 }   # 叠加的尖峰，如整点推送
  mix:                        # 端点比例（读写比）
    - { endpoint: "GET /comment",  ratio: 0.9 }
    - { endpoint: "POST /comment", ratio: 0.1 }
  keyspace:
    size: 100000
    dist: zipf                # uniform | zipf | hotset
    s: 1.0                    # zipf 指数
    hot:                      # 时变热点（明星热搜/秒杀）
      - { from: 30, to: 45, key: 7, share: 0.4 }   # 期间 40% 的请求打到 key 7
  sessions:
    count: 20000              # 会话（用户）池大小，会话按均匀/Zipf 选取
    writeThenRead:            # 读己之写场景的会话脚本
      prob: 0.3               # 一次写之后，该会话发出“回读”的概率
      readDelayMs: [200, 2000]   # 回读延迟均匀分布
      readSameKey: true
```

### 6.2 生成算法与代价

- 非齐次泊松：**thinning**（以分段最大速率生成候选，按 λ(t)/λmax 接受）。
- Zipf 采样：N ≤ 1e5 用 **Alias 表**（O(1)/样本，预处理 O(N)）；N > 1e5 用 **rejection-inversion**（Hörmann & Derflinger，O(1) 期望，用 `detMath`）。
- 热点覆盖：先以 `share` 概率命中热 key，否则按基础分布采样。
- 会话脚本：写请求完成（收到 ack）后，以 `prob` 计划一次回读；回读请求的**发出时刻依赖写的完成时刻**（闭环），随机抽样来自会话子流（§3.3）。
- 客户端重试是额外请求，与原请求共享 `logicalReqId`，指标同时统计“逻辑请求成功率”与“尝试次数放大比”。

### 6.3 上限

- 单关模拟请求峰值 ≤ **20k/s**，平均 ≤ 10k/s（见 §14）。需要更高“名义 QPS”的关卡使用 **显示倍率** `displayScale`：模拟 5k/s、界面显示 50k/s，所有容量参数同比显示。注意：显示倍率只改显示，不改排队行为；关卡设计者应以模拟值为准设计容量。是否引入“请求权重”近似放到开放问题（§16 03-Q1）。


---

## 7. 故障注入与关卡编排

### 7.1 故障原语目录（与 07 §4.1.7 `faults[].kind` 对齐）

所有故障统一建模为在虚拟时间轴上调度的一对或单个控制事件（`FAULT_START` / `FAULT_END`），作用于目标选择器（§7.3）解析出的组件或链路：

| `kind` | 作用目标 | 参数 `params` | 引擎内部行为 | 典型教学场景 |
| :--- | :--- | :--- | :--- | :--- |
| `nodeCrash` | 组件节点 | `clean: bool`（默认 `false`） | 节点状态置为 `crashed`；清空在途请求与队列（调用方靠超时感知）；若为 `cache` 则清空驻留 key；若为 `db` 主库则丢弃尚未发出复制日志的未同步 LSN；若为 Go 状态机槽则丢弃内存对象并仅保留 `Persist+Sync` 数据。`FAULT_END` 触发 `Restart` 事件（冷缓存、重调 `HandleStart`） | 单点故障、冷缓存重启雪崩、异步复制丢已确认写 |
| `gcPause` | 组件节点 | `pauseMs: number \| Dist` | 节点在 `pauseMs` 内不推进任何 `SVC_DONE` 事件，新到达请求继续入队（队列满则 503），模拟 STW GC；恢复后积压队列瞬间冲刷；同时导致租约/心跳超时 | GC 暂停引发伪故障转移、租约过期双主、尾延迟毛刺 |
| `slowNode` | 组件节点 | `factor: number`（如 `5.0`） | 服务时间乘以 `factor`，并发槽被慢请求占满，迅速耗尽连接池并传导至上游 | 慢节点拖垮调用方（无熔断/无舱壁隔离） |
| `diskFull` | `db` / `replica` / `mq` | `atGb?: number` | 强制将节点置为磁盘满（或由写入自然触发）：所有写请求/复制回放立即返回 `DISK_FULL` 错误，读请求正常 | 磁盘满导致写不可用或从库停止复制 |
| `clockSkew` | 组件节点 | `offsetMs: number`, `driftPpm: number` | 修改节点的本地虚拟时钟读取函数 `localNow(t) = t + offsetµs + t × driftPpm × 1e-6`；影响 TTL 判定、LWW 时间戳、Leader 租约与限流窗口 | 时钟漂移导致 LWW 丢新写、租约脑裂 |
| `replicationLag` | `replica` | `baseMs?: Dist`, `spikeMs?: number`, `applyRateFactor?: number` | 在复制链路上附加 `baseMs + spikeMs` 延迟，或将副本 `applyRate` 乘以系数（如 `0.1`），造成待应用日志积压 | 读写分离下“读到过去”、单调读违例 |
| `cacheMassExpire` | `cache` / `cacheCluster` | `keyRange: [from, to] \| "hotset"` | 将目标 key 集合的 `expireAt` 设为当前虚拟时刻 `now`，下一微秒到达的并发读全部未命中 | 统一 TTL / 批量预热引发缓存击穿与雪崩 |
| `networkPartition` | 链路选择器 | `from: Selector, to: Selector, mode: "drop" \| "delay", delayMs?: number, symmetric: bool` | 在有向链路集合上安装阻断或高延迟规则；已在途且 `deliverAt` 落入分区窗口的消息按 `mode` 丢弃或推迟 | 脑裂、多数派选举、非对称分区（半通网络） |
| `packetLoss` | 链路选择器 | `rate: number`（0–1） | 覆盖链路 `lossRate`，按独立流 `net:<linkId>` 确定性抽样丢包 | 超时重试风暴、亚稳态崩溃 |

### 7.2 定时与窗口随机（防背答案）

- 故障触发时刻支持固定时刻 `at: 20`（秒）或时间窗口 `window: [18, 25]`。
- 当配置为 `window` 时，引擎在初始化阶段使用独立的 `fault` 随机流（§3.2）确定性采样实际触发时刻 `t_start ~ Uniform(t1, t2)`，分布类参数（如 `baseMs: {dist: uniform, min: 80, max: 220}`）同样由 `fault` 流在初始化时一次性展开为确定性事件序列。
- 这样同一 `seed` 下所有方案面对完全一致的故障时刻；而正式判题切换 `validation` 种子（§7.4）时，故障发生时刻在窗口内移动，专门击穿“卡死在第 20 秒手动切流/写死固定等待时间”的投机方案。

### 7.3 目标选择器确定性解析（与 07 §4.2 对齐）

串联关卡中玩家的拓扑结构各不相同，故障与局部约束通过语义选择器在**触发时刻**动态解析：

1. **候选集收集**：按 `node`（精确 id）、`type`（组件类型）或 `role`（拓扑推导角色：`db.primary` 为无入向 `replicate` 链路的 `db`；`db.replica` 为有入向 `replicate` 链路的 `db`/`replica`；`leader` 为共识组当前任期合法 Leader；`busiest` 为当前最近 1 秒利用率最高的同型节点）过滤存活节点。
2. **稳定排序**：候选集按节点稳定 `id` 字典序升序排列（满足规则 D5，消除画布创建顺序或 Map 遍历差异）。
3. **抽取（`pick`）**：`all` 取全部；`one` 使用 `fault` 随机流采样 `idx = randInt(0, candidates.length - 1)`；`{random: k}` 使用 Fisher-Yates 洗牌取前 `k` 个。若候选集为空，按 `ifNone: skip | fail` 处理。

### 7.4 试跑与正式判题的多种子机制

| 模式 | 运行种子 | 玩家干预 | 终止条件 | 用途 |
| :--- | :--- | :--- | :--- | :--- |
| **试跑（Trial Run）** | 仅跑 `seeds.main` | 允许随时暂停、1×/4×/16× 变速、手动剪断链路/击垮节点（记入输入清单 §3.1 D7） | 跑满 `durationSec` 或玩家手动停止 | 观察流量、暴露痛点、调试架构；**不产出评级，可解锁 `revealOn: firstRun` 工具** |
| **正式判题（Judge Run）** | 依次跑 `[seeds.main, ...seeds.validation]`（共 3 个种子） | **严禁干预**；在 Worker 内全速静默推进（带进度条） | 任一种子触发硬失败可提前标记，但默认跑完主种子以生成完整复盘回放 | 三个种子**全部通过**通关线才算过关；提交给 02 计分的三维指标取**三个种子中的最差值**（p99 取最大、可用率取最小、违例取最大，与 01/02 #47 对齐） |

---

## 8. 涌现现象与问题三分类机理

`_context.md` §五要求“问题三分类（容量问题 / 正确性问题 / 扩容悖论）”必须从模拟器模型中**自然涌现**，绝不靠写死“当节点数 > 4 时强制扣分”的脚本演戏。下表汇总三类问题在引擎中的物理机理：

| 类别 | 典型关卡现象 | 引擎内自然涌现的物理机理 | 为什么钱能/不能解决 |
| :--- | :--- | :--- | :--- |
| **容量问题**（钱能解决但很贵） | 单机 CPU 饱和导致排队延迟从 5 ms 飙到 800 ms | M/G/c/K 模型在利用率 $\rho \to 1$ 时平均排队长度按 $\rho / (1 - \rho)$ 发散；队列满 `K` 后触发 503，超时触发客户端重试进一步推高到达率 $\lambda$ | 升级 XL 规格或横向加 `app` 节点直接增大总并发槽 $\sum c$，令 $\rho$ 降回 0.6 以下；但规格价格超线性增长（性能 $\times 2$、价格 $\times 3.3\sim 4$），平推成本高昂 |
| **容量问题** | 缓存容量不足或冷启动回源打垮 DB | 缓存 `maxItems` 小于热集时，Zipf 长尾请求频繁替换驻留项，命中率下降，回源 QPS 超过 DB 连接池 $c_{\text{db}}$ | 升级 `C-L`（8 GB）或加读写副本都能硬扛，但用 `singleflight` + TTL 抖动只需 1/5 预算 |
| **正确性问题**（钱完全没用） | 读写分离下“读到过去”（读己之写 / 单调读违例） | 异步复制链路上 `deliverAt = now + netDelay + backlog/applyRate` 恒大于 0；只要写走主库、随后的读随机路由到 `appliedLSN < writeLSN` 的副本，物理上必然读到旧版本 | 把主从全部升到 `$3,200` 的 `DB-XL` 只缩短了 `serviceTime`，无法消除网络与异步回放窗口 `baseMs + spikeMs`（80–1800 ms），违例数不随砸钱归零 |
| **正确性问题** | 秒杀库存“超卖”（`noOversell` 违例） | 应用采用 `readThenWrite`（先读 `stock > 0` 再发 `stock - 1`，两步间无行锁）时，多个并发请求在“读完成 → 写到达”窗口内看到相同的正库存并全部扣减成功 | App 机器加得越多，并发进入窗口的请求越多，**超卖反而更严重**；必须改用原子条件写 `decrementIfPositive` 或行锁 `selectForUpdate` |
| **正确性问题** | 主库宕机丢失已确认写（`noLostWrite` 违例） | `replicationMode: async` 下主库本地 `SVC_DONE` 即向客户端返回 `OK` 并记入 `ackedLSN`；此时 `nodeCrash` 发生，尚在发送队列中的复制日志被丢弃，新提升的主库不含该 LSN | 买再贵的机器也会宕机；必须开启 `semiSync` / `sync` 或多数派共识 |
| **扩容悖论**（越花钱越糟） | 缓存集群在峰值期间盲目从 2 台扩容到 6 台（取模分片 `hashMod(N)`） | 成员数从 $N$ 变为 $N'$ 时，`key % N != key % N'` 的比例为 $1 - 1/\text{lcm}\approx 83\%$；瞬时近似全量冷缓存，18,000 QPS 回源直接把主库队列打满并触发超时重试雪崩 | 机器翻了 3 倍，命中率瞬间跌到 15%，系统当场雪崩；必须改用一致性哈希或蓝绿预热 |
| **扩容悖论** | 单热点 key（91% 流量集中于 `post:1`）加缓存分片无效 | 无论 `cacheCluster` 分成多少个分片，`locate("post:1")` 永远映射到**唯一一台**缓存节点；该节点单线程 $c=1$ 上限（C-S 8k / C-L 16k ops/s）被单 key 独占打穿 | 加 10 台缓存分片有 9 台空闲，热分片照样排队超时；必须在应用层加进程内本地缓存或读副本散列 |
| **扩容悖论** | 单热点 key 高并发写（抢同一红包/计数器）加 DB 规格无效 | 主库写操作必须先获取 `key` 的行锁（§4.5），单 key 写串行化，最大吞吐 $= 1 / \text{lockHoldTime}$；若再开跨可用区同步复制，`lockHoldTime` 增加 1.2 ms，吞吐反而腰斩 | 升级 64 核 `DB-XL` 只让 63 个核在锁等待队列里空转；必须在应用层做 1s 批量合并写（Batching）或分桶计数 |
| **扩容悖论** | 共识组（Raft / PBFT）盲目增加节点数（如从 3 节点加到 9 节点） | Raft Leader 每次写需向 $N-1$ 个 Follower 序列化并发送 `AppendEntries`，占用 Leader CPU 与出向带宽，且法定人数 $\lfloor N/2 \rfloor + 1$ 随 $N$ 增大，受慢节点拖累的分位数延迟单调上升；PBFT 消息复杂度为 $O(N^2)$ | 节点越多，月账单成倍增加，写入 p99 延迟反而恶化、Leader 更早达到 CPU 瓶颈 |

---

## 9. 现象检测器（Phenomenon Detector）与失败码归因

当一次运行未通过约束时，引擎不仅要给出冰冷的“p99 = 320 ms > 50 ms”，还要自动识别底层发生的**架构病理现象**，产出确定性的 `failCode` 与上下文参数，驱动 01/06 的“一句话失败复盘 + 现象铭牌 + L1/L2/L3 提示链”。

### 9.1 标准失败码枚举与触发判定规则（与 07 §4.1.12 对齐）

按归因优先级从高到低排列（同一运行触发多项时，取最高优先级作为主 `failCode`，其余记入 `secondaryFailCodes[]`）：

| 优先级 | `failCode` | 对应铭牌 `tag` | 触发判定条件 | 注入复盘模板 `{占位符}` 的上下文字段 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `BUDGET_HARD` | 超出硬预算 | `budget.mode == "hard"` 且方案月成本 `costUsd > budget.monthlyUsd`（部署期即拦截） | `{costUsd}`, `{budgetUsd}`, `{overUsd}` |
| 2 | `CODE_PANIC` | 代码运行时崩溃 | 第二层 Go 插槽触发未捕获 panic 或非法状态转换 | `{node}`, `{slotId}`, `{t}`, `{panicMsg}`, `{line}` |
| 3 | `CODE_GAS` | 代码步数超限 | 单次 Go 插槽调用消耗 `steps > meter.gasPerCall`（如死循环或高复杂度阻塞） | `{node}`, `{slotId}`, `{t}`, `{steps}`, `{gasCap}` |
| 4 | `CODE_MEM` | 代码内存超限 | 单个 Go 组件实例分配内存 `peakMemBytes > meter.memCapBytes`（默认 16 MB） | `{node}`, `{slotId}`, `{peakMb}`, `{capMb}` |
| 5 | `CODE_NONDET` | 代码含非确定性 | 同一输入在不同运行时 map 种子下产出不同结果（04 隐藏测试检出） | `{slotId}`, `{divergeAt}` |
| 6 | `INV_NO_OVERSELL` | 库存超卖 | 检查器 `noOversell` 检出违例数 `> maxViolations` | `{violations}`, `{key}`, `{stock}`, `{ackedDecrements}`, `{t}`, `{reqId}` |
| 7 | `INV_NO_LOST_WRITE` | 已确认写丢失 | 检查器 `noLostWrite` 检出违例数 `> maxViolations` | `{violations}`, `{lostLsnCount}`, `{node}`, `{t}`, `{reqId}` |
| 8 | `INV_LINEARIZABILITY` | 线性一致性违例 | 检查器 `linearizability` 检出违例数 `> maxViolations` | `{violations}`, `{key}`, `{expectedMinLsn}`, `{actualLsn}`, `{t}`, `{reqId}` |
| 9 | `INV_READ_YOUR_WRITES` | 读己之写违例 | 检查器 `readYourWrites` 检出违例数 `> maxViolations` | `{violations}`, `{sessionId}`, `{key}`, `{writeLsn}`, `{readLsn}`, `{lagMs}`, `{node}`, `{t}`, `{reqId}` |
| 10 | `INV_MONOTONIC_READS` | 单调读违例 | 检查器 `monotonicReads` 检出违例数 `> maxViolations` | `{violations}`, `{sessionId}`, `{key}`, `{prevReadLsn}`, `{currReadLsn}`, `{node}`, `{t}`, `{reqId}` |
| 11 | `INV_STALE_CACHE_FILL` | 缓存旧值回填 | 检查器 `staleCacheFill` 检出违例数 `> maxViolations` | `{violations}`, `{key}`, `{cacheNode}`, `{filledLsn}`, `{primaryLsn}`, `{staleSec}`, `{t}` |
| 12 | `WRITE_TO_READONLY` | 写请求打到只读从库 | 客户端写操作被路由到了角色为 `db.replica` 的只读副本节点（返回 `READONLY_ERROR`） | `{node}`, `{rejectedWrites}`, `{t}`, `{reqId}` |
| 13 | `REPLICA_WRITE_TAX` | 从库被写回放吃满 | SLO 未达标，且存在只读副本满足主库写回放开销 $4W \ge 0.85 \times C_{\text{replica}}$（如 `DB-S` 1000 单位被 300 写/s = 1200 写单位直接打穿，$C_{\text{net\_read}} = 0$） | `{node}`, `{tier}`, `{capacityUnits}`, `{writeReplayUnits}`, `{netReadUnits}`, `{utilPct}` |
| 14 | `PHENOM_HOT_KEY_BOTTLENECK`（别名 `HOT_KEY_SINGLE_NODE`） | 单热点 Key 打穿 | SLO 未达标，且 top-1 key 占某节点流量的 `≥ 50%`，该节点利用率 `≥ 95%` 而同组其余分片平均利用率 `< 40%` | `{hotKey}`, `{hotSharePct}`, `{node}`, `{nodeQps}`, `{clusterAvgUtilPct}` |
| 15 | `PHENOM_CACHE_REMAPPING_AVALANCHE`（别名 `MOD_N_REMAPPING`） | 分片重映射雪崩 | SLO 未达标，且分片成员变更或采用 `hashMod(N)` 扩容后缓存命中率下跌 `≥ 40 个百分点`，DB 回源 QPS 激增 `≥ 3×` | `{hitRateBeforePct}`, `{hitRateAfterPct}`, `{remappedPct}`, `{dbPeakQps}`, `{t}` |
| 16 | `PHENOM_CACHE_STAMPEDE`（别名 `CACHE_STAMPEDE`） | 缓存击穿 | SLO 未达标，且单个热 key 在过期后 200 ms 窗口内产生 `≥ 20` 次并发未命中回源打到 DB | `{key}`, `{concurrentMisses}`, `{dbNode}`, `{t}` |
| 17 | `PHENOM_CACHE_AVALANCHE`（别名 `CACHE_AVALANCHE`） | 缓存雪崩 | SLO 未达标，且 1 秒窗口内同时过期淘汰条目数 `≥ 30% × activeItems`，随后的 DB 利用率 `= 100%` | `{expiredKeys}`, `{hitRateDropPct}`, `{dbNode}`, `{t}` |
| 18 | `PHENOM_RETRY_STORM` | 重试风暴 / 亚稳态 | SLO 未达标，且客户端尝试放大比 `totalAttempts / logicalReqs ≥ 1.8`，或在流量峰值回落后 10 秒内队列长度仍不收敛 | `{ampRatio}`, `{timeoutRatePct}`, `{bottleneckNode}`, `{t}` |
| 19 | `PHENOM_WRITE_LOCK_CONTENTION` | 行锁争用瓶颈 | SLO 未达标，且主库在同一 key 上的平均锁等待时间 `≥ 3 × serviceTime.write`，CPU 利用率 `< 70%` | `{hotKey}`, `{avgLockWaitMs}`, `{maxWriteQps}`, `{node}` |
| 20 | `LIMIT_NODE_METRIC` | 局部容量超限 | `constraints.limits[]` 中某条未满足（如主库读 QPS `> 1000`） | `{limitId}`, `{node}`, `{metric}`, `{actual}`, `{limit}` |
| 21 | `SLO_AVAILABILITY` | 可用率不达标 | `reliability.availability < slo.value`（且未命中上述专项病理现象，归因为常规容量过载或单点宕机） | `{actualAvailPct}`, `{targetAvailPct}`, `{bottleneckNode}`, `{rejectedCount}`, `{timedOutCount}` |
| 22 | `SLO_P99` | 延迟不达标 | `latency.p99Ms > slo.value`（常规排队过载或跨区高延迟链路） | `{actualP99Ms}`, `{targetP99Ms}`, `{bottleneckNode}`, `{nodeUtilPct}`, `{queueWaitMs}` |

> **与 `05` 关卡专属失败码别名的映射约定**：关卡 `level.yaml` 的 `failures[].code` 既可直接匹配上表的标准码（或括号内的短别名，如 `REPLICA_WRITE_TAX`、`WRITE_TO_READONLY`、`CACHE_STAMPEDE`、`HOT_KEY_SINGLE_NODE`、`MOD_N_REMAPPING`），也可在 `failures[]` 中附加关卡特定拓扑谓词（如 1-5 的 `SYNC_REPL_LATENCY_EXPLOSION` 对应 `SLO_P99` 且 `db.replicationMode == "sync"`），由引擎按 `failures[]` 声明顺序优先匹配。

---

## 10. 不变量检查器（Invariant Checkers）

不变量检查器挂在观测总线上（§2.2），在模拟运行期间**在线流式检测**正确性违例。所有检查器遵循同一设计准则：

1. **零业务载荷**：全部基于单调递增的整数版本号 `LSN`（或库存计数器 `stock`）与整数微秒时间戳判定（§4.3）。
2. **第一现场捕获**：一旦检测到违例，立即将违例计数 `+1`，若该类违例是首次发生（或属于前 `K=16` 个样本），当场冻结触发违例的完整请求因果链轨迹 `ViolationEvidence`（包含写请求轨迹与读请求轨迹），供 06 回放面板一键跳转到 `firstFail` 并高亮红线路径。
3. **复杂度硬上限**：单次事件检查必须为 $O(1)$ 均摊时间，总附加内存 $\le 16\text{ MB}$。

### 10.1 六大核心检查器规格与算法

| 检查器 `kind` | 物理语义 | 维护的状态结构 | 在线检测算法（事件触发逻辑） | 时间复杂度 | 空间复杂度 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `readYourWrites`（读己之写） | 同一会话（用户）成功写入某 key 的版本 $v$ 后，该会话后续对该 key 的任何读请求返回的版本必须 $\ge v$ | 每个会话维护 `lastWriteLsn: Map<key, {lsn, writeAckAt, writeReqId}>`（会话仅写少量热 key，稀疏哈希表） | 1. **写确认时**（`DELIVER@client` 且状态为 `OK`，写获得主库分配的 `lsn`）：更新 `session.lastWriteLsn.set(key, {lsn, t: now, writeReqId})`。<br/>2. **读返回时**（`DELIVER@client` 且状态为 `OK`，读到 `readLsn`）：查 `entry = session.lastWriteLsn.get(key)`；若存在且 `readLsn < entry.lsn`，判定为**违例**，记录 `lagMs = (now - entry.writeAckAt) / 1000`、被读节点 `sourceNodeId` 及读写两条请求轨迹。 | 单次读写确认 $O(1)$ | $O(S \times \bar{k}_w)$，$S \le 2\times 10^4$ 会话，$\bar{k}_w \le 5$，约 $2\text{ MB}$ |
| `monotonicReads`（单调读） | 同一会话先后两次读取同一 key，后一次读到的版本不得小于前一次已读到的版本（不允许“时光倒流”） | 每个会话维护 `maxReadLsn: Map<key, {lsn, readAt, sourceNodeId, readReqId}>` | **读返回时**（`DELIVER@client` 且状态为 `OK`，读到 `currLsn`）：查 `prev = session.maxReadLsn.get(key)`。<br/>- 若存在且 `currLsn < prev.lsn`：判定为**违例**（记录上次在 `prev.sourceNodeId` 读到 `prev.lsn`，本次在 `currNodeId` 读到更旧的 `currLsn`）。<br/>- 若不存在或 `currLsn >= prev.lsn`：更新 `session.maxReadLsn.set(key, {lsn: currLsn, readAt: now, ...})`。 | 单次读返回 $O(1)$ | $O(S \times \bar{k}_r)$，用 LRU 限制每会话最多追踪最近 16 个读 key，约 $5\text{ MB}$ |
| `linearizability`（寄存器线性一致性） | 全局强一致：任何在虚拟时刻 $t_{\text{ack}}$ 已向客户端确认的写（或已被任何客户端读到过的版本 $v$），在 $t_{\text{inv}} > t_{\text{ack}}$ 之后才发起的任何读操作，返回版本必须 $\ge v$ | 全局数组 `globalVisibleLsn = Float64Array(N)`（$N = \text{keyspace.size} \le 10^6$），存储截至当前时刻该 key 已在全局完成确认（或已对外暴露）的最大 LSN | 1. **请求发起时**（`ARRIVAL@client`，时刻 $t_{\text{inv}}$）：在请求上下文 `req.minRequiredLsn` 中快照当前 `globalVisibleLsn[key]`。<br/>2. **写完成或读完成时**（`DELIVER@client` 且 `OK`，时刻 $t_{\text{ack}}$，获得或观测到版本 `v`）：更新 `globalVisibleLsn[key] = max(globalVisibleLsn[key], v)`。<br/>3. **读完成校验时**：若 `readLsn < req.minRequiredLsn`（或某次写赋给的 LSN 破坏了并发区间的偏序），判定为**线性一致性违例**。<br/>*注：因为主库/Leader 为每次写分配严格单调递增的 LSN，且我们精确掌控虚拟时钟下每个操作的 $[t_{\text{inv}}, t_{\text{ack}}]$ 区间，无需运行 NP-Complete 的通用 Wing & Gong 搜索，基于单调版本快照即可在 $O(1)$ 内精确判定寄存器线性一致性（等同于定序点校验）。* | 发起与完成均为 $O(1)$ | `Float64Array(1e6)` 固定 $8\text{ MB}$ |
| `noLostWrite`（无已确认写丢失） | 一旦一次写操作向客户端返回 `OK`（分配了 `lsn`），该 `lsn` 及其对 key 的更新在后续任何故障转移、节点重启或模拟结束时都不得回退或消失 | 1. 已确认集合 `ackedWrites: Array<{lsn, key, ackAt, primaryId, reqId}>`<br/>2. 每 key 已确认最大版本 `ackedKeyLsn = Float64Array(N)` | 1. **写确认时**（`DELIVER@client` 且 `OK`）：记录 `ackedKeyLsn[key] = max(ackedKeyLsn[key], lsn)` 并推入 `ackedWrites`。<br/>2. **主库切换 / 选举新 Leader / 模拟结束（$t = T_{\text{end}}$）时**：检查当前权威主节点（Primary / Raft Committed State）上的状态：若对任意 key 有 `authNode.lsn[key] < ackedKeyLsn[key]`，或 Raft 已提交日志中缺失已确认的 `(index, term)`，即判定为**已确认写丢失**，差集中的每条 `ackedWrite` 计 1 次违例。 | 写确认 $O(1)$；切换/结束扫描 $O(\|W_{\text{acked}}\|)$ | $60\text{ s} \times 1000\text{ writes/s} = 6\times 10^4$ 条，约 $1.5\text{ MB}$ |
| `noOversell`（无超卖 / 守恒不变量） | 对有限库存 key（初始库存 $I_0$），向客户端确认成功的扣减次数总和不得超过 $I_0$，且任何存储节点上的 `stock` 不得 $< 0$，也不得出现“扣减次数 $\ne I_0 - \text{finalStock}$”的更新丢失 | 每库存 key 维护 `{initialStock: Int32, ackedDecrements: Int32}` | 1. **扣减写确认时**（`DELIVER@client` 且 `OK`）：`ackedDecrements[key]++`；若 `ackedDecrements[key] > initialStock[key]`，立即触发**超卖违例**。<br/>2. **主库执行写时**：若 `db.stock[key] < 0` 触发违例。<br/>3. **模拟结束时**：校验 `initialStock[key] - db.stock[key] == ackedDecrements[key]`（捕获并发 `readThenWrite` 互相覆盖导致的少扣/多卖）。 | 单次扣减 $O(1)$ | 库存 key 数 $\le 10^4$，`< 100 KB` |
| `staleCacheFill`（缓存旧值回填） | 缓存节点在时刻 $t$ 被写入（`SET/FILL`）的值版本 $v_{\text{fill}}$，不得严格小于主库在时刻 $t$ 之前**且对应写后失效已执行完毕**的最新版本 $v_{\text{primary}}$（导致脏数据长期驻留缓存直到 TTL） | 主库 `primaryLsn = Float64Array(N)` + 主库最近一次写失效全部缓存完成的时刻 `lastInvalidatedLsn = Float64Array(N)` | **缓存回填写入时**（`CACHE_SET@cache`，回填版本为 $v_{\text{fill}}$）：若 $v_{\text{fill}} < \text{primaryLsn}[key]$ 且主库更高版本的写后失效事件已经在该缓存节点执行过（$v_{\text{fill}} < \text{lastInvalidatedLsn}[key]$），说明一次迟到的旧读请求把已被删除的旧版本重新塞回了缓存，且后续不会再有失效事件清除它——当场判定为**缓存旧值回填违例**，记录将持续脏读的剩余 TTL `staleSec`。 | 单次缓存写入 $O(1)$ | $2 \times \text{Float64Array}(1e6) = 16\text{ MB}$（按 `keyspace.size` 分配，1e5 key 仅 1.6 MB） |

### 10.2 附加诊断指标：陈旧时长分布（Staleness Distribution）

除上述 0/1 违例检查器外，引擎对所有成功的读请求实时计算**版本陈旧时长**：
- 主库在每次写提交 `lsn` 时，记录 `writeCommitTime[lsn] = now`；当 key 被新版本 `lsn_next` 覆盖时，记录旧版本 `lsn` 的被取代时刻 `supersededAt[lsn] = now`。
- 客户端在时刻 $t_{\text{read}}$ 读到版本 $v$ 时：
  - 若 $v == \text{primaryLsn}[key]$（读到最新），陈旧时长 `stalenessMs = 0`；
  - 若 $v < \text{primaryLsn}[key]$，则该版本自被新版本取代以来的陈旧时长为 `stalenessMs = (t_read - supersededAt[v]) / 1000`。
- 引擎汇总 `stalenessMs` 的陈旧读比例（`staleReadRatio`）与 `p50 / p99 / max`，供第一章 1-2（本地缓存 1–5s 陈旧窗口）与 1-5（读到过去）在结算页量化展示“一致性与性能的取舍”。

### 10.3 违例证据结构（`ViolationEvidence`）

```typescript
export interface ViolationEvidence {
  kind: "readYourWrites" | "monotonicReads" | "linearizability" | "noLostWrite" | "noOversell" | "staleCacheFill";
  tUs: number;                 // 检出违例的虚拟时刻（微秒）
  key: number;                 // 触发违例的 key 编号
  sessionId?: number;          // 关联会话
  expectedLsn: number;         // 期望的最小 LSN（或期望剩余库存）
  actualLsn: number;           // 实际读到/回填的旧 LSN（或实际扣减数）
  lagMs?: number;              // 读写间隔或陈旧毫秒数
  culpritNodeId: string;       // 产出旧数据或丢数据的节点 id
  triggerReqTrace: ReqTrace;   // 触发违例的当前请求完整跳数轨迹
  causalReqTrace?: ReqTrace;   // 造成前置条件的那次请求轨迹（如前一次写请求或前一次高版本读请求）
}
```

---

## 11. 与第二层 Go 代码（WASM）的同步调用接口契约

> 本节与 `04-code-layer-go.md` 严格对齐（板 #37、#39、#40、#42、#43、#44、#48）。

### 11.1 架构定位与同 Worker 同步执行模型

- **运行位置**：模拟器（TypeScript）与 Go 代码执行引擎（第一期/二期默认采用编译为 `js/wasm` 的 **Yaegi 解释器**懒加载；Plan B 为无状态编译服务产出的 `wasip1` `.wasm` 模块）运行在**同一个浏览器 Web Worker**（以及 Node.js 回归/复核进程）中。
- **同步调用铁律**：模拟器主循环推进到需要调用学生 Go 代码的事件时，通过内存缓冲区**同步调用** WASM 导出函数并立即拿到返回值与消耗步数 `steps`，随后在模拟器内继续调度后续事件。**跨边界调用严禁使用异步 Promise / postMessage**，从而保证每秒数万次调用的零调度开销与 100% 确定性事件序。
- **隔离与崩溃重建**：一个 Worker 内加载单个 Yaegi WASM 运行时实例，承载当前关卡内该插槽的全部组件实例（如 3 台 Cache 节点或 5 个 Raft 节点各自对应一个独立的 Go struct 实例，AST 静态检查严禁可写包级全局变量）。当模拟器中某节点发生 `nodeCrash` 时，宿主直接丢弃该节点对应的 Go struct 实例引用并在 `Restart` 事件时重新调用构造函数，仅保留已刷盘的持久化键值（§11.4）。

### 11.2 两类插槽（Slot）与耦合模式（Trace vs Lockstep）

根据组件输出是否改变外部请求的到达或网络拓扑反馈回路，分为两类插槽与两种耦合模式：

| 分类 | 插槽 ID (`slotId`) | 接口引用 (`interfaceRef`) | 对应组件与关卡 | Go 接口签名草案 | 耦合模式 | 调用频次预算（60s 关） |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A. 纯函数/数据结构槽** | `cache.evictor.v1` | `cache.Evictor@v1` | `cache`（1-S1 手写 LRU/LFU） | `Get(key string) (val uint64, hit bool)`<br/>`Put(key string, val uint64) (evictedKey string, evicted bool)`<br/>`Delete(key string) (removed bool)` | `trace`（宿主包装 `StepAccess`） | $\le 2\times 10^5$ 次 |
| **A. 纯函数/数据结构槽** | `shard.router.v1` | `shard.ConsistentHash@v1` | `cacheCluster` / `shardRouter`（3-S1 一致性哈希环） | `AddNode(nodeId string)`<br/>`RemoveNode(nodeId string)`<br/>`Locate(key string) (nodeId string)` | `trace` | $\le 10^5$ 次 |
| **A. 纯函数/数据结构槽** | `storage.bloom.v1` | `storage.BloomFilter@v1` | `db`（2-S3 布隆过滤器） | `Add(key string)`<br/>`MayContain(key string) bool` | `trace` | $\le 10^5$ 次 |
| **B. 并发协调/路由槽** | `cache.singleflight.v1` | `cache.Singleflight@v1` | `app` / `cache`（1-S2 请求合并器） | `OnMiss(ctx Context, key string, reqId uint64) Action`<br/>`OnFill(ctx Context, key string, ver uint64) (wakeReqIds []uint64)` | `lockstep` | $\le 5\times 10^4$ 次 |
| **B. 并发协调/路由槽** | `db.router.v1` | `db.ReadRouter@v1` | `app`（1-S3 一致性读路由） | `RouteRead(ctx Context, req ReadRequest, replicas []ReplicaState) (targetNodeId string)` | `lockstep` | $\le 10^5$ 次 |
| **B. 并发协调/路由槽** | `resilience.limiter.v1` | `resilience.RateLimiter@v1` | `limiter`（9-S1 令牌桶/滑动窗限流） | `Allow(nowNs int64, cost uint32) bool` | `trace` 或 `lockstep` | $\le 1.5\times 10^5$ 次 |
| **C. 分布式状态机槽** | `consensus.raft.vote.v1`<br/>`consensus.raft.log.v1` | `consensus.RaftVote@v1`<br/>`consensus.RaftLog@v1` | `raftGroup`（6-S1/6-S2 Raft 选举与复制） | `HandleStart(ctx Context)`<br/>`HandleMessage(ctx Context, from string, msg Message)`<br/>`HandleTimer(ctx Context, tag string)`<br/>`HandleClient(ctx Context, cmd Command) (accepted bool, leaderHint string)` | `lockstep`（事件步进 `Step(ctx, ev)`） | $\le 5\times 10^4$ 次 |

### 11.3 Trace 模式与 Lockstep 模式的精确边界

1. **Trace 批量模式（仅限输入序列与插槽输出无关的 A 类槽）**：
   - 适用条件：组件收到哪些 key 的访问序列完全由上游公共随机数流量与节点增删剧本决定，不受该插槽自身返回结果的影响。
   - **LRU 的 Trace 建模约束**（与 04 #44 对齐）：在 Trace 模式下，缓存访问被抽象为操作流 `Access(key)`（命中则提升位置，未命中则当场填充并可能淘汰旧 key）与 `Invalidate(key)`（写后删除）。DB 回源的网络延迟不改变 LRU 的逻辑替换顺序；而“缓存击穿”的并发未命中扇出由模拟器的在途未命中表（`inFlightMissTable`）结合各次 `Access` 返回的 `hit/miss` 标记在模拟器侧精确展开。
   - 执行方式：模拟器可按确定性微批（例如每 1,000 个操作或整段轨迹）将操作数组一次性传给 WASM 侧批量执行，拿回 `hitsBitset[]` 与 `stepsPerOp[]`，把跨 WASM 边界的 JS↔Go 调用次数降低 2–3 个数量级。
2. **Lockstep 锁步模式（B 类与 C 类状态机槽）**：
   - 适用条件：插槽的输出会直接决定下一跳发往哪台机器、是否发出 RPC、何时设置定时器（输出反馈回模拟器的事件队列）。
   - 执行方式：每当模拟器 pop 出该节点的到达事件、定时器到期事件或重启事件时，实时构造上下文快照并同步调用 `Step(ctx, ev)`；Go 代码调用的 `ctx.Send / SetTimer / Persist / Apply` 被收集为确定性的副作用列表 `effects[]` 返回给模拟器，由模拟器统一排入 DES 事件堆。

### 11.4 确定性沙箱 API（`simctx.Context`）与熵源封锁

学生代码不拥有操作系统时间、线程或网络，一切外部交互必须通过宿主注入的 `ctx` 完成（与 04 #42/#44 对齐）：

| `ctx` 方法 | 签名 | 模拟器宿主行为与确定性语义 |
| :--- | :--- | :--- |
| `Self()` | `Self() string` | 返回当前节点稳定 `nodeId`（如 `"S1"`） |
| `Peers()` | `Peers() []string` | 返回集群成员稳定 `nodeId` 列表（按字典序升序排列） |
| `Now()` / `NowNs()` | `Now() int64` / `NowNs() int64` | 返回当前节点的**本地虚拟时钟**（微秒或纳秒），包含模拟器在该节点上注入的 `clockSkew`（偏移 + 漂移 §7.1） |
| `Rand()` / `RandUint64()` | `RandUint64() uint64` | 从该节点专属的确定性 PRNG 分流 `go:<nodeId>`（§3.2）抽取下一个 64 位伪随机数 |
| `Send(to, msg)` | `Send(to string, msg []byte)` | 记录一条待发送网络消息副作用；跨边界强制深拷贝字节切片（严禁节点间通过 Go 指针共享内存）；由模拟器网络层（§5）计算延迟、丢包与分区阻断 |
| `SetTimer(d, tag)` | `SetTimer(dUs int64, tag string)` | 在模拟器事件队列中注册 `(now + dUs, TIMER, seq)` 事件；同名 `tag` 覆盖旧定时器；`CancelTimer(tag)` 取消 |
| `Persist(k, val)` | `Persist(key string, val []byte)` | 写入节点内存写缓冲；调用 `Sync()`（或 `Persist` 默认带 `fsync` 标志）时累加模拟磁盘落盘延迟 `diskSyncUs`，唯有完成落盘的数据在 `nodeCrash` 后通过 `Load(key)` 可读 |
| `Load(k)` | `Load(key string) ([]byte, bool)` | 读取该节点跨崩溃保留的持久化数据 |
| `Apply(index, cmd)` | `Apply(index uint64, cmd []byte)` | 状态机向模拟器观测总线汇报“日志条目 `index` 已提交并应用”，触发 `noLostWrite` / `linearizability` / Raft 状态机安全检查器 |
| `Log(kv...)` | `Log(msg string)` | 写入带虚拟时间戳的调试日志，仅在试跑或回放聚焦该节点时展示（单次运行上限 1,000 条，防日志刷爆内存） |

**封锁 Go 运行时隐藏熵源**：
1. **AST 静态白名单拦截**（由 04 执行）：禁止导入 `time`、`math/rand`、`crypto/rand`、`net`、`os`、`syscall`、`unsafe`、`reflect`；禁止 `go` 关键字、`chan`、`select`；禁止可写包级全局变量。
2. **Go `map` 遍历随机性的确定化**：Go 运行时初始化哈希种子时会调用 WASM 宿主的 `crypto.getRandomValues`（`wasm_exec.js` 中的 `runtime.getRandomData`）。宿主重写该钩子，改为从关卡种子派生的确定性流 `go:runtime` 输出字节，使同一 `seed` 下 Go `map` 遍历顺序 100% 确定；同时在 04 的单元测试阶段使用两个不同的 `go:runtime` 种子各跑一遍学生代码，若输出不一致则当场判 `CODE_NONDET`，教会学生“不要写出依赖 map 遍历顺序的逻辑”。

### 11.5 源码 Step 计量、Gas 上限与第一层 p99 的物理耦合

为了避免解释器（Yaegi）自身指令膨胀系数（10–50×）污染性能评估，模拟器采用 **04 在 Go 源码 AST 层插桩的逻辑步数 `steps`** 进行确定性计量（板 #42、#44、#48）：

1. **计量规则**：每次函数进入 `+1 step`，每次 `for/range` 循环体迭代 `+1 step`，内置 `map/slice` 与白名单标准库按复杂度查表计费。每次跨边界调用返回 `{result, effects, steps, peakMemBytes}`。
2. **换算为模拟 CPU 服务时间**：
   $$\text{serviceTime}_{\mu\text{s}} = \text{baseServiceTime}_{\mu\text{s}} + \frac{\text{steps} \times \text{stepNs}}{1000 \times \text{tierSpeed}}$$
   - 默认 `stepNs = 20`（即在中档机 `tierSpeed = 1.0` 上，$1,000\text{ steps} = 20\,\mu\text{s}$，$10^6\text{ steps} = 20\text{ ms}$；关卡可在 `codeBranch.meter.stepNs` 中覆盖）。
   - 该 $\text{serviceTime}_{\mu\text{s}}$ 直接作为该次操作占用组件 M/G/c/K 并发槽的真实持续时间。
   - **教学闭环**：代码关模板默认提供一份“能过单测但用 $O(n)$ 切片扫描实现的朴素 LRU”。当学生把它接入 8,000 QPS 的第一层场景时，每次调用耗时从 $O(1)$ 的 $100\,\mu\text{s}$ 涨到 $O(n)$ 的 $2\text{ ms}$，单线程缓存利用率瞬间超过 100%，排队延迟爆炸导致关卡 `SLO_P99` 失败；学生把代码优化为哈希表 + 双向链表（$O(1)$）后，不用加一分钱机器，第一层 p99 自动从 400 ms 降到 12 ms 通关。
   - **自实现接入第一层**（#48）：代码支线通关后，玩家可在第一层主线关卡将该组件切换为 `GO · 自实现`，引擎按上述公式将玩家代码的真实 `steps` 与 `peakMemBytes`（超出组件规格内存则触发淘汰或 OOM）代入模拟，**不给任何人为的额外评级加分**——写得快 p99 自然更优，写得慢 p99 自然恶化。
3. **Gas 与内存硬上限**：
   - 单次调用步数超过 `meter.gasPerCall`（默认 $5\times 10^6\text{ steps}$，相当于中档机单次卡死 100 ms）：插桩计数器立即中断执行并抛出宿主键控异常，模拟器将该节点置为 `crashed` 并记录失败码 `CODE_GAS`。
   - 单个组件实例通过 `make/new/append` 累计存活内存超过 `meter.memCapBytes`（默认 `16 MB`）：中断并记录失败码 `CODE_MEM`。
   - 学生代码发生运行时 panic（空指针、越界等）：模拟器捕获后在试跑中生成该节点的 `nodeCrash` 事件（让学生在画布上亲眼看到这台机器冒红光宕机），在正式判题中记录失败码 `CODE_PANIC`。


---

## 12. 指标采集与给评分系统（02）的输出结构 `RunResult`

> 本节与 `02-economy-and-scoring.md`（板 #46、#47）及 `07-platform-architecture.md`（板 #38）严格对齐。模拟器**只输出物理资源用量（Usage）与性能/可靠性指标**，月成本美元金额与三维评分由 02 的计价模块消费 `RunResult.usage` 与 Catalog 价格表统一计算。

### 12.1 统计窗口与延迟/可靠性口径

1. **统计窗口（`window`）**：
   - `steady`（默认 SLO 判题窗口）：跳过预热期 `[0, warmupSec)`，仅统计 `[warmupSec, durationSec]` 内到达客户端或完成的请求。
   - `all`：全程 `[0, durationSec]`（不变量违例 `invariants` 与已确认写丢失 `noLostWrite` 永远在 `all` 窗口全程监控，预热期内也不允许丢数据或超卖）。
   - `[t1, t2]`：关卡特定故障窗口（如尖峰期间的局部 SLO）。
2. **请求四分类计数**：
   - `ok`：在客户端超时前收到 `200 OK` 响应的请求。
   - `timedOut`：已发出但在 `client.timeoutMs` 到期时仍未收到响应的请求（耗时按 `timeoutMs` 封顶记入延迟分布）。
   - `rejected`：被 LB / App / DB 队列满（`503`）或限流器（`429`）**快速拒绝**的请求。
   - `failed`：因节点崩溃连接中断、磁盘满（`DISK_FULL`）等返回的显式服务端错误。
   - 关系：`total = ok + timedOut + rejected + failed`。客户端重试产生的每次尝试均计入 `total`，同时单独记录 `logicalReqs`（去重后的原始业务请求数），用于计算尝试放大比 `attemptAmpRatio = total / logicalReqs`。
3. **p99 延迟口径（与 02 #47 铁律对齐）**：
   - **纳入样本**：仅包含 **`ok`（成功请求）+ `timedOut`（超时请求，延迟记为 `client.timeoutMs`）**。
   - **排除样本**：**快速拒绝（`rejected` 503/429）与连接立即失败（`failed`）不计入延迟分位数**，而是全额计入坏请求率 `badRatio = (timedOut + rejected + failed) / total`。
   - *理由*：如果把 0.2 ms 的 `503 快速拒绝` 混进延迟分位数，一台拒绝了 90% 请求的过载服务器反而会算出极低的 p99 延迟（虚假繁荣）；而如果把超时请求剔除出延迟样本，长尾排队请求一旦超时就不再拉高 p99，玩家把 `timeoutMs` 调小就能作弊。因此“成功 + 超时按超时值计入 p99，快速拒绝计入坏请求率”是唯一防作弊且符合工程直觉的口径。
4. **分位数数据结构**：使用确定性 **HDR Histogram**（微秒精度，桶范围 `10 µs .. 60 s`，3 位有效数字，固定 `Int32Array` 约 16 KB），合并与查询 `p50 / p95 / p99 / p999 / max` 均为确定性整数运算，不依赖随机抽样（避免 Reservoir Sampling 引入额外随机流）。

### 12.2 关卡专属指标命名空间（供 07 `constraints` 与 `targets` 引用）

| 指标路径 | 类型 | 含义 |
| :--- | :--- | :--- |
| `traffic.readQps` / `traffic.writeQps` | number | 统计窗口内实际平均读/写 QPS |
| `latency.p50Ms` / `p95Ms` / `p99Ms` / `p999Ms` / `maxMs` | number | 全局（`ok + timedOut`）延迟分位数（毫秒） |
| `latency.endpoint(<name>).p99Ms` | number | 指定端点的 p99 延迟 |
| `reliability.availability` | number (0–1) | `ok / total`（或按逻辑请求 `logicalOk / logicalReqs`，默认 `1 - badRatio`） |
| `reliability.badRatio` | number (0–1) | `(timedOut + rejected + failed) / total` |
| `reliability.lostWrites` | int | `noLostWrite` 检出的已确认写丢失条数 |
| `invariants.<kind>` | int | 指定检查器在全程检出的违例总次数（如 `invariants.readYourWrites`） |
| `staleness.staleReadRatio` / `staleness.p99Ms` | number | 陈旧读比例与陈旧时长 p99（§10.2） |
| `node(<selector>).readQps` / `writeQps` | number | 匹配选择器的节点平均读/写吞吐（若匹配多台则取单台最大值，用于 `node(db.primary).readQps <= 1000`） |
| `node(<selector>).utilAvg` / `utilPeak` | number (0–1) | 节点并发槽时间加权平均利用率 / 1s 窗口峰值利用率 |
| `node(<selector>).hitRate` | number (0–1) | 缓存节点命中率 `hits / (hits + misses)` |
| `node(<selector>).replicationLagPeakMs` | number | 副本在统计窗口内的最大复制延迟（毫秒） |

### 12.3 `RunResult` TypeScript 接口定义（单种子输出与三种子聚合输出）

```typescript
export interface SingleSeedRunResult {
  engineVersion: string;           // 例 "1.0.0"
  levelId: string;                 // 例 "ch1.stale-read"
  designHash: string;              // 规范化拓扑 SHA-256
  seed: number;                    // 本次运行使用的种子
  runHash: number;                 // 滚动事件 xxhash32（§3.4，跨端一致性校验指纹）
  durationSec: number;             // 实际模拟时长
  eventsProcessed: number;         // 处理的离散事件总数
  wallTimeMs: number;              // 实际耗费墙钟毫秒数（仅作性能遥测，不进判题）

  // 1. 物理资源用量（交给 02 计价公式换算月成本 $/月）
  usage: {
    instanceSec: Array<{
      nodeId: string;              // 稳定节点 ID
      type: string;                // "app" | "db" | "replica" | "cache" | "lb" | "monolith" | ...
      tier: string;                // "S" | "M" | "L" | "XL" | "C-S" | "C-L" | "std"
      count: number;               // 同构组台数（默认 1）
      activeSec: number;           // 计费存活秒数（静态架构下 = durationSec）
      utilAvg: number;             // 0..1 时间加权平均并发槽利用率
      utilPeak1s: number;          // 0..1 1秒滑动窗峰值利用率
      readQpsAvg: number;          // 节点实际处理的平均读 QPS
      writeQpsAvg: number;         // 节点实际处理的平均写 QPS
      cacheHitRate?: number;       // 仅 cache / app 本地缓存有效
    }>;
    bytes: {
      intraAz: number;             // 同可用区传输字节数（免费）
      crossAz: number;             // 跨可用区（同地域）传输字节数（02 按 $0.02/GB 折算月流量费）
      crossRegion: number;         // 跨地域传输字节数
      egress: number;              // 出公网响应字节数
    };
    storageGbAvg: number;          // 持久化存储时间平均占用 GB
  };

  // 2. 请求计数（steady 窗口）
  requests: {
    logicalTotal: number;          // 去重后的原始业务请求数
    logicalOk: number;             // 最终成功的原始业务请求数
    total: number;                 // 含客户端重试的总尝试数
    ok: number;                    // 200 OK
    timedOut: number;              // 客户端超时
    rejected: number;              // 503 队列满 / 429 限流快速拒绝
    failed: number;                // 节点宕机 / 磁盘满等显式失败
    attemptAmpRatio: number;       // total / logicalTotal
  };

  // 3. 延迟分布（口径 = ok + timedOut，超时按 timeoutMs 计，毫秒）
  latency: {
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
    p999Ms: number;
    maxMs: number;
    meanMs: number;
    byEndpoint: Record<string, { p50Ms: number; p99Ms: number; count: number }>;
  };

  // 4. 可靠性与不变量违例（invariants 与 lostWrites 为全程 all 窗口）
  reliability: {
    availability: number;          // ok / total
    badRatio: number;              // (timedOut + rejected + failed) / total
    lostWrites: number;            // noLostWrite 违例数
    staleReadRatio: number;        // 读到旧版本的比例
    stalenessP99Ms: number;        // 陈旧时长 p99
    violations: {
      total: number;
      byKind: Record<string, number>; // readYourWrites, monotonicReads, linearizability, noLostWrite, noOversell, staleCacheFill
    };
    firstViolations: ViolationEvidence[]; // 每种违例的前 K=16 条现场证据（§10.3）
  };

  // 5. 第二层 Go 代码插槽计量汇总（若本关启用了 Go 插槽或自实现组件）
  codeMetrics?: Record<string, {
    slotId: string;
    codeHash: string;
    calls: number;
    stepsTotal: number;
    stepsPerOpAvg: number;
    stepsPerOpP99: number;
    addedCpuMsAvg: number;
    peakMemBytes: number;
  }>;

  // 6. 约束逐条判定结果与失败归因（§9）
  constraints: Array<{
    id: string;
    kind: "slo" | "invariant" | "limit";
    metric: string;
    op: "<=" | ">=" | "==";
    targetValue: number;
    actualValue: number;
    pass: boolean;
  }>;
  pass: boolean;
  primaryFailCode?: string;        // 主失败码（按 §9.1 优先级）
  secondaryFailCodes: string[];    // 其余同时触发的失败码
  failContext: Record<string, number | string>; // 填入 failures[].recap 模板的键值对

  // 7. 时序与回放载荷（§13，仅主种子或首个失败种子携带完整回放日志）
  timeSeries1s?: TimeSeriesBucket[];
  replayBundle?: ReplayBundle;
}

// 正式判题（3 个种子）聚合交给 02 的顶层结构
export interface JudgeRunResult {
  pass: boolean;                   // seeds.main 与 seeds.validation[0..1] 全部 pass 才为 true
  worstMetrics: {                  // 取 3 个种子中的最差值送入 02 score.v1 公式（#47）
    p99Ms: number;                 // max(runs.map(r => r.latency.p99Ms))
    badRatio: number;              // max(runs.map(r => r.reliability.badRatio))
    availability: number;          // min(runs.map(r => r.reliability.availability))
    violationsTotal: number;       // max(runs.map(r => r.reliability.violations.total))
  };
  primaryRun: SingleSeedRunResult; // 主种子（或第一个失败种子）的完整报告，用于回放与复盘
  seedRuns: SingleSeedRunResult[]; // 全部 3 个种子的明细
}
```

---

## 13. 加速运行与确定性回放事件日志格式

### 13.1 为什么不存全量事件日志

在 10,000 QPS、平均每请求 10 个事件的关卡中，60 秒运行会产生 **$6\times 10^6$ 个离散事件**。若将每个事件序列化存储（哪怕每事件压到 32 字节），单次运行日志也高达 **192 MB**——既会撑爆浏览器内存，也无法存入 `IndexedDB` 或在社区分享。

因为引擎具备 **100% 确定性**（§3），给定 `{engineVersion, levelId, seed, design, playerInputs[]}`，重新运行模拟器就能**逐微秒、逐事件**复现完全相同的过程。因此我们的回放架构是：**确定性重模拟 + 1 秒聚合时序轨 + 关键事件流 + 采样请求轨迹 + 5 秒内存快照检查点**，单次运行的 `ReplayBundle` 体积控制在 **80 KB – 250 KB** 以内。

### 13.2 `ReplayBundle` 四层数据结构（供 06 底部多轨时序回放面板消费）

```typescript
export interface ReplayBundle {
  // 第 1 层：确定性重放输入清单（< 2 KB，用于分享与任意时刻精确保真重演）
  manifest: {
    engineVersion: string;
    levelId: string;
    seed: number;
    designHash: string;
    runHash: number;
    playerInputs: Array<{          // 试跑时玩家的手动干预命令（判题模式为空数组）
      tUs: number;
      cmd: "cutLink" | "restoreLink" | "killNode" | "restartNode" | "setParam";
      targetId: string;
      value?: any;
    }>;
  };

  // 第 2 层：1 秒粒度多轨时序数组（60 个点，约 20 KB，直接驱动底部时间轴折线图与结算曲线）
  timeSeries1s: Array<{
    sec: number;                   // 0..59
    arrivedQps: number;
    okQps: number;
    rejectedQps: number;
    timedOutQps: number;
    p50Ms: number;
    p99Ms: number;
    cumulativeViolations: number;
    nodes: Record<string, {        // 每节点每秒状态快照
      state: "up" | "paused" | "crashed" | "diskFull";
      util: number;                // 0..1
      queueLen: number;
      inFlight: number;
      hitRate?: number;
      repLagMs?: number;
      role?: string;               // "leader" | "follower" | "candidate" | "primary" | "replica"
      term?: number;
    }>;
  }>;

  // 第 3 层：关键状态变迁事件流（上限 500 条，约 15 KB，在时间轴上打高亮锚点）
  keyEvents: Array<{
    tUs: number;
    kind:
      | "FAULT_START" | "FAULT_END"
      | "NODE_CRASH" | "NODE_RESTART" | "DISK_FULL"
      | "QUEUE_SATURATED"          // 某节点首次触发 503 队列满
      | "CACHE_HIT_RATE_DROP"      // 命中率 1s 内骤降 >30%
      | "REPLICA_CUT"              // 副本因延迟超阈值被摘除
      | "LEADER_ELECTED" | "SPLIT_BRAIN"
      | "FIRST_VIOLATION"          // 某类不变量首次违例（firstFail 跳转锚点）
      | "SLO_BREACH_START";        // 1s 窗口 p99 首次突破 SLO 阈值
    nodeId?: string;
    linkId?: string;
    tag: string;                   // 简短铭牌，如 "db-replica-1 复制延迟 1800ms"
    data?: Record<string, number | string>;
  }>;

  // 第 4 层：代表性请求完整跳数轨迹（违例证据链 + 每秒分层采样 5 条，共约 350 条，约 80 KB）
  sampledTraces: ReqTrace[];
}

export interface ReqTrace {
  reqId: number;
  logicalReqId: number;
  sessionId: number;
  key: number;
  endpoint: string;
  isWrite: boolean;
  startUs: number;
  endUs: number;
  status: "OK" | "TIMEOUT" | "REJECTED_503" | "REJECTED_429" | "FAILED";
  tag?: "VIOLATION_TRIGGER" | "VIOLATION_CAUSE" | "SLOW_P99" | "CACHE_MISS_FILL" | "NORMAL";
  hops: Array<{
    seq: number;
    fromNodeId: string;
    toNodeId: string;
    linkId: string;
    kind: "REQ" | "RESP" | "REPLICATE" | "CACHE_GET" | "CACHE_SET" | "CACHE_DEL";
    sendUs: number;
    deliverUs: number;             // null 表示丢包/分区阻断
    queueEnterUs?: number;
    svcStartUs?: number;
    svcDoneUs?: number;
    lsnSeen?: number;              // 该跳携带或读到的版本号 LSN
    note?: string;                 // 如 "MISS", "HIT (stale=420ms)", "LOCK_WAIT 18ms"
  }>;
}
```

### 13.3 拖动时间轴（Scrubbing）与 5 秒检查点机制

- **内存检查点（Checkpoints）**：在主种子运行期间，Worker 每隔 **5 秒虚拟时间**（$t = 0, 5, 10, \dots, 55\text{ s}$，共 12 个检查点）将纯数据引擎状态（PRNG 状态、节点队列、Lsn 数组、LRU 链表、事件堆）克隆一份保存在 Worker 内存中。
  - *内存优化*：`Float64Array(N)` 的 key 版本表采用写时复制（Copy-on-Write 分块页，每页 4,096 keys），60 秒内实际被写入的 key 通常 $\le 5\times 10^4$，12 个检查点总内存开销 $\le 15\text{ MB}$。
- **任意时刻瞬时跳转（$< 80\text{ ms}$）**：当玩家在 06 回放面板点击“跳到第一次违例（$t = 21.34\text{ s}$）”或任意拖动时间轴滑块到目标时刻 $t_{\text{target}}$ 时：
  1. Worker 取最近的检查点 $t_{\text{cp}} = \lfloor t_{\text{target}} / 5 \rfloor \times 5$（如 $20.0\text{ s}$）恢复状态；
  2. 从 $20.0\text{ s}$ 快进模拟 $1.34\text{ s}$ 的虚拟时间（仅需处理约 $1.3\times 10^4$ 个事件，耗时 **$< 15\text{ ms}$**）；
  3. 停在 $t_{\text{target}}$ 并将该时刻在途的所有请求包位置、各节点队列长度和触发违例的 `ReqTrace` 同步给主线程画布高亮渲染。
- **画布粒子动画与模拟内核解耦**：试跑或回放播放时，主线程渲染器以 60 FPS 从 Worker 拉取当前虚拟时间窗口 `[t_prev, t_now]` 的 `timeSeries` 速率与 `sampledTraces` 样本包，在链路上插值绘制流动脉冲；即使 QPS 高达 20,000/s，画布上每条链路也只绘制上限 30 个代表性脉冲点（流速与密度反映 QPS，颜色反映正常/慢/违例），既直观又不掉帧。

---

## 14. 浏览器 Web Worker 性能预算与实现架构

### 14.1 为什么用 TypeScript Web Worker（而非将整个模拟器用 Go 写再编成 WASM）

| 评估维度 | 方案 A：模拟器用 TypeScript 写，跑在 Web Worker（选用） | 方案 B：整个模拟器用 Go 写，编译为 WASM |
| :--- | :--- | :--- |
| **第一期包体积与加载** | 零 WASM 下载；模拟器核心打包后 **$< 45\text{ KB}$ (gzip)**，首屏瞬开 | Go 标准运行时 `.wasm` 最小也需 2–4 MB（Yaegi 更高），第一期纯搭架构玩家也要被迫等待数兆下载 |
| **DES 事件循环吞吐** | V8 JIT 对 TypedArray + 单态对象池优化极佳，实测 4 叉堆 DES 可达 **1.5M – 2.5M 事件/秒** | Go WASM 单线程受限于非原生栈切换与 GC 屏障，跑密集小对象指针堆反而比 V8 JIT 慢 1.5–2× |
| **与第二层 Go 代码耦合** | 第二期按需懒加载 Yaegi WASM 进同一 Worker，双方在同线程内通过线性内存同步调用（§11.1） | 虽在同二进制内，但解释用户 Go 代码仍需嵌 Yaegi，无实质优势 |
| **调试与前后端同构** | 浏览器 DevTools 直接断点调试、火焰图剖析；Node.js 直接 `import` 同一份 TS 源码跑 CI 平衡回归（07 §9）与三期服务端复核 | WASM 内核在浏览器内调试困难，堆栈不直观 |

### 14.2 性能预算表（硬指标，在中端笔记本 M1 / i5-1135G7 单核 Worker 上考核）

| 维度 | 硬上限 / 预算值 | 依据与裕度计算 |
| :--- | :--- | :--- |
| **单关组件节点数** | $\le 64$ 个实例（同构无状态组 `count` 最多展开为 16 台独立排队实例） | 第一章至第十章典型架构为 5–25 个节点，64 节点留足 2.5× 余量 |
| **单关模拟请求峰值** | **$\le 20,000\text{ req/s}$**，60 秒平均 $\le 10,000\text{ req/s}$ | 60 秒总请求数 $\le 6\times 10^5$；更高名义 QPS 使用 `displayScale`（§6.3） |
| **单次 60s 运行总事件数** | **$\le 5\times 10^6$ 个事件**（常态 $1.5\times 10^6 \sim 3.5\times 10^6$） | 每请求平均 6–10 个事件（命中缓存 6 个，穿透到 DB 10 个） |
| **内核事件处理吞吐** | **$\ge 1.5\times 10^6$ 事件/秒**（纯 TS 内核） | 单事件平均预算 $\le 650\text{ ns}$（4 叉堆 pop/push $\approx 180\text{ ns}$ + 状态机更新 $\approx 300\text{ ns}$ + 指标/检查器 $\approx 150\text{ ns}$） |
| **单种子 60s 判题墙钟耗时** | **$\le 2.5\text{ s}$**（目标均值 $1.2\text{ s}$） | $3\times 10^6\text{ events} / (1.8\times 10^6\text{ events/s}) \approx 1.67\text{ s}$ |
| **正式判题（3 种子）总耗时** | **$\le 7.5\text{ s}$**（目标 $\le 4\text{ s}$；支持双 Worker 并行跑两个验证种子压到 **$\le 3\text{ s}$**） | 主种子在主 Worker 跑，两个 `validation` 种子可由备用 Worker 并行计算 |
| **含第二层 Go 插槽的判题耗时** | 附加耗时 **$\le 1.5\text{ s}$ / 种子** | 代码关限制插槽调用 $\le 2\times 10^5$ 次/60s，A 类槽走 Trace 批量模式（§11.3） |
| **Worker 峰值内存占用** | 纯第一层 **$\le 64\text{ MB}$**；加载 Yaegi WASM 后 **$\le 128\text{ MB}$** | LSN 表按 `keyspace.size` 分配（$10^5$ key 仅 $0.8\text{ MB}$/节点）+ 事件对象池（$65536$ 槽 $\approx 4\text{ MB}$）+ 检查点（$\le 15\text{ MB}$） |
| **主线程 UI 帧率** | 试跑与判题期间恒定 **$60\text{ FPS}$**（主线程每帧耗时 $\le 4\text{ ms}$） | 模拟 100% 在 Worker 内运行；Worker→主线程以 `30 Hz` 发送双缓冲 `Float32Array` 视图快照 |

### 14.3 热路径工程保障

1. **零 GC 事件池与请求池**：预分配固定大小的 Ring / FreeList 结构体数组（SoA，Struct of Arrays）：事件堆 `tUs: Float64Array`、`clsAndType: Uint32Array`、`seq: Float64Array`、`payloadIdx: Int32Array`。模拟主循环内**零 `new Object()`、零闭包创建**，彻底消除 V8 Major GC 停顿。
2. **4 叉最小堆（4-ary Heap）**：相比二叉树堆，4 叉堆缓存局部性更好，比较次数减少约 25%，且键比较直接内联为 `tA < tB || (tA === tB && (clsA < clsB || (clsA === clsB && seqA < seqB)))`。
3. **排队论解析解回归基准（CI 门禁）**：引擎内置一套解析解单元测试——单节点 M/M/1/K 与 M/D/1 在 $\rho \in \{0.5, 0.8, 0.95\}$ 下跑 1,000 秒虚拟时间，统计出的平均等待时间与丢包率必须落在排队论精确解析解的 $\pm 3\%$ 以内；Zipf(1.0) 下容量为 $C$ 的 LRU 缓存稳态命中率必须与 Che 近似公式偏差 $< 2\%$。

---

## 15. 对现有 `works/raft/` 四协议引擎的复用与迁移评估

我们对现有仓库中的 `works/raft/raftEngine.js`（509 行，Raft 协议）与 `works/raft/protocols.js`（805 行，含 Paxos 270 行、PBFT 265 行、Gossip 260 行）进行了逐行代码审计。

### 15.1 现有代码诊断：能复用什么、不能复用什么

| 审计项 | 现有 `works/raft/` 实现现状 | 为什么不能直接作为新模拟器内核 | 处置结论 |
| :--- | :--- | :--- | :--- |
| **时间与推进模型** | 基于 `requestAnimationFrame` 的 `step(dt)` 固定步长推进；网络包靠 `pkt.progress += dt / pkt.duration` 每帧移动，当 `progress >= 1` 时交付（`raftEngine.js:341-354`） | 1. 交付时刻受帧率 `dt` 量化影响，高 QPS 下每步扫全量 `packets[]` 为 $O(N_{\text{Step}} \times N_{\text{Pkt}})$；<br/>2. 网络延迟写死为动画时长 `duration: 0.42s` | **废弃固定步长驱动**，重写为 §2 的微秒级 DES 事件堆 |
| **随机性与确定性** | 全程直接调用 `Math.random()`（如 `raftEngine.js:15` 选举超时、`protocols.js:478` PBFT 火花粒子、`protocols.js:704` Gossip Fisher-Yates 扇出目标抽样） | 无种子、不可复现、无法做判题与确定性回放 | **全部替换**为 §3.2 的分流确定性 PRNG（`xoshiro128**`） |
| **渲染状态与模型耦合** | 节点结构体里直接混写 `x, y, pulse, commitFlash` 等 Canvas 动画衰减字段（`raftEngine.js:53-56`），还在引擎内生成视觉火花数组 `sparks[]` | 违反“内核无 UI 依赖”，无法在 Node.js 跑无头回归，也破坏检查点序列化 | **剥离全部视觉字段**，归还给 06 的画布渲染层 |
| **网络分区模型** | 硬编码二元分区 `node.partition = 0 \| 1`（`S1,S2` 固定为 0，`S3..S5` 固定为 1），包飞到一半停在 `blockedAt: 0.48`（`raftEngine.js:89, 345`） | 无法表达非对称分区（A→B 通、B→A 断）、单节点隔离或跨机房延迟矩阵 | **升级为 §5.3 的有向选择器分区表** |
| **协议核心状态机逻辑** | 1. **Raft**：`becomeFollower / Candidate / Leader`、`RequestVote` 日志新旧比较（`upToDate`）、`AppendEntries` 冲突回退（`nextIndex`）与多数派 `commitIndex` 推进（且正确遵守了“只提交当前 term 日志”的 Figure 8 规则，`raftEngine.js:295-309`）；<br/>2. **Paxos**：Phase 1a/1b `promisedBallot`、Phase 2a/2b `acceptedBallot/Val`、发现更高提案时采纳 `highestAccepted`、双 Proposer 活锁演示（`protocols.js:88-265`）；<br/>3. **PBFT**：`PRE-PREPARE → PREPARE(2f) → COMMIT(2f+1)` 三阶段状态机、拜占庭节点发送矛盾值伪造投票、View Change 主节点轮换（`protocols.js:330-610`）；<br/>4. **Gossip**：Push 流言传染（`spreadRound`）、基于版本号的冲突收敛（`deliverPacket`）、轮次与极端宕机容错统计（`protocols.js:615-805`） | **协议状态转移逻辑清晰、边界条件正确、教学还原度高**（特别是 Raft Figure 8、Paxos 活锁、PBFT $3f+1$ 容错与 $N^2$ 消息爆炸、Gossip 对数轮收敛） | **核心状态机逻辑 100% 保留并迁移**（约占原代码 35% 的纯逻辑部分） |

### 15.2 迁移路线与三重新角色

现有四协议代码在迁移为 TypeScript + DES 事件驱动后，将在产品中承担三个关键角色（对应 05 §2 第 6 章「达成一致」与第 4 章「主库挂了」）：

1. **第一层内置协议组件（Macro 组件内核）**：
   - 将 `raftEngine.js` 与 `protocols.js` 的 `handlePacket / onTimer` 纯化为标准 DES 组件处理器：`consensus.raft`、`consensus.paxos`、`consensus.pbft`、`replication.gossip`。
   - 原先的 `node.electionElapsed += dt` 改为调用 DES 的 `scheduleTimer(now + electionTimeoutUs, "ELECTION_TIMEOUT")`；原先的 `sendPacket(from, to, type, payload)` 改为调用 §5.1 的网络层 `net.send(from, to, msg)`。
   - **直接支撑扩容悖论关卡**：原 `protocols.js` 中 PBFT 的 `rpcCount` 统计与 Raft 的 Leader 广播直接接入 §4.1 的 CPU 并发槽与网络带宽排队——当玩家在“达成一致”章节把 Raft 节点从 3 台加到 9 台、或把 PBFT 节点从 4 台加到 10 台时，无需写一行额外脚本，RPC 消息风暴会自然吃满 Leader CPU 并拉爆写入 p99。
2. **第二层 Go 代码关的黄金参考实现（Golden Reference & Oracle）**：
   - 在第 6 章的 Go 代码支线（如手写 Raft `HandleRequestVote` / `HandleAppendEntries`）中，迁移后的 TS 版 Raft 状态机作为**确定性差分测试预言机（Differential Oracle）**，与学生的 Go 实现跑同一组随机分区剧本比对状态安全性。
3. **复盘日志模板资产平移**：
   - 现有代码中精心编写的中文事件日志（如 `"[冲突回滚] S2 在 idx=#3 发现任期冲突，截断并覆写新日志"`、`"[活锁冲突] S1 与 S2 交替抬高提案号互相抢占，没有任何值达成多数派"`）将提炼为 07 `failures[].recap` 与 §13.2 `keyEvents[].tag` 的标准文案词库（去除所有 emoji 后复用）。

---

## 16. 开放问题（Open Questions）

| 编号 | 问题 | 备选方案与当前倾向 | 涉及模块 / 决策人 |
| :--- | :--- | :--- | :--- |
| **03-Q1** | **超出 `20k req/s` 的高吞吐关卡采用“纯显示倍率 `displayScale`”还是“带权重的超级请求（Weighted Super-Requests）”？** | - **方案 A（当前第一期采用）**：纯显示倍率 `displayScale: 10`（引擎跑 5k req/s、容量设 1k req/s，UI 显示 50k 与 10k）。优点：排队论尾延迟与抖动 100% 真实；缺点：关卡作者配表时需除以倍率。<br/>- **方案 B**：每个模拟事件代表 `weight = 10` 个合并请求，消耗 10 个并发槽。缺点：改变了泊松到达的方差，小并发槽节点上排队抖动失真。<br/>*建议*：第一、二期坚持方案 A；在 07 关卡构建工具中提供语法糖自动按 `displayScale` 缩放显示文本。 | `03` / `05` / `07` |
| **03-Q2** | **Yaegi WASM 在低端轻薄本 / iPad Safari 上的初始化耗时与内存基线是否达标？** | 04 预估单个 Yaegi WASM 实例堆内存约 40–60 MB。需在第一期开发启动前用包含 1-S1（LRU）和第 6 章（Raft 5 节点）的 PoC 实测：<br/>- 若冷启动编译+初始化 $\le 800\text{ ms}$ 且单次 60s 判题附加耗时 $\le 1.5\text{ s}$，正式锁定纯浏览器 Yaegi 方案；<br/>- 若超出预算，第一期彩蛋关先用预编译 TinyGo WASM + JS 语法子集校验过渡，第二期启用 04/07 的 Plan B（无状态 `go build` 编译容器）。 | `03` / `04` / `07` |
| **03-Q3** | **自动扩缩容（Auto-Scaling）是否进入第一期组件库？** | 自动扩缩容需要建模“指标采集窗口（15s）+ 机器冷启动（20s）”，非常适合演示“面对 2 秒瞬时流量尖峰时自动扩缩容由于启动滞后完全救不了场”的教学点。但第一期 6 关（05 §3）暂未用到自动扩缩容。*建议*：内核在 §2.1 保留自调度控制回路钩子，组件在第二期（第 9 章「别人出事时」）正式开放。 | `03` / `05` / `02` |
| **03-Q4** | **引擎版本升级后的历史回放兼容窗口保留几个版本？** | 03 §3.4 建议按 chunk 懒加载保留最近 2 个次版本的引擎以精确回放旧存档；07 §2.5 倾向于客户端不保留旧引擎、仅在版本不同时用新引擎重跑并提示可能存在微小差异，服务端保留最近 2 个大版本用于排行榜复核。*建议*：采纳 07 方案以保持前端构建极简，客户端只打包当前 `engineVersion`，回放旧记录时重跑并校对 `runHash`。 | `03` / `07` |
