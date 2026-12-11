// ============================================================================
// 星谷庄园物语 — Application Bootstrap & Verification Hook
// ============================================================================

import './style.css';
import './ui/gachaStage.css';
import { initWork } from '../../src/shared/transition.js';
import { SoundEngine } from './audio/soundEngine.js';
import { SpriteAtlas } from './art/spriteAtlas.js';
import { ManorEngine } from './game/engine.js';
import { WorldRenderer } from './render/worldRenderer.js';
import { ManorHUD } from './ui/hud.js';

initWork('manor');

const canvas = document.getElementById('manor-canvas');
const sound = new SoundEngine();
const atlas = new SpriteAtlas();
const engine = new ManorEngine();

// Sync initial seasonal art & ambience
atlas.setSeason(engine.state.season);
sound.setSeason(engine.state.season);
sound.setWeather(engine.state.weather);

const renderer = new WorldRenderer(canvas, engine, atlas);
const hud = new ManorHUD(engine, renderer, atlas, sound);

// Re-sync pixel item icons & open modals progressively as CC0/TinyFarm PNG sheets finish loading
if (typeof atlas.onReady === 'function') {
  atlas.onReady(() => {
    hud._syncHotbar(true);
    hud.gachaStageUI?.refreshOnAtlasReady();
    if (hud.activeModal && hud.activeModal !== 'gacha_tavern') {
      hud._rerenderCurrentModal();
    }
  });
}

// Ensure canvas fits viewport cleanly
renderer.resize();
renderer.centerOnPlayer(true);
window.addEventListener('resize', () => renderer.resize());

// Bind engine event bus (handles both positional args and payload-object forms)
engine.on('sfx', (arg1, arg2) => {
  if (typeof arg1 === 'string') {
    sound.play(arg1, arg2 || {});
  } else if (arg1 && typeof arg1 === 'object') {
    sound.play(arg1.name || arg1.sfx, arg1);
  }
});

engine.on('toast', (arg1, arg2) => {
  if (typeof arg1 === 'string') {
    hud.showToast(arg1, arg2 || 'info');
  } else if (arg1 && typeof arg1 === 'object') {
    hud.showToast(arg1.text || arg1.message || '', arg1.tone || 'info');
  }
});

engine.on('openModal', (arg1, arg2) => {
  if (typeof arg1 === 'string') {
    hud.openModal(arg1, arg2 ?? null);
  } else if (arg1 && typeof arg1 === 'object') {
    hud.openModal(arg1.modal || arg1.modalName || arg1.name, arg1.data ?? arg1);
  }
});

engine.on('dayStart', () => {
  atlas.setSeason(engine.state.season);
  sound.setSeason(engine.state.season);
  sound.setWeather(engine.state.weather);
  sound.play('rooster');
  renderer.centerOnPlayer(false);
});

// Resume pending overnight summary if reloaded mid-sleep
if (engine.state.pendingOvernightSummary) {
  hud.openModal('shipping_summary', engine.state.pendingOvernightSummary);
}

// Autosave every 15 seconds and on page leave
setInterval(() => engine.save(), 15000);
window.addEventListener('beforeunload', () => engine.save());

// 60 FPS Main Loop with real dt (skips heavy world canvas redraw while Gacha Altar/Inspector is fullscreen)
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  const gachaOpen = !!(hud.gachaStageUI && hud.gachaStageUI.isOpen());
  if (!gachaOpen) {
    engine.update(dt);
    renderer.render(now / 1000, dt);
    hud.update(dt);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Clean debug & verification hook
window.__manor = {
  engine,
  renderer,
  atlas,
  hud,
  sound,
  gachaStage: hud.gachaStageUI,
  openModal: (name, data) => hud.openModal(name, data),
  closeModal: () => hud.closeModal(),
  inspectWorker: (workerId) => hud.inspectWorker(workerId),
  skipDay: () => {
    engine.sleepAndAdvanceDay();
    return engine.state.pendingOvernightSummary;
  },
  confirmDay: () => {
    engine.confirmNewDay();
    hud.closeModal();
  },
  openPack: (packId = 'meadow_pack') => engine.openPack(packId),
  triggerFishing: () => {
    // Move player to west tip of fishing pier & cast rod into pond
    engine.state.player.x = 9.5;
    engine.state.player.y = 18.5;
    engine.state.player.facing = 'left';
    engine.selectHotbar(5);
    engine.useSelectedTool();
    return engine.state.fishing;
  },
};
