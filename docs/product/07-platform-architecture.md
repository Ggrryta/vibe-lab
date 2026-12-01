# 07 · 平台与技术架构

> 负责人：platform-architect　|　状态：初稿 v0.1　|　评审：reviewer-tech
>
> 本文回答“东西放在哪、数据长什么样、怎么生产、怎么上线、旧仓库怎么迁”。
> 边界：模拟器内部模型、指标与失败码、不变量检查器、确定性实现 → **03**；Go 代码的执行方式、ABI、判题 → **04**；评分公式、价格表、参考线算法 → **02**；关卡流程、评级展示、提示规则 → **01**；第一章具体关卡与数值 → **05**；全部界面 → **06**；术语以 **00** 术语表为准。
> 本文只**引用**上述文档定义的枚举与数值，不重新定义。

### 对齐记录

| 对齐对象 | 内容 | 板上记录 | 状态 |
| :--- | :--- | :--- | :--- |
| game-designer（01） | 关卡图节点类型 `main/branch/side/code/boss`；seeds `{main, validation[2]}`；`start.evolutionPatch`、`budgetCarry=false`；按失败码分链的提示 + `anchor`；失败铭牌 `tag`；工具箱 `revealOn`；“看入门参考解”出口（判题失败 ≥3 次、评级封顶入门）；存档 `ArchitectureSnapshot` / `LevelProgress` | #34 #35 | 已采纳 |
| sim-architect（03） | traffic/fault/invariant kind、指标名、节点 params 字段名全部以 03 为准，07 只引用；新增顶层 `sim{}`；traffic 用分段曲线 + 会话脚本；fault 支持 `window` 与选择器；`RunResult` 结构；`codeBranch.slotId` | #38 | 已采纳 |
| go-layer-architect（04） | Go 执行 = Yaegi 编译为 wasm、浏览器 Worker 内执行，**一、二期不需要后端编译服务**；三期服务端用同一判题核心重判；Plan B = 服务端 `go build` → wasip1 wasm 回浏览器；`codeBranch` 字段表 | #39 #40 | 已采纳 |
| economy-designer（02） | `scoring.formulaId: "score.v1"`；`references` 含 4 条线 `bruteForce`（平推线，只展示不计分，可能为 `null`）+ `entry` + `senior` + `extreme`，每条带 `{design, metrics:{costUsd,p99Ms,badRatio,composite}, expect?}`；编译期生成 `anchors` 与 `moneyCurve`（供结算页“钱解决不了”图） | #46 #47 | 已采纳 |
| curriculum-designer（05） | 第一章 6 小关拓扑 `1-1 → 1-2 → {1-3A \| 1-3B} → 1-4 → 1-5 Boss`；Go 支线挂在 1-2(LRU)、1-3A(singleflight)、1-5(读路由)；价格表与 02 对齐 | #41 #47 | 已采纳 |
| product-lead（00） | 术语表 Schema 标识符统一（`layer: "macro"\|"micro"`、`inherit`、`initialArch`、`refs`、`failRecaps`、`hints`、`codeBranch`）；成功指标 V1 口径与 9 个埋点事件字段（00 §7.2/§7.4） | #49 #51 | 已采纳 |

---

## 1. 平台设计原则

1. **内容即数据**：章节、关卡、组件目录、标准存档、参考方案全部是版本化的数据文件。新增一关 = 新增一个目录，不改一行引擎代码。引擎代码里出现关卡 id 视为缺陷。
2. **确定性是平台的地基**：同一个 `(关卡版本, 引擎版本, 组件目录版本, 设计, 种子)` 五元组，在任何浏览器、Node CLI、三期服务端上必须产出逐位相同的 `RunResult`（实现见 03）。平台因此获得三件事：回放不存事件流只存五元组；内容回归测试可以在 CI 里跑；三期排行榜可以服务端复算防作弊。
3. **本地优先**：第一、二期没有账号、没有业务后端，断网可玩，存档在浏览器里。唯一的网络依赖是**匿名遥测上报**（可关闭、失败不影响游戏）。
4. **纯核心、薄外壳**：模拟器、评分、Schema 校验、存档迁移是不依赖 DOM 的纯 TypeScript 模块，浏览器 / Worker / Node CLI / 三期复核服务共用同一份代码。
5. **先省后花**：第一期只上静态托管 + 一个遥测函数，月成本目标 < $20。后端只在三期、且只为“必须有服务器才能做的事”（跨玩家聚合、分享、排行榜、账号）而建。

---

## 2. 系统架构

### 2.1 第一期（第一层 · 纯前端）

```mermaid
flowchart LR
  subgraph Browser["浏览器（单页应用 SPA）"]
    direction TB
    Shell["App Shell<br/>路由 / 设置 / 设计系统"]
    World["世界地图<br/>three.js（懒加载）"]
    Chapter["章节关卡图"]
    Bench["关卡工作台<br/>画布 / 工具箱 / 检查器 / 预算条 / 运行控制"]
    Settle["结算 / 失败复盘 / 回放"]
    Content["内容加载器<br/>章节·关卡·组件目录 JSON"]
    Score["评分模块（02 公式）"]
    Save["存档仓库<br/>IndexedDB"]
    Tele["遥测队列"]
    subgraph Worker["Web Worker"]
      Sim["模拟引擎（03）<br/>确定性 · 纯 TS"]
    end
    Shell --> World --> Chapter --> Bench --> Settle
    Bench -- "run / control" --> Sim
    Sim -- "frame / result" --> Bench
    Content --> Bench
    Settle --> Score
    Bench --> Save
    Settle --> Save
    Bench --> Tele
  end
  CDN["静态托管 + CDN<br/>HTML/JS/关卡 JSON"] --> Browser
  Tele -- "批量 POST（可关闭）" --> Ingest["遥测接收函数<br/>Serverless + SQL 存储"]
```

- 所有关卡在构建时由 YAML 编译为 JSON，随站点一起发布到 CDN。
- 第一期允许的“写代码彩蛋关”（1–2 个）同样走第二期的浏览器内 Go 执行通道，只是提前上线一个插槽（见 2.2）。若 04 的 Yaegi-wasm PoC 未通过，第一期彩蛋关**砍掉**，不为它引入后端。

### 2.2 第二期（开放第二层 · Go 实现）

```mermaid
flowchart LR
  subgraph Browser["浏览器"]
    Bench["关卡工作台"] --> Editor["Go 编辑器<br/>CodeMirror 6（懒加载）"]
    subgraph SimWorker["模拟 Worker"]
      Sim["模拟引擎（03）"]
      GoRT["Go 运行时（04）<br/>Yaegi → wasm，懒加载"]
      Sim -- "插槽同步调用<br/>trace / lockstep" --> GoRT
    end
    Editor -- "源码 + 运行指令" --> SimWorker
    SimWorker -- "单测结果 / RunResult" --> Editor
  end
  CDN["CDN<br/>新增：Go 运行时 wasm、代码关模板与公开测试"] --> Browser
  PlanB["Plan B（仅当 PoC 失败）<br/>无状态编译服务<br/>go build → wasip1 wasm"] -. "源码哈希 → wasm 产物" .-> Browser
```

- Go 运行时与模拟器在**同一个 Worker** 内同步调用（03 §11 / 04 §5），避免跨线程消息往返破坏确定性与性能。
- Go 运行时 wasm 体积预计数 MB 级（以 04 PoC 实测为准），只在首次打开第二层时下载，之后由 HTTP 缓存 + Service Worker 缓存。
- **Plan B 的平台约束**（如启用）：编译服务无状态、按 `sha256(源码 + 工具链版本)` 缓存产物到对象存储；单次编译限时 10 s、内存 512 MB、禁网络、gVisor/Firecracker 沙箱；按 installId + IP 限流 20 次/分钟。产物回到浏览器执行，确定性与离线回放不受影响（编译过的产物缓存在本地）。

### 2.3 第三期（社区 · 后端上线）

```mermaid
flowchart LR
  subgraph Client["浏览器（仍然本地优先）"]
    App["SPA"] --> LocalDB["IndexedDB"]
  end
  App -- "HTTPS / JSON" --> API["API 服务（Go）<br/>账号 · 同步 · 分享 · 榜单查询"]
  API --> PG[("PostgreSQL<br/>用户 · 设计 · 已验证运行 · 分享")]
  API --> OBJ[("对象存储<br/>设计体 · 代码体 · 构建产物")]
  API -- "复核任务" --> Q["任务队列"]
  Q --> Verifier["复核 Worker（Node）<br/>同一份模拟引擎 + Go 运行时<br/>无状态 · 可横向扩"]
  Verifier --> PG
  Agg["聚合任务（定时）<br/>分布图直方图 · 榜单快照"] --> PG
  PG --> Agg
  API --> CDNCache["CDN 缓存<br/>分布图 / 榜单 / 分享页 JSON"]
  App -- "遥测" --> Ingest["遥测接收（沿用一期）"]
```

- API 用 Go（团队栈与产品主题一致）；复核 Worker 用 Node，因为它必须运行与浏览器**同一份** TS 模拟引擎——这是“确定性复算”成立的前提，不允许用 Go 重写一份模拟器。
- 第三期的一切后端能力都是**可选增强**：后端宕机时，游戏退化为第一期形态（本地存档、设计者参考线），不影响闯关。

### 2.4 一次“运行”的数据流

```mermaid
sequenceDiagram
  participant P as 玩家
  participant B as 工作台（主线程）
  participant W as 模拟 Worker
  participant S as 存档（IndexedDB）
  participant T as 遥测队列
  P->>B: 点击「正式判题」
  B->>B: 部署校验（工具箱 / 硬预算 / 连线合法性）
  B->>T: run_start
  B->>W: run{mode: judge, design, seeds: [main, v1, v2]}
  W-->>B: frame（主种子，20 Hz，用于可视化，可 4x/16x）
  W-->>B: result[main]
  W-->>B: result[v1], result[v2]（无可视化，全速）
  B->>B: 通关判定（01）+ 评分（02 公式）
  B->>S: 写入 Run（不可变）+ 更新 LevelProgress 缓存
  B->>T: run_end（成本、预算比、三维、失败码）
  alt 通过
    B->>P: 结算页（评级 + 参考线定位）
  else 失败
    B->>P: 失败复盘一句话 + 跳到 firstFailAt 的回放
  end
```

回放不读存档里的事件流：Worker 用同一五元组重跑，并按 03 定义的检查点（keyframe）支持拖动时间轴。

### 2.5 版本元组与确定性边界

| 版本号 | 含义 | 何时递增 | 影响 |
| :--- | :--- | :--- | :--- |
| `schemaVersion` | Level/Chapter/Design Schema 结构版本 | 字段增删改 | 构建期迁移脚本统一升级内容文件 |
| `engineVersion` | 模拟引擎（03）语义版本 | 任何改变输出的引擎改动 | 旧 Run 的回放需用旧引擎或标记“不可精确回放” |
| `catalogVersion` | 组件目录（性能/价格，来自 02/03） | 任何数值改动 | 同上；触发全量平衡回归 |
| `level.version.major` | 关卡平衡大版本 | 改流量、约束、预算、参考线 | 旧成绩标记“旧版本”，不参与比较与榜单 |
| `level.version.minor` | 关卡文案小版本 | 改需求单、提示、复盘文案 | 不影响成绩 |
| `toolchainVersion` | Go 运行时版本（04） | 升级 Yaegi 或插桩计费表 | 代码关成绩同 `major` 处理 |

- 每个 Run 记录完整版本元组。回放时如果当前站点版本与 Run 不一致：`minor` 不同照常回放；其他不同则提示“该记录来自旧版本，结果可能不同”，并用当前版本重跑（不保留旧引擎）。第三期复核 Worker 按版本元组路由，**保留最近 2 个引擎大版本**的复核能力。
- 引擎与目录的版本号由 CI 自动注入构建产物，不允许手写。

---

## 3. 内容数据模型总览

### 3.1 内容对象与关系

```mermaid
erDiagram
  CATALOG ||--o{ COMPONENT_TYPE : "定义"
  COMPONENT_TYPE ||--o{ TIER : "规格（性能 03 / 价格 02）"
  CHAPTER ||--|{ GRAPH_NODE : "关卡图节点"
  GRAPH_NODE ||--|| LEVEL : "指向"
  GRAPH_NODE }o--o{ GRAPH_NODE : "边（串联/分支/支线）"
  LEVEL ||--|| DESIGN : "initial / standard 存档"
  LEVEL ||--|{ SOLUTION : "参考方案 entry/senior/extreme"
  LEVEL ||--o{ PROBE : "探针方案（预期失败/预期变差）"
  LEVEL ||--o{ CODE_BRANCH : "第二层支线引用"
  LEVEL ||--o{ VARIANT : "挑战变体（覆盖补丁）"
  SOLUTION ||--|| DESIGN : "是一个设计"
  PROBE ||--|| DESIGN : "是一个设计"
```

- **Design（设计）** 是全平台唯一的“架构快照”格式：关卡初始架构、标准存档、参考方案、探针方案、玩家存档、分享方案全部用它（§4.3）。一种格式意味着：玩家方案可以直接拿去跑回归、参考方案可以直接加载进工作台、分享就是传一个 Design。
- **Catalog（组件目录）** 是独立版本化的数据：组件类型、端口、参数 schema、规格档位。性能字段的**语义**由 03 定义、**数值**由 02 给出（#38），07 只定文件格式（§6）。

