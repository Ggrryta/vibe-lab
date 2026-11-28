// 用法：npm run new <slug> [标题]
// 例：  npm run new fluid "Fluid"
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [slug, titleArg] = process.argv.slice(2);

if (!slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
  console.error('请提供作品 slug（小写字母、数字、短横线），例如：npm run new fluid');
  process.exit(1);
}

const dir = resolve(root, 'works', slug);
if (existsSync(dir)) {
  console.error(`works/${slug} 已存在`);
  process.exit(1);
}

const title = titleArg || slug.replace(/(^|-)(\w)/g, (_, s, c) => (s ? ' ' : '') + c.toUpperCase());

mkdirSync(dir, { recursive: true });

writeFileSync(
  resolve(dir, 'index.html'),
  `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
  </head>
  <body>
    <canvas id="c"></canvas>
    <a class="back" href="../../" data-back>← 返回作品集</a>
    <script type="module" src="./main.js"></script>
  </body>
</html>
`
);

writeFileSync(
  resolve(dir, 'style.css'),
  `html, body { margin: 0; height: 100%; overflow: hidden; background: #111; color: #eee; font-family: system-ui, sans-serif; }
#c { position: fixed; inset: 0; width: 100%; height: 100%; display: block; }
.back { position: fixed; top: 20px; left: 20px; padding: 12px 16px; color: inherit; text-decoration: none; background: rgba(0,0,0,.4); border-radius: 999px; }
`
);

writeFileSync(
  resolve(dir, 'main.js'),
  `import './style.css';
import { initWork } from '../../src/shared/transition.js';

initWork('${slug}');

// ${title}：从这里开始你的实验
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

const resize = () => {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
};
addEventListener('resize', resize);
resize();

const loop = (t) => {
  ctx.fillStyle = 'rgba(17,17,17,0.2)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const x = canvas.width / 2 + Math.cos(t / 600) * 200 * devicePixelRatio;
  const y = canvas.height / 2 + Math.sin(t / 400) * 120 * devicePixelRatio;
  ctx.fillStyle = '#c6ff4a';
  ctx.beginPath();
  ctx.arc(x, y, 12 * devicePixelRatio, 0, Math.PI * 2);
  ctx.fill();
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
`
);

// 追加到作品清单
const worksFile = resolve(root, 'src', 'works.js');
const src = readFileSync(worksFile, 'utf8');
const entry = `  {
    slug: '${slug}',
    title: '${title}',
    titleZh: '',
    year: ${new Date().getFullYear()},
    tech: ['Canvas'],
    description: '一句话介绍这个作品。',
    accent: '#c6ff4a',
    cover: '', // 例：'covers/${slug}.png'，放在 public/covers/ 下
  },
`;
const idx = src.lastIndexOf('];');
writeFileSync(worksFile, src.slice(0, idx) + entry + src.slice(idx));

console.log(`✔ 已创建 works/${slug}/ 并加入 src/works.js`);
console.log(`  运行 npm run dev 后访问 http://localhost:5173/works/${slug}/`);
