// ============================================================================
// 星谷庄园物语 — Miniature Stardew Biome Postcard Renderer for Collector Cards
// Renders crisp 260×132 pixel-art dioramas for each worker's specialty biome
// using real V4 studio buildings, 4-season trees, crops, props, animals &
// animated worker character sprites!
// ============================================================================

import { TILE, TILE_TYPE } from '../core/config.js';

const SCENE_CACHE = new Map();
let cachedAtlasVersion = -1;

// Sky & atmosphere mood by worker rarity
const RARITY_MOOD = {
  N: {
    skyTop: '#7cbce0',
    skyMid: '#b5dff0',
    skyBot: '#f5e8c4',
    hillFar: '#6ea168',
    hillNear: '#588c4b',
    sunCol: 'rgba(255, 245, 196, 0.72)',
    stars: false,
    petals: '#ffd6e4',
  },
  R: {
    skyTop: '#63b0db',
    skyMid: '#a2d9ec',
    skyBot: '#f2e8c2',
    hillFar: '#5d9964',
    hillNear: '#4d8745',
    sunCol: 'rgba(255, 244, 184, 0.78)',
    stars: false,
    petals: '#ffe4a8',
  },
  SR: {
    skyTop: '#5b6fb5',
    skyMid: '#9c8ec9',
    skyBot: '#f7cca8',
    hillFar: '#5c6b78',
    hillNear: '#4d734b',
    sunCol: 'rgba(255, 224, 150, 0.82)',
    stars: true,
    petals: '#ffcce0',
  },
  SSR: {
    skyTop: '#c96f4b',
    skyMid: '#e8a258',
    skyBot: '#fce29a',
    hillFar: '#8c6b4d',
    hillNear: '#697a3d',
    sunCol: 'rgba(255, 238, 158, 0.90)',
    stars: false,
    petals: '#fff0a6',
  },
  UR: {
    skyTop: '#242b5c',
    skyMid: '#4f4887',
    skyBot: '#e39e6d',
    hillFar: '#3d4269',
    hillNear: '#3b5743',
    sunCol: 'rgba(255, 226, 128, 0.92)',
    stars: true,
    petals: '#ffe680',
  },
};