### 3.2 仓库内容目录

```
content/
  catalog/
    components.yaml          组件类型、参数 schema、规格档位（性能 + 月价格）
    pricing-meta.yaml        跨机房流量、存储等计价项（02）
  chapters/
    ch1/
      chapter.yaml           章节元信息 + 关卡图 + 世界地图星座布局
      levels/
        stale-read/          一个目录 = 一关；目录名 = 关卡 slug（稳定，不随顺序改）
          level.yaml         关卡定义（§4）
          designs/
            initial.yaml     初始架构（fresh 开局）
            standard.yaml    标准存档（串联关“从标准存档开始”）
            ref-entry.yaml   入门参考方案
            ref-senior.yaml  资深参考方案
            ref-extreme.yaml 极限参考方案
            probe-*.yaml     探针方案（用于平衡回归，见 §11）
          golden.json        平衡回归基线（工具生成，提交入库）
  code/                      第二层代码支线资产（04 定义内部结构）
    ch1-lru/ template.go  tests.visible.json  ...
schema/
  level.schema.json  chapter.schema.json  design.schema.json  catalog.schema.json
```

- 作者写 YAML（可注释、多行中文友好），构建期编译为 JSON 并校验；**运行时只读 JSON**，不打包 YAML 解析器。
- JSON Schema 是**唯一真源**：由它生成 TS 类型（`json-schema-to-typescript`），同时供 VS Code 的 YAML 插件做自动补全与实时报错。

### 3.3 通用约定

| 约定 | 规则 |
| :--- | :--- |
| id | 小写 slug，`[a-z0-9-]`；关卡全局 id = `<chapterId>.<levelSlug>`，如 `ch1.stale-read`。**id 永不改名**，显示编号（“1-5”）放在章节文件里 |
| 时间单位 | 模拟时间轴用秒（`at`, `durationSec`）；延迟用毫秒（`*Ms`） |
| 金额 | 整数美元/月（`monthlyUsd`），唯一货币（_context §五） |
| 流量 | QPS（每秒请求数），整数 |
| 比例 | 0–1 小数 |
| 枚举 | 组件类型、params 字段、traffic/fault/invariant kind、指标名、失败码：**以 03 为准**；评分 profile：**以 02 为准**；插槽与代码关字段：**以 04 为准** |
| 文本 | 只允许出现在 `brief`、`failures[].recap`、`failures[].hints`、`tag`、`title` 这几个字段（“不写文章”在 Schema 层强制，见 §11.2 lint 规则） |

---

## 4. 关卡数据格式（Level Schema）

一关由 `level.yaml` + `designs/*.yaml` 完整定义，引擎读入后无需任何关卡专属代码。

### 4.1 顶层结构

| 字段 | 类型 | 必填 | 说明 | 字段需求来源 |
| :--- | :--- | :--- | :--- | :--- |
| `schemaVersion` | int | 是 | Level Schema 版本（§2.5） | 07 |
| `id` | string | 是 | 全局唯一 id，`ch1.stale-read` | 07 |
| `version` | `{major:int, minor:int}` | 是 | 关卡版本（§2.5） | 07 |
| `meta` | object | 是 | 元信息（4.1.1） | 00/05 |
| `brief` | object | 是 | 需求单（4.1.2） | 01 |
| `start` | object | 是 | 开局与架构继承（4.1.3） | 01 |
| `toolbox` | object | 是 | 可用组件与逐步解锁（4.1.4） | 01 |
| `sim` | object | 是 | 模拟设置（4.1.5） | 03 |
| `traffic` | array | 是 | 流量编排（4.1.6） | 03/05 |
| `faults` | array | 否 | 故障编排（4.1.7） | 03/05 |
| `constraints` | object | 是 | 约束：SLO + 不变量 + 关卡专属容量约束（4.1.8） | 01/03 |
| `budget` | object | 是 | 预算（4.1.9） | 02 |
| `references` | object | 是 | 三条参考线与参考方案（4.1.10） | 02 |
| `scoring` | object | 是 | 评分 profile 引用（4.1.11） | 02 |
| `failures` | array | 是 | 失败码 → 铭牌 / 复盘 / 分级提示（4.1.12） | 01/03 |
| `referenceReveal` | object | 否 | “看入门参考解”出口（4.1.13） | 01 |
| `codeBranches` | array | 否 | 第二层代码支线引用（4.1.14） | 04 |
| `variants` | array | 否 | 挑战变体（4.1.15） | 01/02 |
| `probes` | array | 否 | 平衡回归探针（4.1.16，玩家不可见） | 07 |

所属章节与关卡图位置**不写在关卡文件里**，由 `chapter.yaml` 引用关卡 id（§5）。这样同一关可被移动或复用，关卡文件不知道自己在图上的位置。

#### 4.1.1 `meta`

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `title` | string ≤ 12 字 | 关卡名，如“读到过去” |
| `estMinutes` | int | 预计时长，必须 5–15（_context §二）；超出时 lint 警告 |
| `problemClass` | `capacity \| correctness \| scalingParadox` | 问题三分类（00 术语表），决定结算的标志性反馈（06）与自动探针（§11.3） |
| `concepts` | string[] | 知识点 id，引用 05 知识图谱 |
| `ddia` | `[{chapter:int, section?:string}]` | DDIA 章节，结算页展示 |
| `interview` | `[{q:string, tag?:string}]` | 对应真实面试题，结算页展示 |
| `layer` | `"macro" \| "micro"` | 第一层（搭架构）或第二层（写 Go）关卡（00 §11.1） |

#### 4.1.2 `brief`（需求单）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `lines` | string[]，1–3 条，每条 ≤ 40 字 | 需求单原文（01 写法规范）。lint：> 3 行或 > 40 字报错 |
| `targets` | `[{label, metric, op, value}]` | 需求单下方的“目标铭牌”，由约束自动生成也可手写覆盖（例：`读 5000 QPS`、`p99 < 50ms`、`读己之写违例 = 0`） |

#### 4.1.3 `start`（开局与继承）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `options` | `("fresh" \| "inherit" \| "standard")[]` | 开局可选项。主线首关只有 `fresh`；串联关为 `[inherit, standard]`（01：“继续用我的系统 / 从标准存档开始”） |
| `default` | 同上 | 默认选中项；玩家无可继承存档时自动回落到 `standard` |
| `initial` | path | `fresh` 时加载的 Design（通常 `designs/initial.yaml`） |
| `standard` | path | 标准存档 Design |
| `inheritFrom` | string[] | 可继承的前驱关 id。汇合关（如 Boss）列出多个前驱，玩家在开局选来源 |
| `evolutionPatch` | Op[] | 继承后叠加的变更（4.2 选择器 + 4.1.3a 操作表）。**也会作用于标准存档**，保证两条入口看到同一组新变化 |
| `onIncompatible` | `block \| autoFix` | 继承的设计违反本关工具箱时：`block`=标红，部署校验不通过，需玩家改或换标准存档；`autoFix`=按 patch 规则自动替换并提示 |
| `budgetCarry` | const `false` | 预算不跨关继承（_context §五）。字段存在只为显式表达，Schema 中为常量 |

**4.1.3a evolutionPatch 操作表**

| op | 参数 | 语义 | 例 |
| :--- | :--- | :--- | :--- |
| `ensureNode` | `node`（Design 节点片段）, `if: missing(selector)` | 若选择器无匹配则加入节点 | 保证存在客户端入口 |
| `replaceLocked` | `node` | 用本关定义覆盖同 id 的锁定节点（如客户端、外部依赖） | 客户端节点改为带会话的版本 |
| `setParam` | `target`（选择器）, `path`, `value` | 设置参数 | 把所有副本复制方式设为 `async` |
| `lock` / `unlock` | `target` | 锁定/解锁节点或参数，锁定的玩家不能删改 | 锁定主库规格 |
| `forbidType` | `type`, `replaceWith?` | 本关禁止某类型；配合 `onIncompatible` | — |
| `annotate` | `target`, `badge` | 在画布上给节点打铭牌（无文字说明，只是名称），用于提示“这里是新问题出现的位置” | — |

流量、故障、约束的新变化**不需要** patch：它们本来就属于关卡定义本身，不属于设计。

#### 4.1.4 `toolbox`（可用组件）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `base` | `ToolItem[]` | 开局即可用 |
| `unlocks` | `ToolItem[]` | 有条件出现（“痛点先于工具”，01） |
| `ToolItem.type` | string | 组件类型（03/catalog），或参数开关 `param:<type>.<path>`（如 `param:db.replication.mode`） |
| `ToolItem.tiers` | string[] | 允许的规格档位（缺省=目录全部档位） |
| `ToolItem.max` | int | 本关该类型最大数量（含 `count` 展开后）；缺省不限 |
| `ToolItem.values` | any[] | 参数开关允许的取值 |
| `ToolItem.revealOn` | `always \| firstRun \| firstFail:<failCode>` | 出现时机（01 #35）。`firstFail:` 让工具在玩家第一次撞上某失败后才出现 |

#### 4.1.5 `sim`

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `engine` | semver range | 兼容的引擎版本，如 `^1.0`（不匹配时构建失败） |
| `durationSec` | int | 判题时长，默认 60 |
| `warmupSec` | int | 预热期，此期间不计入 SLO 统计窗口 `steady` |
| `seeds` | `{main:int, validation:[int,int]}` | 主种子用于试跑与判题首跑；两个验证种子判题时追加，三个全过才算通关（01 #34） |
| `regions` | string[] | 可用机房（多机房章节用），默认 `["r1"]` |
| `netOverrides` | object[] | 关卡专属网络参数覆盖（字段 03 定义） |

#### 4.1.6 `traffic[]`（流量编排，字段语义 03 §5）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | string | 流量源 id |
| `source` | 选择器 | 从哪个入口节点发出（通常锁定的 `client` 节点） |
| `arrival` | `poisson \| bursty` | 到达过程 |
| `segments` | `[{from, to, shape: const\|ramp\|sine\|spike\|step, qps, qpsTo?, period?}]` | 分段 QPS 曲线，`from/to` 为秒 |
| `mix` | `[{endpoint, ratio}]` | 端点混合（读/写/其他，端点名 03 定义） |
| `keyspace` | `{size, dist: uniform\|zipf\|hotset, s?, hot?:[{at, key, share}]}` | key 分布，`hot` 可在某时刻注入热点 key（明星热搜） |
| `sessions` | `{count, writeThenReadProb, readDelayMs:[min,max]}` | 会话脚本；“读己之写”违例只能由会话产生（03 #38） |
| `client` | `{timeoutMs, retries, backoff}` | 客户端超时与重试（重试风暴关卡用） |

#### 4.1.7 `faults[]`（故障编排，kind 由 03 §7 定义）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | string | 故障 id（复盘与回放标注用） |
| `kind` | string | 如 `replicationLag`、`nodeCrash`、`cacheMassExpire`、`networkPartition`… |
| `at` / `window` | number / `[t1,t2]` | 固定时刻，或在窗口内由种子确定性随机取一个时刻（防背答案） |
| `durationSec` | number | 持续时长；缺省=瞬时 |
| `target` | 选择器（4.2） | 触发时刻确定性解析 |
| `params` | object | kind 专属参数；数值可为分布 `{dist: uniform\|normal, min, max}`，由种子采样 |

#### 4.1.8 `constraints`

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `slo` | `[{id, metric, op, value, window: steady\|all\|[t1,t2]}]` | 例：`latency.p99Ms <= 50`、`reliability.availability >= 0.999`。指标名 = 03 §9 |
| `invariants` | `[{id, kind, scope?, maxViolations}]` | 例：`readYourWrites, maxViolations: 0`。kind = 03 检查器 |
| `limits` | `[{id, metric, target(选择器), op, value}]` | 关卡专属的局部约束，例：主库读 QPS ≤ 1000 |
| `pass` | `{allSeeds: true, hardBudget: bool}` | 通关线 = 上面全部约束在所有种子上满足 + （硬预算关）成本 ≤ 预算（01 #34）。**关卡不允许写“必须用某组件”这类规定解法的条件**（00 支柱 P2） |

#### 4.1.9 `budget`

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `mode` | `soft \| hard` | 软预算：超了能过关但评级受限（规则 02）；硬预算：超了部署校验不通过 |
| `monthlyUsd` | int | 预算额度 |
| `showMultiplier` | bool，默认 true | 结算显示“你花了资深参考方案的 N 倍” |

#### 4.1.10 `references`（参考线，与 02 #46 #47 对齐）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `bruteForce` | `{design: path} \| null` | **平推线**：只加/升级机器的最便宜可过方案（只展示不参与评级锚点）；正确性关或扩容悖论关无法平推时为 `null`（这本身就是关卡教学信号） |
| `entry` / `senior` / `extreme` | `{design: path, label?: string}` | 三条计分参考线（入门 = 预算内最朴素机制解；资深；极限），对应评级档位“入门 / 资深 / 极限”（01/02） |
| `*.metrics` | 工具生成，**作者不手填** | 构建期用三个判题种子跑参考方案（取最差种子，02 #47），生成 `{costUsd, p99Ms, badRatio, composite}` 写入编译产物；同时生成 `anchors` 与 `moneyCurve[]`（不同预算点的违例/延迟曲线，供结算页“钱解决不了”图使用，02/06）。这样价格表或引擎一改，参考线自动重算 |
| `*.expect` | 可选，作者填 | 作者的期望值与容差，如 `{costUsd: 590, tol: 0.1}`；回归时与生成值比对，偏离即 CI 报警（§11.4） |

