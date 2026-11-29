// 作品清单：首页按这里的顺序点亮星位。新增作品可运行 `npm run new <slug>` 自动追加。
export const works = [
  {
    slug: 'galaxy',
    title: 'Galaxy',
    titleZh: '粒子星系',
    year: 2026,
    tech: ['Three.js', 'GLSL', 'SIMD'],
    description: '十几万颗粒子组成的旋臂星系。鼠标搅动引力场，点击释放一圈冲击波，内置零 GC 并行计算拆解。',
    accent: '#7fb2ff',
    cover: 'covers/galaxy.png',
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
  },
];