function hashStr(str) {
  let h = 2166136261;
  const s = String(str || 'w');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolveSeasonForWorker(workerDef) {
  const id = workerDef?.id || '';
  if (id === 'w_vangogh' || id === 'w_taoyuanming' || id === 'w_sudongpo') return 'autumn';
  if (id === 'w_newton' || id === 'w_niulang' || id === 'w_xiaoyu') return 'summer';
  if (id === 'w_archimedes' || id === 'w_zhugeliang') return 'spring';
  const h = hashStr(id);
  const picks = ['spring', 'spring', 'summer', 'autumn'];
  return picks[h % picks.length];
}

function drawSkyAndHills(ctx, w, h, mood, seed) {
  const skyH = Math.round(h * 0.56);
  // Crisp stepped pixel-art sky bands (feels 16-bit, zero blurry gradients)
  const bands = [
    { y: 0, h: Math.round(skyH * 0.34), col: mood.skyTop },
    { y: Math.round(skyH * 0.34), h: Math.round(skyH * 0.34), col: mood.skyMid },
    { y: Math.round(skyH * 0.68), h: skyH - Math.round(skyH * 0.68) + 4, col: mood.skyBot },
  ];
  for (const b of bands) {
    ctx.fillStyle = b.col;
    ctx.fillRect(0, b.y, w, b.h);
  }

  // Sun / celestial orb + soft pixel clouds
  const sunX = Math.round(w * (0.20 + ((seed % 11) * 0.055)));
  const sunY = Math.round(skyH * 0.36);
  ctx.fillStyle = mood.sunCol;
  ctx.fillRect(sunX - 10, sunY - 10, 20, 20);
  ctx.fillRect(sunX - 12, sunY - 6, 24, 12);
  ctx.fillRect(sunX - 6, sunY - 12, 12, 24);
  ctx.fillStyle = '#fffbe0';
  ctx.fillRect(sunX - 6, sunY - 6, 12, 12);

  // Twinkling stars for SR / UR dusk-twilight skies
  if (mood.stars) {
    for (let i = 0; i < 14; i++) {
      const sx = ((seed + i * 53) % (w - 16)) + 8;
      const sy = ((seed + i * 29) % Math.max(12, skyH - 22)) + 4;
      ctx.fillStyle = i % 3 === 0 ? '#ffe985' : '#ffffff';
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }
  }

  // Puffy pixel clouds
  const clouds = [
    [Math.round(w * 0.14), 14, 34, 8],
    [Math.round(w * 0.62), 10, 42, 10],
    [Math.round(w * 0.84), 24, 28, 7],
  ];
  for (const [cx, cy, cw, ch] of clouds) {
    ctx.fillStyle = 'rgba(255, 252, 240, 0.72)';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.fillRect(cx + 6, cy - 4, cw - 14, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.fillRect(cx + 4, cy - 2, cw - 12, 4);
  }

  // Distant rolling valley hills (stepped pixel ridges)
  const horizonY = Math.round(h * 0.50);
  ctx.fillStyle = mood.hillFar;
  for (let x = 0; x < w; x += 4) {
    const wave = Math.round(Math.sin((x + (seed % 70)) * 0.025) * 9 + Math.cos(x * 0.05) * 4);
    ctx.fillRect(x, horizonY - 8 + wave, 4, h - horizonY + 12);
  }
  ctx.fillStyle = mood.hillNear;
  for (let x = 0; x < w; x += 4) {
    const wave = Math.round(Math.cos((x + (seed % 50)) * 0.032) * 6 + Math.sin(x * 0.06) * 3);
    ctx.fillRect(x, horizonY + 2 + wave, 4, h - horizonY + 4);
  }
}

function drawGroundStrip(ctx, atlas, w, h, groundY, tileType, season) {
  const rows = Math.ceil((h - groundY) / TILE) + 1;
  const cols = Math.ceil(w / TILE) + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      atlas.drawTile(
        ctx,
        tileType,
        c * TILE,
        groundY + r * TILE,
        (c * 3 + r * 7) & 3,
        season,
        0.5,
        null,
        { dirtMask: 255, waterMask: 255, cobbleMask: 255, tx: c + 2, ty: r + 2 }
      );
    }
  }
}