`problemClass: correctness` 的关卡（05：1-5 “不以钱区分”）三条参考线的成本可以相同，差别体现在 p99 / 坏请求率 / 复杂度上；Schema 不强制三条线成本递减，只要求 `entry → senior → extreme` 的 `composite` 严格递增（lint），且 `entry.metrics.costUsd <= budget.monthlyUsd`（入门方案必须在预算内，02 #47）。

#### 4.1.11 `scoring`（与 02 #46 #47 对齐）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `formulaId` | string | 02 定义的评分公式 id，默认 `"score.v1"` |
| `weights` | `{cost, latency, reliability}` | 02 允许关卡覆盖的三维权重（缺省用 `score.v1` 默认值） |
| `gates` | object | 评级附加门槛（如资深/极限的单维最低分，由 02 定义默认值） |
| `extraDims` | `[{id, metric, label}]` | 结算页附加展示维度（不进综合分），如“主库读负载” |

#### 4.1.12 `failures[]`（失败码 → 铭牌 / 复盘 / 提示）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `code` | string \| `"*"` | 03 失败码（如 `INV_READ_YOUR_WRITES`、`SLO_P99`、`BUDGET_HARD`、`CODE_PANIC`），`*` 为兜底 |
| `tag` | string ≤ 8 字 | 现象名铭牌，如“读己之写违例”“缓存击穿”（01 #35） |
| `recap` | string ≤ 50 字，支持 `{占位符}` | 失败复盘一句话。占位符取自 03 `RunResult` 的失败上下文（如 `{violations}`、`{lagMs}`、`{node}`、`{t}`），lint 校验占位符必须在该失败码的上下文字段表中 |
| `focus` | `{at: firstFail\|peak\|<秒>, target?: 选择器}` | 回放自动跳转点与镜头聚焦 |
| `hints` | `[{level:1\|2\|3, text ≤ 40 字, anchor?:{kind: node\|link\|metric\|time, ref}}]` | 该失败码的提示链：L1 定位（必须带 anchor 用于高亮）→ L2 机制 → L3 做法（不给参数）（01 #35） |

多个失败同时发生时，展示优先级 = 本数组顺序（作者把“最该先看”的放前面）。

#### 4.1.13 `referenceReveal`

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `afterJudgeFails` | int，默认 3 | 正式判题失败达到次数后出现出口（01 #35） |
| `solution` | `entry` | 只开放入门参考方案 |
| `gradeCap` | 档位名（02） | 使用后本次评级封顶，默认“入门” |

#### 4.1.14 `codeBranches[]`（与 04 #40 #43 对齐）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | string | 代码支线关卡 id（它本身也是关卡图上的 `code` 节点） |
| `slotId` | string | 03 §11 插槽 id（= simHookId） |
| `componentType` | string | 对应第一层组件类型，通关后第一层可切换为“我的实现” |
| `interfaceRef` | string | 如 `cache.Cache@v1` |
| `coupling` | `trace \| lockstep` | 04 两种耦合模式 |
| `templateRef` / `tests.visibleRef` / `tests.hiddenSeedCount` / `refSolutionRef` | path / int | 资产路径（`content/code/*`） |
| `meter` | `{stepNs, gasPerCall, memCapBytes}` | 计量参数（04） |
| `grading` | `{unitGate, scenarioPass, efficiencyTiers}` | 判题规则（04） |
| `engine` | string | 如 `yaegi@x.y`，进入版本元组 `toolchainVersion` |

`code` 类型关卡的完整定义（编辑区、测试格式等）由 04 给出子 Schema，挂在 `level.yaml` 的 `code:` 字段下；07 只保证它与第一层关卡共享 `meta/brief/failures/scoring` 这些通用字段。

#### 4.1.15 `variants[]`（挑战变体）

`{id, title, patch}`：`patch` 是对本关定义的 JSON Merge Patch（RFC 7396），典型用途是硬预算挑战：`{budget: {mode: hard, monthlyUsd: 900}}`。变体在关卡图上不单独占节点，在结算页“再来一次”时可选。变体有独立的进度与成绩。

#### 4.1.16 `probes[]`（平衡回归，玩家不可见）

`{id, design: path, expect: {pass: bool, failCode?: string, scoreBelow?: "entry"|"senior"}}`：作者声明“这个错误方案必须以这个失败码失败”“这个平推方案必须过关但评级低于资深”。CI 逐个验证（§11.4）。

### 4.2 目标选择器（Selector）

故障、约束、patch 都要指向“某个节点”，但串联关里玩家的设计千差万别，节点 id 不可预知。因此除锁定节点外，**一律用语义选择器**，在触发时刻由引擎确定性解析：

| 写法 | 含义 |
| :--- | :--- |
| `{node: "clients"}` | 指定 id（只建议用于锁定节点） |
| `{type: "db"}` | 某类型的全部节点 |
| `{role: "db.replica"}` | 语义角色（角色由拓扑推导：有入向 `replicate` 链路的 db 为 replica；角色表 03 定义） |
| `{role: "leader"}` / `{busiest: "app"}` | 动态角色：当前 leader / 当前负载最高的某类型节点 |
| `{link: {fromRole: "app", toRole: "db.primary"}}` | 链路 |
| `pick: all \| one \| {random: n}` | 匹配多个时的取法；`one`/`random` 用种子派生随机数 |
| `ifNone: skip \| fail` | 无匹配时：跳过该故障（并在开发模式告警），或判为关卡数据错误 |

### 4.3 Design（设计 / 架构快照）Schema

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `schemaVersion` | int | |
| `levelId` | string? | 所属关卡（共享方案必填） |
| `nodes[]` | `{id, type, tier?, count?, region?, params, pos:[x,y], locked?, impl?}` | `count` 用于无状态同构组（如 8 台应用服务器作为一个节点组，画布上显示“×8”）；是否按组还是逐台展开由 03 决定，Schema 两者都支持。`impl` = 第二层“我的实现”引用 `{codeHash}` |
| `links[]` | `{id, from, to, kind: request\|replicate\|publish, params}` | 复制关系用 `replicate` 链路表达，便于可视化；params 如复制方式 `async/semiSync/sync` |
| `rules[]` | `{id, at(选择器), match, action}` | 路由规则（如“写后 N 秒内的会话读主库”），字段 03 定义 |
| `meta` | `{source: player\|standard\|inherited\|reference\|probe\|shared, parentHash?, name?}` | 来源与谱系 |

- **设计哈希**：`designHash = sha256(规范化 JSON(nodes, links, rules))`，规范化 = 键排序、去掉 `pos` 与 `meta`。画布上挪位置不改变哈希；哈希是存档去重、回放、分享、三期复核的键。
- 成本由引擎/评分模块从 Design + Catalog 计算，**Design 里不存钱**。

### 4.4 完整示例：第 1 章 · 1-5 Boss「读到过去」

严格对齐 `05` §3.8（1-5 读到过去）与 `03` §4.4 枚举（`ch1.read-scale` 的下一关 Boss，正确性问题，钱解决不了）。`level.yaml` + `designs/standard.yaml` 如下（`*.metrics`、`anchors`、`moneyCurve` 由构建期 `npm run content:build` 生成写入 `dist/content/ch1.stale-read.json`，源文件中只填 `expect`）：

```yaml
# content/chapters/ch1/levels/stale-read/level.yaml
schemaVersion: 1
id: ch1.stale-read
version: { major: 1, minor: 0 }

meta:
  title: 读到过去
  estMinutes: 12
  problemClass: correctness
  layer: macro
  concepts: [read-your-writes, replication-lag, monotonic-reads]
  ddia:
    - { chapter: 5, section: "Replication Lag / Reading Your Own Writes & Monotonic Reads" }
  interview:
    - { q: "上了主从读写分离，用户刚发完评论刷新却看不到，有哪些解法？各有什么代价？", tag: "高频" }

brief:
  lines:
    - 读写分离上线第二天，投诉群炸了：“我刚发完评论刷新，评论没了！”“我连刷两次，第一次看到了新评论，第二次又变回旧的了！”
    - 你试着把主库和从库全升级成 $3,200 的顶配 DB-XL，投诉一条都没少。
    - 在不打垮主库的前提下，消灭这两类投诉。
  targets:
    - { label: "总流量", metric: "traffic.totalQps", op: "==", value: 8000 }
    - { label: "延迟", metric: "latency.p99Ms", op: "<=", value: 45 }
    - { label: "读己之写违例", metric: "invariants.readYourWrites", op: "==", value: 0 }
    - { label: "单调读违例", metric: "invariants.monotonicReads", op: "==", value: 0 }

start:
  options: [inherit, standard]
  default: inherit
  standard: ./designs/standard.yaml
  inheritFrom: [ch1.read-scale]
  budgetCarry: false
  onIncompatible: block
  evolutionPatch:
    - op: replaceLocked
      node:
        id: clients
        type: client
        locked: true
        pos: [80, 260]
        params: { sessionTracking: true }
    - op: setParam
      target: { link: { fromRole: db.primary, toRole: db.replica } }
      path: mode
      value: async

toolbox:
  base:
    - { type: app, tiers: [S, M, L, XL], max: 8, revealOn: always }
    - { type: db, tiers: [S, M, L, XL], max: 5, revealOn: always }
    - { type: cache, tiers: [C-S, C-L], max: 4, revealOn: always }
    - { type: lb, tiers: [std], max: 2, revealOn: always }
  unlocks:
    - { type: "param:db.replicationMode", values: [async, semiSync, sync], revealOn: firstRun }
    - { type: "param:app.read.route", values: [primary, replicaRandom, replicaRoundRobin, sessionSticky, readYourWritesToken, primaryAfterWrite], revealOn: firstRun }
    - { type: "param:db.replica.maxLagMs", values: [0, 500, 1000], revealOn: "firstFail:INV_READ_YOUR_WRITES" }

sim:
  engine: "^1.0.0"
  durationSec: 60
  warmupSec: 5
  seeds: { main: 10501, validation: [10502, 10503] }
  regions: [r1]

traffic:
  - id: community
    source: { node: clients }
    arrival: poisson
    segments:
      - { from: 0, to: 60, shape: const, qps: 8000 }
    mix:
      - { endpoint: "GET /comment",  ratio: 0.95 }   # 7,600 读 QPS（C-L 50% 命中后穿透 3,800 读/s）
      - { endpoint: "POST /comment", ratio: 0.05 }   # 400 写 QPS（400 * 4 = 1,600 写单位/s）
    keyspace: { size: 100000, dist: zipf, s: 1.0 }
    sessions:
      count: 4000
      writeThenRead:
        prob: 1.0
        followUpReads: 2
        readDelayMs: [50, 1500]
        readSameKey: true
    client: { timeoutMs: 500, retries: 0 }

faults:
  - id: base-lag-rep1
    kind: replicationLag
    at: 0
    durationSec: 60
    target: { nodeId: db-rep-1 }
    params: { baseMs: 150 }
  - id: base-lag-rep2
    kind: replicationLag
    at: 0
    durationSec: 60
    target: { nodeId: db-rep-2 }
    params: { baseMs: 450 }
  - id: lag-spike-rep2
    kind: lagSpike
    window: [25, 35]
    durationSec: 10
    target: { nodeId: db-rep-2 }
    params: { spikeMs: 2800 }

constraints:
  slo:
    - { id: p99, metric: latency.p99Ms, op: "<=", value: 45, window: steady }
    - { id: avail, metric: reliability.availability, op: ">=", value: 0.999, window: steady }
  invariants:
    - { id: ryw, kind: readYourWrites, maxViolations: 0 }
    - { id: mono, kind: monotonicReads, maxViolations: 0 }
  pass: { allSeeds: true, hardBudget: false }

budget:
  mode: soft
  monthlyUsd: 3200
  showMultiplier: true

references:
  bruteForce: null   # 正确性关：只加钱升级 3xDB-XL ($9,600) 违例数仍 ~680 次，平推线不存在
  entry:
    label: 半同步 + 滞后摘除 + 会话粘滞
    design: ./designs/ref-entry.yaml
    expect: { costUsd: 3150, p99Ms: 38, tol: 0.15 }
  senior:
    label: 写后粘主 3s + 会话粘滞 + 滞后摘除（DB-L 主 + 1L1M 从）
    design: ./designs/ref-senior.yaml
    expect: { costUsd: 3150, p99Ms: 19, tol: 0.15 }
  extreme:
    label: LSN 版本号因果读 + 会话粘滞（DB-M 主 + 1L1M 从）
    design: ./designs/ref-extreme.yaml
    expect: { costUsd: 2590, p99Ms: 13, tol: 0.15 }

scoring:
  formulaId: score.v1
  weights: { cost: 0.25, latency: 0.45, reliability: 0.30 }
  extraDims:
    - { id: primaryReadQps, metric: "node(db.primary).readQps", label: "主库读 QPS" }

failures:
  - code: INV_READ_YOUR_WRITES
    tag: 读不到自己刚写的
    recap: "{violations} 次写入后在 {lagMs}ms 内读到了尚未追上该版本的从库。"
    focus: { at: firstFail, target: { role: db.replica } }
    hints:
      - level: 1
        text: 打开不变量时间轴：红色标记分两种——一种是“刚写完自己读不到”，另一种是“第一次读到了、第二次反而没了”。
        anchor: { kind: link, ref: "app->db.replica" }
      - level: 2
        text: 异步复制下，从库永远比主库慢几百毫秒，买更贵的机器改变不了日志回放延迟；必须在「谁去读哪台库」上立规矩。
      - level: 3
        text: 治「读不到自己写的」：要么让刚写过的人在几秒内走主库（primaryAfterWrite），要么用版本号检查从库追上没有（readYourWritesToken）。
  - code: INV_MONOTONIC_READS
    tag: 时间倒流（单调读违例）
    recap: "同一用户在快从库（150ms）与慢从库（2.8s）之间随机轮询，发生 {violations} 次单调读违例。"
    focus: { at: firstFail, target: { role: db.replica } }
    hints:
      - level: 1
        text: 看围观用户的连续两次刷新：第一次落到从库 #1，0.3 秒后第二次落到了哪台从库？
        anchor: { kind: node, ref: "nodeId:db-rep-2" }
      - level: 2
        text: 两台从库慢的程度不一样；随机轮询会让同一用户在快慢副本间横跳，看到评论“出现又消失”。
      - level: 3
        text: 按会话把同一用户的读固定到同一台从库（sessionSticky），并把延迟过高的从库临时摘掉（maxLagMs）。
  - code: OVERLOAD_DB
    tag: 主库被打穿
    recap: "3,800 读/s + 1,600 写单位涌入主库 DB-M（容量 2,000 单位），主库过载崩溃。"
    focus: { at: peak, target: { role: db.primary } }
    hints:
      - level: 1
        text: 看主库读 QPS 曲线：你的路由把多少比例的读送回了主库？
        anchor: { kind: node, ref: "role:db.primary" }
      - level: 2
        text: DB-M 主库扣掉 1,600 写单位后最多只能接 400 读/s；把全部读切回主库等于退回读写分离之前。
      - level: 3
        text: 只让“刚写完的本人刷新”或“从库版本尚未追上的那次读”回主库，90% 以上的围观读留在从库。
  - code: SLO_p99
    tag: 同步复制拖死写入
    recap: "25.0s 从库 #2 复制延迟升至 2.8 秒，全同步复制阻塞主库所有写入，p99 达到 {actual}ms（要求 ≤45ms）。"
    focus: { at: peak, target: { link: { fromRole: db.primary, toRole: db.replica } } }
    hints:
      - level: 1
        text: 看第 25 秒附近的延迟尖峰：哪条复制链路卡住了主库？
        anchor: { kind: metric, ref: "latency.p99Ms" }
      - level: 2
        text: 全同步复制下，任一从库抖动都会算进每一次写的持锁与响应时间。
      - level: 3
        text: 在读路由侧保证“读己之写”和“单调读”，就不必在写路径上同步等待所有从库。

referenceReveal:
  afterJudgeFails: 3
  solution: entry
  gradeCap: 入门

codeBranches:
  - id: ch1.code-read-router
    slotId: db.router.v1
    componentType: app
    interfaceRef: "router.ReadRouter@v1"
    coupling: lockstep
    templateRef: ../../../code/ch1-read-router/template.go
    tests:
      visibleRef: ../../../code/ch1-read-router/tests.visible.json
      hiddenSeedCount: 3
    refSolutionRef: ../../../code/ch1-read-router/solution.go
    meter: { stepNs: 20, gasPerCall: 200000, memCapBytes: 4194304 }
    grading: { unitGate: true, scenarioPass: true, efficiencyTiers: [500, 150, 60] }
    engine: "yaegi@0.16"

variants:
  - id: hard-budget
    title: 硬预算 · 极限因果读
    patch:
      budget: { mode: hard, monthlyUsd: 2600 }

probes:
  - id: upgrade-3x-db-xl-still-fails
    design: ./designs/probe-3x-db-xl.yaml
    expect: { pass: false, failCode: INV_READ_YOUR_WRITES }
  - id: all-reads-to-primary-fails
    design: ./designs/probe-all-primary.yaml
    expect: { pass: false, failCode: OVERLOAD_DB }
  - id: full-sync-fails-p99
    design: ./designs/probe-full-sync.yaml
    expect: { pass: false, failCode: SLO_p99 }
```

