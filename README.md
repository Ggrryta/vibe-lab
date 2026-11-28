# VIBE LAB

个人 Web 实验星图。首页是一片可探索的深空星图：每件作品都是一颗发光的星，鼠标靠近会触发引力透镜与星图信息卡，点击会穿越星光潜入作品页；每个作品是一个**完全独立的页面**，技术栈与视觉风格互不干扰。

## 开始

```bash
npm install
npm run dev      # 开发：http://localhost:5173
npm run build    # 构建到 dist/，可直接部署到任何静态托管
npm run preview  # 本地预览构建结果
```

URL 参数 `/?still` 可跳过开场动画并静止星空，适合截图或调试。

## 首页星图特性

- **7 星位星座**：星座预留 7 个星位（超过 7 件会自动向外延伸），已发布作品为亮星，未填充位置为暗星；每新增一件作品就会点亮一颗星并连成实线。
- **曲速开场**：首次进入时星海向镜头冲刺减速，星云浮现，作品星依次点亮并绘制星座连线。
- **引力透镜与穿越转场**：悬停触发引力透镜与信息卡；点击潜入作品页，返回时从对应星星退回星空。
- **环境音开关**：右上角喇叭图标可开启/关闭 Web Audio 合成太空环境音与悬停音阶（默认关闭）。
- **列表抽屉**：右上角「列表」提供传统目录视图与无 WebGL 回退。

## 目录

```
index.html              首页（星图）
src/site.js             站点名字、简介、链接 ← 先改这里
src/works.js            作品清单（顺序 = 星位点亮顺序）
src/shared/transition.js 作品页到达/返回过渡效果
src/hub/                首页样式、交互、声音与 sky/* 3D 场景
works/<slug>/           每个作品一个文件夹，各自有 index.html
public/covers/          作品封面图（列表抽屉用）
scripts/new-work.mjs    新建作品脚手架
```

## 添加新作品

```bash
npm run new fluid "Fluid"
```

会自动：

1. 创建 `works/fluid/`（`index.html` + `main.js` + `style.css` 起步模板，已接入 `initWork('fluid')` 与 `data-back`）
2. 在 `src/works.js` 追加一条记录，点亮下一颗星

任何手工创建的作品页只需在返回链接上加 `data-back` 属性并在入口 JS 调用 `initWork('<slug>')`，即可接入星空往返转场。

## 已有作品

| # | 作品 | 技术 | 交互 |
|---|---|---|---|
| 01 | Galaxy 粒子星系 | Three.js · 自定义 GLSL · Bloom | 拖拽旋转、鼠标引力场、单击冲击波、参数面板、随机生成、截图 |

## 部署

`dist/` 是纯静态文件，使用相对路径，可以部署到 Vercel / Netlify / Cloudflare Pages / GitHub Pages 的任意路径下。