export function drawWorkerCardSceneToCanvas(ctx, atlas, workerDef, width = 260, height = 132) {
  ctx.imageSmoothingEnabled = false;
  const w = width;
  const h = height;
  const rarity = workerDef?.rarity || 'N';
  const station = workerDef?.station || 'farm';
  const mood = RARITY_MOOD[rarity] || RARITY_MOOD.N;
  const seed = hashStr(workerDef?.id || 'w');
  const season = resolveSeasonForWorker(workerDef);
  const groundY = Math.round(h * 0.52);

  // 1. Sky, sun/stars, clouds & distant valley hills
  drawSkyAndHills(ctx, w, h, mood, seed);

  // 2. Ground terrain base
  const baseTile = station === 'hall' || station === 'tavern'
    ? TILE_TYPE.COBBLESTONE
    : station === 'workshop'
    ? TILE_TYPE.DIRT
    : TILE_TYPE.GRASS;
  drawGroundStrip(ctx, atlas, w, h, groundY, baseTile, season);

  // 3. Biome-specific V4 miniature Stardew diorama!
  ctx.save();
  if (station === 'farm') {
    // Lush cherry & oak trees framing the farmhouse & sunlit crop beds
    atlas.drawObject(ctx, { type: 'tree', variant: 'cherry' }, -6, groundY - 4, season, 0.4, {});
    atlas.drawObject(ctx, { type: 'tree', variant: 'oak' }, w - 34, groundY - 2, season, 0.8, {});
    // Scaled-down cozy V4 Farmhouse in midground
    ctx.save();
    ctx.translate(Math.round(w * 0.46), groundY - 12);
    ctx.scale(0.56, 0.56);
    atlas.drawBuilding(ctx, 'farmhouse', 0, 0, 4, 3, season, 0.5, {});
    ctx.restore();
    // Wooden fence accents
    atlas.drawObject(ctx, { type: 'fence' }, 20, groundY + 4, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'fence' }, 54, groundY + 4, season, 0.5, {});
    // Watered V4 tilled soil beds with seasonal crops!
    const cropPicks = season === 'autumn'
      ? ['pumpkin', 'grape', 'cranberry']
      : season === 'summer'
      ? ['starfruit', 'melon', 'blueberry']
      : ['strawberry', 'tulip', 'parsnip'];
    for (let i = 0; i < 3; i++) {
      const cx = 112 + i * 34;
      const cy = groundY + 24;
      atlas.drawTile(ctx, TILE_TYPE.DIRT, cx, cy, i, season, 0.5, { tilled: true, watered: true }, { dirtMask: 255 });
      atlas.drawCrop(ctx, cropPicks[i], 3, cx, cy, 0.6, true);
    }
    atlas.drawObject(ctx, { type: 'scarecrow' }, 218, groundY + 22, season, 0.5, {});
  } else if (station === 'fishing') {
    // Crystal pond strip across foreground with V4 Arched Footbridge & Fishing Pier!
    drawGroundStrip(ctx, atlas, w, h, groundY + 18, TILE_TYPE.WATER, season);
    atlas.drawObject(ctx, { type: 'tree', variant: 'pine' }, 2, groundY - 6, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'tree', variant: 'cherry' }, w - 38, groundY - 4, season, 0.7, {});
    // V4 Arched Footbridge spanning midground creek
    ctx.save();
    ctx.translate(122, groundY + 8);
    ctx.scale(0.84, 0.84);
    atlas.drawBridge(ctx, 0, 0, 3, 2);
    ctx.restore();
    // Wooden Fishing Pier on left foreground
    atlas.drawTile(ctx, TILE_TYPE.PIER, 28, groundY + 32, 0, season, 0.5, null, { waterMask: 255 });
    atlas.drawTile(ctx, TILE_TYPE.PIER, 60, groundY + 32, 1, season, 0.5, null, { waterMask: 255 });
    // Berry bush & mossy rock on bank
    atlas.drawObject(ctx, { type: 'rock' }, 96, groundY - 2, season, 0.5, {});
  } else if (station === 'ranch') {
    // Sunny meadow pasture with V4 Red Barn, Timber Coop, Honey-Wood Fence & Ranch Animals!
    atlas.drawObject(ctx, { type: 'tree', variant: 'oak' }, -4, groundY - 6, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'tree', variant: 'cherry' }, w - 34, groundY - 4, season, 0.5, {});
    ctx.save();
    ctx.translate(126, groundY - 14);
    ctx.scale(0.56, 0.56);
    atlas.drawBuilding(ctx, 'barn', 0, 0, 4, 3, season, 0.5, {});
    ctx.restore();
    ctx.save();
    ctx.translate(34, groundY - 4);
    ctx.scale(0.54, 0.54);
    atlas.drawBuilding(ctx, 'coop', 0, 0, 3, 2, season, 0.5, {});
    ctx.restore();
    for (let fx = 16; fx <= 220; fx += 34) {
      atlas.drawObject(ctx, { type: 'fence' }, fx, groundY + 12, season, 0.5, {});
    }
    atlas.drawAnimal(ctx, 'cow', 166, groundY + 54, 'left', 0, 0.5, { happy: true });
    atlas.drawAnimal(ctx, 'sheep', 214, groundY + 52, 'left', 1, 0.5, {});
    atlas.drawAnimal(ctx, 'chicken', 124, groundY + 56, 'right', 0, 0.5, {});
  } else if (station === 'workshop') {
    // Cozy artisan workshop yard with V4 Forge / Windmill / Bakery + Keg & Cheese Press!
    atlas.drawObject(ctx, { type: 'tree', variant: 'pine' }, -6, groundY - 6, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'tree', variant: 'oak' }, w - 34, groundY - 4, season, 0.5, {});
    const mainBld = (seed % 3 === 0) ? 'blacksmith_stall' : (seed % 3 === 1) ? 'bakery' : 'windmill';
    ctx.save();
    ctx.translate(122, groundY - 14);
    ctx.scale(0.62, 0.62);
    atlas.drawBuilding(ctx, mainBld, 0, 0, 3, 3, season, 0.5, { working: true });
    ctx.restore();
    atlas.drawObject(ctx, { type: 'keg', processing: true }, 108, groundY + 28, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'preserves_jar' }, 144, groundY + 30, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'cheese_press' }, 204, groundY + 26, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'lantern' }, 24, groundY + 12, season, 0.5, { isNight: rarity === 'UR' || rarity === 'SR' });
  } else if (station === 'tavern') {
    // Golden-hour village square with V4 Recruitment Tavern, Coffee House & Glowing Street Lantern!
    atlas.drawObject(ctx, { type: 'tree', variant: 'cherry' }, -6, groundY - 6, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'tree', variant: 'oak' }, w - 32, groundY - 4, season, 0.5, {});
    ctx.save();
    ctx.translate(114, groundY - 10);
    ctx.scale(0.64, 0.64);
    atlas.drawBuilding(ctx, seed % 2 === 0 ? 'recruitment_tavern' : 'coffee_house', 0, 0, 3, 2, season, 0.5, {});
    ctx.restore();
    atlas.drawObject(ctx, { type: 'keg' }, 196, groundY + 28, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'lantern' }, 30, groundY + 16, season, 0.5, { isNight: true });
    atlas.drawObject(ctx, { type: 'lantern' }, 222, groundY + 16, season, 0.5, { isNight: true });
  } else {
    // 'hall': Grand Manor Hall / Community Shrine courtyard with Cobblestone Well & Twin Lanterns!
    atlas.drawObject(ctx, { type: 'tree', variant: 'cherry' }, -6, groundY - 6, season, 0.5, {});
    atlas.drawObject(ctx, { type: 'tree', variant: 'cherry' }, w - 34, groundY - 6, season, 0.5, {});
    ctx.save();
    ctx.translate(116, groundY - 12);
    ctx.scale(0.56, 0.56);
    atlas.drawBuilding(ctx, 'manor_hall', 0, 0, 4, 3, season, 0.5, {});
    ctx.restore();
    ctx.save();
    ctx.translate(194, groundY + 6);
    ctx.scale(0.62, 0.62);
    atlas.drawBuilding(ctx, 'well', 0, 0, 2, 2, season, 0.5, {});
    ctx.restore();
    atlas.drawObject(ctx, { type: 'lantern' }, 28, groundY + 14, season, 0.5, { isNight: true });
  }
  ctx.restore();

  // 4. Hero Worker Character standing proudly in the diorama foreground-left!
  const charX = station === 'fishing' ? 68 : 66;
  const charY = station === 'fishing' ? groundY + 52 : groundY + 54;
  if (rarity === 'SSR' || rarity === 'UR') {
    ctx.save();
    ctx.fillStyle = rarity === 'UR'
      ? 'rgba(255, 224, 110, 0.34)'
      : 'rgba(255, 198, 92, 0.28)';
    ctx.beginPath();
    ctx.arc(charX, charY - 18, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(charX, charY);
  ctx.scale(1.22, 1.22);
  atlas.drawCharacter(ctx, workerDef, 0, 0, 'down', 0, 0.5, {
    rarity,
    isWorking: false,
  });
  ctx.restore();

  // 5. Delicate floating seasonal petals / stardust sparkles across postcard
  for (let i = 0; i < 9; i++) {
    const px = ((seed * 3 + i * 37) % (w - 20)) + 10;
    const py = ((seed + i * 23) % (h - 24)) + 10;
    ctx.fillStyle = mood.petals;
    ctx.fillRect(px, py, i % 3 === 0 ? 3 : 2, 2);
  }

  // 6. Subtle warm sunlight top glaze + crisp inner dark-sepia postcard border
  ctx.fillStyle = rarity === 'UR'
    ? 'rgba(30, 22, 68, 0.10)'
    : 'rgba(255, 232, 175, 0.08)';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(59, 33, 22, 0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);
}

export function clearCardSceneCache() {
  SCENE_CACHE.clear();
}

export function renderWorkerCardScene(atlas, workerDef, width = 260, height = 132) {
  const ver = atlas ? (atlas.assetVersion || atlas.readyRevision || 0) : 0;
  if (ver !== cachedAtlasVersion) {
    SCENE_CACHE.clear();
    cachedAtlasVersion = ver;
  }

  const key = `${workerDef?.id || 'default'}:${width}x${height}:${ver}`;
  if (SCENE_CACHE.has(key)) return SCENE_CACHE.get(key);

  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  drawWorkerCardSceneToCanvas(ctx, atlas, workerDef, width, height);

  const url = canvas.toDataURL('image/png');
  SCENE_CACHE.set(key, url);
  return url;
}