配套的 `designs/standard.yaml`（对齐 `05` §3.8 初始架构：`LB` $20 + `3×App-L` $1,200 + `C-L` $90 + `1×DB-M 主` $240 + `2×DB-L 从` $1,600 = **$3,150 / 月**）：

```yaml
# content/chapters/ch1/levels/stale-read/designs/standard.yaml
schemaVersion: 1
levelId: ch1.stale-read
meta: { source: standard, name: "1主(DB-M)2从(DB-L)异步读写分离" }
nodes:
  - { id: clients, type: client, locked: true, pos: [80, 260], params: { sessionTracking: true } }
  - { id: lb1, type: lb, tier: std, pos: [220, 260], params: { routingPolicy: roundRobin } }
  - id: app
    type: app
    tier: L
    count: 3
    pos: [380, 260]
    params:
      read: { cache: cacheAside, route: replicaRandom }
      write: { cache: invalidate }
  - { id: cache1, type: cache, tier: C-L, pos: [380, 100], params: { ttlSec: 60, ttlJitterPct: 0 } }
  - { id: db-primary, type: db, tier: M, pos: [620, 140], params: { role: primary, replicationMode: async } }
  - { id: db-rep-1, type: db, tier: L, pos: [620, 280], params: { role: replica, maxLagMs: 0 } }
  - { id: db-rep-2, type: db, tier: L, pos: [620, 420], params: { role: replica, maxLagMs: 0 } }
links:
  - { id: l1, from: clients, to: lb1, kind: request, params: {} }
  - { id: l2, from: lb1, to: app, kind: request, params: {} }
  - { id: l3, from: app, to: cache1, kind: request, params: {} }
  - { id: l4, from: app, to: db-primary, kind: request, params: { traffic: writes } }
  - { id: l5, from: app, to: db-rep-1, kind: request, params: { traffic: reads, weight: 0.5 } }
  - { id: l6, from: app, to: db-rep-2, kind: request, params: { traffic: reads, weight: 0.5 } }
  - { id: r1, from: db-primary, to: db-rep-1, kind: replicate, params: { mode: async } }
  - { id: r2, from: db-primary, to: db-rep-2, kind: replicate, params: { mode: async } }
rules: []
```

---

## 5. 章节与关卡图数据格式（Chapter & Graph Schema）

对应 `_context.md` §四（大关独立、小关串并联）与 §七（three.js 星空改造为世界地图：星座 = 章节，星星 = 关卡，黑洞 = 最终关）。

### 5.1 字段表

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `schemaVersion` | int | |
| `id` | string | 如 `ch1` |
| `order` | int | 在世界地图上的推荐顺序（**不锁死**，所有章节默认可进，_context §四） |
| `title` / `subtitle` | string | 如 `从一台服务器到一个集群` |
| `worldMap` | `{constellation:{ra,dec,depth,accent,starSlots[]}, entity?: "starCluster"\|"gasGiant"\|"blackHole"}` | 驱动改造后的 `src/hub/sky/*`：星座在 3D 球面上的位置、每关对应的星位坐标、主色（克制单色，只影响星云微光，06）。终章可绑定 `blackHole` |
| `nodes[]` | `{id, levelId, code, kind: main\|branch\|side\|code\|boss, pos:[col,row], starSlot:int}` | `code` 为显示编号如 `"1-3A"`；`pos` 为章节视图 2D 关卡图网格坐标；`starSlot` 为 3D 星座中的第几颗星 |
| `edges[]` | `{from, to, kind: serial\|branch\|side\|converge, carriesArch: bool}` | `carriesArch: true` 表示 `to` 可以从 `from` 继承架构 |
| `unlockRules[]` | `{nodeId, rule: start \| allOf(nodeIds) \| anyOf(nodeIds)}` | 分叉汇合（用户 U4 拍板：`1-3A` 与 `1-3B` 全部通关才解锁 `1-4`）写为 `allOf: [n13a, n13b]` |

### 5.2 第一章 `chapter.yaml` 示例（与 05 #41 对齐）

```yaml
schemaVersion: 1
id: ch1
order: 1
title: 从一台服务器到一个集群
subtitle: 单机过载 · 缓存 · 击穿与热键 · 读写分离 · 读到过去
worldMap:
  entity: starCluster
  constellation:
    center: [-0.38, 0.18, 110]
    accent: "#7fb2ff"
    starSlots:
      - [-0.62, 0.10, 95]    # 1-1
      - [-0.44, 0.24, 115]   # 1-2
      - [-0.24, 0.34, 100]   # 1-3A
      - [-0.22, 0.06, 130]   # 1-3B
      - [-0.02, 0.20, 105]   # 1-4
      - [ 0.20, 0.20, 85]    # 1-5 Boss（主亮星）

nodes:
  - { id: n11,  levelId: ch1.one-server,       code: "1-1",  title: "周一早上",     kind: main,   pos: [0, 1], starSlot: 0 }
  - { id: n12,  levelId: ch1.db-overload,      code: "1-2",  title: "商品详情页",   kind: main,   pos: [1, 1], starSlot: 1 }
  - { id: c12,  levelId: ch1.code-lru,         code: "1-S1", title: "手写 LRU 缓存", kind: code,   pos: [1, 2] }
  - { id: n13a, levelId: ch1.avalanche,        code: "1-3A", title: "八点整",       kind: branch, pos: [2, 0], starSlot: 2, recommended: true }
  - { id: c13a, levelId: ch1.code-sf,          code: "1-S2", title: "请求合并器",   kind: code,   pos: [2,-1] }
  - { id: n13b, levelId: ch1.hotkey,           code: "1-3B", title: "置顶的那条帖子", kind: branch, pos: [2, 2], starSlot: 3 }
  - { id: n14,  levelId: ch1.read-scale,       code: "1-4",  title: "评论区开了",   kind: main,   pos: [3, 1], starSlot: 4 }
  - { id: n15,  levelId: ch1.stale-read,       code: "1-5",  title: "读到过去",     kind: boss,   pos: [4, 1], starSlot: 5 }
  - { id: c15,  levelId: ch1.code-read-router, code: "1-S3", title: "一致性读路由", kind: code,   pos: [4, 2] }

edges:
  - { from: n11,  to: n12,  kind: serial,   carriesArch: true }
  - { from: n12,  to: c12,  kind: side,     carriesArch: false }
  - { from: n12,  to: n13a, kind: serial,   carriesArch: true }
  - { from: n12,  to: n13b, kind: branch,   carriesArch: true }
  - { from: n13a, to: c13a, kind: side,     carriesArch: false }
  - { from: n13a, to: n14,  kind: converge, carriesArch: true }
  - { from: n13b, to: n14,  kind: converge, carriesArch: true }
  - { from: n14,  to: n15,  kind: serial,   carriesArch: true }
  - { from: n15,  to: c15,  kind: side,     carriesArch: false }

unlockRules:
  - { nodeId: n11,  rule: { kind: start } }
  - { nodeId: n12,  rule: { kind: allOf, nodes: [n11] } }
  - { nodeId: c12,  rule: { kind: allOf, nodes: [n12] } }
  - { nodeId: n13a, rule: { kind: allOf, nodes: [n12] } }
  - { nodeId: n13b, rule: { kind: allOf, nodes: [n12] } }
  - { nodeId: c13a, rule: { kind: allOf, nodes: [n13a] } }
  - { nodeId: n14,  rule: { kind: allOf, nodes: [n13a, n13b] } }   # 1-3A 与 1-3B 全部通关才解锁汇合关 1-4
  - { nodeId: n15,  rule: { kind: allOf, nodes: [n14] } }
  - { nodeId: c15,  rule: { kind: allOf, nodes: [n15] } }
```

**图校验规则（构建期强制）**：有向无环（DAG）；每个 `carriesArch: true` 的入边必须在目标关的 `start.inheritFrom` 中登记；每章至少 1 个 `boss` 节点且位于汇合点；所有 `levelId` 存在。

---

## 6. 组件目录格式（Catalog Schema）

价格与性能真源在 02（#41 #47）与 03（#38），平台把它们合成为 `content/catalog/components.yaml`，任何关卡只能引用此目录中的类型与规格，**不允许在关卡里私自写价格或吞吐量**：

