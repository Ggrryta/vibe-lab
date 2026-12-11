// ============================================================================
// 星谷庄园物语 — Stardew Valley-Grade Atmospheric World Renderer
// Crisp pixel-art camera, Y-sorted living valley, continuous day/night
// lighting with dynamic warm light cutouts, seasonal weather & ambient life,
// gacha worker visuals, building combo links, and Stardew fishing mini-game.
// Strictly conforms to core/contracts.md. Zero per-frame canvas/gradient allocs.
// ============================================================================

import {
  MAP_W,
  MAP_H,
  TILE,
  DAY_DROWSY_MIN,
  TILE_TYPE,
  TOOL_TIERS,
  MACHINES,
  BUILDINGS,
  BUILDING_COMBOS,
  ANIMALS,
  RARITIES,
  WORKER_MAP,
  VILLAGER_MAP,
  ITEMS,
  FISH,
} from '../core/config.js';
import { tileKey, inBounds } from '../core/mapGen.js';
import { SEASON_PALETTES, OUTLINE, MATERIALS } from '../art/palette.js';

const MAP_PX_W = MAP_W * TILE;
const MAP_PX_H = MAP_H * TILE;
const MIN_ZOOM = 1.25;
const MAX_ZOOM = 3.0;
const LIGHT_SCALE = 1.0; // 1:1 CSS-pixel offscreen lighting buffer (crisp with imageSmoothingEnabled = false)

const SEASON_BG = {
  spring: '#45612a',
  summer: '#335226',
  autumn: '#664320',
  winter: '#465e73',
};

const STATION_CUE = {
  farm: '🌾',
  fishing: '🎣',
  ranch: '🥛',
  workshop: '⚙️',
  tavern: '☕',
  hall: '📜',
};

