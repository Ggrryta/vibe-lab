// ============================================================================
// 星谷庄园物语 — Full-Bleed Painterly V4 Biome Postcard Renderer for Collector Cards
// Lazy-loads public/assets/manor/v4/card_biomes.png (640×640, 2×2 320×320 cells)
// on demand when cards render (ZERO impact on game boot preload!).
// Composites full-bleed aspect-preserved biome art, subtle rarity rim light,
// soft contact shadow, and the worker's crisp animated pixel sprite!
// ============================================================================

const BIOMES_URL = '../../assets/manor/v4/card_biomes.png';
const SCENE_CACHE = new Map();

let biomesImg = null;
let biomesLoaded = false;
let biomesLoadStarted = false;
let biomeVersion = 0;
let cachedKeyVersion = -1;
const readyListeners = new Set();

// Exact 2x2 cell mapping in card_biomes.png (640x640 -> 320x320 cells)
const STATION_BIOME = {
  farm:     { col: 0, row: 0, vFocus: 0.56, fallbackTop: '#f5c78a', fallbackBot: '#7fa84c' },
  fishing:  { col: 1, row: 0, vFocus: 0.54, fallbackTop: '#b7e2df', fallbackBot: '#569fb5' },
  tavern:   { col: 0, row: 1, vFocus: 0.62, fallbackTop: '#564b78', fallbackBot: '#a88464' },
  hall:     { col: 0, row: 1, vFocus: 0.60, fallbackTop: '#564b78', fallbackBot: '#a88464' },
  workshop: { col: 1, row: 1, vFocus: 0.56, fallbackTop: '#f0b878', fallbackBot: '#a87d48' },
  ranch:    { col: 0, row: 0, vFocus: 0.58, fallbackTop: '#f5c78a', fallbackBot: '#7fa84c' },
};

const RARITY_TINT = {
  N:   { rim: 'rgba(255, 244, 214, 0.08)', aura: null,                       spark: '#fff5cc' },
  R:   { rim: 'rgba(130, 210, 240, 0.09)', aura: 'rgba(120, 214, 245, 0.22)', spark: '#d8f4ff' },
  SR:  { rim: 'rgba(168, 130, 240, 0.12)', aura: 'rgba(176, 134, 255, 0.28)', spark: '#ebd6ff' },
  SSR: { rim: 'rgba(255, 208, 92, 0.14)',  aura: 'rgba(255, 210, 86, 0.34)',  spark: '#fff0a6' },
  UR:  { rim: 'rgba(255, 218, 112, 0.16)', aura: 'rgba(255, 224, 112, 0.44)', spark: '#fff7ba' },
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

function ensureBiomesLoading() {
  if (biomesLoadStarted || typeof Image === 'undefined') return;
  biomesLoadStarted = true;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    biomesImg = img;
    biomesLoaded = true;
    biomeVersion += 1;
    SCENE_CACHE.clear();
    for (const cb of readyListeners) {
      try { cb(); } catch { /* ignore listener errors */ }
    }
  };
  img.onerror = () => {
    biomesLoaded = false;
  };
  img.src = BIOMES_URL;
}

export function onCardBiomesReady(cb) {
  if (typeof cb !== 'function') return () => {};
  ensureBiomesLoading();
  if (biomesLoaded) {
    try { cb(); } catch { /* ignore */ }
  }
  readyListeners.add(cb);
  return () => readyListeners.delete(cb);
}

export function isCardBiomesReady() {
  return biomesLoaded;
}

export function clearCardSceneCache() {
  SCENE_CACHE.clear();
}