```yaml
catalogVersion: 1
priceTableVersion: "02.v1"   # 对齐 02
components:
  app:
    label: 应用服务器
    ports: { in: [request], out: [request, publish] }
    paramsSchema:
      localCache: { type: boolean, default: false, cpuOverheadRatio: 0.05 }   # 05 #41
      read.cache: { enum: [none, cacheAside, readThrough], default: none }
      read.cacheFill: { enum: [direct, singleflight, lockWithWait], default: direct }
      read.expiry: { enum: [hardTTL, softTTL], default: hardTTL }
      read.route: { enum: [primary, replicaRandom, replicaRoundRobin, sessionSticky, readYourWritesToken, primaryAfterWrite], default: primary }   # 对齐 03 §4.4
      primaryAfterWriteMs: { type: int, min: 0, max: 10000, default: 3000 }
      write.cache: { enum: [invalidate, update, none, delayedDoubleDelete], default: invalidate }
    slots:
      - { slotId: db.router.v1, interfaceRef: "router.ReadRouter@v1" }   # 对齐 05 §3.9 (1-S3)
    tiers:
      S:  { monthlyUsd: 50,   qpsCap: 1000, vcpu: 2,  tierSpeed: 0.5 }
      M:  { monthlyUsd: 120,  qpsCap: 2000, vcpu: 4,  tierSpeed: 1.0 }
      L:  { monthlyUsd: 400,  qpsCap: 4000, vcpu: 16, tierSpeed: 2.0 }
      XL: { monthlyUsd: 1600, qpsCap: 8000, vcpu: 64, tierSpeed: 4.0 }   # 天花板
  monolith:   # 单机一体机（应用+DB 同机，1-1 用）
    label: 一体机
    ports: { in: [request], out: [] }
    tiers:
      S:  { monthlyUsd: 50,   qpsCap: 300 }
      M:  { monthlyUsd: 120,  qpsCap: 600 }
      L:  { monthlyUsd: 400,  qpsCap: 1200 }
      XL: { monthlyUsd: 1600, qpsCap: 2400 }
  db:
    label: 数据库
    ports: { in: [request, replicate], out: [replicate] }
    paramsSchema:
      role: { enum: [primary, replica], default: primary }
      replicationMode: { enum: [async, semiSync, sync], default: async }
      maxLagMs: { enum: [0, 100, 300, 500, 1000], default: 0 }   # 对齐 03 §4.6 (0 表示不摘除)
    writeUnitCost: 4   # 1 次写 = 4 读单位（05 #41 / 02 #47）
    tiers:
      S:  { monthlyUsd: 100,  readUnitsPerSec: 1000 }
      M:  { monthlyUsd: 240,  readUnitsPerSec: 2000 }
      L:  { monthlyUsd: 800,  readUnitsPerSec: 4000 }
      XL: { monthlyUsd: 3200, readUnitsPerSec: 8000 }
  cache:
    label: 缓存节点
    ports: { in: [request], out: [] }
    paramsSchema:
      ttlSec: { type: int, min: 1, max: 3600, default: 60 }
      ttlJitterPct: { type: number, min: 0, max: 50, default: 0 }   # 对齐 03 §4.4 / §4.7
      singleflight: { type: boolean, default: false }
      swr: { type: boolean, default: false }
    slots:
      - { slotId: cache.evictor.v1, interfaceRef: "cache.Evictor@v1" }         # 1-S1
      - { slotId: cache.singleflight.v1, interfaceRef: "cache.Singleflight@v1" } # 1-S2
    tiers:
      C-S: { monthlyUsd: 30, memoryGb: 2, opsPerSec: 8000 }
      C-L: { monthlyUsd: 90, memoryGb: 8, opsPerSec: 16000 }   # 单 key 上限=单节点上限
  lb:
    label: 负载均衡
    ports: { in: [request], out: [request] }
    paramsSchema:
      routingPolicy: { enum: [roundRobin, leastConn, stickySession], default: roundRobin }
    tiers:
      std: { monthlyUsd: 20, qpsCap: 50000 }
```

---

## 7. 玩家存档与进度数据模型

对应 `_context.md` §四（串联关继续用我的系统 / 从标准存档开始）、§五（预算不跨关继承，跨关继承的是架构）、01 #34 #35（`ArchitectureSnapshot` / `LevelProgress`）、04 #43（代码关 Run 记录）及 06 #33（结算页历史尝试列表）。

### 7.1 存储分层（IndexedDB vs localStorage）

| 存储介质 | 存放内容 | 容量与失败策略 |
| :--- | :--- | :--- |
| `localStorage` | `vibe.profile.v1`（≤ 4 KB）：`installId`（UUID v4）、`saveSchemaVersion`、`telemetryOptIn`、声音/画质开关、最后所在章节与关卡 `lastLocation`、每个章节已点亮星位的轻量摘要（供 3D 世界地图首屏零等待点亮，不必等 IndexedDB 打开） | 同步读写；`try/catch` 兜底（无痕模式降级为内存态） |
| `IndexedDB`（库名 `vibe_save_v1`） | 4 张 ObjectStore：`level_progress`、`architecture_snapshots`、`runs`、`code_submissions`（外加 `telemetry_queue`） | 单个玩家全通 10 章预计 < 5 MB；每次写入走单事务，写完同步刷新 `localStorage` 的星位摘要 |
| 文件导入 / 导出 | 一键导出 `.vibe-save.json`（含上述 4 张表 + `saveSchemaVersion` + 校验和），或单关方案卡 `.vibe-design.json` | 换电脑、清浏览器缓存、内测提交反馈时的兜底；也是第三期“本地存档迁入云账号”的同一套格式 |

### 7.2 核心实体模型

```mermaid
erDiagram
  LEVEL_PROGRESS ||--o| ARCHITECTURE_SNAPSHOT : "workingSnapshotHash (草稿)"
  LEVEL_PROGRESS ||--o| ARCHITECTURE_SNAPSHOT : "bestClearSnapshotHash (最佳通关)"
  LEVEL_PROGRESS ||--o| ARCHITECTURE_SNAPSHOT : "lastClearSnapshotHash (最近通关·默认被下一关继承)"
  LEVEL_PROGRESS ||--o{ RUN_RECORD : "levelKey"
  ARCHITECTURE_SNAPSHOT ||--o{ ARCHITECTURE_SNAPSHOT : "parentHash (继承谱系)"
  ARCHITECTURE_SNAPSHOT }o--o{ CODE_SUBMISSION : "nodes[].impl.codeHash"
  RUN_RECORD }o--|| ARCHITECTURE_SNAPSHOT : "designHash"
```

#### 7.2.1 `ArchitectureSnapshot`（主键：`designHash`，与 01 #34 对齐）

内容寻址、**不可变**：同一个拓扑与参数只存一份，草稿每次改动若生成新哈希则写入新记录（未被引用的草稿在离开关卡时 GC，只保留当前草稿 + 被 Run 引用的快照）。

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `designHash` | string (sha256) | 主键，计算规则见 §4.3 |
| `levelKey` | string | `<levelId>` 或 `<levelId>@<variantId>` |
| `design` | `Design`（§4.3） | 完整拓扑、参数、路由规则、节点 `impl.codeHash` |
| `monthlyCostUsd` | int | 按当前 `catalogVersion` 算出的月固定+预估可变成本（仅作列表展示缓存，判题时重算） |
| `source` | `"player" \| "standard" \| "inherited" \| "reference"` | 起步来源 |
| `parentHash` | string \| null | 继承自哪个快照（形成跨关演进谱系链，结算与分享可展示“这套系统从 1-1 一路长成这样”） |
| `inheritedFromLevelId` | string \| null | 若由上一关继承，记录前驱关卡 id |
| `createdAt` | ISO string | |

#### 7.2.2 `LevelProgress`（主键：`levelKey = <levelId>[:<variantId>]`，与 01 #34 对齐）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `levelKey` | string | 主键，如 `ch1.stale-read` 或 `ch1.stale-read:hard-budget` |
| `levelVersion` | `{major, minor}` | 取得最佳成绩时的关卡版本 |
| `status` | `"locked" \| "unlocked" \| "in_progress" \| "cleared"` | 关卡状态 |
| `startedFrom` | `"fresh" \| "inherit" \| "standard" \| null` | 当前正在编辑的草稿选了哪种开局 |
| `inheritedFromLevelId` | string \| null | 当 `startedFrom == "inherit"` 时选的前驱关 |
| `workingSnapshotHash` | string \| null | 当前画布自动保存草稿（防刷新丢失） |
| `firstClearRunId` | string \| null | **首次通关**的 Run（固定不改，专门用于计算 V1“平推后是否半预算重玩”，§9.3） |
| `lastClearSnapshotHash` | string \| null | 最近一次通关的快照（串联下一关点“继续用我的系统”时**默认继承它**） |
| `bestClearSnapshotHash` | string \| null | 综合分最高的通关快照（玩家也可在下一关开局切到它） |
| `bestRating` | `"达标" \| "入门" \| "资深" \| "极限" \| null` | 历史最高评级（01/02 统一 4 档） |
| `bestComposite` | number \| null | 历史最高综合分（0–100） |
| `bestPerDim` | `{minCostUsd, minP99Ms, minBadRatio}` | 三维各自的历史最佳（只在通关 Run 中取，允许来自不同通关方案） |
| `counts` | `{trialRuns, judgedRuns, judgedFailsSinceClear}` | 运行计数；`judgedFailsSinceClear` 驱动提示点亮（≥2）与“看入门参考解”出口（≥3，01 #35） |
| `hintsUnlocked` | `{[failCode: string]: 1 \| 2 \| 3}` | 每个失败码已点开到第几级提示 |
| `refRevealUsed` | bool | 当前草稿周期内是否打开过“入门参考解”（一旦为 true，直到玩家重置草稿前，本次通关评级封顶“入门”，01 #35 / 00 §11.3） |
| `updatedAt` | ISO string | |

#### 7.2.3 `RunRecord`（主键：`runId`，不可变；覆盖第一层 + 第二层 + 06 结算散点图）

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `runId` | string (ULID) | 主键，按时间有序 |
| `levelKey` | string | 索引字段 |
| `runKind` | `"trial" \| "judged"` | 试跑 / 正式判题（00 §11.2） |
| `designHash` | string | 本次运行的架构快照 |
| `versions` | `{schema, engine, catalog, level:{major,minor}, toolchain?}` | 完整版本元组（§2.5），回放与三期复核的唯一依据 |
| `seeds` | `int[]` | 试跑为 `[main]`；判题为 `[main, v1, v2]` |
| `pass` | bool | 是否通过通关线 |
| `rating` | `"达标" \| "入门" \| "资深" \| "极限" \| null` | 未通关或试跑为 `null` |
| `cappedBy` | `"softBudget" \| "refReveal" \| null` | 若被封顶，记录原因（结算页透明告知玩家为什么是“达标/入门”） |
| `metrics` | `{costUsd, p99Ms, availability, badRatio, lostWrites, violations:{total, byKind:{}}}` | 3 种子取最差后的实测值（02 #47）；`costUsd + violations.total` 直接喂给 06 结算页的“钱解决不了”历史尝试散点图（#33 EC1） |
| `composite` | number \| null | 综合分 |
| `costRatioVsSenior` | number | `costUsd / refs.senior.costUsd`（“你花了参考方案的 N 倍”） |
| `primaryFailCode` | string \| null | 首要失败码（匹配 `failures[]` 的顺序） |
| `firstFailAtSec` | number \| null | 首次违例/超限的虚拟秒数（回放自动跳转点） |
| `codeResult` | `{codeHash, slotId, unit:{passed,total,hiddenPassed,hiddenTotal}, efficiency:{stepsPerOp,complexityTier,peakMemBytes}, failCode?} \| null` | 第二层代码关或挂载了“我的实现”的运行记录（与 04 #43 对齐） |
| `createdAt` | ISO string | |

> **为什么不存回放事件流**：60 秒 × 5000 QPS 的逐包事件流每局数 MB，存几十局就会撑爆本地存储。因为模拟引擎（03）严格确定性，`RunRecord` 只存 `<versions, levelKey, designHash, seeds>`（不到 1 KB），点“回放”时 Worker 在 200–500 ms 内按原种子重跑并生成内存检查点即可。

#### 7.2.4 `CodeSubmission`（主键：`codeHash`，第二期）

`{codeHash, codeLevelId, slotId, interfaceRef, sourceGo, toolchainVersion, passedAllJudged: bool, efficiency:{stepsPerOp, complexityTier, peakMemBytes}, createdAt}`。当 `passedAllJudged == true` 时，第一层同章节及后续章节的对应组件检查器中会出现“切换为：我的实现（`GO · 自实现`）”开关（04 #40 / 01 #48），选中即把 `node.impl = {codeHash}` 写入 `Design`。

### 7.3 串联关卡的架构继承机制（算法与边界）

```mermaid
flowchart TD
  Enter["进入串联关 L_next"] --> HasPrev{"前驱关 L_prev<br/>有通关快照？"}
  HasPrev -- "否（如跳关/存档损坏）" --> UseStd["加载 L_next.start.standard"]
  HasPrev -- "是（单前驱或汇合关选定前驱）" --> Choice["需求单下方二选一（06 GD3）<br/>① 继续用我的系统（默认）<br/>② 从标准存档开始"]
  Choice -- "①" --> Clone["读取 L_prev.lastClearSnapshot<br/>（可切 bestClearSnapshot）"]
  Choice -- "②" --> UseStd
  Clone --> Patch["执行 L_next.start.evolutionPatch<br/>（replaceLocked / setParam / lock / annotate）"]
  UseStd --> Patch
  Patch --> Strip["重算预算：使用 L_next.budget<br/>（budgetCarry 恒为 false）"]
  Strip --> Check{"违反 L_next.toolbox？"}
  Check -- "合法" --> SaveWorking["生成新 ArchitectureSnapshot<br/>source=inherited|standard, parentHash=来源"]
  Check -- "不合法 & onIncompatible=block" --> MarkRed["画布标红越界组件<br/>部署按钮禁用，提示改掉或一键切标准存档"]
  Check -- "不合法 & onIncompatible=autoFix" --> AutoFix["按 patch 自动替换并顶部条提示"]
```

