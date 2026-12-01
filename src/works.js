// 作品清单：首页按这里的顺序点亮星位。新增作品可运行 `npm run new <slug>` 自动追加。
export const works = [
  {
    slug: 'tradeoff',
    title: 'TRADEOFF',
    titleZh: '取舍 · 系统设计游戏',
    year: 2026,
    tech: ['DES Simulation', 'Chapter 1 (6 Levels)', '3-Seed Judge'],
    description: '关卡制系统设计游戏：在预算与约束中搭建架构、在模拟流量下观察崩溃与瓶颈，再用更少的钱把它修好。',
    accent: '#3b82f6',
    cover: '',
  },
  {
    slug: 'galaxy',
    title: 'Galaxy',
    titleZh: '粒子星系',
    year: 2026,
    tech: ['Three.js', 'GLSL', 'SIMD'],
    description: '十几万颗粒子组成的旋臂星系。鼠标搅动引力场，点击释放一圈冲击波，内置零 GC 并行计算拆解。',
    accent: '#7fb2ff',
    cover: 'covers/galaxy.png',
    personaCopy: {
      explorer: {
        cardDesc: '“14 万颗星辰在你指尖汇成旋转银河。”无需调节复杂滑块，在底部「星系导演台」一键切换 4 种宇宙大片镜头，划过鼠标掀起引力涟漪。',
        cardFoot: '视觉奇观 · 零门槛互动',
        cardEnter: '环绕观赏',
        cardDirect: '进入导演台',
        inspectDesc:
          '“14 万颗星辰在你指尖汇成旋转银河。”进入作品空间后，无需调节任何复杂滑块，只需在底部「星系导演台」一键切换 4 种宇宙大片镜头，或划过鼠标掀起引力涟漪。',
        teleSpec: '4 大电影镜头 · 零门槛交互',
        inspectEnter: '🎬 进入星系漫游导演台 →',
        listHighlight: '🎬 亮点：内置 4 组宇宙大片镜头，一键深空巡航',
      },
      builder: {
        cardDesc: '“14 万颗粒子是如何不用一行物理碰撞代码画出来的？”用 3 个分步开关，亲手从「极坐标对数螺线骨架」一路拼装到「幂律色温散射」与「HDR 辉光」。',
        cardFoot: '3步原理拆解 · 实时 Shader 实验室',
        cardEnter: '跃迁观测',
        cardDirect: '动手拆解',
        inspectDesc:
          '“14 万颗粒子是如何不用一行物理碰撞代码画出来的？”进入实验室后，用 3 个分步开关亲手从「极坐标对数螺线骨架」一路拼装到「幂律色温散射」与「HDR 辉光」。',
        teleSpec: '3 步着色器拆解 · 参数沙盒',
        inspectEnter: '🔬 进入 3 步着色器拆解实验室 →',
        listHighlight: '🔬 亮点：3 步互动滑块，亲手拼装对数螺线与辉光着色器',
      },
      interviewer: {
        cardDesc: '“单 DrawCall 驱动 140K 顶点 60FPS 满帧渲染。”采用扁平 Float32Array 预分配与顶点着色器 SIMD 位移，0 GC 抖动，对标 Go SoA 批处理流水线。',
        cardFoot: 'Three.js · GLSL SIMD · 零 GC 内存对齐',
        cardEnter: '架构遥测',
        cardDirect: '验货源码',
        inspectDesc:
          '“单 DrawCall 驱动 140K 顶点 60FPS 满帧渲染。”采用扁平 Float32Array 预分配与顶点着色器 SIMD 位移，0 GC 抖动，对标 Go Struct-of-Arrays 批处理流水线。',
        teleSpec: '140K 顶点 · 1 DrawCall · 0 GC',
        inspectEnter: '⌘ 进入 GPU 性能遥测与源码剖析 →',
        listHighlight: '⌘ 亮点：140K 粒子 0 GC 内存布局 & Go 1.23 批处理架构对标',
      },
    },
  },
  {
    slug: 'raft',
    title: 'Consensus Arena',
    titleZh: '分布式共识全谱实验室',
    year: 2026,
    tech: ['Raft · Paxos', 'PBFT · Gossip', 'Go Architecture'],
    description: '四大分布式共识算法同台竞技：Raft 脑裂自愈、Paxos 双主活锁、PBFT 拜占庭叛徒交叉验签、Gossip 流言传染收敛。',
    accent: '#ffb800',
    cover: 'covers/raft.png',
    personaCopy: {
      explorer: {
        cardDesc: '“断网、抢麦或群里出了内鬼，5 台电脑如何保证你的微信转账绝不丢钱？”把枯燥的服务器协议变成「微信主账本」「双收银员抢麦」和「群聊抓内鬼」4 个互动故事。',
        cardFoot: '生活隐喻 · 3步剧情引导',
        cardEnter: '环绕观赏',
        cardDirect: '故事模式',
        inspectDesc:
          '“断网、抢麦或群里出了内鬼，5 台电脑如何保证你的微信转账绝不丢钱？”把枯燥的服务器协议变成「微信主账本」「双收银员抢麦」和「群聊抓内鬼」4 个互动故事，配 3 步电影定格字幕。',
        teleSpec: '4 个生活故事 · 3 步剧情导览',
        inspectEnter: '📖 进入故事导览模式 →',
        listHighlight: '📖 亮点：微信转账/群聊抓内鬼隐喻，3 步电影字幕导览',
      },
      builder: {
        cardDesc: '“为什么 Paxos 会无限抢麦活锁？PBFT 怎么揪出双花叛徒？”接手 4 个实战破局挑战 —— 亲手剪断网线、策反节点，看懂四大共识算法的死穴与自愈机制。',
        cardFoot: '互动故障注入 · 4大协议闯关',
        cardEnter: '跃迁观测',
        cardDirect: '开始闯关',
        inspectDesc:
          '“为什么 Paxos 会无限抢麦活锁？PBFT 怎么揪出双花叛徒？”进入竞技场接手 4 个实战破局挑战 —— 亲手剪断网线、策反节点，看懂四大共识算法的死穴与自愈机制。',
        teleSpec: '4 大破局挑战 · 故障沙盒',
        inspectEnter: '🎯 进入协议闯关竞技场 →',
        listHighlight: '🎯 亮点：4 大分布式故障闯关任务，亲手复现活锁与脑裂',
      },
      interviewer: {
        cardDesc: '“Raft / Paxos / PBFT / Gossip 四协议状态机同台混沌压测。”涵盖分区脑裂日志回滚、Dueling Proposers 活锁、拜占庭 O(N²) 交叉验签与 Go 1.23 实现。',
        cardFoot: 'Raft · Paxos · PBFT · Gossip · Go 1.23',
        cardEnter: '架构遥测',
        cardDirect: '进入压测台',
        inspectDesc:
          '“Raft / Paxos / PBFT / Gossip 四协议状态机同台混沌压测。”涵盖分区脑裂日志回滚、Dueling Proposers 活锁、拜占庭 O(N²) 交叉验签与 Go 1.23 生产级源码对照。',
        teleSpec: '4 协议状态矩阵 · Go 1.23 源码',
        inspectEnter: '⌘ 进入全量状态矩阵与 Go 源码验货台 →',
        listHighlight: '⌘ 亮点：4 协议全量状态矩阵、面试高频拷问条 & Go 1.23 源码剖析',
      },
    },
  },
];
