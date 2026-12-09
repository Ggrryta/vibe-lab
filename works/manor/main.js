import './style.css';
import { initWork } from '../../src/shared/transition.js';
import { ManorEngine } from './manorEngine.js';
import { ManorRenderer } from './manorRenderer.js';
import { ManorUI } from './ui.js';

initWork('manor');

const canvas = document.getElementById('manor-canvas');
const engine = new ManorEngine();
const renderer = new ManorRenderer(canvas, engine);
const ui = new ManorUI(engine, renderer);

// 自动存档定时器
setInterval(() => engine.save(), 10000);

// 首次进入欢迎引导提示
if (engine.stats.packsOpened === 0) {
  setTimeout(() => {
    ui.showToast('👋 欢迎庄园主！先点底部「🎴 抽打工人」撕一包卡，再建建筑触发相性吧！', 'combo');
  }, 500);
}

// 60fps 主循环
let lastTime = performance.now();
function loop(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;
  engine.update(dt);
  renderer.render(now / 1000);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