// Continuous Time-of-Day Color Grading Keyframes (minutes from midnight: 360..1440)
// tint: subtle color grading wash; dark: twilight/night darkness overlay alpha & color
const TIME_KEYFRAMES = [
  { min: 360,  tr: 255, tg: 222, tb: 170, ta: 0.12, dr: 28, dg: 34, db: 70, da: 0.09, night: 0.16, mist: 0.16 }, // 6:00 AM misty warm dawn
  { min: 440,  tr: 255, tg: 236, tb: 196, ta: 0.05, dr: 24, dg: 30, db: 64, da: 0.02, night: 0.03, mist: 0.06 }, // 7:20 AM fresh morning
  { min: 540,  tr: 255, tg: 248, tb: 224, ta: 0.00, dr: 16, dg: 24, db: 56, da: 0.00, night: 0.00, mist: 0.00 }, // 9:00 AM crisp sunlight
  { min: 960,  tr: 255, tg: 242, tb: 210, ta: 0.01, dr: 16, dg: 24, db: 56, da: 0.00, night: 0.00, mist: 0.00 }, // 4:00 PM warm afternoon
  { min: 1030, tr: 255, tg: 168, tb: 74,  ta: 0.13, dr: 42, dg: 26, db: 54, da: 0.04, night: 0.10, mist: 0.00 }, // 5:10 PM golden hour starts
  { min: 1100, tr: 246, tg: 126, tb: 52,  ta: 0.24, dr: 54, dg: 32, db: 78, da: 0.14, night: 0.34, mist: 0.00 }, // 6:20 PM peak sunset amber
  { min: 1160, tr: 168, tg: 88,  tb: 124, ta: 0.14, dr: 26, dg: 26, db: 74, da: 0.34, night: 0.68, mist: 0.02 }, // 7:20 PM twilight lavender
  { min: 1230, tr: 64,  tg: 68,  tb: 128, ta: 0.05, dr: 14, dg: 20, db: 58, da: 0.50, night: 0.90, mist: 0.04 }, // 8:30 PM cozy indigo night
  { min: 1340, tr: 36,  tg: 46,  tb: 96,  ta: 0.03, dr: 10, dg: 16, db: 48, da: 0.60, night: 1.00, mist: 0.05 }, // 10:20 PM deep night
  { min: 1440, tr: 24,  tg: 32,  tb: 78,  ta: 0.02, dr: 8,  dg: 12, db: 42, da: 0.64, night: 1.00, mist: 0.06 }, // 12:00 AM midnight
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function sampleTimeAtmosphere(minutes) {
  const m = clamp(minutes, 360, 1440);
  let i = 0;
  while (i < TIME_KEYFRAMES.length - 2 && TIME_KEYFRAMES[i + 1].min < m) {
    i++;
  }
  const a = TIME_KEYFRAMES[i];
  const b = TIME_KEYFRAMES[i + 1];
  const span = Math.max(1, b.min - a.min);
  const t = clamp((m - a.min) / span, 0, 1);
  // Smoothstep for silky transitions
  const s = t * t * (3 - 2 * t);
  return {
    tr: Math.round(lerp(a.tr, b.tr, s)),
    tg: Math.round(lerp(a.tg, b.tg, s)),
    tb: Math.round(lerp(a.tb, b.tb, s)),
    ta: lerp(a.ta, b.ta, s),
    dr: Math.round(lerp(a.dr, b.dr, s)),
    dg: Math.round(lerp(a.dg, b.dg, s)),
    db: Math.round(lerp(a.db, b.db, s)),
    da: lerp(a.da, b.da, s),
    night: lerp(a.night, b.night, s),
    mist: lerp(a.mist, b.mist, s),
  };
}

function createRadialStamp(size, stops) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function drawPixelRoundRect(ctx, x, y, w, h, fill, stroke, radius = 2) {
  ctx.fillStyle = fill;
  ctx.fillRect(x + radius, y, w - radius * 2, h);
  ctx.fillRect(x, y + radius, w, h - radius * 2);
  if (stroke) {
    ctx.fillStyle = stroke;
    ctx.fillRect(x + radius, y, w - radius * 2, 1);
    ctx.fillRect(x + radius, y + h - 1, w - radius * 2, 1);
    ctx.fillRect(x, y + radius, 1, h - radius * 2);
    ctx.fillRect(x + w - 1, y + radius, 1, h - radius * 2);
    if (radius >= 2) {
      ctx.fillRect(x + 1, y + 1, 1, 1);
      ctx.fillRect(x + w - 2, y + 1, 1, 1);
      ctx.fillRect(x + 1, y + h - 2, 1, 1);
      ctx.fillRect(x + w - 2, y + h - 2, 1, 1);
    }
  }
}

export class WorldRenderer {
  constructor(canvas, engine, atlas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.engine = engine;
    this.atlas = atlas;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = 960;
    this.viewH = 600;
    this.zoom = typeof window !== 'undefined' && window.innerWidth < 768 ? 1.4 : 1.65;

    // Camera center in world pixels
    this.camX = MAP_PX_W * 0.5;
    this.camY = MAP_PX_H * 0.5;
    this.viewLeft = 0;
    this.viewTop = 0;

    // Hovered tile coordinates
    this.hoverTx = -1;
    this.hoverTy = -1;

    // Reusable buffers & pools (zero per-frame allocations)
    this._drawList = [];
    this._lightSources = [];
    this._treeAlpha = new Map();
    this._lastSeason = null;
    this._assetsVersion = 0;

    // Cached 8-neighbor 47-tile CC0 autotile bitmasks & bridge spans (rebuilt only when map.ground changes)
    this._maskCacheGround = null;
    this._dirtMasks = null;
    this._waterMasks = null;
    this._cobbleMasks = null;
    this._bridgeSpans = [];
    this._maskArg = { dirtMask: 255, waterMask: 255, cobbleMask: 255, ground: null, tx: 0, ty: 0, skipBridgeDeck: false };

    // React cleanly when real 16-bit CC0/v2 PNG sheets finish async loading
    if (this.atlas && typeof this.atlas.onReady === 'function') {
      this.atlas.onReady(() => {
        this._assetsVersion++;
      });
    }

    // Cached offscreen lighting buffer & pre-baked radial light stamps
    this._lightCanvas = document.createElement('canvas');
    this._lightCtx = this._lightCanvas.getContext('2d');
    this._vignetteCanvas = document.createElement('canvas');
    this._vignetteCtx = this._vignetteCanvas.getContext('2d');

    this._cutoutStamp = createRadialStamp(128, [
      [0.0, 'rgba(255, 255, 255, 1.0)'],
      [0.32, 'rgba(255, 255, 255, 0.92)'],
      [0.62, 'rgba(255, 255, 255, 0.45)'],
      [0.85, 'rgba(255, 255, 255, 0.12)'],
      [1.0, 'rgba(255, 255, 255, 0.0)'],
    ]);
    this._warmGlowStamp = createRadialStamp(128, [
      [0.0, 'rgba(255, 224, 138, 0.90)'],
      [0.35, 'rgba(255, 178, 76, 0.48)'],
      [0.72, 'rgba(255, 132, 42, 0.14)'],
      [1.0, 'rgba(255, 110, 28, 0.0)'],
    ]);
    this._coolGlowStamp = createRadialStamp(128, [
      [0.0, 'rgba(210, 246, 255, 0.85)'],
      [0.42, 'rgba(130, 218, 255, 0.35)'],
      [0.78, 'rgba(255, 224, 130, 0.10)'],
      [1.0, 'rgba(120, 200, 255, 0.0)'],
    ]);
    this._cloudShadowStamp = createRadialStamp(128, [
      [0.0, 'rgba(28, 42, 22, 0.14)'],
      [0.52, 'rgba(28, 42, 22, 0.08)'],
      [1.0, 'rgba(28, 42, 22, 0.0)'],
    ]);

    // Ambient weather & life pools
    this._ambientParticles = this._createAmbientPool(56);
    this._rainDrops = this._createRainPool(110);
    this._rainSplashes = this._createSplashPool(38);
    this._smokePuffs = [];
    this._smokeSpawnAcc = 0;
    this._critters = this._createCritterPool();
    this._lightningAlpha = 0;
    this._lightningCooldown = 8 + Math.random() * 8;

    this.resize();
    this.centerOnPlayer(true);
  }

  // --------------------------------------------------------------------------
  // Public Contract Methods
  // --------------------------------------------------------------------------

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(320, Math.round(rect.width || window.innerWidth || 960));
    const cssH = Math.max(240, Math.round(rect.height || window.innerHeight || 600));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = cssW;
    this.viewH = cssH;

    const targetW = Math.round(cssW * this.dpr);
    const targetH = Math.round(cssH * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.imageSmoothingEnabled = false;

    const lw = Math.max(64, Math.ceil(cssW * LIGHT_SCALE));
    const lh = Math.max(64, Math.ceil(cssH * LIGHT_SCALE));
    if (this._lightCanvas.width !== lw || this._lightCanvas.height !== lh) {
      this._lightCanvas.width = lw;
      this._lightCanvas.height = lh;
    }
    this._lightCtx.imageSmoothingEnabled = false;

    // Pre-bake drowsy vignette once on resize (zero per-frame gradient allocs)
    if (this._vignetteCanvas.width !== lw || this._vignetteCanvas.height !== lh) {
      this._vignetteCanvas.width = lw;
      this._vignetteCanvas.height = lh;
      const vg = this._vignetteCtx;
      vg.imageSmoothingEnabled = false;
      vg.clearRect(0, 0, lw, lh);
      const cx = lw * 0.5;
      const cy = lh * 0.5;
      const rOuter = Math.hypot(cx, cy);
      const grad = vg.createRadialGradient(cx, cy, rOuter * 0.42, cx, cy, rOuter);
      grad.addColorStop(0, 'rgba(8, 10, 28, 0)');
      grad.addColorStop(0.75, 'rgba(8, 10, 28, 0.25)');
      grad.addColorStop(1, 'rgba(6, 8, 24, 0.65)');
      vg.fillStyle = grad;
      vg.fillRect(0, 0, lw, lh);
    }

    this._clampCamera();
  }

  setZoom(zoom) {
    this.zoom = clamp(Number(zoom) || 1.65, MIN_ZOOM, MAX_ZOOM);
    this._clampCamera();
  }

  adjustZoom(delta) {
    this.setZoom(this.zoom + delta);
  }

  _getCameraTarget(player) {
    // Gently bias camera upward near Farmhouse so its full V4 roof & chimney smoke are framed on load!
    const nearFarmhouse = player.y < 9.0 && player.x < 14.5;
    const yBias = nearFarmhouse ? -1.25 : -0.4;
    return {
      x: player.x * TILE,
      y: (player.y + yBias) * TILE,
    };
  }

  centerOnPlayer(instant = false) {
    const p = this.engine?.state?.player;
    if (!p) return;
    const tgt = this._getCameraTarget(p);
    if (instant) {
      this.camX = tgt.x;
      this.camY = tgt.y;
    } else {
      this.camX = lerp(this.camX, tgt.x, 0.25);
      this.camY = lerp(this.camY, tgt.y, 0.25);
    }
    this._clampCamera();
  }

  setHoveredTile(tx, ty) {
    this.hoverTx = Number.isInteger(tx) ? tx : -1;
    this.hoverTy = Number.isInteger(ty) ? ty : -1;
  }

  screenToTile(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const worldX = this.viewLeft + sx / this.zoom;
    const worldY = this.viewTop + sy / this.zoom;
    return {
      tx: Math.floor(worldX / TILE),
      ty: Math.floor(worldY / TILE),
      worldX,
      worldY,
    };
  }

  // --------------------------------------------------------------------------
  // Main 60 FPS Render Entry Point
  // --------------------------------------------------------------------------

  render(nowSec, rawDt) {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0.016, 0.001, 0.05);
    const state = this.engine?.state;
    if (!state || !state.map) return;

    const season = state.season || 'spring';
    if (this._lastSeason !== season) {
      this._lastSeason = season;
      if (this.atlas && typeof this.atlas.setSeason === 'function') {
        this.atlas.setSeason(season);
      }
      this._recolorAmbientPool(season);
    }

    const animTime = Number.isFinite(nowSec) ? nowSec : performance.now() * 0.001;
    const atmo = sampleTimeAtmosphere(state.timeMinutes ?? 480);
    const weather = state.weather || 'sunny';
    const isNight = atmo.night > 0.25;

    // 1. Update smooth spring-follow camera & visual ambiance
    this._updateCamera(dt, state.player);
    this._updateAmbientSystems(dt, animTime, state, atmo);

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Fill outer margin with deep seasonal forest tone
    ctx.fillStyle = SEASON_BG[season] || '#244422';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Pixel-snapped camera translation to eliminate subpixel tile seams
    const z = this.zoom;
    const snapLeft = Math.round(this.viewLeft * z * this.dpr) / (z * this.dpr);
    const snapTop = Math.round(this.viewTop * z * this.dpr) / (z * this.dpr);

    const worldViewW = this.viewW / z;
    const worldViewH = this.viewH / z;
    const minTx = Math.max(0, Math.floor(snapLeft / TILE) - 1);
    const maxTx = Math.min(MAP_W - 1, Math.ceil((snapLeft + worldViewW) / TILE) + 1);
    const minTy = Math.max(0, Math.floor(snapTop / TILE) - 1);
    const maxTy = Math.min(MAP_H - 1, Math.ceil((snapTop + worldViewH) / TILE) + 1);

    // 2. World-Space Pass
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-snapLeft, -snapTop);
    ctx.imageSmoothingEnabled = false;

    // Layer 1: Ground tiles, animated water, tilled/watered soil, puddles, waterfall
    this._drawGroundLayer(ctx, state, season, weather, animTime, minTx, maxTx, minTy, maxTy);

    // Layer 2: Tile cursor / upgraded tool sweep / building & machine placement ghost + combo links
    this._drawCursorAndPlacement(ctx, state, season, animTime, isNight);

    // Layer 3: Strict Y-sorted entities (crops, objects, structures, buildings, animals, villagers, workers, player)
    this._drawYSortedWorld(ctx, state, season, weather, animTime, dt, isNight, minTx, maxTx, minTy, maxTy);

    // Layer 4: World-space smoke, fishing bobber, engine particles, flying harvested items, critters, cloud shadows
    this._drawSmokePuffs(ctx);
    this._drawCritters(ctx, animTime, season, weather, atmo);
    this._drawFishingBobber(ctx, state, animTime);
    this._drawEngineParticles(ctx, state);
    this._drawFlyingItems(ctx, state);
    this._drawCloudShadows(ctx, animTime, weather, atmo);

    ctx.restore(); // Exit world-space transform

    // Layer 5: Continuous Stardew Day/Night Color Grading + Offscreen Warm Light Cutouts + Lightning
    this._drawLightingPass(ctx, state, weather, animTime, atmo, snapLeft, snapTop);

    // Layer 6a: Glowing summer fireflies drawn ABOVE night darkness so they pop against twilight!
    if (season === 'summer' && atmo.night > 0.16 && weather !== 'storm' && weather !== 'rain') {
      ctx.save();
      ctx.scale(z, z);
      ctx.translate(-snapLeft, -snapTop);
      ctx.imageSmoothingEnabled = false;
      this._drawFireflies(ctx, animTime, atmo.night);
      ctx.restore();
    }

    // Layer 6b: Screen-space seasonal weather (petals, sunbeams, leaves, snow, rain streaks & splashes)
    this._drawSeasonalWeatherScreen(ctx, season, weather, animTime, atmo, snapLeft, snapTop);

    // Layer 7: Crisp World-Space Floating Texts & Stardew Vertical Fishing Mini-Game Bar (always readable!)
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-snapLeft, -snapTop);
    ctx.imageSmoothingEnabled = false;
    this._drawFloatingTexts(ctx, state);
    ctx.restore();

    if (state.fishing && state.fishing.phase === 'reeling') {
      this._drawFishingMiniGameBar(ctx, state, animTime, snapLeft, snapTop);
    }

    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // Camera Math
  // --------------------------------------------------------------------------

  _updateCamera(dt, player) {
    if (!player) return;
    const tgt = this._getCameraTarget(player);
    const k = 1 - Math.exp(-8.5 * dt);
    this.camX = lerp(this.camX, tgt.x, k);
    this.camY = lerp(this.camY, tgt.y, k);
    this._clampCamera();
  }

  _clampCamera() {
    const worldViewW = this.viewW / this.zoom;
    const worldViewH = this.viewH / this.zoom;

    if (worldViewW >= MAP_PX_W) {
      this.camX = MAP_PX_W * 0.5;
    } else {
      const halfW = worldViewW * 0.5;
      this.camX = clamp(this.camX, halfW, MAP_PX_W - halfW);
    }

    if (worldViewH >= MAP_PX_H) {
      this.camY = MAP_PX_H * 0.5;
    } else {
      const halfH = worldViewH * 0.5;
      this.camY = clamp(this.camY, halfH, MAP_PX_H - halfH);
    }

    this.viewLeft = this.camX - worldViewW * 0.5;
    this.viewTop = this.camY - worldViewH * 0.5;
  }

  // --------------------------------------------------------------------------
  // Layer 1: Ground Terrain (CC0 47-Tile Autotiling), Water, Soil & Waterfall
  // --------------------------------------------------------------------------

  _ensureAutotileMasks(ground) {
    if (this._maskCacheGround === ground && this._dirtMasks) return;
    this._maskCacheGround = ground;
    const total = MAP_W * MAP_H;
    const dirtMasks = new Uint8Array(total);
    const waterMasks = new Uint8Array(total);
    const cobbleMasks = new Uint8Array(total);

    const isDirt = (t) => t === TILE_TYPE.DIRT || t === TILE_TYPE.PATH;
    const isWater = (t) => t === TILE_TYPE.WATER || t === TILE_TYPE.BRIDGE || t === TILE_TYPE.PIER;
    const isCobble = (t) => t === TILE_TYPE.COBBLESTONE;

    const calcMask = (tx, ty, matchFn, oobMatch) => {
      const same = (x, y) => {
        if (!inBounds(x, y)) return oobMatch;
        return matchFn(ground[y]?.[x]);
      };
      const N = same(tx, ty - 1);
      const E = same(tx + 1, ty);
      const S = same(tx, ty + 1);
      const W = same(tx - 1, ty);
      const NE = N && E && same(tx + 1, ty - 1);
      const SE = S && E && same(tx + 1, ty + 1);
      const SW = S && W && same(tx - 1, ty + 1);
      const NW = N && W && same(tx - 1, ty - 1);
      return (
        (N ? 1 : 0) | (E ? 2 : 0) | (S ? 4 : 0) | (W ? 8 : 0) |
        (NE ? 16 : 0) | (SE ? 32 : 0) | (SW ? 64 : 0) | (NW ? 128 : 0)
      );
    };

    for (let ty = 0; ty < MAP_H; ty++) {
      const rowOff = ty * MAP_W;
      for (let tx = 0; tx < MAP_W; tx++) {
        const idx = rowOff + tx;
        dirtMasks[idx] = calcMask(tx, ty, isDirt, false);
        waterMasks[idx] = calcMask(tx, ty, isWater, true);
        cobbleMasks[idx] = calcMask(tx, ty, isCobble, false);
      }
    }

    this._dirtMasks = dirtMasks;
    this._waterMasks = waterMasks;
    this._cobbleMasks = cobbleMasks;

    // Auto-detect contiguous wooden-and-stone arch bridge spans (e.g. 3x2 creek crossings)
    const visited = new Uint8Array(total);
    const spans = [];
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const idx = ty * MAP_W + tx;
        if (visited[idx] || ground[ty]?.[tx] !== TILE_TYPE.BRIDGE) continue;
        let minX = tx, maxX = tx, minY = ty, maxY = ty;
        const stack = [[tx, ty]];
        visited[idx] = 1;
        while (stack.length) {
          const [cx, cy] = stack.pop();
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (!inBounds(nx, ny)) continue;
            const nIdx = ny * MAP_W + nx;
            if (!visited[nIdx] && ground[ny]?.[nx] === TILE_TYPE.BRIDGE) {
              visited[nIdx] = 1;
              stack.push([nx, ny]);
            }
          }
        }
        spans.push({ tx: minX, ty: minY, w: maxX - minX + 1, h: maxY - minY + 1 });
      }
    }
    this._bridgeSpans = spans;
  }

  _drawGroundLayer(ctx, state, season, weather, animTime, minTx, maxTx, minTy, maxTy) {
    const map = state.map;
    const ground = map.ground;
    const variant = map.variant;
    const soil = map.soil || {};
    const isRainy = weather === 'rain' || weather === 'storm';

    this._ensureAutotileMasks(ground);
    const dirtMasks = this._dirtMasks;
    const waterMasks = this._waterMasks;
    const cobbleMasks = this._cobbleMasks;
    const hasHeroBridge = typeof this.atlas.drawBridge === 'function';
    const maskArg = this._maskArg;
    maskArg.ground = ground;
    maskArg.skipBridgeDeck = hasHeroBridge;

    for (let ty = minTy; ty <= maxTy; ty++) {
      const gRow = ground[ty];
      const vRow = variant[ty];
      if (!gRow) continue;
      const py = ty * TILE;
      const rowOff = ty * MAP_W;

      for (let tx = minTx; tx <= maxTx; tx++) {
        const tileType = gRow[tx];
        const v = vRow ? vRow[tx] : 0;
        const px = tx * TILE;
        const idx = rowOff + tx;
        const k = `${tx},${ty}`;
        const sEntry = soil[k];
        const soilState = sEntry && sEntry.tilled
          ? { tilled: true, watered: !!sEntry.watered }
          : null;

        maskArg.dirtMask = dirtMasks[idx];
        maskArg.waterMask = waterMasks[idx];
        maskArg.cobbleMask = cobbleMasks[idx];
        maskArg.tx = tx;
        maskArg.ty = ty;

        // CC0 47-tile autotiled terrain (grass, dirt/path, water banks, piers, plaza, soil)
        this.atlas.drawTile(ctx, tileType, px, py, v, season, animTime, soilState, maskArg);

        // Subtle pixel water shimmer glint on visible water tiles
        if (tileType === TILE_TYPE.WATER) {
          const phase = (animTime * 1.4 + tx * 0.9 + ty * 1.3) % 3.4;
          if (phase < 0.7) {
            const gx = px + 6 + ((tx * 7 + ty * 13) % 16);
            const gy = py + 8 + ((tx * 11 + ty * 5) % 16);
            ctx.fillStyle = 'rgba(235, 252, 255, 0.50)';
            ctx.fillRect(gx, gy, phase < 0.35 ? 4 : 2, 1);
          }
        } else if (isRainy && tileType !== TILE_TYPE.BRIDGE && tileType !== TILE_TYPE.PIER) {
          // Animated rain puddles on deterministic subset of non-tilled ground tiles
          if (!soilState && ((tx * 17 + ty * 31) % 11 === 0)) {
            const cx = px + 14 + ((tx * 5) % 6);
            const cy = py + 15 + ((ty * 7) % 6);
            ctx.fillStyle = 'rgba(72, 134, 178, 0.28)';
            ctx.fillRect(cx - 5, cy - 2, 10, 4);
            ctx.fillRect(cx - 3, cy - 3, 6, 6);
            const rp = (animTime * 2.2 + tx * 0.7 + ty * 1.1) % 1.6;
            if (rp < 0.8) {
              const r = 1 + Math.floor(rp * 6);
              ctx.strokeStyle = `rgba(218, 244, 255, ${(0.52 * (1 - rp / 0.8)).toFixed(2)})`;
              ctx.lineWidth = 1;
              ctx.strokeRect(cx - r, cy - Math.max(1, Math.floor(r * 0.5)), r * 2, Math.max(2, r));
            }
          }
        }
      }
    }

    // Draw unbroken V4 Arched Wooden-and-Stone Footbridges spanning above the autotiled creek banks!
    if (hasHeroBridge && this._bridgeSpans.length > 0) {
      for (let i = 0; i < this._bridgeSpans.length; i++) {
        const sp = this._bridgeSpans[i];
        if (sp.tx + sp.w < minTx - 1 || sp.tx > maxTx + 1 || sp.ty + sp.h < minTy - 1 || sp.ty > maxTy + 1) continue;
        // Soft dark-teal water reflection shadow beneath the arched bridge
        ctx.save();
        ctx.fillStyle = 'rgba(14, 46, 58, 0.24)';
        ctx.beginPath();
        ctx.ellipse(
          (sp.tx + sp.w * 0.5) * TILE,
          (sp.ty + sp.h) * TILE + 2,
          sp.w * TILE * 0.46,
          7,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
        this.atlas.drawBridge(ctx, sp.tx * TILE, sp.ty * TILE, sp.w, sp.h);
      }
    }

    // Animated Crystal Pond Waterfall Inlet (tx = 5..6, ty = 16 in organic core/mapGen.js)
    if (minTx <= 7 && maxTx >= 4 && minTy <= 17 && maxTy >= 15) {
      this._drawWaterfallInlet(ctx, animTime, season);
    }

    // Click-to-walk destination indicator on ground
    const mt = state.player?.moveTarget;
    if (mt) {
      const mx = mt.x * TILE;
      const my = mt.y * TILE;
      const pulse = 0.5 + 0.5 * Math.sin(animTime * 8);
      ctx.strokeStyle = `rgba(255, 234, 138, ${(0.45 + pulse * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(mx, my, 5 + pulse * 3, 3 + pulse * 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _drawWaterfallInlet(ctx, animTime, season) {
    const pal = SEASON_PALETTES[season] || SEASON_PALETTES.spring;
    const baseX = 5 * TILE;
    const baseY = 16 * TILE;
    const width = 2 * TILE;

    // Organic mossy bank boulders framing the waterfall crest (zero flat grey bar!)
    const boulders = [
      { cx: baseX + 10, cy: baseY + 2, rx: 10, ry: 5 },
      { cx: baseX + 26, cy: baseY + 1, rx: 12, ry: 5.5 },
      { cx: baseX + 43, cy: baseY + 2, rx: 11, ry: 5 },
      { cx: baseX + 55, cy: baseY + 3, rx: 8, ry: 4.5 },
    ];
    ctx.save();
    for (let i = 0; i < boulders.length; i++) {
      const b = boulders[i];
      // Warm sepia stone shadow
      ctx.fillStyle = '#5c4b3c';
      ctx.beginPath();
      ctx.ellipse(b.cx, b.cy + 1, b.rx, b.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Sunlit warm sandstone body
      ctx.fillStyle = '#9c8c78';
      ctx.beginPath();
      ctx.ellipse(b.cx, b.cy, b.rx - 1.5, b.ry - 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Seasonal mossy cap blending seamlessly into north pond bank
      ctx.fillStyle = season === 'winter' ? '#e8f4fa' : pal.grass[1];
      ctx.beginPath();
      ctx.ellipse(b.cx - 1, b.cy - 2, b.rx * 0.65, b.ry * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft translucent turquoise cascade veil + shimmering falling foam curtains
    ctx.fillStyle = 'rgba(130, 218, 232, 0.34)';
    ctx.fillRect(baseX + 12, baseY + 4, width - 24, 21);

    const scroll = Math.floor(animTime * 28) % 16;
    for (let i = 0; i < 6; i++) {
      const sx = baseX + 12 + i * 7;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(182, 240, 248, 0.72)' : 'rgba(244, 253, 255, 0.85)';
      for (let seg = 0; seg < 2; seg++) {
        const sy = baseY + 5 + ((scroll + seg * 10 + i * 4) % 19);
        ctx.fillRect(sx, sy, 2, 5);
      }
    }

    // Expanding oval splash ripples & sparkling mist droplets at base of falls
    for (let i = 0; i < 2; i++) {
      const rp = (animTime * 1.4 + i * 0.5) % 1;
      const rx = 10 + rp * 16;
      const ry = 3 + rp * 4;
      ctx.strokeStyle = `rgba(235, 252, 255, ${((1 - rp) * 0.62).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(baseX + width * 0.5, baseY + 26, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(242, 252, 255, 0.82)';
    for (let i = 0; i < 7; i++) {
      const fx = baseX + 11 + i * 7 + Math.sin(animTime * 5.2 + i) * 1.4;
      const fy = baseY + 24 + Math.cos(animTime * 6.5 + i * 1.3) * 1.5;
      ctx.fillRect(Math.round(fx), Math.round(fy), 3, 2);
    }
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // Layer 2: Tile Hover Cursor, Tool Sweep Preview, Placement Ghost & Combo Links
  // --------------------------------------------------------------------------

  _drawCursorAndPlacement(ctx, state, season, animTime, isNight) {
    const placement = state.placement;

    // --- Placement Mode Ghost (Buildings & Machines) ---
    if (placement) {
      let tx = this.hoverTx;
      let ty = this.hoverTy;
      if (!inBounds(tx, ty)) {
        const t = this.engine.getTargetTile ? this.engine.getTargetTile() : { tx: Math.floor(state.player.x), ty: Math.floor(state.player.y) };
        tx = t.tx;
        ty = t.ty;
      }

      const w = placement.w || 1;
      const h = placement.h || 1;
      const check = typeof this.engine.canPlaceAt === 'function'
        ? this.engine.canPlaceAt(placement.kind, placement.id, tx, ty)
        : { ok: true, previewCombos: [] };
      const pulse = 0.5 + 0.5 * Math.sin(animTime * 6);

      // Machine utility range preview (Sprinkler waterOffsets, Scarecrow radius, Lantern glow)
      if (placement.kind === 'machine') {
        const mDef = MACHINES[placement.id];
        if (mDef && Array.isArray(mDef.waterOffsets)) {
          for (const [ox, oy] of mDef.waterOffsets) {
            const wx = tx + ox;
            const wy = ty + oy;
            if (!inBounds(wx, wy)) continue;
            ctx.fillStyle = `rgba(74, 198, 248, ${(0.24 + pulse * 0.14).toFixed(2)})`;
            ctx.fillRect(wx * TILE + 2, wy * TILE + 2, TILE - 4, TILE - 4);
            ctx.strokeStyle = 'rgba(182, 240, 255, 0.85)';
            ctx.lineWidth = 1;
            ctx.strokeRect(wx * TILE + 2.5, wy * TILE + 2.5, TILE - 5, TILE - 5);
          }
        } else if (mDef && mDef.radius) {
          ctx.save();
          ctx.strokeStyle = 'rgba(247, 206, 94, 0.65)';
          ctx.fillStyle = 'rgba(247, 206, 94, 0.10)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc((tx + 0.5) * TILE, (ty + 0.5) * TILE, mDef.radius * TILE, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (mDef && mDef.lightRadius) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 196, 86, 0.72)';
          ctx.fillStyle = 'rgba(255, 196, 86, 0.11)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc((tx + 0.5) * TILE, (ty + 0.5) * TILE, mDef.lightRadius * TILE, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Footprint tiles (green if valid, red if blocked)
      const fillCol = check.ok
        ? `rgba(92, 224, 114, ${(0.28 + pulse * 0.12).toFixed(2)})`
        : `rgba(235, 76, 76, ${(0.34 + pulse * 0.12).toFixed(2)})`;
      const strokeCol = check.ok ? '#5ff078' : '#ff6b6b';

      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const px = (tx + dx) * TILE;
          const py = (ty + dy) * TILE;
          ctx.fillStyle = fillCol;
          ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
        }
      }

      // Translucent sprite preview
      ctx.save();
      ctx.globalAlpha = check.ok ? 0.78 : 0.45;
      if (placement.kind === 'building') {
        this.atlas.drawBuilding(ctx, placement.id, tx * TILE, ty * TILE, w, h, season, animTime, {
          isNight,
          sailAngle: animTime * 1.2,
        });
      } else if (placement.kind === 'machine') {
        this.atlas.drawObject(ctx, { type: placement.id }, tx * TILE, ty * TILE, season, animTime, { isNight });
      }
      ctx.restore();

      // Building Adjacency Combo Links (golden dashed beams + combo name pills!)
      if (placement.kind === 'building') {
        this._drawPlacementComboLinks(ctx, state, placement.id, tx, ty, w, h, animTime);
      }

      // Blocked reason pill if invalid
      if (!check.ok && check.reason) {
        this._drawMicroPill(ctx, (tx + w * 0.5) * TILE, ty * TILE - 10, check.reason, '#7a1c1c', '#ff9999', '#fff5f5');
      }
      return;
    }

    // --- Normal Gameplay Tile Target Cursor ---
    const player = state.player;
    const selected = this.engine.getSelectedItem ? this.engine.getSelectedItem() : null;
    const target = this._resolveHighlightTile(state);
    if (!target || !inBounds(target.tx, target.ty)) return;

    const tiles = this._getToolPreviewTiles(state, selected, target.tx, target.ty);
    const breath = 0.65 + 0.35 * Math.sin(animTime * 5.2);

    for (let i = 0; i < tiles.length; i++) {
      const { tx, ty } = tiles[i];
      if (!inBounds(tx, ty)) continue;
      const px = tx * TILE;
      const py = ty * TILE;
      const isPrimary = i === 0;

      // Subtle warm highlight wash
      ctx.fillStyle = isPrimary
        ? `rgba(255, 244, 178, ${(0.14 * breath).toFixed(2)})`
        : `rgba(148, 224, 255, ${(0.15 * breath).toFixed(2)})`;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);

      // Stardew-style crisp corner brackets
      const col = isPrimary ? '#fff3b0' : '#a8ebff';
      const L = 7;
      ctx.fillStyle = OUTLINE.warm;
      // Top-left dark outline
      ctx.fillRect(px, py, L + 1, 3);
      ctx.fillRect(px, py, 3, L + 1);
      // Top-right
      ctx.fillRect(px + TILE - L - 1, py, L + 1, 3);
      ctx.fillRect(px + TILE - 3, py, 3, L + 1);
      // Bottom-left
      ctx.fillRect(px, py + TILE - 3, L + 1, 3);
      ctx.fillRect(px, py + TILE - L - 1, 3, L + 1);
      // Bottom-right
      ctx.fillRect(px + TILE - L - 1, py + TILE - 3, L + 1, 3);
      ctx.fillRect(px + TILE - 3, py + TILE - L - 1, 3, L + 1);

      ctx.fillStyle = col;
      ctx.fillRect(px + 1, py + 1, L - 1, 1);
      ctx.fillRect(px + 1, py + 1, 1, L - 1);
      ctx.fillRect(px + TILE - L, py + 1, L - 1, 1);
      ctx.fillRect(px + TILE - 2, py + 1, 1, L - 1);
      ctx.fillRect(px + 1, py + TILE - 2, L - 1, 1);
      ctx.fillRect(px + 1, py + TILE - L, 1, L - 1);
      ctx.fillRect(px + TILE - L, py + TILE - 2, L - 1, 1);
      ctx.fillRect(px + TILE - 2, py + TILE - L, 1, L - 1);
    }

    // If holding a seed packet, subtly hint whether the tile is ready to plant
    if (selected && ITEMS[selected.itemId]?.category === 'seed') {
      const soilEntry = state.map.soil?.[tileKey(target.tx, target.ty)];
      if (soilEntry && soilEntry.tilled && !soilEntry.crop) {
        const seedItem = ITEMS[selected.itemId];
        const seasonOk = !seedItem.seasons || seedItem.seasons.includes(state.season);
        ctx.fillStyle = seasonOk ? 'rgba(116, 232, 112, 0.25)' : 'rgba(235, 84, 84, 0.28)';
        ctx.fillRect(target.tx * TILE + 4, target.ty * TILE + 4, TILE - 8, TILE - 8);
      }
    }
  }

  _drawPlacementComboLinks(ctx, state, buildingId, tx, ty, w, h, animTime) {
    const buildings = state.buildings || [];
    if (!buildings.length) return;
    const cx1 = (tx + w * 0.5) * TILE;
    const cy1 = (ty + h * 0.5) * TILE;

    for (const combo of BUILDING_COMBOS) {
      if (!combo.types.includes(buildingId)) continue;
      const partnerType = combo.types[0] === buildingId ? combo.types[1] : combo.types[0];
      for (const b of buildings) {
        if (b.type !== partnerType) continue;
        const bcx = b.tx + b.w * 0.5;
        const bcy = b.ty + b.h * 0.5;
        const dist = Math.hypot((tx + w * 0.5) - bcx, (ty + h * 0.5) - bcy);
        if (dist <= combo.range) {
          const cx2 = bcx * TILE;
          const cy2 = bcy * TILE;

          ctx.save();
          ctx.strokeStyle = 'rgba(255, 220, 96, 0.92)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 4]);
          ctx.lineDashOffset = -animTime * 22;
          ctx.beginPath();
          ctx.moveTo(cx1, cy1);
          ctx.lineTo(cx2, cy2);
          ctx.stroke();

          // Glowing endpoint dots
          ctx.setLineDash([]);
          ctx.fillStyle = '#fff5b8';
          ctx.beginPath();
          ctx.arc(cx1, cy1, 3.5, 0, Math.PI * 2);
          ctx.arc(cx2, cy2, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Midpoint golden combo tag
          this._drawMicroPill(
            ctx,
            (cx1 + cx2) * 0.5,
            (cy1 + cy2) * 0.5 - 8,
            `✨ ${combo.name}`,
            '#5c3612',
            '#f7ca44',
            '#fff8d6'
          );
        }
      }
    }
  }

  _resolveHighlightTile(state) {
    const p = state.player;
    if (inBounds(this.hoverTx, this.hoverTy)) {
      const dist = Math.hypot(this.hoverTx + 0.5 - p.x, this.hoverTy + 0.5 - p.y);
      if (dist <= 2.35) {
        return { tx: this.hoverTx, ty: this.hoverTy };
      }
    }
    return this.engine.getTargetTile ? this.engine.getTargetTile() : null;
  }

  _getToolPreviewTiles(state, selected, tx, ty) {
    const list = [{ tx, ty }];
    if (!selected) return list;
    const id = selected.itemId;
    if (id !== 'hoe' && id !== 'watering_can') return list;

    const tier = state.player?.toolTiers?.[id] || 0;
    const pattern = TOOL_TIERS[tier]?.areaPattern || 'single';
    if (pattern === 'single') return list;

    const facing = state.player?.facing || 'down';
    let dx = 0;
    let dy = 0;
    if (facing === 'up') dy = -1;
    else if (facing === 'down') dy = 1;
    else if (facing === 'left') dx = -1;
    else if (facing === 'right') dx = 1;

    if (pattern === 'line3') {
      list.push({ tx: tx + dx, ty: ty + dy });
      list.push({ tx: tx + dx * 2, ty: ty + dy * 2 });
    } else if (pattern === 'line5') {
      for (let i = 1; i <= 4; i++) {
        list.push({ tx: tx + dx * i, ty: ty + dy * i });
      }
    } else if (pattern === 'box3x3') {
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          list.push({ tx: tx + ox, ty: ty + oy });
        }
      }
    }
    return list;
  }

  // --------------------------------------------------------------------------
  // Layer 3: Strict Y-Sorted World Entities
  // --------------------------------------------------------------------------

  _drawYSortedWorld(ctx, state, season, weather, animTime, dt, isNight, minTx, maxTx, minTy, maxTy) {
    const drawList = this._drawList;
    drawList.length = 0;

    const map = state.map;
    const player = state.player;
    const shakes = state.fx?.shakes || {};

    // Expand cull bounds slightly for tall trees & multi-tile buildings
    const cMinTx = Math.max(0, minTx - 3);
    const cMaxTx = Math.min(MAP_W - 1, maxTx + 4);
    const cMinTy = Math.max(0, minTy - 4);
    const cMaxTy = Math.min(MAP_H - 1, maxTy + 4);

    // 1. Crops (from map.soil)
    const soil = map.soil || {};
    for (let ty = cMinTy; ty <= cMaxTy; ty++) {
      for (let tx = cMinTx; tx <= cMaxTx; tx++) {
        const k = `${tx},${ty}`;
        const entry = soil[k];
        if (!entry || !entry.crop) continue;
        const crop = entry.crop;
        const px = tx * TILE;
        const py = ty * TILE;
        drawList.push({
          sortY: (ty + 0.84) * TILE,
          order: 1,
          draw: () => {
            this.atlas.drawCrop(ctx, crop.cropId, crop.stage || 0, px, py, animTime, !!crop.mature);
            if (crop.mature) {
              // Subtle crisp golden harvest glint
              const gPhase = (animTime * 2.6 + tx * 0.7 + ty * 1.1) % 2.0;
              if (gPhase < 0.7) {
                const sy = py + 4 - Math.sin((gPhase / 0.7) * Math.PI) * 3;
                ctx.fillStyle = '#fff9c4';
                ctx.fillRect(px + 22, Math.round(sy), 2, 2);
                ctx.fillStyle = '#ffd54f';
                ctx.fillRect(px + 21, Math.round(sy) + 1, 4, 1);
                ctx.fillRect(px + 22, Math.round(sy) - 1, 1, 4);
              }
            }
          },
        });
      }
    }

    // 2. Single-tile Map Objects (trees, debris, fences, lanterns, forage, machines)
    const objects = map.objects || {};
    for (let ty = cMinTy; ty <= cMaxTy; ty++) {
      for (let tx = cMinTx; tx <= cMaxTx; tx++) {
        const k = `${tx},${ty}`;
        const obj = objects[k];
        if (!obj) continue;
        const px = tx * TILE;
        const py = ty * TILE;
        const shakeTimer = shakes[k] || 0;
        const shakeX = shakeTimer > 0 ? Math.sin(shakeTimer * 58) * Math.min(3.5, shakeTimer * 15) : 0;

        // Smooth tree canopy translucency when farmer walks behind tall V4 4-season canopies
        let canopyAlpha = 1;
        if (obj.type === 'tree') {
          const isWide = obj.variant === 'cherry' || obj.variant === 'pine_cluster' || obj.variant === 'oak_cluster';
          const halfW = isWide ? 2.05 : 1.55;
          const behind = player &&
            Math.abs(player.x - (tx + 0.5)) < halfW &&
            player.y < ty + 0.55 &&
            player.y > ty - 3.05;
          const targetAlpha = behind ? 0.45 : 1.0;
          const prevAlpha = this._treeAlpha.has(k) ? this._treeAlpha.get(k) : 1.0;
          canopyAlpha = lerp(prevAlpha, targetAlpha, 1 - Math.exp(-12 * dt));
          if (Math.abs(canopyAlpha - 1) < 0.01) {
            this._treeAlpha.delete(k);
            canopyAlpha = 1;
          } else {
            this._treeAlpha.set(k, canopyAlpha);
          }
        }

        const isFlat = obj.type === 'weed' || obj.type === 'twig' || obj.type === 'forage';
        drawList.push({
          sortY: (ty + (isFlat ? 0.72 : 0.96)) * TILE,
          order: 2,
          draw: () => {
            // Soft elliptical ground shadow under artisan machines & scarecrows (trees & lanterns bake shadows in SpriteAtlas)
            if (obj.type === 'scarecrow' || obj.type === 'keg' || obj.type === 'preserves_jar' || obj.type === 'cheese_press') {
              ctx.fillStyle = 'rgba(28, 18, 10, 0.22)';
              ctx.beginPath();
              ctx.ellipse(px + 16, py + 28, 10, 4, 0, 0, Math.PI * 2);
              ctx.fill();
            }

            // Gentle wiggle when artisan machine is actively processing
            let procShake = shakeX;
            if (obj.processing && !obj.readyItemId) {
              procShake += Math.sin(animTime * 14 + tx) * 0.65;
            }

            this.atlas.drawObject(ctx, obj, px, py, season, animTime, {
              isNight,
              canopyAlpha,
              shakeX: procShake,
            });

            // Damage HP bar on partially chopped/mined debris or trees
            if (obj.hp > 0 && obj.maxHp > 1 && obj.maxHp < 50 && obj.hp < obj.maxHp) {
              this._drawMiniBar(ctx, px + 6, py + 29, 20, 3, obj.hp / obj.maxHp, '#e86f42');
            }

            // Artisan machine processing progress bar
            if (obj.processing && obj.processing.totalMin > 0 && !obj.readyItemId) {
              const frac = clamp(1 - obj.processing.remainingMin / obj.processing.totalMin, 0.05, 1);
              this._drawMiniBar(ctx, px + 6, py - 5, 20, 4, frac, '#7be058');
            }

            // Bouncing Stardew ready-to-collect bubble!
            if (obj.readyItemId) {
              this._drawReadyBubble(ctx, px + 16, py - 10, obj.readyItemId, animTime, tx + ty);
            }
          },
        });
      }
    }

    // 3. Static Valley Structures (Farmhouse, Shipping Bin, Mailbox, Village Shops, Tavern, Shrine)
    const structures = map.staticStructures || [];
    const hasUnreadMail = Array.isArray(state.mail) && state.mail.some((m) => !m.read);
    for (const s of structures) {
      if (s.tx + s.w < cMinTx || s.tx > cMaxTx || s.ty + s.h < cMinTy || s.ty > cMaxTy) continue;
      const px = s.tx * TILE;
      const py = s.ty * TILE;
      const centerX = s.tx + s.w * 0.5;
      const centerY = s.ty + s.h * 0.5;
      const distPlayer = player ? Math.hypot(player.x - centerX, player.y - (s.ty + s.h)) : 99;
      const lidOpen = s.type === 'shipping_bin' && distPlayer < 2.25;
      const isHovered = this.hoverTx >= s.tx && this.hoverTx < s.tx + s.w && this.hoverTy >= s.ty && this.hoverTy < s.ty + s.h;

      drawList.push({
        sortY: (s.ty + s.h) * TILE - 1,
        order: 3,
        draw: () => {
          this.atlas.drawBuilding(ctx, s.type, px, py, s.w, s.h, season, animTime, {
            isNight,
            lidOpen,
          });

          // Mailbox bouncing unread letter badge
          if (s.type === 'mailbox' && hasUnreadMail) {
            const bob = Math.sin(animTime * 5.2) * 2.5;
            const bx = Math.round(px + 16);
            const by = Math.round(py - 8 + bob);
            drawPixelRoundRect(ctx, bx - 8, by - 7, 16, 12, '#fff7dc', OUTLINE.warm, 2);
            // Tiny sealed red envelope icon inside
            ctx.fillStyle = '#e8c488';
            ctx.fillRect(bx - 5, by - 4, 10, 6);
            ctx.fillStyle = '#d94545';
            ctx.fillRect(bx - 1, by - 2, 2, 2);
          }

          // Subtle wooden sign nameplate floating cleanly above real 16-bit PNG roof peak
          if (s.name && (isHovered || distPlayer < 3.2)) {
            const label = s.type === 'recruitment_tavern' ? `🎴 ${s.name}` : s.name;
            const roofOff = s.type === 'mailbox' || s.type === 'shipping_bin' ? -14 : -38;
            this._drawMicroPill(
              ctx,
              px + (s.w * TILE) * 0.5,
              py + roofOff,
              label,
              'rgba(66, 39, 18, 0.88)',
              '#cfa063',
              '#fff6de'
            );
          }
        },
      });
    }

    // 4. Player-Built Farm & Manor Buildings (Coop, Barn, Windmill, Bakery, Well, Silo, Dorm, Coffee House, Manor Hall)
    const buildings = state.buildings || [];
    const windSpeed = weather === 'storm' ? 2.8 : weather === 'windy' ? 2.1 : 1.05;
    for (const b of buildings) {
      if (b.tx + b.w < cMinTx || b.tx > cMaxTx || b.ty + b.h < cMinTy || b.ty > cMaxTy) continue;
      const px = b.tx * TILE;
      const py = b.ty * TILE;
      const def = BUILDINGS[b.type];
      const distPlayer = player ? Math.hypot(player.x - (b.tx + b.w * 0.5), player.y - (b.ty + b.h)) : 99;
      const isHovered = this.hoverTx >= b.tx && this.hoverTx < b.tx + b.w && this.hoverTy >= b.ty && this.hoverTy < b.ty + b.h;

      drawList.push({
        sortY: (b.ty + b.h) * TILE - 1,
        order: 3,
        draw: () => {
          this.atlas.drawBuilding(ctx, b.type, px, py, b.w, b.h, season, animTime, {
            isNight,
            working: !!b.processing,
            readyItemId: b.readyItemId || null,
            sailAngle: b.type === 'windmill' ? animTime * windSpeed : 0,
          });

          if (b.processing && b.processing.totalMin > 0 && !b.readyItemId) {
            const frac = clamp(1 - b.processing.remainingMin / b.processing.totalMin, 0.05, 1);
            this._drawMiniBar(ctx, px + (b.w * TILE) * 0.5 - 16, py - 28, 32, 4, frac, '#7be058');
          }

          // Note: SpriteAtlas.drawBuilding renders the readyItemId parchment bubble above the roof
          if (!b.readyItemId && def && (isHovered || distPlayer < 3.4)) {
            this._drawMicroPill(
              ctx,
              px + (b.w * TILE) * 0.5,
              py - 36,
              def.name,
              'rgba(66, 39, 18, 0.84)',
              '#cfa063',
              '#fff6de'
            );
          }
        },
      });
    }

    // 5. Ranch Animals (Chickens, Cows, Sheep)
    const animals = state.animals || [];
    for (const a of animals) {
      if (a.x < cMinTx || a.x > cMaxTx + 1 || a.y < cMinTy || a.y > cMaxTy + 1) continue;
      const ax = a.x * TILE;
      const ay = a.y * TILE;
      const def = ANIMALS[a.type];
      const distPlayer = player ? Math.hypot(player.x - a.x, player.y - a.y) : 99;

      drawList.push({
        sortY: ay,
        order: 4,
        draw: () => {
          // SpriteAtlas.drawAnimal includes soft pixel ground shadow
          this.atlas.drawAnimal(ctx, a.type, ax, ay, a.facing || 'down', a.walkFrame || 0, animTime, {
            happy: !!a.pettedToday,
            hasProduce: !!a.hasProduce,
          });

          if (a.hasProduce && def?.produceId) {
            this._drawReadyBubble(ctx, ax, ay - (a.type === 'chicken' ? 28 : 38), def.produceId, animTime, ax * 0.1);
          } else if (!a.pettedToday && distPlayer < 2.6) {
            // Subtle floating pink heart cue inviting player to pet
            const bob = Math.sin(animTime * 5 + ax) * 1.5;
            this._drawTinyHeart(ctx, ax, ay - (a.type === 'chicken' ? 26 : 36) + bob, '#ff8fa3');
          }
        },
      });
    }

    // 6. Valley Villagers
    const villagers = state.villagers || [];
    for (const v of villagers) {
      const spec = VILLAGER_MAP[v.id];
      if (!spec) continue;
      if (v.x < cMinTx || v.x > cMaxTx + 1 || v.y < cMinTy || v.y > cMaxTy + 1) continue;
      const vx = v.x * TILE;
      const vy = v.y * TILE;
      const distPlayer = player ? Math.hypot(player.x - v.x, player.y - v.y) : 99;

      drawList.push({
        sortY: vy,
        order: 5,
        draw: () => {
          // SpriteAtlas.drawCharacter renders soft shadow & 32x48 sprite anchored at cy - 44
          this.atlas.drawCharacter(ctx, spec, vx, vy, v.facing || 'down', v.walkFrame || 0, animTime, {});

          // Subtle speech dot cue floating cleanly above real 34px sprite head if not talked to today
          if (!v.talkedToday && distPlayer < 4.0) {
            const bob = Math.sin(animTime * 5.2 + vx) * 1.5;
            const by = Math.round(vy - 42 + bob);
            drawPixelRoundRect(ctx, Math.round(vx - 8), by - 6, 16, 10, '#fff7e0', OUTLINE.warm, 2);
            ctx.fillStyle = '#7d4e29';
            ctx.fillRect(Math.round(vx - 4), by - 2, 2, 2);
            ctx.fillRect(Math.round(vx - 1), by - 2, 2, 2);
            ctx.fillRect(Math.round(vx + 2), by - 2, 2, 2);
          }

          // Clean warm nameplate when near (compact radius avoids plaza label overlap)
          if (distPlayer < 3.6) {
            const heartTag = v.hearts > 0 ? ` ♥${v.hearts}` : '';
            this._drawMicroPill(
              ctx,
              vx,
              vy + 8,
              `${spec.name}${heartTag}`,
              'rgba(58, 34, 16, 0.82)',
              '#d9a966',
              '#fff7e0'
            );
          }
        },
      });
    }

    // 7. Recruited Gacha Workers (Walking, Working & Resting across the Stardew Valley!)
    const workers = state.workers || [];
    for (const w of workers) {
      const spec = WORKER_MAP[w.workerId];
      if (!spec) continue;
      if (w.x < cMinTx || w.x > cMaxTx + 1 || w.y < cMinTy || w.y > cMaxTy + 1) continue;

      const wx = w.x * TILE;
      const wy = w.y * TILE;
      const rarityDef = RARITIES[spec.rarity] || RARITIES.N;
      const hasAura = spec.rarity === 'SSR' || spec.rarity === 'UR';

      drawList.push({
        sortY: wy,
        order: 6,
        draw: () => {
          // SpriteAtlas.drawCharacter renders pixel shadow, SSR/UR ground aura & 32x48 sprite
          this.atlas.drawCharacter(ctx, spec, wx, wy, w.facing || 'down', w.walkFrame || 0, animTime, {
            isWorking: w.aiState === 'working',
            isResting: w.aiState === 'resting',
            rarity: spec.rarity,
          });

          // Extra subtle orbiting pixel sparkles for SSR / UR legend workers
          if (hasAura) {
            const count = spec.rarity === 'UR' ? 3 : 2;
            const sparkCol = spec.rarity === 'UR' ? '#ffe875' : '#e0b3ff';
            for (let i = 0; i < count; i++) {
              const ang = animTime * 2.2 + i * ((Math.PI * 2) / count) + wy * 0.03;
              const sx = Math.round(wx + Math.cos(ang) * 13);
              const sy = Math.round(wy - 22 + Math.sin(ang * 1.4) * 10);
              ctx.fillStyle = sparkCol;
              ctx.fillRect(sx, sy, 2, 2);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(sx, sy, 1, 1);
            }
          }

          // Rarity-colored micro name tag with stars
          const starStr = w.stars > 1 ? ` ${'★'.repeat(Math.min(5, w.stars))}` : '';
          this._drawWorkerNameTag(ctx, wx, wy + 8, `${spec.name}${starStr}`, rarityDef);

          // Tiny stamina warning bar only when tired (<35%)
          const stamRatio = (w.stamina ?? 100) / Math.max(1, w.maxStamina || 100);
          if (stamRatio < 0.35) {
            this._drawMiniBar(ctx, wx - 10, wy + 15, 20, 3, stamRatio, stamRatio < 0.18 ? '#e85252' : '#f2b844');
          }

          // Speech bubble OR cozy work / rest icon bubble cleanly above 34px sprite hat top
          if (w.bubbleTimer > 0 && w.bubbleText) {
            this._drawSpeechBubble(ctx, wx, wy - 42, w.bubbleText, w.bubbleTimer);
          } else if (w.aiState === 'resting') {
            const bob = Math.sin(animTime * 3.6 + wx) * 1.8;
            this._drawCueBadge(ctx, wx, wy - 44 + bob, '☕', '#fff5e0', '#b87f42');
          } else if (w.aiState === 'working') {
            const bob = Math.sin(animTime * 6 + wx) * 1.5;
            const icon = STATION_CUE[w.station] || '✨';
            this._drawCueBadge(ctx, wx, wy - 44 + bob, icon, '#f7f3e3', rarityDef.border);
          }
        },
      });
    }

    // 8. Playable Farmer (Manor Lord)
    if (player) {
      const px = player.x * TILE;
      const py = player.y * TILE;
      const selected = this.engine.getSelectedItem ? this.engine.getSelectedItem() : null;
      const selectedDef = selected ? ITEMS[selected.itemId] : null;
      const isFishingActive = state.fishing && state.fishing.phase !== 'idle';
      const swingingTool = player.actionTimer > 0
        ? player.actionTool
        : isFishingActive ? 'fishing_rod' : null;
      const swingProgress = player.actionTimer > 0 && player.actionTool
        ? clamp(1 - player.actionTimer / Math.max(0.01, player.actionDuration || 0.28), 0, 1)
        : isFishingActive ? (state.fishing.phase === 'casting' ? 0.5 : 0.85) : 0;
      const activeToolId = swingingTool || (selectedDef?.category === 'tool' ? selected.itemId : null);
      const toolTier = activeToolId ? (player.toolTiers?.[activeToolId] || 0) : 0;
      const heldItemId = !swingingTool && selected && selectedDef && selectedDef.category !== 'tool'
        ? selected.itemId
        : null;

      drawList.push({
        sortY: py,
        order: 7,
        draw: () => {
          // SpriteAtlas.drawCharacter includes pixel ground shadow
          this.atlas.drawCharacter(ctx, { isPlayer: true }, px, py, player.facing || 'down', player.walkFrame || 0, animTime, {
            swingingTool,
            swingProgress,
            toolTier,
            heldItemId,
          });

          // Draw curved fishing line from rod tip to bobber while fishing
          const fish = state.fishing;
          if (fish && fish.phase !== 'idle') {
            const rodTip = this._getRodTipWorldPos(player);
            const bx = fish.bobberX * TILE;
            const by = fish.bobberY * TILE;
            const midX = (rodTip.x + bx) * 0.5;
            const sag = fish.phase === 'reeling' ? 3 : 9 + Math.sin(animTime * 4) * 1.5;
            const midY = (rodTip.y + by) * 0.5 + sag;

            ctx.save();
            ctx.strokeStyle = 'rgba(240, 248, 255, 0.82)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(rodTip.x, rodTip.y);
            ctx.quadraticCurveTo(midX, midY, bx, by - 2);
            ctx.stroke();
            ctx.restore();
          }
        },
      });
    }

    // Sort strictly by foot Y (then deterministic layer order)
    drawList.sort((a, b) => (a.sortY - b.sortY) || (a.order - b.order));
    for (let i = 0; i < drawList.length; i++) {
      drawList[i].draw();
    }
  }

  _getRodTipWorldPos(player) {
    const px = player.x * TILE;
    const py = player.y * TILE;
    if (player.facing === 'left') return { x: px - 14, y: py - 18 };
    if (player.facing === 'right') return { x: px + 14, y: py - 18 };
    if (player.facing === 'up') return { x: px + 4, y: py - 28 };
    return { x: px + 6, y: py - 12 };
  }

  // --------------------------------------------------------------------------
  // World-Space Badges, Bubbles & Micro UI Helpers
  // --------------------------------------------------------------------------

  _drawReadyBubble(ctx, cx, cy, itemId, animTime, seed = 0) {
    const bob = Math.sin(animTime * 4.8 + seed) * 2.5;
    const x = Math.round(cx);
    const y = Math.round(cy + bob);
    // Cream Stardew oval/rounded bubble + pointer triangle
    drawPixelRoundRect(ctx, x - 11, y - 11, 22, 20, '#fff8e2', OUTLINE.warm, 3);
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(x - 2, y + 9, 4, 2);
    ctx.fillRect(x - 1, y + 11, 2, 1);
    ctx.fillStyle = '#fff8e2';
    ctx.fillRect(x - 1, y + 8, 2, 2);
    // Crisp pixel icon inside bubble
    this.atlas.drawItemIcon(ctx, itemId, x - 7, y - 8, 14, {});
  }

  _drawMiniBar(ctx, x, y, w, h, frac, fillColor) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(ix - 1, iy - 1, w + 2, h + 2);
    ctx.fillStyle = '#332218';
    ctx.fillRect(ix, iy, w, h);
    ctx.fillStyle = fillColor;
    ctx.fillRect(ix, iy, Math.max(1, Math.round(w * clamp(frac, 0, 1))), h);
  }

  _drawTinyHeart(ctx, cx, cy, color) {
    const x = Math.round(cx);
    const y = Math.round(cy);
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(x - 4, y - 3, 8, 5);
    ctx.fillRect(x - 2, y + 2, 4, 2);
    ctx.fillStyle = color;
    ctx.fillRect(x - 3, y - 2, 2, 3);
    ctx.fillRect(x + 1, y - 2, 2, 3);
    ctx.fillRect(x - 2, y - 1, 4, 2);
    ctx.fillRect(x - 1, y + 1, 2, 2);
  }

  _drawMicroPill(ctx, cx, cy, text, bg, border, textColor) {
    ctx.save();
    ctx.font = 'bold 8px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = Math.ceil(ctx.measureText(text).width);
    const w = tw + 10;
    const h = 13;
    const x = Math.round(cx - w * 0.5);
    const y = Math.round(cy - h * 0.5);
    drawPixelRoundRect(ctx, x, y, w, h, bg, border, 2);
    ctx.fillStyle = textColor;
    ctx.fillText(text, Math.round(cx), Math.round(cy + 0.5));
    ctx.restore();
  }

  _drawWorkerNameTag(ctx, cx, cy, text, rarityDef) {
    ctx.save();
    ctx.font = 'bold 7.5px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = Math.ceil(ctx.measureText(text).width);
    const w = tw + 12;
    const h = 12;
    const x = Math.round(cx - w * 0.5);
    const y = Math.round(cy - h * 0.5);
    drawPixelRoundRect(ctx, x, y, w, h, 'rgba(38, 24, 14, 0.84)', rarityDef.border, 2);
    // Rarity dot on left
    ctx.fillStyle = rarityDef.border;
    ctx.fillRect(x + 3, y + 4, 3, 4);
    ctx.fillStyle = '#fff9eb';
    ctx.fillText(text, Math.round(cx + 2), Math.round(cy + 0.5));
    ctx.restore();
  }

  _drawCueBadge(ctx, cx, cy, symbol, bg, border) {
    const x = Math.round(cx);
    const y = Math.round(cy);
    drawPixelRoundRect(ctx, x - 7, y - 7, 14, 13, bg, border, 2);
    ctx.save();
    ctx.font = '8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillText(symbol, x, y);
    ctx.restore();
  }

  _drawSpeechBubble(ctx, cx, cy, text, timer) {
    const shortText = text.length > 16 ? `${text.slice(0, 15)}…` : text;
    ctx.save();
    ctx.globalAlpha = clamp(timer * 1.4, 0, 1);
    ctx.font = '7.5px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = Math.ceil(ctx.measureText(shortText).width);
    const w = Math.max(28, tw + 10);
    const h = 14;
    const x = Math.round(cx - w * 0.5);
    const y = Math.round(cy - h);
    drawPixelRoundRect(ctx, x, y, w, h, '#fff8e6', OUTLINE.warm, 2);
    // Bubble tail
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(Math.round(cx - 2), y + h, 4, 2);
    ctx.fillStyle = '#fff8e6';
    ctx.fillRect(Math.round(cx - 1), y + h - 1, 2, 2);
    ctx.fillStyle = '#3d2412';
    ctx.fillText(shortText, Math.round(cx), y + 7.5);
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // Layer 4: Chimney Smoke, Fishing Bobber, Engine FX, Critters
  // --------------------------------------------------------------------------

  _drawSmokePuffs(ctx) {
    for (let i = 0; i < this._smokePuffs.length; i++) {
      const p = this._smokePuffs[i];
      const frac = p.life / p.maxLife;
      const alpha = (1 - frac) * 0.48;
      const r = Math.round(2 + frac * 5.5);
      ctx.fillStyle = `rgba(244, 238, 228, ${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(p.x - r * 0.5), Math.round(p.y - r * 0.5), r, r);
      ctx.fillStyle = `rgba(210, 200, 190, ${(alpha * 0.65).toFixed(2)})`;
      ctx.fillRect(Math.round(p.x - r * 0.5 + 1), Math.round(p.y + r * 0.5 - 1), Math.max(1, r - 1), 1);
    }
  }

  _drawFishingBobber(ctx, state, animTime) {
    const fish = state.fishing;
    if (!fish || fish.phase === 'idle') return;

    const bx = Math.round(fish.bobberX * TILE);
    const bobOffset = fish.phase === 'bite'
      ? Math.sin(animTime * 28) * 3.5
      : Math.sin(animTime * 4.5) * 1.5;
    const by = Math.round(fish.bobberY * TILE + bobOffset);

    // Expanding water ripples around bobber
    const rippleRate = fish.phase === 'bite' || fish.phase === 'reeling' ? 2.6 : 1.1;
    for (let i = 0; i < 2; i++) {
      const rp = (animTime * rippleRate + i * 0.5) % 1.0;
      const rx = 4 + rp * 11;
      const ry = 2 + rp * 5;
      ctx.strokeStyle = `rgba(225, 248, 255, ${((1 - rp) * 0.72).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(bx, fish.bobberY * TILE + 1, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pixel bobber (red top, white bottom, dark outline)
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(bx - 3, by - 4, 6, 7);
    ctx.fillStyle = '#e83f3f';
    ctx.fillRect(bx - 2, by - 3, 4, 3);
    ctx.fillStyle = '#fff9f0';
    ctx.fillRect(bx - 2, by, 4, 2);
    ctx.fillStyle = '#ff9c9c';
    ctx.fillRect(bx - 1, by - 2, 1, 1);

    // Stardew golden '!' bite alert cleanly above farmer's 36px straw hat!
    if (fish.phase === 'bite' && state.player) {
      const ax = Math.round(state.player.x * TILE);
      const ay = Math.round(state.player.y * TILE - 46 + Math.sin(animTime * 24) * 2);
      drawPixelRoundRect(ctx, ax - 8, ay - 10, 16, 18, '#ffde59', OUTLINE.warm, 3);
      ctx.fillStyle = '#b52020';
      ctx.fillRect(ax - 1, ay - 6, 3, 7);
      ctx.fillRect(ax - 1, ay + 3, 3, 3);
    }
  }

  _drawEngineParticles(ctx, state) {
    const particles = state.fx?.particles;
    if (!particles || !particles.length) return;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = clamp(p.life / Math.max(0.01, p.maxLife), 0, 1);
      const s = Math.max(1, Math.round(p.size || 2));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color || '#ffe58f';
      ctx.fillRect(Math.round(p.x * TILE - s * 0.5), Math.round(p.y * TILE - s * 0.5), s, s);
    }
    ctx.globalAlpha = 1;
  }

  _drawFlyingItems(ctx, state) {
    const flying = state.fx?.flyingItems;
    if (!flying || !flying.length) return;
    for (let i = 0; i < flying.length; i++) {
      const f = flying[i];
      const prog = clamp(f.t / Math.max(0.01, f.duration || 0.45), 0, 1);
      const lift = Math.sin(prog * Math.PI) * 14;
      const fx = Math.round(f.x * TILE - 8);
      const fy = Math.round(f.y * TILE - 8);

      // Subtle soft ground shadow beneath arcing harvested item
      ctx.fillStyle = 'rgba(28, 18, 10, 0.22)';
      ctx.beginPath();
      ctx.ellipse(f.x * TILE, f.y * TILE + 8 + lift * 0.5, 5, 2, 0, 0, Math.PI * 2);
      ctx.fill();

      this.atlas.drawItemIcon(ctx, f.itemId, fx, fy, 16, {});
    }
  }

  _drawFloatingTexts(ctx, state) {
    const texts = state.fx?.floatingTexts;
    if (!texts || !texts.length) return;
    ctx.save();
    ctx.font = 'bold 9px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      const alpha = clamp((ft.life / Math.max(0.01, ft.maxLife)) * 1.4, 0, 1);
      const x = Math.round(ft.x * TILE);
      const y = Math.round(ft.y * TILE);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = OUTLINE.warm;
      ctx.strokeText(ft.text, x, y);
      ctx.fillStyle = ft.color || '#fff8d4';
      ctx.fillText(ft.text, x, y);
    }
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // Ambient Life & Weather Simulation + Rendering
  // --------------------------------------------------------------------------

  _createAmbientPool(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        x: Math.random() * 1200,
        y: Math.random() * 800,
        vx: 14 + Math.random() * 22,
        vy: 12 + Math.random() * 20,
        phase: Math.random() * Math.PI * 2,
        size: Math.random() < 0.45 ? 3 : 2,
        color: '#ffb8cf',
        // World coords for summer fireflies
        wx: (3 + Math.random() * (MAP_W - 6)) * TILE,
        wy: (3 + Math.random() * (MAP_H - 6)) * TILE,
      });
    }
    return arr;
  }

  _recolorAmbientPool(season) {
    const colors = (SEASON_PALETTES[season] || SEASON_PALETTES.spring).petalColors;
    for (let i = 0; i < this._ambientParticles.length; i++) {
      this._ambientParticles[i].color = colors[i % colors.length];
    }
  }

  _createRainPool(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        x: Math.random() * 1400,
        y: Math.random() * 900,
        len: 10 + Math.random() * 10,
        speed: 440 + Math.random() * 180,
      });
    }
    return arr;
  }

  _createSplashPool(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        x: Math.random() * 1200,
        y: Math.random() * 800,
        t: Math.random(),
        dur: 0.25 + Math.random() * 0.2,
      });
    }
    return arr;
  }

  _createCritterPool() {
    const critters = [];
    // 5 butterflies around flowers & farm clearing
    const bColors = ['#ffe46b', '#ff9ec2', '#8ce0ff', '#fff4cc', '#ffb86c'];
    for (let i = 0; i < 5; i++) {
      critters.push({
        kind: 'butterfly',
        x: (4 + Math.random() * 26) * TILE,
        y: (5 + Math.random() * 15) * TILE,
        vx: 0,
        vy: 0,
        timer: Math.random() * 2,
        color: bColors[i % bColors.length],
        phase: Math.random() * Math.PI * 2,
      });
    }
    // 3 little hopping songbirds near forest & square
    const birdSpots = [[14, 5], [24, 19], [12, 19]];
    for (let i = 0; i < birdSpots.length; i++) {
      critters.push({
        kind: 'bird',
        x: birdSpots[i][0] * TILE,
        y: birdSpots[i][1] * TILE,
        homeX: birdSpots[i][0] * TILE,
        homeY: birdSpots[i][1] * TILE,
        vx: 0,
        vy: 0,
        hopPhase: 0,
        timer: 1 + Math.random() * 3,
        color: i === 0 ? '#d96b43' : i === 1 ? '#5b9cd9' : '#c99746',
      });
    }
    return critters;
  }

  _updateAmbientSystems(dt, animTime, state, atmo) {
    const season = state.season || 'spring';
    const weather = state.weather || 'sunny';
    const isWindy = weather === 'windy' || weather === 'storm';

    // 1. Seasonal screen-space petals / leaves / snow + world fireflies
    const windMult = isWindy ? 2.1 : 1.0;
    for (let i = 0; i < this._ambientParticles.length; i++) {
      const p = this._ambientParticles[i];
      p.phase += dt * (season === 'winter' ? 1.8 : 2.8);
      if (season === 'summer') {
        // Gentle wandering world-space fireflies
        p.wx += Math.cos(p.phase * 0.7 + i) * 9 * dt;
        p.wy += Math.sin(p.phase * 0.9 + i * 1.3) * 7 * dt;
      } else {
        const vx = (season === 'winter' ? 10 : p.vx) * windMult + Math.sin(p.phase) * 14;
        const vy = (season === 'winter' ? p.vy * 1.2 : p.vy) * (isWindy ? 1.25 : 1.0);
        p.x += vx * dt;
        p.y += vy * dt;
        if (p.x > this.viewW + 24) p.x = -16;
        if (p.x < -24) p.x = this.viewW + 16;
        if (p.y > this.viewH + 24) {
          p.y = -14;
          p.x = Math.random() * this.viewW;
        }
      }
    }

    // 2. Rain & Storm streaks + splashes + lightning
    if (weather === 'rain' || weather === 'storm') {
      const stormMult = weather === 'storm' ? 1.38 : 1.0;
      for (let i = 0; i < this._rainDrops.length; i++) {
        const r = this._rainDrops[i];
        r.x -= r.speed * 0.24 * stormMult * dt;
        r.y += r.speed * stormMult * dt;
        if (r.y > this.viewH + 20 || r.x < -20) {
          r.y = -Math.random() * 120;
          r.x = Math.random() * (this.viewW + 180);
        }
      }
      for (let i = 0; i < this._rainSplashes.length; i++) {
        const s = this._rainSplashes[i];
        s.t += dt;
        if (s.t >= s.dur) {
          s.t = 0;
          s.x = Math.random() * this.viewW;
          s.y = Math.random() * this.viewH;
        }
      }

      if (weather === 'storm') {
        this._lightningCooldown -= dt;
        if (this._lightningCooldown <= 0) {
          this._lightningAlpha = 0.58;
          this._lightningCooldown = 7 + Math.random() * 11;
        }
      }
    }
    if (this._lightningAlpha > 0) {
      this._lightningAlpha = Math.max(0, this._lightningAlpha - dt * 2.2);
    }

    // 3. Chimney Smoke Spawning (aligned to V4 Farmhouse stone chimney, Tavern, Blacksmith hearth & Bakery oven)
    this._smokeSpawnAcc += dt;
    if (this._smokeSpawnAcc >= 0.42 && this._smokePuffs.length < 36) {
      this._smokeSpawnAcc = 0;
      const structures = state.map?.staticStructures || [];
      for (const s of structures) {
        if (s.type === 'farmhouse') {
          // V4 Farmhouse stone chimney sits at top-right (u=0.77, v=0.05) above roof ridge
          this._spawnSmoke((s.tx + s.w * 0.77) * TILE, (s.ty - 0.65) * TILE);
        } else if (s.chimney) {
          this._spawnSmoke(s.chimney.x * TILE, s.chimney.y * TILE);
        } else if (s.type === 'recruitment_tavern' && Math.random() < 0.55) {
          this._spawnSmoke((s.tx + 3.1) * TILE, (s.ty - 0.35) * TILE);
        } else if (s.type === 'blacksmith_stall' && Math.random() < 0.70) {
          this._spawnSmoke((s.tx + 2.25) * TILE, (s.ty - 0.15) * TILE);
        }
      }
      const buildings = state.buildings || [];
      for (const b of buildings) {
        if (b.type === 'bakery' && (b.processing || Math.random() < 0.45)) {
          this._spawnSmoke((b.tx + 2.35) * TILE, (b.ty - 0.4) * TILE);
        }
      }
    }

    for (let i = this._smokePuffs.length - 1; i >= 0; i--) {
      const p = this._smokePuffs[i];
      p.life += dt;
      p.x += (p.vx + Math.sin(animTime * 2 + p.seed) * 4) * dt;
      p.y += p.vy * dt;
      if (p.life >= p.maxLife) {
        this._smokePuffs.splice(i, 1);
      }
    }

    // 4. Ambient Butterflies & Songbirds (sunny/windy days)
    if (season !== 'winter' && (weather === 'sunny' || weather === 'windy') && atmo.night < 0.35) {
      for (let i = 0; i < this._critters.length; i++) {
        const c = this._critters[i];
        c.timer -= dt;
        if (c.kind === 'butterfly') {
          c.phase += dt * 11;
          if (c.timer <= 0) {
            c.timer = 1.2 + Math.random() * 2.4;
            const ang = Math.random() * Math.PI * 2;
            const spd = 12 + Math.random() * 14;
            c.vx = Math.cos(ang) * spd;
            c.vy = Math.sin(ang) * spd;
          }
          c.x = clamp(c.x + c.vx * dt, 3 * TILE, (MAP_W - 3) * TILE);
          c.y = clamp(c.y + c.vy * dt, 3 * TILE, (MAP_H - 3) * TILE);
        } else {
          // Hopping little valley bird
          if (c.timer <= 0) {
            c.timer = 0.8 + Math.random() * 2.2;
            const dx = c.homeX + (Math.random() - 0.5) * 90 - c.x;
            const dy = c.homeY + (Math.random() - 0.5) * 60 - c.y;
            const dist = Math.hypot(dx, dy) || 1;
            c.vx = (dx / dist) * 18;
            c.vy = (dy / dist) * 18;
            c.hopPhase = 1.0;
          }
          if (c.hopPhase > 0) {
            c.hopPhase = Math.max(0, c.hopPhase - dt * 2.6);
            c.x += c.vx * dt;
            c.y += c.vy * dt;
          }
        }
      }
    }
  }

  _spawnSmoke(x, y) {
    this._smokePuffs.push({
      x: x + (Math.random() - 0.5) * 3,
      y,
      vx: 5 + Math.random() * 4,
      vy: -11 - Math.random() * 5,
      life: 0,
      maxLife: 1.9 + Math.random() * 0.9,
      seed: Math.random() * 6.28,
    });
  }

  _drawCloudShadows(ctx, animTime, weather, atmo) {
    // Gentle sunlit drifting cloud shadows across sunny/windy daytime valley (zero per-frame allocs!)
    if ((weather !== 'sunny' && weather !== 'windy') || atmo.night >= 0.25) return;
    const strength = (1 - atmo.night / 0.25) * (weather === 'windy' ? 0.55 : 0.42);
    const speed = weather === 'windy' ? 16 : 8;
    ctx.save();
    ctx.globalAlpha = strength;
    const spanW = MAP_PX_W + 440;
    for (let i = 0; i < 3; i++) {
      const cx = ((animTime * speed + i * 520) % spanW) - 220;
      const cy = 110 + i * 230 + Math.sin(animTime * 0.18 + i * 2.1) * 28;
      const rw = 210 + i * 38;
      const rh = 96 + i * 16;
      ctx.drawImage(this._cloudShadowStamp, Math.round(cx - rw * 0.5), Math.round(cy - rh * 0.5), rw, rh);
    }
    ctx.restore();
  }

  _drawCritters(ctx, animTime, season, weather, atmo) {
    if (season === 'winter' || weather === 'rain' || weather === 'storm' || atmo.night >= 0.35) return;
    for (let i = 0; i < this._critters.length; i++) {
      const c = this._critters[i];
      if (c.kind === 'butterfly') {
        const wingOpen = Math.sin(c.phase) > 0;
        const bx = Math.round(c.x);
        const by = Math.round(c.y + Math.sin(c.phase * 0.5) * 2);
        ctx.fillStyle = OUTLINE.warm;
        ctx.fillRect(bx, by, 1, 2);
        ctx.fillStyle = c.color;
        if (wingOpen) {
          ctx.fillRect(bx - 2, by - 1, 2, 2);
          ctx.fillRect(bx + 1, by - 1, 2, 2);
        } else {
          ctx.fillRect(bx - 1, by - 2, 1, 2);
          ctx.fillRect(bx + 1, by - 2, 1, 2);
        }
      } else {
        const hop = Math.sin(c.hopPhase * Math.PI) * 5;
        const bx = Math.round(c.x);
        const by = Math.round(c.y - hop);
        const dir = c.vx >= 0 ? 1 : -1;
        ctx.fillStyle = 'rgba(28, 18, 10, 0.2)';
        ctx.fillRect(bx - 2, Math.round(c.y + 1), 5, 2);
        ctx.fillStyle = OUTLINE.warm;
        ctx.fillRect(bx - 3, by - 3, 6, 4);
        ctx.fillStyle = c.color;
        ctx.fillRect(bx - 2, by - 2, 4, 2);
        // Tiny golden beak
        ctx.fillStyle = '#ffd54f';
        ctx.fillRect(bx + (dir > 0 ? 3 : -4), by - 2, 1, 1);
      }
    }
  }

  _drawFireflies(ctx, animTime, nightFactor) {
    ctx.save();
    for (let i = 0; i < 28; i++) {
      const p = this._ambientParticles[i];
      const blink = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(animTime * 2.4 + p.phase * 1.4), 2);
      const a = blink * nightFactor;
      if (a < 0.08) continue;
      const x = Math.round(p.wx);
      const y = Math.round(p.wy);
      ctx.fillStyle = `rgba(218, 255, 118, ${(a * 0.35).toFixed(2)})`;
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = `rgba(255, 252, 180, ${a.toFixed(2)})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.restore();
  }

  _drawSeasonalWeatherScreen(ctx, season, weather, animTime, atmo) {
    // 1. Summer warm diagonal sunbeams on sunny daytime
    if (season === 'summer' && weather === 'sunny' && atmo.night < 0.15) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const beamAlpha = (0.045 * (1 - atmo.night * 5)).toFixed(3);
      ctx.fillStyle = `rgba(255, 236, 168, ${beamAlpha})`;
      for (let i = 0; i < 3; i++) {
        const bx = ((i * 340 + animTime * 8) % (this.viewW + 300)) - 150;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 110, 0);
        ctx.lineTo(bx - 90, this.viewH);
        ctx.lineTo(bx - 200, this.viewH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Spring petals / Autumn maple leaves / Winter layered snowflakes
    const isSnowing = season === 'winter' || weather === 'snow';
    if (season === 'spring' || season === 'autumn' || isSnowing) {
      const showCount =
        weather === 'snow' ? 56 :
        weather === 'windy' ? 44 :
        weather === 'rain' || weather === 'storm' ? 10 :
        isSnowing ? 28 : 24;

      for (let i = 0; i < showCount; i++) {
        const p = this._ambientParticles[i];
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        ctx.fillStyle = isSnowing ? '#eef8ff' : p.color;
        if (isSnowing) {
          const s = i % 3 === 0 ? 3 : 2;
          ctx.globalAlpha = i % 3 === 0 ? 0.9 : 0.65;
          ctx.fillRect(x, y, s, s);
        } else {
          // Tumbling cherry petal or autumn leaf
          ctx.globalAlpha = 0.85;
          const flip = Math.sin(p.phase * 1.5) > 0;
          ctx.fillRect(x, y, flip ? 4 : 3, flip ? 2 : 3);
          if (season === 'autumn') {
            ctx.fillStyle = '#fff0b3';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    // 3. Rain & Storm streaks + ground splash rings
    if (weather === 'rain' || weather === 'storm') {
      const dropCount = weather === 'storm' ? this._rainDrops.length : 72;
      ctx.save();
      ctx.strokeStyle = weather === 'storm' ? 'rgba(186, 224, 255, 0.56)' : 'rgba(196, 232, 255, 0.44)';
      ctx.lineWidth = weather === 'storm' ? 1.5 : 1;
      ctx.beginPath();
      for (let i = 0; i < dropCount; i++) {
        const r = this._rainDrops[i];
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.len * 0.25, r.y + r.len);
      }
      ctx.stroke();

      // Animated pixel splash rings
      const splashCount = weather === 'storm' ? this._rainSplashes.length : 22;
      for (let i = 0; i < splashCount; i++) {
        const s = this._rainSplashes[i];
        const frac = s.t / s.dur;
        const rad = 2 + frac * 6;
        ctx.strokeStyle = `rgba(218, 244, 255, ${((1 - frac) * 0.48).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rad, rad * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // --------------------------------------------------------------------------
  // Layer 6: Continuous Stardew Day/Night Lighting & Dynamic Warm Light Cutouts
  // --------------------------------------------------------------------------

  _drawLightingPass(ctx, state, weather, animTime, atmo, snapLeft, snapTop) {
    // 1. Morning mist / Golden-hour warm tint / Overcast rain tint
    if (atmo.ta > 0.008) {
      ctx.fillStyle = `rgba(${atmo.tr}, ${atmo.tg}, ${atmo.tb}, ${atmo.ta.toFixed(3)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    if (atmo.mist > 0.02) {
      ctx.fillStyle = `rgba(248, 245, 228, ${(atmo.mist * 0.45).toFixed(3)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    let weatherDarkBonus = 0;
    if (weather === 'rain') {
      ctx.fillStyle = 'rgba(42, 68, 104, 0.16)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      weatherDarkBonus = 0.08;
    } else if (weather === 'storm') {
      ctx.fillStyle = 'rgba(26, 42, 74, 0.26)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      weatherDarkBonus = 0.16;
    } else if (weather === 'snow') {
      ctx.fillStyle = 'rgba(186, 218, 245, 0.07)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    // 2. Offscreen Twilight/Night Darkness + Warm Dynamic Light Cutouts
    const totalDark = clamp(atmo.da + weatherDarkBonus, 0, 0.72);
    const lightIntensity = clamp(atmo.night + weatherDarkBonus * 1.4, 0, 1);

    if (totalDark > 0.02) {
      const lights = this._collectLightSources(state, animTime, snapLeft, snapTop);
      const lCtx = this._lightCtx;
      const lw = this._lightCanvas.width;
      const lh = this._lightCanvas.height;

      lCtx.save();
      lCtx.globalCompositeOperation = 'source-over';
      lCtx.clearRect(0, 0, lw, lh);
      lCtx.fillStyle = `rgba(${atmo.dr}, ${atmo.dg}, ${atmo.db}, ${totalDark.toFixed(3)})`;
      lCtx.fillRect(0, 0, lw, lh);

      // Punch warm pools of light through the night overlay
      lCtx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        const sx = l.sx * LIGHT_SCALE;
        const sy = l.sy * LIGHT_SCALE;
        const r = l.r * LIGHT_SCALE;
        lCtx.globalAlpha = l.strength;
        lCtx.drawImage(this._cutoutStamp, sx - r, sy - r, r * 2, r * 2);
      }
      lCtx.restore();

      // Composite darkness mask onto main viewport (keep pixel-art smoothing disabled everywhere)
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this._lightCanvas, 0, 0, this.viewW, this.viewH);

      // Additive warm amber glow around lanterns, glowing windows, tavern & player!
      if (lightIntensity > 0.1) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < lights.length; i++) {
          const l = lights[i];
          const stamp = l.cool ? this._coolGlowStamp : this._warmGlowStamp;
          const r = l.r * 0.85;
          ctx.globalAlpha = l.glow * lightIntensity;
          ctx.drawImage(stamp, l.sx - r, l.sy - r, r * 2, r * 2);
        }
      }
      ctx.restore();
    }

    // 3. Storm Lightning Flash
    if (this._lightningAlpha > 0.01) {
      ctx.fillStyle = `rgba(232, 244, 255, ${this._lightningAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    // 4. Late-Night Drowsy Vignette (10:00 PM+)
    if ((state.timeMinutes || 0) >= DAY_DROWSY_MIN) {
      const drowsyFrac = clamp((state.timeMinutes - DAY_DROWSY_MIN) / 120, 0, 1);
      ctx.save();
      ctx.globalAlpha = 0.25 + drowsyFrac * 0.55;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this._vignetteCanvas, 0, 0, this.viewW, this.viewH);
      ctx.restore();
    }
  }

  _collectLightSources(state, animTime, snapLeft, snapTop) {
    const lights = this._lightSources;
    lights.length = 0;
    const z = this.zoom;
    const pad = 220;

    const pushLight = (wxTile, wyTile, radiusTiles, strength = 0.92, glow = 0.28, cool = false) => {
      const sx = (wxTile * TILE - snapLeft) * z;
      const sy = (wyTile * TILE - snapTop) * z;
      const r = radiusTiles * TILE * z;
      if (sx + r < -pad || sx - r > this.viewW + pad || sy + r < -pad || sy - r > this.viewH + pad) return;
      lights.push({ sx, sy, r, strength, glow, cool });
    };

    // 1. Static Landmarks with warm glowing windows / forge / shrine
    const structures = state.map?.staticStructures || [];
    for (const s of structures) {
      if (!s.lightSource) continue;
      const isForge = s.type === 'blacksmith_stall';
      const isShrine = s.type === 'community_shrine';
      const flicker = isForge
        ? 1 + Math.sin(animTime * 9.5) * 0.08
        : 1 + Math.sin(animTime * 3.2 + s.tx) * 0.03;
      pushLight(
        s.lightSource.x,
        s.lightSource.y,
        s.lightSource.radius * flicker,
        0.95,
        s.type === 'recruitment_tavern' ? 0.36 : isForge ? 0.34 : 0.28,
        isShrine
      );
    }

    // 2. Player-Built Buildings (cozy lit windows at night)
    const buildings = state.buildings || [];
    for (const b of buildings) {
      if (b.type === 'well' || b.type === 'silo') continue;
      const rad = b.type === 'coffee_house' || b.type === 'manor_hall' ? 4.4 : b.type === 'bakery' ? 4.0 : 3.2;
      pushLight(b.tx + b.w * 0.5, b.ty + b.h * 0.72, rad, 0.88, 0.25, false);
    }

    // 3. Street Lanterns (permanent + player-placed)
    const objects = state.map?.objects || {};
    for (const key in objects) {
      const obj = objects[key];
      if (!obj || obj.type !== 'lantern') continue;
      const comma = key.indexOf(',');
      const tx = Number(key.slice(0, comma));
      const ty = Number(key.slice(comma + 1));
      const flicker = 1 + Math.sin(animTime * 4.5 + tx * 2.1 + ty * 1.7) * 0.04;
      // Centered cleanly on the V4 hanging lantern glass pane
      pushLight(tx + 0.65, ty + 0.35, (obj.lightRadius || 4.5) * flicker, 0.94, 0.32, false);
    }

    // 4. Playable Farmer warm personal lantern aura
    if (state.player) {
      pushLight(state.player.x, state.player.y - 0.35, 3.6, 0.86, 0.16, false);
    }

    // 5. SSR / UR Gacha Workers subtle starlight aura
    const workers = state.workers || [];
    for (const w of workers) {
      const spec = WORKER_MAP[w.workerId];
      if (!spec || (spec.rarity !== 'SSR' && spec.rarity !== 'UR')) continue;
      pushLight(w.x, w.y - 0.3, spec.rarity === 'UR' ? 2.4 : 1.9, 0.72, 0.18, spec.rarity === 'SSR');
    }

    return lights;
  }

  // --------------------------------------------------------------------------
  // Layer 7: Classic Stardew Vertical Fishing Mini-Game Bar
  // --------------------------------------------------------------------------

  _drawFishingMiniGameBar(ctx, state, animTime, snapLeft, snapTop) {
    const fish = state.fishing;
    const p = state.player;
    if (!fish || !p) return;

    const panelW = 54;
    const panelH = 176;
    const playerScreenX = (p.x * TILE - snapLeft) * this.zoom;
    const playerScreenY = (p.y * TILE - snapTop) * this.zoom;

    // Anchor cleanly beside farmer, clamped within viewport margins
    let bx = Math.round(playerScreenX + 46);
    if (bx + panelW > this.viewW - 18) {
      bx = Math.round(playerScreenX - panelW - 46);
    }
    bx = clamp(bx, 16, this.viewW - panelW - 16);
    const by = clamp(Math.round(playerScreenY - panelH * 0.62), 72, this.viewH - panelH - 110);

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Carved Oak Outer Frame + Warm Inner Bevel
    drawPixelRoundRect(ctx, bx, by, panelW, panelH, MATERIALS.ui.oakFrame, OUTLINE.warm, 4);
    drawPixelRoundRect(ctx, bx + 3, by + 3, panelW - 6, panelH - 6, MATERIALS.ui.oakLight, MATERIALS.ui.oakDark, 2);
    drawPixelRoundRect(ctx, bx + 5, by + 5, panelW - 10, panelH - 10, '#f3dfb8', MATERIALS.ui.oakDark, 2);

    // 2. Water Column (24px wide x 150px tall)
    const tubeX = bx + 9;
    const tubeY = by + 13;
    const tubeW = 24;
    const tubeH = 150;

    // Deep-to-bright water bands (pixel-art stepped bands, zero gradient alloc!)
    ctx.fillStyle = OUTLINE.water;
    ctx.fillRect(tubeX - 1, tubeY - 1, tubeW + 2, tubeH + 2);
    ctx.fillStyle = '#4bb6d9';
    ctx.fillRect(tubeX, tubeY, tubeW, 38);
    ctx.fillStyle = '#389cc2';
    ctx.fillRect(tubeX, tubeY + 38, tubeW, 44);
    ctx.fillStyle = '#297fa6';
    ctx.fillRect(tubeX, tubeY + 82, tubeW, 40);
    ctx.fillStyle = '#1d6285';
    ctx.fillRect(tubeX, tubeY + 122, tubeW, tubeH - 122);

    // Subtle rising pixel bubbles in fishing column
    ctx.fillStyle = 'rgba(218, 248, 255, 0.38)';
    for (let i = 0; i < 4; i++) {
      const bubY = tubeY + tubeH - ((animTime * 26 + i * 38) % (tubeH - 8)) - 4;
      const bubX = tubeX + 5 + ((i * 7) % 14);
      ctx.fillRect(Math.round(bubX), Math.round(bubY), 2, 2);
    }

    // 3. Green Catch Bar (barPos is 0=bottom .. 1-barSize=top)
    const barSize = clamp(fish.barSize || 0.26, 0.12, 0.65);
    const barPos = clamp(fish.barPos || 0, 0, 1 - barSize);
    const fishPos = clamp(fish.fishPos ?? 0.5, 0, 1);
    const isCatching = fishPos >= barPos - 0.025 && fishPos <= barPos + barSize + 0.025;

    const barH = Math.round(barSize * tubeH);
    const barTop = Math.round(tubeY + (1 - (barPos + barSize)) * tubeH);

    ctx.fillStyle = isCatching ? 'rgba(98, 232, 82, 0.86)' : 'rgba(235, 196, 72, 0.58)';
    ctx.fillRect(tubeX + 1, barTop, tubeW - 2, barH);
    ctx.fillStyle = isCatching ? '#c6ff9c' : '#fff0b3';
    ctx.fillRect(tubeX + 2, barTop + 1, tubeW - 4, 2);
    ctx.fillStyle = isCatching ? '#2e8c26' : '#8a5d1c';
    ctx.fillRect(tubeX + 1, barTop, tubeW - 2, 1);
    ctx.fillRect(tubeX + 1, barTop + barH - 1, tubeW - 2, 1);

    // 4. Bobbing Pixel Fish Icon inside Water Column
    const fishCenterY = Math.round(tubeY + (1 - fishPos) * (tubeH - 18) + 9);
    const fishShake = isCatching ? Math.sin(animTime * 36) * 1.2 : 0;
    const fishX = Math.round(tubeX + (tubeW - 18) * 0.5 + fishShake);
    const fishY = Math.round(fishCenterY - 9);
    if (fish.fishId) {
      this.atlas.drawItemIcon(ctx, fish.fishId, fishX, fishY, 18, {});
    } else {
      ctx.fillStyle = '#f2b138';
      ctx.fillRect(fishX + 3, fishY + 5, 12, 8);
    }

    // 5. Right-Side Vertical Catch Progress Bar (Red -> Yellow -> Emerald Green)
    const progX = bx + 38;
    const progY = tubeY;
    const progW = 8;
    const progH = tubeH;
    const prog = clamp(fish.progress ?? 0.25, 0, 1);

    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(progX - 1, progY - 1, progW + 2, progH + 2);
    ctx.fillStyle = '#332014';
    ctx.fillRect(progX, progY, progW, progH);

    const fillH = Math.round(prog * progH);
    const progColor = prog > 0.65 ? '#5be052' : prog > 0.32 ? '#f5c542' : '#eb5244';
    ctx.fillStyle = progColor;
    ctx.fillRect(progX, progY + progH - fillH, progW, fillH);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(progX + 1, progY + progH - fillH, 2, fillH);

    // 6. Fish Name + Control Hint Pill underneath
    const fishName = FISH[fish.fishId]?.name || '上钩啦!';
    const hintText = fish.reelingInput ? `▲ ${fishName}` : '按住 空格/左键 上升';
    ctx.font = 'bold 11px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hw = Math.max(panelW + 34, Math.ceil(ctx.measureText(hintText).width) + 16);
    const hx = clamp(Math.round(bx + panelW * 0.5 - hw * 0.5), 10, this.viewW - hw - 10);
    const hy = by + panelH + 6;
    drawPixelRoundRect(ctx, hx, hy, hw, 22, 'rgba(64, 38, 18, 0.92)', '#e8b954', 3);
    ctx.fillStyle = isCatching ? '#a8ff8c' : '#fff4d6';
    ctx.fillText(hintText, Math.round(hx + hw * 0.5), hy + 11.5);

    ctx.restore();
  }
}