**四个硬边界：**
1. **只继承架构，绝不继承预算**：新关卡的预算完全由 `L_next.budget` 决定；玩家在上一关省下的钱不会变成下一关的额度，在上一关超支也不会扣下一关的钱（`_context.md` §五）。
2. **重打上一关不会静默破坏下一关**：`L_next` 在开局创建 `workingSnapshot` 时是**按值拷贝并打完 patch** 的独立快照（通过 `parentHash` 记录来源）。玩家回头把 `1-2` 重打了一遍，已在进行中的 `1-3A` 草稿不会突然变形；如果玩家想用新的 `1-2` 方案重开 `1-3A`，在 `1-3A` 顶部菜单点“重新选择开局起点 → 继承 1-2 最新通关方案”即可。
3. **分叉与汇合关（如 1-3A / 1-3B → 1-4）**：`1-4` 的 `start.inheritFrom: [ch1.avalanche, ch1.hotkey]`。若玩家只通了其中一关，直接继承该关；若两关都通了，开局选项显示为“继续用我的系统（来自 1-3A / 来自 1-3B）”+“从标准存档开始”。
4. **存档版本迁移**：每次 `saveSchemaVersion` 升级必须在 `src/core/save/migrations/` 提供纯函数 `migrate_vN_to_vN1(db)`，并有单元测试覆盖；关卡 `version.major` 升级时，保留玩家的 `workingSnapshot` 与历史 `RunRecord`，但把旧 `bestRating` 标上 `legacy: true` 徽记，鼓励在新平衡下重跑一次。

---

## 8. 第一期纯前端 vs 第三期后端的边界

### 8.1 三期职责切分表

| 能力域 | 第一期（纯前端 + 最小遥测） | 第二期（开放第二层 Go） | 第三期（社区与云端） |
| :--- | :--- | :--- | :--- |
| 内容分发 | 构建进静态包 / CDN JSON | 同左 + Go 运行时 `.wasm` 与代码关资产静态文件 | 同左（官方关卡仍走静态 CDN，玩家自制关卡走对象存储） |
| 模拟与判题 | 浏览器 Web Worker（确定性 TS） | 同一 Worker（TS 模拟器 + Yaegi wasm 同步调用）；**无后端编译服务**（Plan B 条件触发见 §2.2） | 浏览器本地先判 + **服务端复核 Worker（Node）** 用同一引擎与隐藏种子异步复算，复算通过才进排行榜/分布图 |
| 存档与进度 | 本地 `IndexedDB` + JSON 导入导出 | 同左（新增 `code_submissions` 表） | 本地仍为主（离线可玩）；登录后增量同步到 PostgreSQL，冲突按“关卡维度取更高成绩 + 草稿取最新时间戳”合并 |
| 参考线与分布图 | 结算只展示设计者给的 4 条线（平推 / 入门 / 资深 / 极限），编译期固化在关卡 JSON 中 | 同左 | 结算叠加**全体玩家直方图**（成本 / p99 / 可靠性三张图，按 `levelId + level.version.major` 聚合，CDN 缓存 5 分钟） |
| 方案分享 | 导出 `.vibe-design.json` 文件或静态成绩卡 PNG（Canvas 本地渲染，不调服务端） | 同左 | 一键生成短链 `/s/<shortId>`：服务端存 `Design` + 复核成绩，打开链接可只读预览拓扑/回放，已通关同一关的玩家可一键“导入到我的工作台” |
| 排行榜与防抄袭 | 无 | 无 | 按关卡分维度榜（最省钱 / 最低 p99 / 综合分）；**只收录服务端用当前版本 + 每日轮换扰动种子复核通过的提交**（回应 00 R9） |
| 账号与认证 | 无账号，只有本地随机 `installId` | 同左 | GitHub / 邮箱 Magic Link 登录；首次登录把当前 `installId` 下的本地存档一键绑定迁入账号 |
| 遥测 | 批量匿名上报到单个 Serverless 接收函数（内测玩家同意后开启） | 同左（增加第二层代码事件） | 同一套事件流，已登录用户可选关联 `userId` |

### 8.2 存储与服务接口抽象（让一、三期无缝切换）

前端业务代码**禁止**直接调用 `indexedDB` 或 `fetch('/api/...')`，统一通过 `src/core/ports/` 下的 3 个窄接口访问：

```ts
// src/core/ports/repositories.ts
export interface SaveRepository {
  getLevelProgress(levelKey: string): Promise<LevelProgress>;
  saveDraft(levelKey: string, design: Design, startedFrom: StartChoice): Promise<ArchitectureSnapshot>;
  recordRun(run: RunRecord, snapshot: ArchitectureSnapshot): Promise<LevelProgress>;
  exportBundle(): Promise<SaveBundleJson>;
  importBundle(bundle: SaveBundleJson, strategy: 'mergeBest' | 'overwrite'): Promise<void>;
}

export interface BenchmarkRepository {
  // 一、二期：直接返回关卡 JSON 里编译好的 references + moneyCurve
  // 三期：并发拉取 CDN 上的 /benchmarks/{levelId}@v{major}.json（全体玩家直方图），失败自动回退到内置参考线
  getLevelBenchmarks(levelId: string, majorVersion: number): Promise<LevelBenchmarks>;
}

export interface ShareService {
  // 一、二期：生成本地 .vibe-design.json 下载 + Canvas 渲染 PNG 方案卡
  // 三期：POST /api/v1/shares 返回短链，同时保留本地导出
  shareRun(runId: string): Promise<{ pngBlob: Blob; fileBlob: Blob; shareUrl?: string }>;
}
```

### 8.3 第三期后端最小规格（防过度设计）

- **API 服务（Go 1.23，单二进制）**：只做 5 组无状态路由：`/api/v1/auth/*`、`/api/v1/sync/*`、`/api/v1/runs`（提交待复核）、`/api/v1/shares/*`、`/api/v1/benchmarks/*`。
- **复核 Worker（Node 22）**：直接 `import { runJudged } from '@vibe/sim-core'` 与 `@vibe/go-runtime-wasm`，消费队列里的 `{runId, levelKey, design, codeSubmissions}`，用关卡的 `seeds` + 服务端隐藏种子 `serverSeeds[2]` 重跑：
  - 若与客户端上报的 `metrics` 偏差 > `1e-6` → 标记 `tampered`，拒入榜；
  - 若隐藏种子不过 → 标记 `overfitted_to_public_seed`，允许存档但不入排行榜与分布图；
  - 单局 60 秒虚拟时长在 Worker 纯计算（无渲染）下耗时目标 **< 150 ms CPU 时间**（03 性能约束），单核每秒可复核 6–10 局。
- **分布图聚合**：定时任务每 5 分钟对 `verified_runs` 按 `(level_id, level_major, player_id)` 取每人最佳一条，生成固定分桶直方图 JSON（成本 40 桶、p99 40 桶、可用率 20 桶 + 分位数 p25/p50/p75/p90），写回对象存储交由 CDN 分发——客户端看分布图是**纯静态 CDN GET**，不打数据库。

---

## 9. 遥测与埋点架构（支撑 00 §7 成功指标）

### 9.1 隐私、合规与本地兜底

1. **明确同意 + 零 PII**：首次进入内测构建时，顶部状态栏显示一行克制的告知：“内测期间收集匿名通关与成本数据用于改进关卡平衡，不含个人信息 [同意开启] [仅本地游玩的离线模式]”。未同意前，事件只写入本地 IndexedDB 的 `local_analytics` 表（玩家可随时在设置页“导出我的内测日志 `.jsonl`”发给团队——回应 00 R8“万一网络上报被拦也能拿到数据”）。
2. **匿名身份**：`player_id` = 本地生成的 UUID v4（存 `localStorage`）；不采 IP 地理位置、不接第三方广告/追踪 SDK、不录玩家填写的任意长文本（Go 代码只上报 `code_hash`、耗时、步数与错误码，不上报源码全文，除非玩家主动点“反馈此题 Bug 并附带代码”）。

### 9.2 客户端采集与传输流水线

- **批量与离线容错**：事件产生后先追加到 `IndexedDB.telemetry_queue`（带单调序号 `seq` 与客户端时间戳 `ts`）；每攒够 15 条或每 20 秒，以及 `visibilitychange: hidden` / `pagehide` 时（用 `fetch(..., { keepalive: true })`），批量 POST 到 `https://telemetry.<domain>/v1/events`。失败则保留在队列中指数退避重试（上限 500 条，超出丢弃最老的 `perf_sample`）。
- **公共信封（Envelope）**：每批请求顶层固定带 `{install_id, session_id, build_sha, engine_version, catalog_version, screen_w, screen_h, events: [...]}`，各事件不必重复携带。

### 9.3 事件 Schema（与 00 §7.4 逐字段对齐）

| 事件名 | 触发时机 | 关键负载字段（在 00 §7.4 基础上补齐计算 V1–V3 所需的冗余字段） |
| :--- | :--- | :--- |
| `level_enter` | 进入关卡工作台 | `level_id`, `variant_id?`, `level_version`, `entry_mode`(`continue_mine`\|`standard_save`\|`fresh`), `inherited_from_level_id?`, `source`(`map`\|`chapter_graph`\|`settlement_next`\|`settlement_retry`\|`map_revisit`) |
| `run_start` | 点击“试跑”或“正式判题” | `run_id`, `level_id`, `variant_id?`, `run_kind`(`trial`\|`judged`), `design_hash`, `topology_digest`(`{node_counts_by_type, link_modes, routing_policies}`，供离线归类路线 `route_id`), `monthly_cost`, `soft_budget`, `budget_mode`(`soft`\|`hard`), `attempt_index`, `is_after_clear`(bool), `first_clear_run_id?`, `first_clear_cost?`, `first_clear_was_brute_force?`(bool), `cost_ratio_vs_first_clear?`(`monthly_cost / first_clear_cost`) |
| `run_end` | 模拟运行结束或中止 | `run_id`, `level_id`, `run_kind`, `result`(`pass`\|`fail`\|`aborted`), `cost`, `p99_ms`, `availability`, `bad_ratio`, `data_loss`, `violations`(`{total, by_kind}`), `rating`, `capped_by`, `fail_code?`, `all_fail_codes[]`, `seeds[]`, `sim_wall_ms`, `is_first_clear`(bool), `is_brute_force_clear`(bool: `is_first_clear && budget_mode=='soft' && cost > soft_budget`) |
| `replay_open` / `replay_seek` | 打开回放 / 拖动时间轴 | `run_id`, `level_id`, `t_virtual`, `trigger`(`auto_on_fail`\|`manual`) |
| `hint_open` | 点开 L1/L2/L3 或“入门参考解” | `level_id`, `hint_level`(`1`\|`2`\|`3`\|`ref`), `fail_code`, `attempt_index` |
| `settlement_view` | 展示结算页（离开时补发） | `run_id`, `level_id`, `cost_ratio_vs_senior`, `rating`, `dwell_ms`, `next_action`(`retry`\|`next_level`\|`back_to_map`\|`switch_variant`) |
| `level_exit` | 离开工作台 | `level_id`, `last_result`, `dwell_ms`, `attempts_in_session` |
| `perf_sample` | 运行态每 10 秒抽样 | `level_id`, `fps_p10`, `sim_step_ms_p95`, `events_per_sec` |
| `code_run`（二期） | 代码编辑器内运行单测/场景 | `code_level_id`, `slot_id`, `kind`(`unit`\|`scenario`), `code_hash`, `status`(`pass`\|`fail`\|`panic`\|`gas`\|`nondet`), `steps_per_op`, `peak_mem_bytes` |

### 9.4 接收端与关键指标 V1 的直算 SQL

- **第一期最小接收端**：Cloudflare Worker（100 行 TS：校验 JSON Schema + 速率限制 60 req/min/IP）→ 直接写入 Cloudflare D1（SQLite）或 DuckDB/PostgreSQL 单表 `events(install_id, session_id, seq, event_name, level_id, ts, payload JSON)`，去重唯一键 `(install_id, session_id, seq)`。**零常驻服务器，内测 50 人月成本 $0**。
- **V1（平推后 7 天内半预算重玩率，00 §7.2）一键查询**：因为我们在客户端 `run_start` / `run_end` 中把 `first_clear_cost` 与 `is_brute_force_clear` 直接从 `LevelProgress.firstClearRunId` 带上了，即使中间漏报过某次尝试，只要收到首次通关和后续任意一次 `run_start` 就能精确闭合：

