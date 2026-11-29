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
    title: 'Raft Consensus',
    titleZh: '分布式共识星群',
    year: 2026,
    tech: ['Go Architecture', 'MIT 6.824', 'Distributed'],
    description: '可交互的 Raft 分布式一致性协议沙盒：亲手击毁 Leader、激光切开网络分区脑裂，观察多数派提交与脏日志回滚自愈。',
    accent: '#ffb800',
    cover: 'covers/raft.png',
  },
];