export function drawWorkerCardSceneToCanvas(ctx, atlas, workerDef, width = 284, height = 152, opts = {}) {
  ensureBiomesLoading();
  ctx.imageSmoothingEnabled = false;

  const w = width;
  const h = height;
  const station = workerDef?.station || 'farm';
  const rarity = workerDef?.rarity || 'N';
  const isFoil = !!opts?.isFoil;
  const spec = STATION_BIOME[station] || STATION_BIOME.farm;
  const tint = RARITY_TINT[rarity] || RARITY_TINT.N;
  const seed = hashStr(workerDef?.id || 'w');

  // 1. Full-bleed aspect-preserved cover-crop from v4/card_biomes.png (640x640 -> 320x320 cells)
  if (biomesImg && biomesLoaded) {
    const cellSize = 320;
    const cellX = spec.col * cellSize;
    const cellY = spec.row * cellSize;

    // Cover-crop 320x320 into w x h with ZERO stretching, vertically biased to focal horizon
    const targetAspect = w / h; // e.g. 284/148 ≈ 1.92
    const srcW = cellSize;
    const srcH = Math.min(cellSize, Math.round(cellSize / targetAspect));
    const maxOffsetY = cellSize - srcH;
    const srcY = Math.max(0, Math.min(maxOffsetY, Math.round((spec.vFocus * cellSize) - srcH * 0.5)));

    // Use high-quality crisp scaling for the painterly 320px landscape backdrop
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(biomesImg, cellX, cellY + srcY, srcW, srcH, 0, 0, w, h);
    ctx.restore();
  } else {
    // Clean warm painterly gradient while card_biomes.png finishes lazy-loading (~40ms)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, spec.fallbackTop);
    grad.addColorStop(1, spec.fallbackBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Subtle golden-hour sunlit rim glaze (+ iridescent champagne sheen on Foil cards) & grounding fade
  ctx.fillStyle = tint.rim;
  ctx.fillRect(0, 0, w, h);

  if (isFoil) {
    const foilGrad = ctx.createLinearGradient(0, 0, w, h);
    foilGrad.addColorStop(0, 'rgba(255, 222, 128, 0.16)');
    foilGrad.addColorStop(0.45, 'rgba(255, 192, 232, 0.10)');
    foilGrad.addColorStop(0.75, 'rgba(154, 240, 224, 0.12)');
    foilGrad.addColorStop(1, 'rgba(255, 226, 130, 0.18)');
    ctx.fillStyle = foilGrad;
    ctx.fillRect(0, 0, w, h);
  }

  const botFade = ctx.createLinearGradient(0, h * 0.66, 0, h);
  botFade.addColorStop(0, 'rgba(34, 18, 10, 0)');
  botFade.addColorStop(1, 'rgba(34, 18, 10, 0.24)');
  ctx.fillStyle = botFade;
  ctx.fillRect(0, Math.round(h * 0.66), w, Math.ceil(h * 0.34));

  // 3. Hero Worker Pixel Sprite standing naturally on foreground ground plane
  //    (Balanced at 44% width — unobstructed by bottom-left archival NO. tag,
  //    top-right NEW/Foil ribbon, or right-side portrait cameo!)
  const charX = Math.round(w * 0.44);
  const charY = Math.round(h * 0.88);

  if (tint.aura || isFoil) {
    ctx.save();
    const auraColor = isFoil ? 'rgba(255, 232, 138, 0.42)' : tint.aura;
    const auraGrad = ctx.createRadialGradient(charX, charY - 22, 4, charX, charY - 22, isFoil ? 40 : 34);
    auraGrad.addColorStop(0, auraColor);
    auraGrad.addColorStop(1, 'rgba(255, 224, 112, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(charX, charY - 22, isFoil ? 40 : 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Soft elliptical contact shadow under character feet
  ctx.save();
  ctx.fillStyle = 'rgba(30, 16, 8, 0.34)';
  ctx.beginPath();
  ctx.ellipse(charX, charY + 1, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (atlas && typeof atlas.drawCharacter === 'function') {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(charX, charY);
    ctx.scale(1.38, 1.38);
    atlas.drawCharacter(ctx, workerDef, 0, 0, 'down', 0, 0.5, {
      rarity,
      isWorking: false,
    });
    ctx.restore();
  }

  // 4. Delicate floating sunlit motes / pixel glints (extra 4-point star sparkles for Foil variants!)
  const moteCount = (rarity === 'UR' ? 12 : rarity === 'SSR' ? 9 : 6) + (isFoil ? 7 : 0);
  for (let i = 0; i < moteCount; i++) {
    const px = ((seed * 3 + i * 47) % (w - 24)) + 12;
    const py = ((seed + i * 29) % (h - 26)) + 10;
    if (isFoil && i % 3 === 0) {
      ctx.fillStyle = i % 2 === 0 ? '#fffbe2' : '#ffe082';
      ctx.fillRect(px, py - 2, 1, 5);
      ctx.fillRect(px - 2, py, 5, 1);
    } else {
      ctx.fillStyle = tint.spark;
      const sz = (i % 3 === 0) ? 2 : 1;
      ctx.fillRect(px, py, sz, sz);
    }
  }
}

export function renderWorkerCardScene(atlas, workerDef, width = 284, height = 152, opts = {}) {
  ensureBiomesLoading();
  const atlasVer = atlas ? (atlas.assetVersion || atlas.readyRevision || 0) : 0;
  const combinedVer = atlasVer * 100 + biomeVersion;
  if (combinedVer !== cachedKeyVersion) {
    SCENE_CACHE.clear();
    cachedKeyVersion = combinedVer;
  }

  const foilFlag = opts && opts.isFoil ? 1 : 0;
  const key = `${workerDef?.id || 'default'}:${width}x${height}:${foilFlag}:${combinedVer}`;
  if (SCENE_CACHE.has(key)) return SCENE_CACHE.get(key);

  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  drawWorkerCardSceneToCanvas(ctx, atlas, workerDef, width, height, opts);

  const url = canvas.toDataURL('image/png');
  SCENE_CACHE.set(key, url);
  return url;
}