```sql
WITH brute_clears AS (
  SELECT install_id, level_id, MIN(ts) AS clear_ts,
         CAST(json_extract(payload, '$.cost') AS INTEGER) AS first_cost
  FROM events
  WHERE event_name = 'run_end'
    AND json_extract(payload, '$.run_kind') = 'judged'
    -- SQLite/D1 对 JSON true 返回整数 1；兼容 PostgreSQL/DuckDB 的 true/'true' 驱动差异
    AND json_extract(payload, '$.is_brute_force_clear') IN (1, true, 'true')
  GROUP BY install_id, level_id
),
half_budget_replays AS (
  -- 口径对齐 00 §7.2：首次平推通关后 7 天内，同一玩家在同一关以 <= 50% 首次通关成本发起的正式判题（judged）或试跑（trial）；
  -- 下方 WHERE 限定 run_kind IN ('judged', 'trial')，若需严格只看正式判题可将条件收紧为 = 'judged'
  SELECT b.install_id, b.level_id,
         MIN(e.ts) AS replay_ts,
         json_extract(e.payload, '$.run_kind') AS run_kind
  FROM brute_clears b
  JOIN events e
    ON e.install_id = b.install_id
   AND e.level_id   = b.level_id
   AND e.event_name = 'run_start'
   AND json_extract(e.payload, '$.run_kind') IN ('judged', 'trial')
   AND e.ts > b.clear_ts
   AND e.ts <= b.clear_ts + 7 * 86400 * 1000
   AND CAST(json_extract(e.payload, '$.monthly_cost') AS REAL) <= b.first_cost * 0.5
  GROUP BY b.install_id, b.level_id
)
SELECT COUNT(b.level_id)                                     AS brute_force_pairs,
       COUNT(h.level_id)                                     AS half_budget_replay_pairs,
       ROUND(1.0 * COUNT(h.level_id) / COUNT(b.level_id), 3) AS v1_rate
FROM brute_clears b
LEFT JOIN half_budget_replays h USING (install_id, level_id);
```

---

## 10. 前端技术栈与模块划分

### 10.1 技术选型与理由

| 模块 / 层 | 技术选型 | 选型理由与工程约束 |
| :--- | :--- | :--- |
| 构建与工程化 | Vite 7 + TypeScript 5（`strict: true`）+ 单页应用（SPA） | 现有仓库已是 Vite 7；将原多页面（MPA：`index.html` + `works/*/index.html`）收敛为单页路由或 History 路由，避免章节切换到工作台时整页重刷与 Three.js 上下文丢失 |
| 纯逻辑核心（`src/core/*`） | 零依赖 TypeScript（禁止引用 `window` / `document` / `three`） | 必须同时在浏览器主线程、Web Worker、Node CLI（内容回归测试）与第三期服务端复核 Worker 中直接运行 |
| 3D 星海世界地图 | Three.js `^0.181.2`（复用现有 `src/hub/sky/*`，动态 `import()` 懒加载） | 已有分层星空、星座连线、气态巨行星、黑洞引力透镜等高质量着色器资产；进入工作台后立即冻结 `requestAnimationFrame` 循环，释放 GPU 预算 |
| 关卡工作台（画布 + 动效） | HTML5 Canvas 2D（流量粒子/链路负载动画）+ SVG/DOM 叠加层（节点铭牌/端口拖拽/无障碍键盘导航） | 参考现有 `works/raft/` 的 Canvas 仿真渲染经验：粒子与高频连线用 Canvas 保证 60fps，节点主体与检查器用轻量 DOM/CSS Grid 保证字体锐利（`Space Grotesk` / `JetBrains Mono`）与直接操纵手感 |
| 状态与面板 UI | 轻量响应式状态（Zustand 或 Preact Signals，≤ 5 KB）+ 原生 Web Components / 极简函数组件 | 工作台是强画布应用，表单区域仅占右侧 280px 检查器与底部时间轴，无需引入重型 UI 组件库；全部样式走 CSS Variables（对齐 06 深空石墨灰阶 token） |
| 确定性模拟执行 | Dedicated Web Worker（`new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })`） | 60 秒虚拟时长的高 QPS 离散事件模拟在 Worker 内全速跑，主线程只按 20Hz 接收聚合帧快照（`SimFrameSnapshot`），UI 永不掉帧 |
| 第二层 Go 编辑器与运行时 | CodeMirror 6（Go 语法 + 诊断标记，懒加载）+ Yaegi 编译为 `wasm32-wasip1`（Worker 内同步调用） | 首屏不加载任何编辑器与 WASM 字节；仅当玩家点开 `layer: "micro"` 代码关或组件代码抽屉时按需拉取（04 §5） |
| 本地持久化 | `idb`（轻量 Promise 包装，1.2 KB）+ `localStorage` | 离线可玩、事务安全，支持未来平滑迁移至云端同步（§7.1） |

### 10.2 源码目录与模块边界（目标架构）

```
src/
  core/                      【纯 TS 核心：禁 DOM / 禁 Three.js，Node 与 Worker 共用】
    schema/                  由 schema/*.schema.json 生成的 TS 类型与校验器
    catalog/                 组件目录加载、规格查询、固定与可变月成本计算器
    sim/                     确定性模拟引擎（03）：DES 事件队列、PRNG、组件模型、不变量检查器
    go-runtime/              第二层 Go WASM 宿主桥接、Gas 计量与 ABI 封送（04）
    scoring/                 通关判定（01）+ 三维评分公式与参考线锚点插值（02）
    level/                   架构继承算法、evolutionPatch 执行器、部署前置校验器
    save/                    实体定义、版本迁移纯函数 migrate_vN_to_vN1、导出/分享编码器
    ports/                   SaveRepository / BenchmarkRepository / ShareService 接口定义
  worker/
    sim.worker.ts            模拟 + Go WASM 执行 Worker 入口（支持 run / replay / step / abort）
    protocol.ts              主线程 <-> Worker 强类型消息协议
  adapters/                  【基础设施适配器】
    save-idb/                IndexedDB + localStorage 存档实现
    content-loader/          编译后章节/关卡/组件目录 JSON 加载与内存缓存
    telemetry/               遥测队列、批量上报与离线 .jsonl 导出器
    share-card/              本地 Canvas 渲染成绩分享卡 PNG 与 .vibe-design.json 导入导出
  ui/                        【界面层：严格遵守 06 视觉与布局规范，零 emoji】
    tokens/                  深空石墨灰阶 CSS 变量、字体加载、1px 几何线性 SVG 图标库
    shell/                   App Shell、路由（#map / #chapter/:id / #level/:id）、顶栏、内测遥测开关
    world-map/               改造自 src/hub/sky/*：星座=章节、恒星=关卡、黑洞=终章
    chapter-graph/           2D 章节 DAG 视图（串联/分叉/汇合/代码支线节点与解锁态）
    workbench/               关卡工作台四区布局（48px 顶栏 + 左侧需求单/工具箱 + 中央画布 + 右侧检查器 + 底部回放栏）
    settlement/              结算抽屉（四档铭牌、三维刻度尺、成本倍数、moneyCurve 成本-违例散点图）
    code-editor/             第二层 Go 分屏视图（左 40% 只读运行画布 + 右 60% CodeMirror 6 与单测输出）
```

**模块依赖铁律（由 ESLint `import/no-restricted-paths` 在 CI 强制检查）**：
1. `src/core/**` 只能依赖 `src/core/**`，任何引入 `src/ui/**`、`src/adapters/**`、`three` 或 DOM 全局对象的代码直接破坏构建。
2. `src/ui/**` 只能通过 `src/core/ports/*` 访问存档与基准线，通过 `SimWorkerClient` 驱动模拟，禁止在主线程直接跑正式判题。
3. 关卡特化逻辑零容忍：`src/**` 中不得出现任何诸如 `if (level.id === 'ch1.stale-read')` 的硬编码分支。

### 10.3 首屏与按需分包预算（Bundle Budget）

| 分包（Chunk） | 包含内容 | 加载时机 | Gzip 体积上限 |
| :--- | :--- | :--- | :--- |
| `app-shell + workbench` | 路由、设计系统、工作台画布、检查器、结算页、存档与遥测适配器 | 首屏（若直接通过关卡链接进入工作台，甚至无需加载 Three.js） | ≤ 90 KB |
| `sim-worker` | `src/core/sim` + `src/core/scoring` + 组件目录 | 进入工作台时后台预热 Worker | ≤ 65 KB |
| `world-map-3d` | Three.js + `src/ui/world-map/*` 着色器 | 进入首页星海地图时加载 | ≤ 180 KB |
| `code-layer-go` | CodeMirror 6 + Yaegi `wasm32-wasip1` 运行时 | 玩家首次点击第二层代码支线或组件“写实现”时加载（Service Worker 永久缓存） | Editor ≤ 110 KB；WASM 按 04 PoC 预算（预估 2.5–4 MB brotli） |

---

## 11. 关卡内容生产与自动化回归工具链

遵循“内容即数据”原则，设计者（01/02/05）编写 YAML，工具链在构建期与 CI 期完成全部校验、编译与数值回归，**把平衡缺陷拦在合并进主干之前**。

### 11.1 内容编译与测试流水线

```mermaid
flowchart LR
  YAML["content/**/*.yaml<br/>章节 · 关卡 · 参考解 · 探针"] --> Lint["1. Schema & 文案 Lint<br/>scripts/content-lint.ts"]
  Lint --> SimCheck["2. Headless 确定性回归<br/>scripts/content-verify.ts"]
  SimCheck --> Gen["3. 锚点与平推曲线生成<br/>anchors + moneyCurve"]
  Gen --> Dist["public/content/*.json<br/>前端运行时只读产物"]
  SimCheck --> Golden["levels/*/golden.json<br/>Git 版本化数值基线"]
```

### 11.2 静态校验器（`npm run content:lint`）

每一次保存或 PR 提交时，先过静态规则，耗时 < 1 秒：
1. **JSON Schema 严格校验**：校验 `catalog`、`chapter`、`level`、`design` 四个 Schema，拒绝未知字段（`additionalProperties: false`）。
2. **引用完整性**：
   - `chapter.yaml` 中所有 `levelId` 存在，且 `unlockRules` 与 `edges` 构成有向无环图（DAG）；
   - 每条 `carriesArch: true` 的入边，目标关的 `start.inheritFrom` 必须包含该前驱关；
   - 关卡 `toolbox`、`designs/*.yaml`、`evolutionPatch` 引用的组件类型、档位（tier）、参数名必须存在于 `components.yaml`；
   - `failures[]` 的 `code` 必须是 03 注册的合法失败码，且关卡 `constraints` 中配置的每一种可能违例都有对应的 `failures[]` 条目兜底。
3. **“不写文章”与零 emoji 机械门禁（对齐 `_context.md` §一、§六与 00 §4.6）**：
   - `brief.lines`：最多 3 行，每行 ≤ 40 个汉字/字符；且扫描违禁词表（不得出现该关 `toolbox` 解法组件名或操作暗示词）；
   - `failures[].recap`：单句 ≤ 60 字，禁止换行；
   - `failures[].hints.L1/L2/L3`：每级 ≤ 80 字；
   - 全仓 `content/**` 与 `src/ui/**` 正则扫描 Extended Pictographic Unicode 区段，**出现任何 emoji 直接报错退出**。

### 11.3 Headless 数值平衡回归（`npm run content:verify`）

Node CLI 直接加载 `src/core/sim` 与 `src/core/scoring`，对每一关（含全部 `variants`）用关卡定义的 3 个种子 `[main, v1, v2]` Headless 跑完所有内置方案，单关耗时 < 400 ms，全章 6 关 < 3 秒：

| 校验对象 | 必须满足的断言（任一失败则 CI 标红） | 对应设计原则 |
| :--- | :--- | :--- |
| `designs/initial.yaml`（初始架构） | 正式判题必须 **FAIL**，且触发的首要失败码必须等于关卡预设的教学痛点失败码 | 防止初始状态就能混过关 |
| `designs/standard.yaml`（标准存档） | 叠加 `evolutionPatch` 后必须合法（不越界工具箱），但直接运行必须 **FAIL**（痛点待玩家解决） | 串联关“从标准存档开始”起点可靠 |
| 串联继承连通性 | 将前驱关的 `ref-entry`、`ref-senior`、`ref-extreme` 分别作为输入，跑完本关 `evolutionPatch`，校验生成的快照结构合法 | 保证上一关的三种典型通关架构继承到下一关不会崩 |
| `ref-entry.yaml`（入门参考线） | 3 种子全部 **PASS**；`costUsd <= budget.softMonthlyUsd`；算出的评级必须落入 `入门` 区间 | 入门线可达且在软预算内 |
| `ref-senior.yaml`（资深参考线） | 3 种子全部 **PASS**；评级落入 `资深`；且在成本、p99、可靠性三维上不得全部劣于 `ref-entry` | 资深线作为 1.0x 基准有效 |
| `ref-extreme.yaml`（极限参考线） | 3 种子全部 **PASS**；综合分 `composite >= 90`（落入 `极限`）；且与 `ref-senior` 的 `topologyDigest` 结构不同（首关 1-1 豁免，对齐 00 #51） | 强制验证“每关至少 2 条结构不同的通关路线” |
| `ref-brute.yaml`（平推线，若存在） | 仅在 `problemClass == "capacity"` 关卡存在：3 种子 **PASS**，但 `costUsd > budget.softMonthlyUsd`，评级被封顶为 `达标` | 验证容量关“能用钱平推但拿不到好评级” |
| `probes/*.yaml`（反例与悖论探针） | 每个探针断言其预期结果：例如正确性关的 `probe-max-hardware.yaml`（全换成顶配 XL 机器）必须 **FAIL** 且 `violations.total > 0`；扩容悖论关的 `probe-more-nodes.yaml`（加更多节点）必须比少节点方案 `p99Ms` 更高或吞吐更低 | 机械化守护“问题三分类”（容量 / 正确性 / 扩容悖论） |

