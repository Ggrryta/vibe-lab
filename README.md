# VIBE LAB

个人 Web 实验作品集。首页是极简暗色 + 可交互的 WebGL 等高线背景，每个作品是一个**完全独立的页面**，可以有自己的技术栈和视觉风格，互不干扰。

## 开始

```bash
npm install
npm run dev      # 开发：http://localhost:5173
npm run build    # 构建到 dist/，可直接部署到任何静态托管
npm run preview  # 本地预览构建结果
```

## 目录

```
index.html            首页（作品集）
src/site.js           站点名字、简介、链接 ← 先改这里
src/works.js          作品清单（顺序 = 首页展示顺序）
src/hub/              首页的样式、脚本、着色器背景
works/<slug>/         每个作品一个文件夹，各自有 index.html
public/covers/        作品封面图（首页悬停预览用）
scripts/new-work.mjs  新建作品脚手架
```

## 添加新作品

```bash
npm run new fluid "Fluid"
```

会自动：

1. 创建 `works/fluid/`（index.html + main.js + style.css 起步模板）
2. 在 `src/works.js` 追加一条记录

然后改 `works.js` 里的介绍、主题色 `accent`（首页悬停时背景会染上这个颜色），再放一张封面到 `public/covers/fluid.png`。`vite.config.js` 会自动发现新页面，无需额外配置。

## 已有作品

| # | 作品 | 技术 | 交互 |
|---|---|---|---|
| 01 | Galaxy 粒子星系 | Three.js · 自定义 GLSL · Bloom | 拖拽旋转、鼠标引力场、单击冲击波、参数面板、随机生成、截图 |

## 部署

`dist/` 是纯静态文件，使用相对路径，可以部署到 Vercel / Netlify / Cloudflare Pages / GitHub Pages 的任意路径下。