### 11.4 编译期产物生成与 Golden 锁死

`content:verify` 通过后，构建脚本自动把实测出的参考线数值写入编译产物 `public/content/chapters/<ch>.json`：
1. **固化 `references.{bruteForce,entry,senior,extreme}.metrics`**：设计者在 YAML 里只维护参考方案的拓扑 `design`，**不需要手填参考线的 p99 和综合分**——全部由模拟器在构建期真实跑出来填入，彻底杜绝“文档写的参考线分数和引擎算出来的不一致”。
2. **生成结算页 `moneyCurve`（成本-违例散点序列）**：对 `correctness` 与 `scalingParadox` 关卡，构建脚本自动执行一组梯度探针（例如把机器从 S → M → L → XL 递增，或把节点数从 2 → 4 → 8 递增，共 4–6 个点），把跑出来的 `[{label, costUsd, p99Ms, violationsTotal, pass}]` 数组写入关卡 JSON。06 结算页直接读取该数组绘制“花再多钱违例数仍是横线 / 节点越多延迟越炸”的对比底图，再把玩家本局的实测点叠加上去。
3. **`golden.json` 回归比对**：每次修改 `src/core/sim` 或 `components.yaml` 后，`content:verify --diff-golden` 会对比所有关卡参考方案与探针的新旧输出；任何非预期的通关状态翻转或指标漂移 > 2% 都会阻断 CI，要求作者显式确认并更新 `golden.json`。
4. **本地热重载创作模式（`npm run dev:author`）**：启动 Vite 时挂载内容监听插件，设计者修改任意 `level.yaml` 或在工作台里搭好一套架构点“导出为 `ref-senior.yaml`”后，终端在 300 ms 内自动重跑该关的 4 条参考线并在工作台右上角开发者抽屉实时刷新锚点分布。

---

## 12. 三期部署架构、现有仓库迁移计划与开放问题

### 12.1 三期部署与基础设施演进

| 维度 | 第一期（第 1 章竖切片内测） | 第二期（开放第二层 Go 实现） | 第三期（社区、全服分布图、排行榜） |
| :--- | :--- | :--- | :--- |
| 前端静态资源 | Cloudflare Pages / Vercel 静态托管（全球 CDN，按 Git commit 预览部署） | 同左；新增 `.wasm` 静态产物（配置 `Content-Type: application/wasm` + Brotli 预压缩 + `Cache-Control: public, max-age=31536000, immutable`） | 同左 |
| 遥测接收与存储 | Cloudflare Worker（`/v1/events`）+ Cloudflare D1（SQLite）单表；每天定时导出 Parquet 备份到 R2 | 同左 | 汇入主后端事件流（ClickHouse 或 PostgreSQL 按月分区表） |
| 业务后端与数据库 | **无** | **无**（若触发 04 Plan B，仅部署一个无状态 `go build` Cloud Run / Fly.io 容器，按源码哈希写 R2 缓存） | Go API 服务（2 实例，Fly.io / Cloud Run）+ 托管 PostgreSQL 16 + Cloudflare R2 对象存储（存分享快照与直方图 JSON） |
| 判题复核集群 | **无**（纯浏览器 Worker 本地判题） | **无** | Node 22 复核 Worker（消费队列，运行 `@vibe/sim-core` + `@vibe/go-runtime-wasm`，按 CPU 队列长度自动扩缩 1–8 实例） |
| CI/CD 流水线 | GitHub Actions：`typecheck` → `eslint`（含禁 emoji 与 core 依赖边界）→ `vitest`（引擎确定性 + 存档迁移）→ `content:lint` → `content:verify`（全关卡 4 参考线 + 探针回归）→ 部署预览环境 | 同左 + Go 代码关标准答案在 Yaegi-wasm 下的单元测试与步数基准回归 | 同左 + 后端集成测试 + 复核 Worker 与浏览器端跨平台确定性一致性测试（Linux x64 vs macOS ARM vs Chromium WASM 逐位比对） |
| 预估月均基础设施成本 | **$0 – $5 / 月**（全在免费额度内） | **$0 – $15 / 月**（Plan A 为 $0；Plan B 仅编译缓存穿透时计费） | **$40 – $120 / 月**（支撑 10,000 MAU；重负载的分布图与分享页全部由 CDN 静态缓存扛下） |

### 12.2 现有仓库（`c:\Users\29459\Desktop\VIBE`）迁移计划表

依据 `_context.md` §七的资产处置决议，对当前仓库全部目录与文件逐一制定“保留 / 改造 / 搁置 / 删除”路径：

| 现有路径 | 当前职责 | 处置决定 | 具体迁移与改造动作 |
| :--- | :--- | :--- | :--- |
| `src/hub/sky/scene.js` `starLayers.js` `nebulaLayers.js` `constellation.js` `cameraRig.js` `passes.js` `planet.js` `blackHole.js` `meteors.js` | Three.js 3D 分层星空、星座连线、气态巨行星、黑洞引力透镜、跃迁相机控制 | **保留并改造** | 迁入 `src/ui/world-map/sky/` 并加 TS 类型声明：将原本硬编码的“作品星位”改为读取 `chapter.yaml` 的 `worldMap.constellation`；星座 = 章节，恒星 = 关卡，根据 `localStorage` 中的通关摘要实时点亮恒星与星座连线；黑洞保留为第 10 章终章实体；进入关卡工作台时调用 `pauseSkyLoop()` 释放 GPU |
| `src/hub/sky/workStars.js` `src/works.js` `src/site.js` | 旧“作品集展馆”星位注册表与站点标题文案 | **改造替换** | 替换为 `src/adapters/content-loader/chapterRegistry.ts`，数据源改为编译后的 `public/content/chapters/*.json`，不再硬编码作品列表 |
| `src/hub/main.js` `src/hub/style.css` `index.html` | 首页入口、相机交互、星图 HUD | **改造** | 保留相机拖拽、滚轮缩放、点击星体环绕聚焦与跃迁动画；**剥离**所有旧的“身份切换栏”、“剧情导览卡”和展馆式浮层，替换为 06 定义的极简章节面板与关卡进入入口 |
| `src/hub/sound.js` | Web Audio 合成环境音与交互音效 | **保留并收敛** | 迁入 `src/ui/shell/sound.ts`，默认静音或极克制的低频机械确认音，在顶栏提供一键开关（状态持久化在 `vibe.profile.v1`） |
| `src/shared/transition.js` | 页面跃迁过渡动画 | **保留并改造** | 从“多页面 `location.href` 跳转过渡”改造为 SPA 内部“3D 世界地图 <-> 2D 关卡工作台”的镜头推进淡入淡出过渡 |
| `works/raft/raftEngine.js` `works/raft/protocols.js` | Raft / Paxos / PBFT / Gossip 离散状态机、消息飞行、节点故障与分区仿真内核 | **保留内核，抽离复用** | 作为 `src/core/sim/consensus/` 的算法原型与第 6 章（共识章节）的专用引擎基础；将其中的确定性随机数、消息队列、网络延迟/丢包模型提炼合并进 03 的通用模拟内核，剥离里面夹杂的 emoji 字符串 |
| `works/raft/main.js` `works/raft/style.css` `works/raft/index.html` | 旧共识实验室独立页面、Canvas 节点连线渲染与底部控制栏 | **提炼后归档** | 其中的 Canvas 2D 高清缩放（DPR 自适应）、弧线数据包飞行动画、节点压力环绘制代码提炼进 `src/ui/workbench/canvas/`；原独立 HTML 页面在第 6 章正式关卡上线后移除 |
| `src/shared/persona.js` | “漫游者 / 闯关者 / 面试官”三态身份切换器、本地身份存储与满屏 emoji 弹窗 | **彻底删除** | `_context.md` §一、§七明确否决身份分层；删除该文件及所有页面中的 `initPersona()` 调用与 `.persona-*` 样式 |
| `src/shared/techDrawer.js` | 旧作品右上角“技术说明文章抽屉” | **彻底删除** | 违反“不写文章、不在画布四周堆悬浮说明框”原则，直接移除 |
| `works/galaxy/*` `public/covers/galaxy.png` | 14 万粒子 WebGL 星系独立演示页 | **暂时搁置（从构建入口移除）** | 移入 `archive/galaxy/` 或在 `vite.config.ts` 中移出构建入口，不打入生产包，避免拖慢构建与首屏体积 |
| `scripts/new-work.mjs` | 生成旧“作品页”脚手架脚本 | **替换为内容工具链** | 删除 `new-work.mjs`；新建 `scripts/new-level.ts`（一键生成关卡目录与 `level.yaml` / `designs/*.yaml` 模板）、`scripts/content-lint.ts`、`scripts/content-verify.ts` |
| `vite.config.js` `package.json` | 多页面 Rollup 输入配置（`main` / `galaxy` / `raft`） | **改造** | 升级为 `vite.config.ts`：配置 SPA 入口、`worker.format = 'es'`、构建前自动运行 `content:compile`，并接入 `vitest` 与 TypeScript 严格检查 |

#### 分步迁移执行顺序（第一期动工前 4 步走）
1. **第 1 步（清创与建骨架，0.5 天）**：删除 `src/shared/persona.js`、`src/shared/techDrawer.js`、`scripts/new-work.mjs`；从 `vite.config.js` 移除 `works/galaxy` 入口；建立 `src/core`、`src/worker`、`src/adapters`、`src/ui`、`content`、`schema` 目录骨架与 ESLint 边界规则。
2. **第 2 步（Schema 与内容流水线就位，1 天）**：落盘 `schema/*.schema.json`、`content/catalog/components.yaml` 以及第一章 `ch1` 的 6 关 YAML 骨架；跑通 `npm run content:lint`。
3. **第 3 步（纯核心与 Headless 回归跑通，2–3 天）**：实现 `src/core/sim`（03）、`src/core/scoring`（02）、`src/core/level` 与 `src/core/save`；在不写任何 UI 的情况下，先用 `npm run content:verify` 把第一章 6 关的 4 条参考线与探针全部跑绿并生成 `golden.json`。
4. **第 4 步（工作台 UI + 3D 星图接通 + 遥测上线，3–4 天）**：把 `src/hub/sky/*` 接上 `ch1/chapter.yaml`，实现 06 定义的四区工作台、结算页与确定性回放，接入 `IndexedDB` 存档与遥测 Worker，完成第一期可玩竖切片。

---

## 13. 开放问题（Open Questions）

| 编号 | 议题 | 备选方案与当前倾向 | 关联模块 | 拍板时机 |
| :--- | :--- | :--- | :--- | :--- |
| OQ-07-1 | **第一期无后端时的“轻量方案分享”是否支持纯 URL 分享？** | **方案 A（推荐）**：除了导出 `.vibe-design.json` 和 PNG 成绩卡外，同时支持把 `Design` JSON 用 `CompressionStream('deflate-raw')` 压缩后 Base64URL 编码进哈希路由 `#import=<payload>`（单关 15 个节点约 350–600 字符），学生可以直接复制一条 URL 发到微信/群聊，点开即在本地预览或导入，**零后端成本**。<br/>**方案 B**：第一期只做文件与 PNG 导出，短链留到第三期后端。 | 06 / 00 | 第一期开发排期前 |
| OQ-07-2 | **第一期遥测接收端的部署归属与域名** | **倾向**：使用 Cloudflare Worker + D1 绑定在主站同根域名的子域（如 `t.<domain>/v1/events`），避免跨站请求被浏览器隐私插件当作第三方广告追踪器误杀；同时保留设置页“一键导出本地 `.jsonl` 日志”作为校园网/离线环境下的 100% 兜底（回应 00 R8）。 | 00 | 第一期内测发布前 |
| OQ-07-3 | **关卡平衡大版本（`level.version.major`）升级时，已继承该关旧架构的下游串联关草稿如何处理？** | **倾向**：下游关卡已经克隆生成的 `workingSnapshot` 不强制重置（保证玩家正在搭的半成品不丢），但在工作台顶栏提示“前驱关平衡已更新，可继续当前草稿或重新从前驱关继承”；旧版本的 `bestRating` 保留并打上 `v1` 历史标签。 | 01 / 02 | 第一期首轮内测调优前 |
| OQ-07-4 | **第二期 Yaegi-wasm 的包体积与首屏预热策略** | 待 04 完成第 0 周 PoC 实测 brotli 后的真实体积：若 ≤ 3 MB，可在玩家进入含代码支线的章节（如第 1 章通关 1-1 后）通过 `requestIdleCallback` 在后台静默预缓存到 Service Worker；若 > 5 MB，则仅在玩家点击代码支线节点时显示加载进度条按需拉取。 | 04 / 06 | 第二期启动前（依赖 04 PoC） |
| OQ-07-5 | **第三期复核 Worker 对历史引擎版本的保留窗口** | **倾向**：NPM 私库或 Git Submodule 保留最近 2 个 `engineVersion` 大版本的 `@vibe/sim-core` 包；超过 2 个大版本的历史分享链接仍可查看静态拓扑与快照指标，但不再支持服务端重跑上榜。 | 03 / 04 | 第三期启动前 |
