// ============================================================================
// 星谷庄园物语 — Professional CC0 16×16 Pixel-Art Sprite Atlas
// Powered by 6 curated CC0 1.0 Ninja Adventure master sheets (131 KB total)
// + Kenney Tiny-Farm (crops/tools/icons) + Hero V2 Buildings/Characters/Animals.
//
// Lean Boot Loader: ONLY 21 Canvas sheets (Tier 1: 7 tiny core sheets ~150 KB,
// Tier 2: 14 hero sheets). Portraits & Gacha Packs are served directly via URLs
// for native DOM <img> loading (lazy-loaded on canvas only if ever needed).
// Incremental onReady() + assetVersion/readyRevision updates guarantee Hotbar
// icons and world tiles NEVER get stuck on loading placeholders!
// ============================================================================

import {
  TILE,
  TILE_TYPE,
  CROPS,
  FISH,
  ITEMS,
  WORKER_MAP,
  VILLAGER_MAP,
  PACK_MAP,
} from '../core/config.js';
import {
  OUTLINE,
  MATERIALS,
  CROP_COLORS,
  getSeasonPalette,
  hexToRgb,
} from './palette.js';

const ASSET_ROOT = '../../assets/manor';

// Exact 47-Tile Godot Blob Auto-Tile Lookup (mask -> [dc, dr] relative to biome origin)
// Bitmask: N=1, E=2, S=4, W=8, NE=16, SE=32, SW=64, NW=128
export const BLOB_47_MAP = {
  0:   [3, 3],
  1:   [3, 2],
  2:   [0, 3],
  3:   [4, 3],
  4:   [3, 0],
  5:   [3, 1],
  6:   [4, 0],
  7:   [4, 4],
  8:   [2, 3],
  9:   [7, 3],
  10:  [1, 3],
  11:  [8, 3],
  12:  [7, 0],
  13:  [7, 4],
  14:  [8, 0],
  15:  [8, 4],
  19:  [0, 2],
  23:  [4, 1],
  27:  [6, 3],
  31:  [9, 3],
  38:  [0, 0],
  39:  [4, 2],
  46:  [6, 0],
  47:  [9, 2],
  55:  [0, 1],
  63:  [6, 4],
  76:  [2, 0],
  77:  [7, 2],
  78:  [5, 0],
  79:  [10, 2],
  95:  [9, 1],
  110: [1, 0],
  111: [8, 2],
  127: [6, 2],
  137: [2, 2],
  139: [5, 3],
  141: [7, 1],
  143: [10, 3],
  155: [1, 2],
  159: [8, 1],
  175: [9, 0],
  191: [6, 1],
  205: [2, 1],
  207: [5, 4],
  223: [5, 1],
  239: [5, 2],
  255: [1, 1],
};

// Biome origins in cc0/TilesetFloor.png (16x16 grid, 11x7 blocks)
const FLOOR_BIOMES = {
  spring: { oc: 0,  or: 7  }, // Olive meadow + warm terracotta dirt/path
  summer: { oc: 11, or: 7  }, // Lush emerald meadow + rich brown dirt/path
  autumn: { oc: 0,  or: 0  }, // Golden ochre meadow + warm amber dirt/path
  winter: { oc: 0,  or: 14 }, // Crisp snow meadow + frost dirt/path
};

// Tier 1: 7 lightweight master sheets (~150 KB total) — boot priority!
const TIER1_MANIFEST = {
  cc0_floor:   `${ASSET_ROOT}/cc0/TilesetFloor.png`,
  cc0_detail:  `${ASSET_ROOT}/cc0/TilesetFloorDetail.png`,
  cc0_water:   `${ASSET_ROOT}/cc0/TilesetWater.png`,
  cc0_nature:  `${ASSET_ROOT}/cc0/TilesetNature.png`,
  cc0_house:   `${ASSET_ROOT}/cc0/TilesetHouse.png`,
  cc0_element: `${ASSET_ROOT}/cc0/TilesetElement.png`,
  tiny_farm:   `${ASSET_ROOT}/tiny-farm/Tilemap/tilemap_packed.png`,
};

// Tier 2: 14 hero sprite sheets (characters, animals, hero v2 buildings)
const TIER2_MANIFEST = {
  worker_sheet:      `${ASSET_ROOT}/v2/workers/worker_sheet.png`,
  animal_chicken:    `${ASSET_ROOT}/v2/terrain/animal_chicken_sheet.png`,
  animal_cow:        `${ASSET_ROOT}/v2/terrain/animal_cow_sheet.png`,
  animal_sheep:      `${ASSET_ROOT}/v2/terrain/animal_sheep_sheet.png`,
  b_manor_hall:      `${ASSET_ROOT}/v2/buildings/manor_hall.png`,
  b_tavern:          `${ASSET_ROOT}/v2/buildings/tavern.png`,
  b_bakery:          `${ASSET_ROOT}/v2/buildings/bakery.png`,
  b_coffee_house:    `${ASSET_ROOT}/v2/buildings/coffee_house.png`,
  b_dorm:            `${ASSET_ROOT}/v2/buildings/dorm.png`,
  b_smithy_sheet:    `${ASSET_ROOT}/v2/buildings/smithy_sheet.png`,
  b_windmill_base:   `${ASSET_ROOT}/v2/buildings/windmill_base.png`,
  b_windmill_blades: `${ASSET_ROOT}/v2/buildings/windmill_blades.png`,
  b_academy:         `${ASSET_ROOT}/v2/buildings/academy.png`,
  b_wonder_tower:    `${ASSET_ROOT}/v2/buildings/wonder_tower.png`,
};

// Direct URL maps for DOM <img> tags (never block Canvas boot loader!)
const PACK_URL_MAP = {
  meadow_pack:       `${ASSET_ROOT}/v2/packs/pack_market.png`,
  harvest_five_pack: `${ASSET_ROOT}/v2/packs/pack_headhunt.png`,
  artisan_seal_pack: `${ASSET_ROOT}/v2/packs/pack_crossover.png`,
  legend_crest_pack: `${ASSET_ROOT}/v2/packs/pack_legend.png`,
};
const CARD_BACK_URL = `${ASSET_ROOT}/v2/packs/card_back.png`;

const UI_ICON_URLS = {
  bgm:    `${ASSET_ROOT}/v2/ui/icon_bgm.png`,
  build:  `${ASSET_ROOT}/v2/ui/icon_build.png`,
  codex:  `${ASSET_ROOT}/v2/ui/icon_codex.png`,
  combo:  `${ASSET_ROOT}/v2/ui/icon_combo.png`,
  food:   `${ASSET_ROOT}/v2/ui/icon_food.png`,
  gacha:  `${ASSET_ROOT}/v2/ui/icon_gacha.png`,
  gold:   `${ASSET_ROOT}/v2/ui/icon_gold.png`,
  job:    `${ASSET_ROOT}/v2/ui/icon_job.png`,
  pop:    `${ASSET_ROOT}/v2/ui/icon_pop.png`,
  rank:   `${ASSET_ROOT}/v2/ui/icon_rank.png`,
  rep:    `${ASSET_ROOT}/v2/ui/icon_rep.png`,
  tea:    `${ASSET_ROOT}/v2/ui/icon_tea.png`,
  trophy: `${ASSET_ROOT}/v2/ui/icon_trophy.png`,
};

// 18 safe 128x128 painted pixel portraits (excluding 003, 013, 014, 015)
const SAFE_PORTRAIT_IDS = [
  '001', '002', '004', '005', '006', '007', '008', '009', '010',
  '011', '012', '016', '017', '018', '019', '020', '021', '022',
];

const PORTRAIT_MAP = {
  w_newton: '002',
  w_zhugeliang: '004',
  w_davinci: '005',
  w_shennong: '006',
  w_libai: '011',
  w_sudongpo: '012',
  w_vangogh: '016',
  w_luban: '018',
  w_archimedes: '001',
  w_mozart: '021',
  w_taoyuanming: '020',
  w_jiangtaigong: '020',
  w_luyu: '022',
  w_bisheng: '009',
  w_dukang: '019',
  w_zhinv: '010',
  w_aesop: '017',
  w_xuxiake: '011',
  w_yugong: '018',
  w_niulang: '016',
  w_aming: '016',
  w_xiaomei: '007',
  w_tiezhu: '018',
  w_ahong: '010',
  w_xiaoyu: '008',
  w_doubao: '012',
  w_afu: '021',
  w_qingcha: '022',
  lu_carpenter: '018',
  aqing_seeds: '007',
  jiang_fisher: '020',
  tao_scholar: '009',
  su_baker: '010',
  mo_smith: '017',
  player: '016',
};

// All 14 crops mapped to Tiny-Farm rows 0..5 with crisp non-green fruit/bulb remapping
const CROP_SHEET_SPEC = {
  parsnip:       { row: 0, targetHex: '#f5e4b3', hiHex: '#fff8de', shadeHex: '#cfa968' },
  tulip:         { row: 1, targetHex: '#f26699', hiHex: '#ffa8c8', shadeHex: '#bd3368' },
  cauliflower:   { row: 4, targetHex: '#f5f2e6', hiHex: '#ffffff', shadeHex: '#cfc7b0', centerOnly: true },
  strawberry:    { row: 3, targetHex: null },
  blueberry:     { row: 3, targetHex: '#4674e0', hiHex: '#84adff', shadeHex: '#254399' },
  melon:         { row: 4, targetHex: '#f7929c', hiHex: '#ffc4ca', shadeHex: '#cf5d6b', centerOnly: true },
  corn:          { row: 2, targetHex: null },
  starfruit:     { row: 2, targetHex: '#ffe347', hiHex: '#fff9a8', shadeHex: '#d99814' },
  sweet_yam:     { row: 0, targetHex: '#cc5e3d', hiHex: '#ed8d6b', shadeHex: '#8f341d' },
  grape:         { row: 1, targetHex: '#8c52d9', hiHex: '#bd8cff', shadeHex: '#572899' },
  cranberry:     { row: 3, targetHex: '#c42342', hiHex: '#f25c78', shadeHex: '#800f27' },
  pumpkin:       { row: 4, targetHex: '#f08224', hiHex: '#ffb55c', shadeHex: '#b84c0e', centerOnly: true },
  winter_root:   { row: 0, targetHex: '#c99e70', hiHex: '#e6c39c', shadeHex: '#8f633a' },
  crystal_fruit: { row: 1, targetHex: '#63d8fa', hiHex: '#c7f5ff', shadeHex: '#2590c4' },
};

function selectCharacterRow(spec) {
  if (!spec || spec.isPlayer) return 0;
  const id = spec.id || '';
  if (id === 'lu_carpenter' || id === 'mo_smith' || id === 'w_luban' || id === 'w_tiezhu' || id === 'w_yugong') return 1;
  if (id === 'tao_scholar' || id === 'aqing_seeds' || id === 'w_zhugeliang' || id === 'w_bisheng' || id === 'w_archimedes' || id === 'w_luyu' || id === 'w_taoyuanming') return 2;
  if (id === 'w_libai' || id === 'w_mozart' || id === 'w_newton' || id === 'w_davinci' || id === 'w_sudongpo' || id === 'w_dukang' || id === 'su_baker' || id === 'w_qingcha' || id === 'w_aesop') return 3;
  if (spec.station === 'workshop' || spec.station === 'ranch') return 1;
  if (spec.station === 'hall') return 2;
  if (spec.station === 'tavern') return 3;
  return 0;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hash2i(x, y) {
  let n = ((x | 0) * 374761393 + (y | 0) * 668265263) ^ 0x5bf03635;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

export class SpriteAtlas {
  constructor() {
    this.season = 'spring';
    this.images = {};
    this.lazyImages = {};

    this._ready = false;
    this._tier1Ready = false;
    this._readyCallbacks = [];
    this._notifyPending = false;
    this.assetVersion = 0;
    this.readyRevision = 0;

    // Offscreen processed caches (zero per-frame allocations!)
    this._alphaWaterSheet = null;
    this._alphaPlazaSheet = null;
    this.soilCache = new Map();
    this.cropCache = new Map();
    this.treeCache = new Map();
    this.iconCanvasCache = new Map();
    this.iconUrlCache = new Map();
    this.toolTileCache = new Map();

    this._bootLoad();
  }

  // --------------------------------------------------------------------------
  // Lean Two-Tier Progressive Loader (Never stalls on slow/unused images!)
  // --------------------------------------------------------------------------

  _bootLoad() {
    if (typeof Image === 'undefined') {
      this._tier1Ready = true;
      this._ready = true;
      this.assetVersion = 1;
      this.readyRevision = 1;
      return;
    }

    const tier1Entries = Object.entries(TIER1_MANIFEST);
    const tier2Entries = Object.entries(TIER2_MANIFEST);
    let tier1Settled = 0;
    let tier2Settled = 0;

    const loadBatch = (entries, isTier1) => {
      for (const [key, src] of entries) {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          this.images[key] = img;
          this._onImageLoaded(key);
          if (isTier1) {
            tier1Settled += 1;
            if (tier1Settled >= tier1Entries.length) {
              this._tier1Ready = true;
              this._scheduleNotify();
            }
          } else {
            tier2Settled += 1;
            if (tier2Settled >= tier2Entries.length) {
              this._ready = true;
              this._scheduleNotify();
            }
          }
        };
        img.onerror = () => {
          if (isTier1) {
            tier1Settled += 1;
            if (tier1Settled >= tier1Entries.length) {
              this._tier1Ready = true;
              this._scheduleNotify();
            }
          } else {
            tier2Settled += 1;
            if (tier2Settled >= tier2Entries.length) {
              this._ready = true;
              this._scheduleNotify();
            }
          }
        };
        img.src = src;
      }
    };

    // Start Tier 1 (7 tiny CC0 + Tiny-Farm sheets = ~150 KB) first, then Tier 2!
    loadBatch(tier1Entries, true);
    loadBatch(tier2Entries, false);
  }

  _onImageLoaded(key) {
    if (key === 'tiny_farm') {
      this.iconCanvasCache.clear();
      this.iconUrlCache.clear();
      this.cropCache.clear();
      this.toolTileCache.clear();
      this.soilCache.clear();
      this._scheduleNotify();
    } else if (key === 'cc0_water') {
      this._alphaWaterSheet = null;
      this._scheduleNotify();
    } else if (key === 'cc0_floor') {
      this._alphaPlazaSheet = null;
      this._scheduleNotify();
    } else if (key === 'cc0_nature') {
      this.treeCache.clear();
      this._scheduleNotify();
    } else if (key === 'cc0_element' || key === 'cc0_house') {
      this.iconCanvasCache.clear();
      this.iconUrlCache.clear();
      this._scheduleNotify();
    }
  }

  _scheduleNotify() {
    this.assetVersion += 1;
    this.readyRevision = this.assetVersion;
    if (this._notifyPending) return;
    this._notifyPending = true;
    const flush = () => {
      this._notifyPending = false;
      for (const cb of this._readyCallbacks) {
        try { cb(); } catch { /* ignore listener errors */ }
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(flush);
    } else {
      setTimeout(flush, 0);
    }
  }

  onReady(cb) {
    if (typeof cb !== 'function') return;
    this._readyCallbacks.push(cb);
    if (this._tier1Ready || this._ready) {
      try { cb(); } catch { /* ignore */ }
    }
  }

  isReady() {
    return this._tier1Ready || this._ready;
  }

  _img(key) {
    const img = this.images[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  _lazyImg(url) {
    if (!url || typeof Image === 'undefined') return null;
    let img = this.lazyImages[url];
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = url;
      this.lazyImages[url] = img;
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  setSeason(season) {
    if (!season || season === this.season) return;
    this.season = season;
  }

  // Optional grass sheet hook for renderer compatibility (returns null so worldRenderer uses drawTile CC0 meadow!)
  getGrassImage() {
    return null;
  }

  getUiIconUrl(name) {
    return UI_ICON_URLS[name] || '';
  }

  getCardBackUrl() {
    return CARD_BACK_URL;
  }

  getPackArtUrl(packId) {
    return PACK_URL_MAP[packId] || PACK_URL_MAP.meadow_pack;
  }

  getPortraitUrl(entityId, kind = 'worker') {
    const num = this._resolvePortraitNum(entityId, kind);
    return `${ASSET_ROOT}/v2/portraits/celeb_${num}.png`;
  }

  _resolvePortraitNum(entityId, kind = 'worker') {
    if (kind === 'player' || entityId === 'player') return PORTRAIT_MAP.player;
    if (PORTRAIT_MAP[entityId]) return PORTRAIT_MAP[entityId];
    let h = 0;
    const s = String(entityId || 'w');
    for (let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
    return SAFE_PORTRAIT_IDS[h % SAFE_PORTRAIT_IDS.length];
  }

  // --------------------------------------------------------------------------
  // Alpha-Keyed Seamless CC0 Sheet Baking (Cached ONCE on load!)
  // --------------------------------------------------------------------------

  // Knocks out the flat sand corner RGB(255,203,141) on TilesetWater.png so rounded
  // earthen banks & white surf foam blend seamlessly directly onto 4-season grass!
  _getAlphaWaterSheet() {
    if (this._alphaWaterSheet) return this._alphaWaterSheet;
    const src = this._img('cc0_water');
    if (!src) return null;

    const { c, ctx } = makeCanvas(src.naturalWidth, src.naturalHeight);
    ctx.drawImage(src, 0, 0);
    try {
      const imgData = ctx.getImageData(0, 0, c.width, c.height);
      const d = imgData.data;
      const kr = d[0], kg = d[1], kb = d[2]; // Exact outer sand corner RGB(255,203,141)
      // Only knock out flat sand surround in the 11x5 blob region (cols 0..10, x < 176)
      for (let py = 0; py < c.height; py++) {
        for (let px = 0; px < 176; px++) {
          const idx = (py * c.width + px) * 4;
          if (d[idx + 3] < 32) continue;
          const diff = Math.abs(d[idx] - kr) + Math.abs(d[idx + 1] - kg) + Math.abs(d[idx + 2] - kb);
          if (diff <= 6) {
            d[idx + 3] = 0;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
    } catch { /* fallback to raw sheet */ }
    this._alphaWaterSheet = c;
    return c;
  }

  // Knocks out the flat surround RGB(179,149,127) on TilesetFloor.png Village Plaza
  // block (origin 11, 14) so the 47-tile stone-earth courtyard sits organically on any season's grass!
  _getAlphaPlazaSheet() {
    if (this._alphaPlazaSheet) return this._alphaPlazaSheet;
    const src = this._img('cc0_floor');
    if (!src) return null;

    const w = 11 * 16; // 176
    const h = 5 * 16;  // 80
    const { c, ctx } = makeCanvas(w, h);
    ctx.drawImage(src, 11 * 16, 14 * 16, w, h, 0, 0, w, h);
    try {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const kr = d[0], kg = d[1], kb = d[2]; // Exact outer corner RGB(179,149,127)
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 32) continue;
        const diff = Math.abs(d[i] - kr) + Math.abs(d[i + 1] - kg) + Math.abs(d[i + 2] - kb);
        if (diff <= 6) {
          d[i + 3] = 0;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    } catch { /* fallback to raw */ }
    this._alphaPlazaSheet = c;
    return c;
  }

  // --------------------------------------------------------------------------
  // Offscreen Crop, Tool, Soil & Seasonal Tree Baking (Zero per-frame allocs!)
  // --------------------------------------------------------------------------

  _getTinyFarmCropSprite(cropId, col) {
    const key = `${cropId}:${col}`;
    if (this.cropCache.has(key)) return this.cropCache.get(key);
    const sheet = this._img('tiny_farm');
    if (!sheet) return null;

    const spec = CROP_SHEET_SPEC[cropId] || CROP_SHEET_SPEC.parsnip;
    const { c, ctx } = makeCanvas(16, 16);
    ctx.drawImage(sheet, col * 16, spec.row * 16, 16, 16, 0, 0, 16, 16);

    if (spec.targetHex) {
      try {
        const imgData = ctx.getImageData(0, 0, 16, 16);
        const d = imgData.data;
        const mainRgb = hexToRgb(spec.targetHex);
        const hiRgb = hexToRgb(spec.hiHex || spec.targetHex);
        const shRgb = hexToRgb(spec.shadeHex || spec.targetHex);

        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 32) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum < 68) continue;

          if (col === 9 || col === 10) {
            const px = (i / 4) % 16;
            const py = Math.floor((i / 4) / 16);
            if (px < 4 || px > 11 || py < 5 || py > 13) continue;
          }

          const isGreenLeaf = (g > r + 18 && g > b + 12);
          if (spec.centerOnly) {
            if (col === 4) continue;
            const px = (i / 4) % 16;
            const py = Math.floor((i / 4) / 16);
            const dist = Math.hypot(px - 7.5, py - 8.5);
            if (dist > 4.6 && col <= 6) continue;
            if (dist > 5.4 && col === 8) continue;
          } else if (isGreenLeaf) {
            continue;
          }

          const t = clamp((lum - 75) / 165, 0, 1);
          if (t > 0.68) {
            const k = (t - 0.68) / 0.32;
            d[i] = Math.round(mainRgb.r + (hiRgb.r - mainRgb.r) * k);
            d[i + 1] = Math.round(mainRgb.g + (hiRgb.g - mainRgb.g) * k);
            d[i + 2] = Math.round(mainRgb.b + (hiRgb.b - mainRgb.b) * k);
          } else {
            const k = t / 0.68;
            d[i] = Math.round(shRgb.r + (mainRgb.r - shRgb.r) * k);
            d[i + 1] = Math.round(shRgb.g + (mainRgb.g - shRgb.g) * k);
            d[i + 2] = Math.round(shRgb.b + (mainRgb.b - shRgb.b) * k);
          }
        }
        ctx.putImageData(imgData, 0, 0);
      } catch { /* ignore */ }
    }

    this.cropCache.set(key, c);
    return c;
  }

  _getTinyFarmToolSprite(col, row, tier = 0) {
    const key = `tool:${col}:${row}:${tier}`;
    if (this.toolTileCache.has(key)) return this.toolTileCache.get(key);
    const sheet = this._img('tiny_farm');
    if (!sheet) return null;

    const { c, ctx } = makeCanvas(16, 16);
    ctx.drawImage(sheet, col * 16, row * 16, 16, 16, 0, 0, 16, 16);

    if (tier > 0) {
      const ramp = tier === 1 ? MATERIALS.metal.copper
        : tier === 2 ? MATERIALS.metal.silver
        : MATERIALS.metal.gold;
      const hi = hexToRgb(ramp[0]);
      const mid = hexToRgb(ramp[1]);
      const sh = hexToRgb(ramp[2]);
      try {
        const imgData = ctx.getImageData(0, 0, 16, 16);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 32) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum < 68) continue;
          const isMetal = (b >= r - 12) && (Math.abs(r - g) < 28);
          if (!isMetal) continue;
          const t = clamp((lum - 75) / 165, 0, 1);
          if (t > 0.65) {
            const k = (t - 0.65) / 0.35;
            d[i] = Math.round(mid.r + (hi.r - mid.r) * k);
            d[i + 1] = Math.round(mid.g + (hi.g - mid.g) * k);
            d[i + 2] = Math.round(mid.b + (hi.b - mid.b) * k);
          } else {
            const k = t / 0.65;
            d[i] = Math.round(sh.r + (mid.r - sh.r) * k);
            d[i + 1] = Math.round(sh.g + (mid.g - sh.g) * k);
            d[i + 2] = Math.round(sh.b + (mid.b - sh.b) * k);
          }
        }
        ctx.putImageData(imgData, 0, 0);
      } catch { /* ignore */ }
    }

    this.toolTileCache.set(key, c);
    return c;
  }

  _getBakedSoilPatch(season, watered) {
    const key = `soil:${season}:${watered ? 1 : 0}`;
    if (this.soilCache.has(key)) return this.soilCache.get(key);

    const { c, ctx } = makeCanvas(TILE, TILE);
    const sheet = this._img('tiny_farm');
    const pal = getSeasonPalette(season);
    const ramp = watered ? pal.soilWet : pal.soilDry;

    // Warm rounded garden-bed rim inset cleanly by 2px
    ctx.fillStyle = watered ? '#361a0c' : '#633719';
    ctx.fillRect(3, 2, 26, 28);
    ctx.fillRect(2, 3, 28, 26);

    if (sheet) {
      const srcX = watered ? 19 : 3;
      ctx.save();
      ctx.beginPath();
      ctx.rect(3, 3, 26, 26);
      ctx.clip();
      ctx.drawImage(sheet, srcX, 20, 10, 12, 3, 3, 26, 26);
      if (watered) {
        ctx.fillStyle = 'rgba(42, 18, 6, 0.48)';
        ctx.fillRect(3, 3, 26, 26);
      } else if (season === 'winter') {
        ctx.fillStyle = 'rgba(185, 210, 232, 0.16)';
        ctx.fillRect(3, 3, 26, 26);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = ramp[0];
      ctx.fillRect(3, 3, 26, 26);
    }

    // Horizontal Stardew furrow ridges + moisture glints
    for (let fy = 7; fy <= 24; fy += 6) {
      ctx.fillStyle = watered ? 'rgba(28, 12, 5, 0.54)' : 'rgba(92, 48, 20, 0.34)';
      ctx.fillRect(5, fy, 22, 2);
      ctx.fillStyle = watered ? 'rgba(155, 110, 75, 0.28)' : 'rgba(245, 205, 145, 0.28)';
      ctx.fillRect(5, fy + 2, 22, 1);
    }
    ctx.fillStyle = watered ? 'rgba(165, 215, 240, 0.28)' : 'rgba(245, 210, 155, 0.24)';
    ctx.fillRect(4, 3, 24, 1);
    if (watered) {
      ctx.fillStyle = 'rgba(185, 232, 255, 0.45)';
      ctx.fillRect(8, 10, 2, 1);
      ctx.fillRect(21, 16, 2, 1);
      ctx.fillRect(12, 23, 2, 1);
    }

    this.soilCache.set(key, c);
    return c;
  }

  // Seasonal CC0 tree sprite cache (using TilesetNature.png 48x48 hero trees,
  // 32x32 pine/oak trees, and 64x48 multi-tree forest clusters!)
  _getCC0TreeCanvas(variant, season) {
    const key = `cc0tree:${variant}:${season}`;
    if (this.treeCache.has(key)) return this.treeCache.get(key);
    const nat = this._img('cc0_nature');
    if (!nat) return null;

    // 1. 4-Season 48x48 Hero Tree ('cherry' -> Spring Cherry Blossom, Summer Lush, Autumn Golden Maple, Winter Snowy!)
    if (variant === 'cherry') {
      const heroRect = {
        spring: [128, 80, 48, 48],
        summer: [176, 80, 48, 48],
        winter: [224, 80, 48, 48],
        autumn: [272, 80, 48, 48],
      }[season] || [128, 80, 48, 48];
      const { c, ctx } = makeCanvas(48, 48);
      ctx.drawImage(nat, heroRect[0], heroRect[1], 48, 48, 0, 0, 48, 48);
      this.treeCache.set(key, c);
      return c;
    }

    // 2. Individual Pine / Oak (32x32) & Perimeter Clusters (64x48)
    const srcMap = {
      pine:         [32,  0,  32, 32],
      oak:          [128, 0,  32, 32],
      pine_cluster: [0,   32, 64, 48],
      oak_cluster:  [0,   80, 64, 48],
    };
    const r = srcMap[variant] || srcMap.pine;
    const { c, ctx } = makeCanvas(r[2], r[3]);
    ctx.drawImage(nat, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);

    // Apply crisp seasonal foliage tint for Autumn (golden maple/pine) & Winter (snow-capped)
    if (season === 'autumn' || season === 'winter') {
      const isPine = variant === 'pine' || variant === 'pine_cluster';
      try {
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 40) continue;
          const red = d[i], grn = d[i + 1], blu = d[i + 2];
          const py = Math.floor((i / 4) / c.width);
          if (py > c.height - 9) continue; // Keep warm trunks untouched
          const isLeaf = grn > blu + 12 && grn >= red - 20;
          if (!isLeaf) continue;

          if (season === 'autumn') {
            if (isPine) {
              d[i] = clamp(Math.round(red * 1.15 + 10), 0, 255);
              d[i + 1] = clamp(Math.round(grn * 0.94), 0, 255);
              d[i + 2] = clamp(Math.round(blu * 0.8), 0, 255);
            } else {
              // Fiery golden-orange oak leaves
              d[i] = clamp(Math.round(grn * 1.18 + 26), 0, 255);
              d[i + 1] = clamp(Math.round(grn * 0.68 + 14), 0, 255);
              d[i + 2] = clamp(Math.round(blu * 0.45 + 10), 0, 255);
            }
          } else if (season === 'winter') {
            const lum = 0.299 * red + 0.587 * grn + 0.114 * blu;
            if (lum > 135) {
              // Bright snow cap on sunlit canopy tops
              d[i] = 236; d[i + 1] = 247; d[i + 2] = 255;
            } else if (isPine) {
              // Deep frosty teal-pine needles
              d[i] = clamp(Math.round(red * 0.72 + 24), 0, 255);
              d[i + 1] = clamp(Math.round(grn * 0.88 + 22), 0, 255);
              d[i + 2] = clamp(Math.round(blu * 1.2 + 52), 0, 255);
            } else {
              d[i] = clamp(Math.round(red * 0.45 + 115), 0, 255);
              d[i + 1] = clamp(Math.round(grn * 0.48 + 128), 0, 255);
              d[i + 2] = clamp(Math.round(blu * 0.45 + 145), 0, 255);
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      } catch { /* ignore */ }
    }

    this.treeCache.set(key, c);
    return c;
  }

  // --------------------------------------------------------------------------
  // 1. Ground Terrain Tiles — Full 47-Tile CC0 Blob Autotiling!
  //    Signature backward-compatible: optional 9th param `neighborMasks`
  //    { dirtMask, waterMask, cobbleMask, ground, tx, ty }
  // --------------------------------------------------------------------------

  _drawSeasonalGrassBase(ctx, floorImg, detailImg, x, y, tx, ty, season, addDetail) {
    const biome = FLOOR_BIOMES[season] || FLOOR_BIOMES.spring;
    const h = hash2i(tx, ty);
    if (floorImg) {
      // 65% calm clean grass [0,5], 35% subtle organic variations [1..4,5] -> ZERO checkerboard!
      const roll = h % 20;
      const dc = roll < 13 ? 0 : (roll < 15 ? 1 : roll < 17 ? 2 : roll < 19 ? 3 : 4);
      const sx = (biome.oc + dc) * 16;
      const sy = (biome.or + 5) * 16;
      ctx.drawImage(floorImg, sx, sy, 16, 16, x, y, TILE, TILE);

      // Subtle grass tuft / clover detail overlay on ~15% of open grass tiles
      if (addDetail && detailImg && (h % 7 === 0)) {
        const dRow = season === 'winter' ? 3 : 2;
        const dCol = (h >>> 4) % 5; // gentle grass tufts 0..4
        ctx.drawImage(detailImg, dCol * 16, dRow * 16, 16, 16, x, y, TILE, TILE);
      }
    } else {
      const pal = getSeasonPalette(season);
      ctx.fillStyle = pal.grass[0];
      ctx.fillRect(x, y, TILE, TILE);
    }
  }

  _drawWaterBase(ctx, waterSheet, x, y, tx, ty, season, animTime, waterMask) {
    const mask = typeof waterMask === 'number' ? waterMask : 255;
    const rel = BLOB_47_MAP[mask] || BLOB_47_MAP[255];

    if (waterSheet) {
      ctx.drawImage(waterSheet, rel[0] * 16, rel[1] * 16, 16, 16, x, y, TILE, TILE);

      // Animated water surface details ONLY on full interior water tiles (mask === 255)
      if (mask === 255) {
        const h = hash2i(tx, ty);
        const t = animTime || 0;
        const rawWater = this._img('cc0_water') || waterSheet;

        // Subtle animated bright water shimmer glint (col 11, row 2)
        const shimmerPhase = (t * 0.9 + (h % 19) * 0.35) % 4.2;
        if (shimmerPhase < 1.35) {
          const alpha = Math.sin((shimmerPhase / 1.35) * Math.PI) * 0.65;
          const gx = Math.round(Math.sin(t * 1.4 + tx) * 2);
          ctx.save();
          ctx.globalAlpha *= alpha;
          ctx.drawImage(rawWater, 11 * 16, 2 * 16, 16, 16, x + gx, y, TILE, TILE);
          ctx.restore();
        }

        // Lush green lily pad (col 11, row 3) on deterministic pond tiles (not winter)
        if (season !== 'winter' && (h % 13 === 3)) {
          const bob = Math.round(Math.sin(t * 1.8 + tx * 0.7 + ty) * 1.0);
          ctx.drawImage(rawWater, 11 * 16, 3 * 16, 16, 16, x, y + bob, TILE, TILE);
        } else if (h % 17 === 5) {
          // Gently drifting swimming fish shadow (col 11, row 4)
          const swimX = Math.round(Math.sin(t * 0.7 + h) * 4);
          const swimY = Math.round(Math.cos(t * 0.5 + h) * 2);
          ctx.save();
          ctx.globalAlpha *= 0.72;
          ctx.drawImage(rawWater, 11 * 16, 4 * 16, 16, 16, x + swimX, y + swimY, TILE, TILE);
          ctx.restore();
        } else if (h % 19 === 11) {
          // Submerged pebbles (col 11, row 1)
          ctx.drawImage(rawWater, 11 * 16, 1 * 16, 16, 16, x, y, TILE, TILE);
        }
      }
    } else {
      const pal = getSeasonPalette(season);
      ctx.fillStyle = pal.water[1];
      ctx.fillRect(x, y, TILE, TILE);
    }
  }

  drawTile(ctx, tileType, x, y, variant, season, animTime, soilState = null, neighborMasks = null) {
    ctx.imageSmoothingEnabled = false;
    const s = season || this.season;
    const tx = neighborMasks && typeof neighborMasks.tx === 'number' ? neighborMasks.tx : Math.floor(x / TILE);
    const ty = neighborMasks && typeof neighborMasks.ty === 'number' ? neighborMasks.ty : Math.floor(y / TILE);
    const floorImg = this._img('cc0_floor');
    const detailImg = this._img('cc0_detail');
    const natureImg = this._img('cc0_nature');
    const houseImg = this._img('cc0_house');
    const waterSheet = this._getAlphaWaterSheet();
    const isTilled = !!(soilState && soilState.tilled);

    // 1. WATER: Grass underneath + 47-tile rounded earthen-bank water + lily pads & glints
    if (tileType === TILE_TYPE.WATER) {
      const wMask = neighborMasks && typeof neighborMasks.waterMask === 'number' ? neighborMasks.waterMask : 255;
      if (wMask !== 255) {
        this._drawSeasonalGrassBase(ctx, floorImg, null, x, y, tx, ty, s, false);
      }
      this._drawWaterBase(ctx, waterSheet, x, y, tx, ty, s, animTime, wMask);
      return;
    }

    // 2. BRIDGE & PIER: Autotiled water flowing underneath + CC0 warm wooden planks!
    if (tileType === TILE_TYPE.BRIDGE || tileType === TILE_TYPE.PIER) {
      const wMask = neighborMasks && typeof neighborMasks.waterMask === 'number' ? neighborMasks.waterMask : 255;
      if (wMask !== 255) {
        this._drawSeasonalGrassBase(ctx, floorImg, null, x, y, tx, ty, s, false);
      }
      this._drawWaterBase(ctx, waterSheet, x, y, tx, ty, s, animTime, wMask);

      const g = neighborMasks && neighborMasks.ground;
      const isSame = (nx, ny) => !!(g && g[ny] && g[ny][nx] === tileType);

      if (houseImg) {
        if (tileType === TILE_TYPE.BRIDGE) {
          // Horizontal wooden bridge from TilesetHouse.png (cols 10..12, rows 15..17)
          const bCol = !isSame(tx - 1, ty) ? 10 : !isSame(tx + 1, ty) ? 12 : 11;
          const bRow = !isSame(tx, ty - 1) ? 15 : !isSame(tx, ty + 1) ? 17 : 16;
          ctx.drawImage(houseImg, bCol * 16, bRow * 16, 16, 16, x, y, TILE, TILE);
        } else {
          // Wooden Fishing Pier extending into Crystal Pond with timber pilings
          const pCol = !isSame(tx - 1, ty) ? 10 : !isSame(tx + 1, ty) ? 12 : 11;
          // Timber pilings dipping into water
          ctx.fillStyle = OUTLINE.warm;
          ctx.fillRect(x + 3, y + 26, 6, 6);
          ctx.fillRect(x + 23, y + 26, 6, 6);
          ctx.fillStyle = MATERIALS.woodDark.mid;
          ctx.fillRect(x + 4, y + 26, 4, 5);
          ctx.fillRect(x + 24, y + 26, 4, 5);
          // Warm pier plank deck
          ctx.drawImage(houseImg, pCol * 16, 16 * 16, 16, 16, x, y, TILE, TILE);
          // Subtle top railing shadow border
          ctx.fillStyle = 'rgba(58, 32, 18, 0.45)';
          ctx.fillRect(x, y, TILE, 2);
        }
      } else {
        ctx.fillStyle = MATERIALS.woodPlank.mid;
        ctx.fillRect(x, y, TILE, TILE);
      }
      return;
    }

    // 3. DIRT & PATH: Seamless 47-Tile Organic Scalloped Seasonal Dirt/Footpath!
    if (tileType === TILE_TYPE.DIRT || tileType === TILE_TYPE.PATH) {
      if (floorImg) {
        const biome = FLOOR_BIOMES[s] || FLOOR_BIOMES.spring;
        const dMask = neighborMasks && typeof neighborMasks.dirtMask === 'number' ? neighborMasks.dirtMask : 255;
        let rel = BLOB_47_MAP[dMask] || BLOB_47_MAP[255];
        // Subtle organic twig/pebble interior variation on ~9% of untiled center dirt
        if (dMask === 255 && !isTilled) {
          const h = hash2i(tx, ty);
          if (h % 23 === 0) rel = [0, 4];
          else if (h % 19 === 0) rel = [1, 4];
        }
        ctx.drawImage(floorImg, (biome.oc + rel[0]) * 16, (biome.or + rel[1]) * 16, 16, 16, x, y, TILE, TILE);
      } else {
        const pal = getSeasonPalette(s);
        ctx.fillStyle = pal.dirt[0];
        ctx.fillRect(x, y, TILE, TILE);
      }
      if (isTilled) {
        ctx.drawImage(this._getBakedSoilPatch(s, !!soilState.watered), x, y);
      }
      return;
    }

    // 4. COBBLESTONE (Village Plaza): Seasonal grass base + 47-tile rounded Warm Stone-Earth Plaza!
    if (tileType === TILE_TYPE.COBBLESTONE) {
      const cMask = neighborMasks && typeof neighborMasks.cobbleMask === 'number' ? neighborMasks.cobbleMask : 255;
      if (cMask !== 255) {
        this._drawSeasonalGrassBase(ctx, floorImg, null, x, y, tx, ty, s, false);
      }
      const plazaSheet = this._getAlphaPlazaSheet();
      if (plazaSheet) {
        const rel = BLOB_47_MAP[cMask] || BLOB_47_MAP[255];
        ctx.drawImage(plazaSheet, rel[0] * 16, rel[1] * 16, 16, 16, x, y, TILE, TILE);
        // Occasional warm cream stepping stones / pebbles on interior plaza tiles
        if (cMask === 255 && detailImg) {
          const h = hash2i(tx, ty);
          if (h % 11 === 0) {
            ctx.drawImage(detailImg, 9 * 16, 0, 16, 16, x, y, TILE, TILE);
          } else if (h % 17 === 3) {
            ctx.drawImage(detailImg, 4 * 16, 0, 16, 16, x, y, TILE, TILE);
          }
        }
      } else {
        const pal = getSeasonPalette(s);
        ctx.fillStyle = pal.cobble[0];
        ctx.fillRect(x, y, TILE, TILE);
      }
      return;
    }

    // 5. GRASS & FLOWERS: Calm seasonal CC0 meadow + wildflowers + optional tilled soil
    this._drawSeasonalGrassBase(ctx, floorImg, detailImg, x, y, tx, ty, s, !isTilled && tileType !== TILE_TYPE.FLOWERS);

    if (tileType === TILE_TYPE.FLOWERS && !isTilled) {
      const h = hash2i(tx, ty);
      const sway = Math.round(Math.sin((animTime || 0) * 2.2 + tx * 0.9 + ty * 0.6) * 0.8);
      if (s === 'winter' && detailImg) {
        const col = 5 + (h % 3);
        ctx.drawImage(detailImg, col * 16, 3 * 16, 16, 16, x + sway, y, TILE, TILE);
      } else if (natureImg && detailImg) {
        const pick = h % 5;
        if (pick === 0) {
          ctx.drawImage(natureImg, 2 * 16, 10 * 16, 16, 16, x + 2 + sway, y + 2, 26, 26); // White daisy
        } else if (pick === 1) {
          ctx.drawImage(natureImg, 5 * 16, 10 * 16, 16, 16, x + 3 + sway, y + 2, 26, 26); // Red poppy
        } else if (pick === 2) {
          ctx.drawImage(detailImg, 5 * 16, 2 * 16, 16, 16, x + sway, y, TILE, TILE); // Wildflower cluster
        } else if (pick === 3) {
          ctx.drawImage(natureImg, 4 * 16, 11 * 16, 16, 16, x + 4 + sway, y + 4, 24, 24); // Clover
        } else {
          ctx.drawImage(natureImg, 1 * 16, 9 * 16, 16, 16, x + 2 + sway, y, 28, 28); // Sunflower
        }
      }
    }

    if (isTilled) {
      ctx.drawImage(this._getBakedSoilPatch(s, !!soilState.watered), x, y);
    }
  }

  // --------------------------------------------------------------------------
  // 2. Crops (All 14 Crops × 4 Growth Stages via Real Tiny-Farm 16-Bit Art!)
  // --------------------------------------------------------------------------

  drawCrop(ctx, cropId, stage, x, y, animTime, mature = false) {
    ctx.imageSmoothingEnabled = false;
    const st = clamp(Math.floor(stage || 0), 0, 3);
    const sway = st >= 2 ? Math.round(Math.sin((animTime || 0) * 2.5 + x * 0.08 + y * 0.06) * (mature ? 1.2 : 0.7)) : 0;

    if (st === 0) {
      const col = CROP_COLORS[cropId] || { main: '#f0df9c' };
      const seeds = [[9, 12], [17, 15], [12, 20], [20, 19], [14, 11]];
      for (const [sx, sy] of seeds) {
        ctx.fillStyle = OUTLINE.warm;
        ctx.fillRect(x + sx - 1, y + sy - 1, 4, 4);
        ctx.fillStyle = col.main;
        ctx.fillRect(x + sx, y + sy, 2, 2);
      }
      return;
    }

    const sheetCol = st === 1 ? 4 : st === 2 ? 5 : 6;
    const sprite = this._getTinyFarmCropSprite(cropId, sheetCol);

    if (sprite) {
      if (st >= 2) {
        ctx.fillStyle = 'rgba(32, 16, 6, 0.22)';
        ctx.fillRect(x + 6, y + 23, 20, 5);
      }
      const scale = st === 1 ? 22 : st === 2 ? 28 : 32;
      const dx = x + Math.round((TILE - scale) / 2) + sway;
      const dy = y + TILE - scale - (st === 3 ? 3 : 2);
      ctx.drawImage(sprite, 0, 0, 16, 16, dx, dy, scale, scale);
    } else {
      const c = CROPS[cropId]?.color || '#7dd455';
      ctx.fillStyle = OUTLINE.foliage;
      ctx.fillRect(x + 11 + sway, y + 10, 10, 14);
      ctx.fillStyle = st === 3 ? c : '#6ec244';
      ctx.fillRect(x + 12 + sway, y + 11, 8, 12);
    }

    if (mature || st >= 3) {
      const pulse = ((animTime || 0) * 2.4 + x * 0.17 + y * 0.23) % 2.6;
      if (pulse < 0.75) {
        const spx = x + 22 + sway;
        const spy = y + 5 + Math.round(Math.sin((animTime || 0) * 4) * 1.5);
        ctx.fillStyle = '#fff9c4';
        ctx.fillRect(spx, spy - 2, 2, 6);
        ctx.fillRect(spx - 2, spy, 6, 2);
        ctx.fillStyle = '#ffd54a';
        ctx.fillRect(spx, spy, 2, 2);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3. Buildings & Static Landmarks (Hero V2 PNGs + Cohesive CC0 Cottages!)
  //    Zero crude placeholder boxes — falls back to Tier-1 CC0 TilesetHouse!
  // --------------------------------------------------------------------------

  _drawBuildingImage(ctx, img, x, y, fw, fh, widthScale = 1.08, yOffset = 2) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const targetW = Math.round(fw * widthScale);
    const targetH = Math.round(targetW * (ih / iw));
    const drawX = Math.round(x + (fw - targetW) / 2);
    const drawY = Math.round(y + fh - targetH + yOffset);
    ctx.drawImage(img, 0, 0, iw, ih, drawX, drawY, targetW, targetH);
    return { drawX, drawY, targetW, targetH };
  }

  _drawCC0HouseSlice(ctx, sx, sy, sw, sh, x, y, fw, fh, widthScale = 1.06, yOffset = 2) {
    const house = this._img('cc0_house');
    if (!house) return null;
    const targetW = Math.round(fw * widthScale);
    const targetH = Math.round(targetW * (sh / sw));
    const drawX = Math.round(x + (fw - targetW) / 2);
    const drawY = Math.round(y + fh - targetH + yOffset);
    ctx.drawImage(house, sx, sy, sw, sh, drawX, drawY, targetW, targetH);
    return { drawX, drawY, targetW, targetH };
  }

  drawBuilding(ctx, type, x, y, w, h, season, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const fw = (w || 3) * TILE;
    const fh = (h || 2) * TILE;
    const t = animTime || 0;
    const elem = this._img('cc0_element');
    const house = this._img('cc0_house');
    const tf = this._img('tiny_farm');

    // Grounded elliptical shadow beneath every multi-tile building
    if (type !== 'mailbox' && type !== 'shipping_bin') {
      ctx.save();
      ctx.fillStyle = 'rgba(28, 16, 8, 0.26)';
      ctx.beginPath();
      ctx.ellipse(x + fw / 2, y + fh - 3, fw * 0.48, Math.max(8, fh * 0.16), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // --- 1. Shipping Bin (CC0 TilesetElement closed/open wooden chest + side crate!) ---
    if (type === 'shipping_bin') {
      ctx.fillStyle = 'rgba(28, 16, 8, 0.26)';
      ctx.fillRect(x + 4, y + fh - 6, fw - 8, 5);
      if (elem) {
        const chestCol = opts.lidOpen ? 7 : 6;
        if (fw >= TILE * 2) {
          // Side produce crate + main shipping chest centered across 2x1 footprint
          ctx.drawImage(elem, 0, 0, 16, 16, x + 4, y + fh - 28, 26, 26);
          ctx.drawImage(elem, chestCol * 16, 0, 16, 16, x + 28, y + fh - 36, 34, 34);
        } else {
          ctx.drawImage(elem, chestCol * 16, 0, 16, 16, x - 1, y + fh - 34, 34, 34);
        }
        if (opts.lidOpen) {
          const sp = Math.round(Math.sin(t * 6) * 2);
          ctx.fillStyle = '#fff5a8';
          ctx.fillRect(x + Math.round(fw * 0.62), y - 2 + sp, 4, 4);
        }
      }
      return;
    }

    // --- 2. Mailbox (CC0 TilesetElement roofed wooden notice/mailbox post!) ---
    if (type === 'mailbox') {
      ctx.fillStyle = 'rgba(28, 16, 8, 0.25)';
      ctx.fillRect(x + 8, y + 25, 16, 4);
      if (elem) {
        ctx.drawImage(elem, 1 * 16, 2 * 16, 16, 16, x, y - 2, 32, 32);
      }
      return;
    }

    // --- 3. Well & Village Well (CC0 TilesetElement roofed stone well!) ---
    if (type === 'well' || type === 'village_well') {
      if (elem) {
        const drawW = 46;
        const drawH = 74;
        const dx = Math.round(x + (fw - drawW) / 2);
        const dy = Math.round(y + fh - drawH + 4);
        ctx.drawImage(elem, 4 * 16, 5 * 16, 16, 32, dx, dy, drawW, drawH);
      }
      return;
    }

    // --- 4. CC0 Cohesive Village Shops & Ranch Buildings (TilesetHouse.png) ---
    if (type === 'seed_shop') {
      const rect = this._drawCC0HouseSlice(ctx, 256, 0, 48, 48, x, y, fw, fh, 1.06, 4);
      if (rect && house) {
        // Colorful produce baskets tucked beside entrance
        ctx.drawImage(house, 19 * 16, 14 * 16, 16, 16, rect.drawX - 4, rect.drawY + rect.targetH - 22, 22, 22);
        ctx.drawImage(house, 20 * 16, 14 * 16, 16, 16, rect.drawX + rect.targetW - 18, rect.drawY + rect.targetH - 22, 22, 22);
      }
      return;
    }

    if (type === 'carpenter_shop') {
      const rect = this._drawCC0HouseSlice(ctx, 304, 0, 64, 48, x, y, fw, fh, 1.12, 4);
      if (rect && house) {
        // Stacked timber logs beside woodworker lodge
        ctx.drawImage(house, 31 * 16, 16 * 16, 16, 32, rect.drawX + rect.targetW - 14, rect.drawY + rect.targetH - 36, 20, 36);
      }
      return;
    }

    if (type === 'coop') {
      const rect = this._drawCC0HouseSlice(ctx, 416, 0, 48, 48, x, y, fw, fh, 1.04, 4);
      if (rect && tf) {
        ctx.drawImage(tf, 0, 8 * 16, 16, 16, rect.drawX - 4, rect.drawY + rect.targetH - 20, 20, 20);
      }
      this._drawBuildingReadyBubble(ctx, x + fw / 2, y - 22, opts, t);
      return;
    }

    if (type === 'barn') {
      const rect = this._drawCC0HouseSlice(ctx, 400, 112, 64, 80, x, y, fw, fh, 1.02, 4);
      if (rect && tf) {
        ctx.drawImage(tf, 0, 8 * 16, 16, 16, rect.drawX - 6, rect.drawY + rect.targetH - 24, 24, 24);
        ctx.drawImage(tf, 16, 8 * 16, 16, 16, rect.drawX + rect.targetW - 18, rect.drawY + rect.targetH - 24, 24, 24);
      }
      this._drawBuildingReadyBubble(ctx, x + fw / 2, y - 28, opts, t);
      return;
    }

    if (type === 'silo') {
      this._drawCC0HouseSlice(ctx, 464, 64, 48, 64, x, y, fw, fh, 1.18, 4);
      return;
    }

    // --- 5. Windmill (Hero v2 windmill_base + live rotating windmill_blades!) ---
    if (type === 'windmill') {
      const base = this._img('b_windmill_base');
      const blades = this._img('b_windmill_blades');
      if (base) {
        const rect = this._drawBuildingImage(ctx, base, x, y, fw, fh, 1.06, 2);
        if (blades) {
          const hubX = rect.drawX + rect.targetW * 0.49;
          const hubY = rect.drawY + rect.targetH * 0.23;
          const bladeSize = Math.round(rect.targetW * 0.96);
          const angle = typeof opts.sailAngle === 'number' ? opts.sailAngle : t * 0.9;
          ctx.save();
          ctx.translate(Math.round(hubX), Math.round(hubY));
          ctx.rotate(angle);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(blades, -bladeSize / 2, -bladeSize / 2, bladeSize, bladeSize);
          ctx.restore();
        }
      } else {
        this._drawCC0HouseSlice(ctx, 464, 64, 48, 64, x, y, fw, fh, 1.0, 2);
      }
      this._drawBuildingReadyBubble(ctx, x + fw / 2, y - 24, opts, t);
      return;
    }

    // --- 6. Blacksmith (Animated 2-frame glowing forge fire smithy_sheet.png!) ---
    if (type === 'blacksmith_stall') {
      const sheet = this._img('b_smithy_sheet');
      if (sheet) {
        const frame = Math.floor(t * 3.5) & 1;
        const targetW = Math.round(fw * 1.12);
        const targetH = Math.round(targetW * (160 / 128));
        const drawX = Math.round(x + (fw - targetW) / 2);
        const drawY = Math.round(y + fh - targetH + 4);
        ctx.drawImage(sheet, frame * 128, 0, 128, 160, drawX, drawY, targetW, targetH);
        return;
      }
      this._drawCC0HouseSlice(ctx, 304, 0, 64, 48, x, y, fw, fh, 1.08, 4);
      return;
    }

    // --- 7. Hero V2 Buildings with Cohesive CC0 Fallbacks (Never crude boxes!) ---
    const heroMap = {
      farmhouse:          { img: 'b_manor_hall',   scale: 1.08, yOff: 4, cc0: [192, 0, 64, 48] },
      recruitment_tavern: { img: 'b_tavern',       scale: 1.14, yOff: 4, cc0: [0, 0, 64, 48] },
      bakery:             { img: 'b_bakery',       scale: 1.10, yOff: 4, cc0: [368, 0, 48, 48] },
      coffee_house:       { img: 'b_coffee_house', scale: 1.10, yOff: 4, cc0: [464, 0, 64, 48] },
      dormitory:          { img: 'b_dorm',         scale: 1.10, yOff: 4, cc0: [128, 0, 64, 48] },
      manor_hall:         { img: 'b_academy',      scale: 1.08, yOff: 4, cc0: [192, 0, 64, 48] },
      community_shrine:   { img: 'b_wonder_tower', scale: 1.10, yOff: 4, cc0: [16, 80, 32, 32] },
    };

    const spec = heroMap[type];
    if (spec) {
      const img = this._img(spec.img);
      if (img) {
        const rect = this._drawBuildingImage(ctx, img, x, y, fw, fh, spec.scale, spec.yOff);
        if (opts.working) {
          const puff = (t * 14) % 16;
          ctx.fillStyle = `rgba(255, 250, 238, ${(0.7 - puff / 24).toFixed(2)})`;
          ctx.fillRect(rect.drawX + rect.targetW * 0.72, rect.drawY + 8 - puff, 6, 5);
        }
      } else {
        this._drawCC0HouseSlice(ctx, spec.cc0[0], spec.cc0[1], spec.cc0[2], spec.cc0[3], x, y, fw, fh, 1.06, 4);
      }
      this._drawBuildingReadyBubble(ctx, x + fw / 2, y - 24, opts, t);
    }
  }

  _drawBuildingReadyBubble(ctx, cx, cy, opts, t) {
    if (!opts || !opts.readyItemId) return;
    const bob = Math.round(Math.sin(t * 4.5) * 2.5);
    const bx = Math.round(cx - 12);
    const by = Math.round(cy + bob);
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(bx - 1, by - 1, 26, 24);
    ctx.fillStyle = '#fff9e8';
    ctx.fillRect(bx, by, 24, 22);
    ctx.fillStyle = MATERIALS.ui.oakLight;
    ctx.fillRect(bx + 1, by + 1, 22, 20);
    ctx.fillStyle = '#fff9e8';
    ctx.fillRect(bx + 2, by + 2, 20, 18);
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(bx + 10, by + 23, 4, 3);
    ctx.fillStyle = '#fff9e8';
    ctx.fillRect(bx + 11, by + 22, 2, 2);
    this.drawItemIcon(ctx, opts.readyItemId, bx + 4, by + 3, 16, {});
  }

  // --------------------------------------------------------------------------
  // 4. Single-Tile World Objects (CC0 4-Season Trees, Lanterns, Props, Machines)
  // --------------------------------------------------------------------------

  drawObject(ctx, obj, x, y, season, animTime, opts = {}) {
    if (!obj) return;
    ctx.imageSmoothingEnabled = false;
    const s = season || this.season;
    const t = animTime || 0;
    const shake = Math.round(opts.shakeX || 0);
    const ox = x + shake;
    const nat = this._img('cc0_nature');
    const elem = this._img('cc0_element');
    const house = this._img('cc0_house');
    const tf = this._img('tiny_farm');

    // --- Trees (Cherry Blossom / Seasonal Hero, Pine, Oak, Pine Cluster, Oak Cluster) ---
    if (obj.type === 'tree') {
      const variant = obj.variant || 'pine';
      const treeCanvas = this._getCC0TreeCanvas(variant, s);
      const canopyAlpha = typeof opts.canopyAlpha === 'number' ? opts.canopyAlpha : 1.0;
      const sway = Math.round(Math.sin(t * 1.4 + x * 0.06 + y * 0.04) * 1.0);

      const isCluster = variant === 'pine_cluster' || variant === 'oak_cluster';
      const isHero = variant === 'cherry';
      const tw = isCluster ? 92 : isHero ? 74 : 56;
      const th = isCluster ? 70 : isHero ? 74 : 56;
      const shadowRx = isCluster ? 34 : isHero ? 22 : 18;

      // Grounded elliptical shadow
      ctx.save();
      ctx.fillStyle = 'rgba(26, 15, 7, 0.25)';
      ctx.beginPath();
      ctx.ellipse(x + 16, y + 27, shadowRx, isCluster ? 9 : 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (treeCanvas) {
        const dx = Math.round(ox + (TILE - tw) / 2);
        const dy = Math.round(y + TILE - th + 3);
        const trunkCutY = Math.round(treeCanvas.height * 0.76);
        const destCutY = Math.round(th * 0.76);

        // Opaque trunk base
        ctx.drawImage(
          treeCanvas,
          0, trunkCutY, treeCanvas.width, treeCanvas.height - trunkCutY,
          dx, dy + destCutY, tw, th - destCutY
        );
        // Swaying canopy with translucency when player walks behind
        ctx.save();
        ctx.globalAlpha *= canopyAlpha;
        ctx.drawImage(
          treeCanvas,
          0, 0, treeCanvas.width, trunkCutY,
          dx + sway, dy, tw, destCutY
        );
        ctx.restore();
      }
      return;
    }

    // --- Warm Wooden Street Lantern Post (CC0 TilesetElement col 6, rows 3..4!) ---
    if (obj.type === 'lantern') {
      const isNight = !!opts.isNight;
      ctx.fillStyle = 'rgba(26, 15, 7, 0.26)';
      ctx.fillRect(ox + 9, y + 26, 14, 4);
      if (elem) {
        ctx.drawImage(elem, 6 * 16, 3 * 16, 16, 32, ox, y - 30, 32, 62);
        if (isNight) {
          const flick = Math.sin(t * 7 + x) > 0 ? '#fff9c4' : '#ffe066';
          ctx.fillStyle = 'rgba(255, 198, 74, 0.45)';
          ctx.fillRect(ox + 8, y - 24, 16, 16);
          ctx.fillStyle = '#ffae34';
          ctx.fillRect(ox + 12, y - 20, 8, 8);
          ctx.fillStyle = flick;
          ctx.fillRect(ox + 14, y - 18, 4, 4);
        }
      }
      return;
    }

    // --- Cozy Wooden Fences (CC0 TilesetHouse cols 8..12, rows 6..7!) ---
    if (obj.type === 'fence') {
      if (house) {
        if (obj.variant === 'v') {
          ctx.drawImage(house, 8 * 16, 6 * 16, 16, 16, ox, y, TILE, TILE);
        } else {
          ctx.drawImage(house, 11 * 16, 7 * 16, 16, 16, ox, y, TILE, TILE);
        }
      }
      return;
    }

    // --- Weeds, Stumps, Twigs, Rocks (CC0 TilesetNature!) ---
    if (obj.type === 'weed') {
      const sway = Math.round(Math.sin(t * 2.5 + x * 0.1) * 0.8);
      if (nat) {
        const cols = [5, 7, 9];
        const col = cols[(obj.variant || Math.abs(Math.floor(x / TILE))) % cols.length];
        ctx.drawImage(nat, col * 16, 11 * 16, 16, 16, ox + 2 + sway, y + 2, 28, 28);
        return;
      }
    }
    if (obj.type === 'stump') {
      ctx.fillStyle = 'rgba(26, 15, 7, 0.22)';
      ctx.fillRect(ox + 5, y + 23, 22, 5);
      if (nat) {
        ctx.drawImage(nat, 16 * 16, 0, 16, 16, ox + 1, y + 1, 30, 30);
        return;
      }
    }
    if (obj.type === 'twig') {
      ctx.fillStyle = 'rgba(26, 15, 7, 0.20)';
      ctx.fillRect(ox + 6, y + 22, 20, 4);
      if (nat) {
        const row = (Math.floor(x / TILE) + Math.floor(y / TILE)) % 2;
        ctx.drawImage(nat, 17 * 16, row * 16, 16, 16, ox + 2, y + 2, 28, 28);
        return;
      }
    }
    if (obj.type === 'rock') {
      ctx.fillStyle = 'rgba(26, 15, 7, 0.24)';
      ctx.fillRect(ox + 5, y + 23, 22, 5);
      if (nat) {
        const rects = [
          [288, 64], [320, 64], [176, 176], [240, 176],
        ];
        const pick = rects[(obj.variant || hash2i(Math.floor(x / TILE), Math.floor(y / TILE))) % rects.length];
        ctx.drawImage(nat, pick[0], pick[1], 16, 16, ox + 1, y + 1, 30, 30);
        return;
      }
    }

    // --- Seasonal Forageables ---
    if (obj.type === 'forage') {
      const bob = Math.round(Math.sin(t * 2.2 + x * 0.1) * 0.7);
      if (obj.itemId === 'daffodil' && nat) {
        ctx.drawImage(nat, 1 * 16, 9 * 16, 16, 16, ox + 2, y + 1 + bob, 28, 28);
        return;
      }
      if (obj.itemId === 'wild_berry' && tf) {
        ctx.drawImage(tf, 6 * 16, 6 * 16, 16, 16, ox + 2, y + 2 + bob, 28, 28);
        return;
      }
      this.drawItemIcon(ctx, obj.itemId || 'wild_berry', ox + 4, y + 4 + bob, 24, {});
      return;
    }

    // --- Scarecrow (Real CC0 TilesetElement col 15, row 0!) ---
    if (obj.type === 'scarecrow') {
      const sway = Math.round(Math.sin(t * 2 + x * 0.1) * 0.7);
      ctx.fillStyle = 'rgba(26, 15, 7, 0.26)';
      ctx.fillRect(ox + 8, y + 25, 16, 5);
      if (elem) {
        ctx.drawImage(elem, 15 * 16, 0, 16, 16, ox + sway, y - 4, 32, 32);
        return;
      }
    }

    // --- Sprinklers ---
    if (obj.type === 'sprinkler' || obj.type === 'quality_sprinkler') {
      const isQual = obj.type === 'quality_sprinkler';
      const metal = isQual ? MATERIALS.metal.gold : MATERIALS.metal.iron;
      ctx.fillStyle = 'rgba(26, 15, 7, 0.25)';
      ctx.fillRect(ox + 7, y + 21, 18, 6);
      ctx.fillStyle = OUTLINE.metal;
      ctx.fillRect(ox + 6, y + 13, 20, 6);
      ctx.fillRect(ox + 13, y + 6, 6, 20);
      ctx.fillStyle = metal[2];
      ctx.fillRect(ox + 7, y + 14, 18, 4);
      ctx.fillRect(ox + 14, y + 7, 4, 18);
      ctx.fillStyle = OUTLINE.metal;
      ctx.fillRect(ox + 10, y + 10, 12, 12);
      ctx.fillStyle = metal[1];
      ctx.fillRect(ox + 11, y + 11, 10, 10);
      ctx.fillStyle = metal[0];
      ctx.fillRect(ox + 12, y + 11, 5, 4);
      ctx.fillStyle = '#5cd4ff';
      ctx.fillRect(ox + 14, y + 14, 4, 4);
      ctx.fillStyle = '#dff8ff';
      ctx.fillRect(ox + 14, y + 14, 2, 2);
      return;
    }

    // --- Artisan Machines (CC0 TilesetElement Oak Barrel, Red Crock, Press Vat!) ---
    if (obj.type === 'keg' || obj.type === 'preserves_jar' || obj.type === 'cheese_press') {
      const isWorking = !!obj.processing;
      const pulse = isWorking ? Math.sin(t * 7 + x) : 0;
      const sx = isWorking ? Math.round(pulse * 1.2) : 0;
      const sy = isWorking ? Math.round(Math.abs(pulse) * -1.4) : 0;

      ctx.fillStyle = 'rgba(26, 15, 7, 0.26)';
      ctx.fillRect(ox + 5, y + 24, 22, 5);

      if (elem) {
        if (obj.type === 'keg') {
          ctx.drawImage(elem, 4 * 16, 0, 16, 16, ox + 1 + sx, y - 1 + sy, 30, 30);
        } else if (obj.type === 'preserves_jar') {
          ctx.drawImage(elem, 3 * 16, 0, 16, 16, ox + 1 + sx, y - 1 + sy, 30, 30);
        } else {
          ctx.drawImage(elem, 7 * 16, 1 * 16, 16, 16, ox + 1 + sx, y - 1 + sy, 30, 30);
        }
        return;
      }
    }

    this.drawItemIcon(ctx, obj.itemId || obj.type, ox + 4, y + 4, 24, {});
  }

  // --------------------------------------------------------------------------
  // 5. Characters (Playable Farmer, 6 Villagers & 28 Gacha Workers)
  //    x, y = feet-center world pixel coordinates!
  // --------------------------------------------------------------------------

  drawCharacter(ctx, spec, x, y, facing, walkFrame, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const t = animTime || 0;
    const isPlayer = !!(spec && spec.isPlayer);
    const rarity = opts.rarity || (spec && spec.rarity) || null;
    const palette = (spec && spec.palette) || null;

    if (rarity === 'SSR' || rarity === 'UR') {
      const pulse = 0.45 + 0.25 * Math.sin(t * 4 + x * 0.05);
      ctx.save();
      ctx.fillStyle = rarity === 'UR'
        ? `rgba(255, 206, 66, ${(pulse * 0.55).toFixed(2)})`
        : `rgba(176, 106, 240, ${(pulse * 0.45).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(x, y - 1, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = 'rgba(28, 16, 8, 0.30)';
    ctx.beginPath();
    ctx.ellipse(x, y - 1, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const sheet = this._img('worker_sheet');
    const row = selectCharacterRow(spec);
    const wf = Math.floor(walkFrame || 0) % 4;
    const isMoving = (walkFrame || 0) > 0.01 && wf !== 0;

    let col = 0;
    if (opts.isWorking || opts.swingingTool) {
      col = 3;
    } else if (isMoving) {
      col = (wf === 1 || wf === 3) ? 1 : 2;
    } else {
      col = 0;
    }

    const bob = isMoving
      ? -Math.abs(Math.round(Math.sin((walkFrame || 0) * Math.PI) * 2))
      : Math.round(Math.sin(t * 2.5 + x * 0.1) * 0.5);
    const flipX = facing === 'left';
    const drawSize = isPlayer ? 36 : 34;
    const dx = Math.round(x - drawSize / 2);
    const dy = Math.round(y - drawSize + 3 + bob);

    if (sheet) {
      ctx.save();
      if (flipX) {
        ctx.translate(Math.round(x), 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sheet, col * 32, row * 32, 32, 32, -Math.round(drawSize / 2), dy, drawSize, drawSize);
      } else {
        ctx.drawImage(sheet, col * 32, row * 32, 32, 32, dx, dy, drawSize, drawSize);
      }
      if (!isPlayer && palette && palette.accent) {
        const ax = flipX ? -4 : Math.round(x - 4);
        ctx.fillStyle = OUTLINE.warm;
        ctx.fillRect(ax - 1, dy + 18, 10, 4);
        ctx.fillStyle = palette.accent;
        ctx.fillRect(ax, dy + 19, 8, 2);
      }
      ctx.restore();
    }

    if (rarity === 'SSR' || rarity === 'UR') {
      const a1 = t * 2.8 + x * 0.1;
      const sx = Math.round(x + Math.cos(a1) * 14);
      const sy = Math.round(y - 22 + Math.sin(a1 * 1.4) * 8);
      ctx.fillStyle = rarity === 'UR' ? '#fff49c' : '#e6b8ff';
      ctx.fillRect(sx, sy - 1, 2, 4);
      ctx.fillRect(sx - 1, sy, 4, 2);
    }

    if (opts.swingingTool) {
      const prog = clamp(opts.swingProgress || 0, 0, 1);
      const dirSign = facing === 'left' ? -1 : 1;
      const baseAngle = facing === 'up' ? -Math.PI * 0.5
        : facing === 'down' ? Math.PI * 0.35
        : facing === 'left' ? Math.PI * 0.85 : -0.15;
      const sweep = (-0.9 + prog * 2.1) * dirSign;

      ctx.save();
      ctx.translate(Math.round(x + dirSign * 6), Math.round(y - 16));
      ctx.rotate(baseAngle + sweep);
      this.drawItemIcon(ctx, opts.swingingTool, -4, -18, 20, { toolTier: opts.toolTier || 0 });
      ctx.restore();
    }

    if (opts.heldItemId && !opts.swingingTool) {
      const lift = Math.round(Math.sin(t * 4) * 1);
      this.drawItemIcon(ctx, opts.heldItemId, Math.round(x - 8), dy - 14 + lift, 16, {});
    }
  }

  // --------------------------------------------------------------------------
  // 6. Ranch Animals (Real v2 Chicken, Cow, Sheep 4-Frame Animated Sheets!)
  // --------------------------------------------------------------------------

  drawAnimal(ctx, type, x, y, facing, walkFrame, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const t = animTime || 0;
    const sheetKey = type === 'cow' ? 'animal_cow'
      : type === 'sheep' ? 'animal_sheep' : 'animal_chicken';
    const sheet = this._img(sheetKey);

    const drawSize = type === 'cow' ? 36 : type === 'sheep' ? 34 : 26;
    const shadowW = type === 'cow' ? 14 : type === 'sheep' ? 12 : 9;

    ctx.save();
    ctx.fillStyle = 'rgba(26, 15, 7, 0.26)';
    ctx.beginPath();
    ctx.ellipse(x, y - 1, shadowW, Math.round(shadowW * 0.38), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const wf = Math.floor(walkFrame || 0) % 4;
    const isMoving = (walkFrame || 0) > 0.01 && wf !== 0;

    let frameIdx = 0;
    if (isMoving) {
      frameIdx = (wf === 1 || wf === 3) ? 1 : 2;
    } else if (Math.sin(t * 1.1 + x * 0.2) > 0.72) {
      frameIdx = 3;
    } else {
      frameIdx = 0;
    }

    let flipX = false;
    if (type === 'chicken') {
      if (frameIdx === 1 || frameIdx === 2) flipX = (facing === 'right');
      else if (frameIdx === 3) flipX = (facing === 'left');
    } else {
      flipX = (facing === 'left');
    }

    const bob = isMoving ? -Math.abs(Math.round(Math.sin((walkFrame || 0) * Math.PI) * 1.5)) : 0;
    const dy = Math.round(y - drawSize + 3 + bob);

    if (sheet) {
      ctx.save();
      if (flipX) {
        ctx.translate(Math.round(x), 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sheet, frameIdx * 32, 0, 32, 32, -Math.round(drawSize / 2), dy, drawSize, drawSize);
      } else {
        ctx.drawImage(sheet, frameIdx * 32, 0, 32, 32, Math.round(x - drawSize / 2), dy, drawSize, drawSize);
      }
      ctx.restore();
    }

    if (opts.happy) {
      const hy = dy - 8 + Math.round(Math.sin(t * 5) * 1.5);
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(x - 4, hy, 8, 6);
      ctx.fillStyle = MATERIALS.ui.heartFull;
      ctx.fillRect(x - 3, hy, 3, 4);
      ctx.fillRect(x + 1, hy, 3, 4);
      ctx.fillRect(x - 2, hy + 2, 5, 3);
      ctx.fillRect(x - 1, hy + 5, 3, 1);
    }

    if (opts.hasProduce) {
      const pulse = Math.sin(t * 5 + x) * 1.5;
      ctx.fillStyle = '#fff59e';
      ctx.fillRect(Math.round(x + 9), Math.round(dy + 2 + pulse), 2, 6);
      ctx.fillRect(Math.round(x + 7), Math.round(dy + 4 + pulse), 6, 2);
    }
  }

  // --------------------------------------------------------------------------
  // 7. Crisp 16×16 / 32×32 Item Icons (Tiny-Farm + CC0 + Crafted 16-bit Pixel Art)
  // --------------------------------------------------------------------------

  _bakeItemIconCanvas(itemId, toolTier = 0) {
    const key = `${itemId}:${toolTier}`;
    if (this.iconCanvasCache.has(key)) return this.iconCanvasCache.get(key);

    const { c, ctx } = makeCanvas(32, 32);
    const sheet = this._img('tiny_farm');
    const elem = this._img('cc0_element');
    const nat = this._img('cc0_nature');

    // A. Seed packets (`seed_<cropId>`)
    if (itemId && itemId.startsWith('seed_')) {
      const cropId = itemId.slice(5);
      const sp = this._getTinyFarmCropSprite(cropId, 9);
      if (sp) {
        ctx.drawImage(sp, 0, 0, 16, 16, 2, 2, 28, 28);
        this.iconCanvasCache.set(key, c);
        return c;
      }
    }

    // B. Harvested Crops
    if (CROPS[itemId]) {
      const sp = this._getTinyFarmCropSprite(itemId, 8);
      if (sp) {
        ctx.drawImage(sp, 0, 0, 16, 16, 2, 2, 28, 28);
        this.iconCanvasCache.set(key, c);
        return c;
      }
    }

    // C. Tools from Tiny-Farm (with Copper/Steel/Gold tier recoloring!)
    if (sheet) {
      if (itemId === 'watering_can') {
        const sp = this._getTinyFarmToolSprite(0, 7, toolTier);
        if (sp) { ctx.drawImage(sp, 0, 0, 16, 16, 2, 2, 28, 28); this.iconCanvasCache.set(key, c); return c; }
      }
      if (itemId === 'hoe') {
        const sp = this._getTinyFarmToolSprite(2, 7, toolTier);
        if (sp) { ctx.drawImage(sp, 0, 0, 16, 16, 2, 2, 28, 28); this.iconCanvasCache.set(key, c); return c; }
      }
      if (itemId === 'axe') {
        const sp = this._getTinyFarmToolSprite(3, 7, toolTier);
        if (sp) { ctx.drawImage(sp, 0, 0, 16, 16, 2, 2, 28, 28); this.iconCanvasCache.set(key, c); return c; }
      }
      if (itemId === 'scythe') {
        const sp = this._getTinyFarmToolSprite(4, 7, toolTier);
        if (sp) { ctx.drawImage(sp, 0, 0, 16, 16, 2, 2, 28, 28); this.iconCanvasCache.set(key, c); return c; }
      }

      const directTF = {
        stone: [5, 7],
        fiber: [8, 6],
        egg: [5, 10],
        milk: [3, 10],
        flour: [2, 6],
        wild_berry: [6, 6],
      }[itemId];
      if (directTF) {
        ctx.drawImage(sheet, directTF[0] * 16, directTF[1] * 16, 16, 16, 2, 2, 28, 28);
        this.iconCanvasCache.set(key, c);
        return c;
      }
    }

    // D. CC0 Element / Nature Icons (Machines, Scarecrow, Lantern, Daffodil)
    if (elem) {
      const directElem = {
        keg:           [4, 0, 16, 16],
        preserves_jar: [3, 0, 16, 16],
        cheese_press:  [7, 1, 16, 16],
        scarecrow:     [15, 0, 16, 16],
        lantern:       [6, 3, 16, 32],
      }[itemId];
      if (directElem) {
        if (directElem[3] === 32) {
          ctx.drawImage(elem, directElem[0] * 16, directElem[1] * 16, 16, 32, 9, 1, 14, 30);
        } else {
          ctx.drawImage(elem, directElem[0] * 16, directElem[1] * 16, 16, 16, 2, 2, 28, 28);
        }
        this.iconCanvasCache.set(key, c);
        return c;
      }
    }
    if (itemId === 'daffodil' && nat) {
      ctx.drawImage(nat, 1 * 16, 9 * 16, 16, 16, 2, 2, 28, 28);
      this.iconCanvasCache.set(key, c);
      return c;
    }

    // E. Crisp 16x16 (2x scaled) Pixel Icons for Pickaxe, Fishing Rod, Wood, Wool,
    //    8 Fish, Artisan Goods, Sprinklers, Mushroom, Winter Holly (+ pre-load fallback!)
    this._drawCrafted16Icon(ctx, itemId, toolTier);
    this.iconCanvasCache.set(key, c);
    return c;
  }

  _drawCrafted16Icon(ctx, itemId, toolTier = 0) {
    const px = (gx, gy, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(gx * 2, gy * 2, w * 2, h * 2);
    };
    const tierMetal = toolTier === 1 ? MATERIALS.metal.copper
      : toolTier === 2 ? MATERIALS.metal.silver
      : toolTier === 3 ? MATERIALS.metal.gold
      : MATERIALS.metal.iron;

    // Clean pre-load pixel tool fallbacks (so even frame 0 never shows solid color blocks!)
    if (itemId === 'hoe') {
      for (let i = 0; i < 9; i++) {
        px(3 + i, 12 - i, 2, 2, OUTLINE.warm);
        px(3 + i, 12 - i, 1, 1, MATERIALS.wood.light);
      }
      px(8, 2, 6, 3, OUTLINE.metal);
      px(11, 4, 3, 4, OUTLINE.metal);
      px(9, 3, 4, 2, tierMetal[1]);
      px(12, 5, 1, 2, tierMetal[0]);
      return;
    }
    if (itemId === 'watering_can') {
      px(4, 6, 8, 7, OUTLINE.metal);
      px(5, 7, 6, 5, tierMetal[1]);
      px(5, 7, 5, 2, tierMetal[0]);
      px(11, 7, 3, 2, OUTLINE.metal);
      px(12, 6, 2, 2, tierMetal[0]);
      px(2, 7, 2, 4, OUTLINE.metal);
      px(5, 4, 6, 2, OUTLINE.metal);
      return;
    }
    if (itemId === 'scythe') {
      for (let i = 0; i < 9; i++) {
        px(3 + i, 12 - i, 2, 2, OUTLINE.warm);
        px(3 + i, 12 - i, 1, 1, MATERIALS.wood.light);
      }
      px(5, 2, 8, 3, OUTLINE.metal);
      px(4, 4, 4, 3, OUTLINE.metal);
      px(6, 3, 6, 1, tierMetal[0]);
      return;
    }
    if (itemId === 'axe') {
      for (let i = 0; i < 9; i++) {
        px(3 + i, 12 - i, 2, 2, OUTLINE.warm);
        px(3 + i, 12 - i, 1, 1, MATERIALS.wood.light);
      }
      px(7, 2, 6, 6, OUTLINE.metal);
      px(8, 3, 4, 4, tierMetal[1]);
      px(8, 3, 2, 3, tierMetal[0]);
      return;
    }
    if (itemId === 'pickaxe') {
      for (let i = 0; i < 9; i++) {
        px(3 + i, 12 - i, 2, 2, OUTLINE.warm);
        px(3 + i, 12 - i, 1, 1, MATERIALS.wood.light);
      }
      px(5, 2, 7, 3, OUTLINE.metal);
      px(10, 4, 4, 6, OUTLINE.metal);
      px(6, 3, 5, 2, tierMetal[1]);
      px(6, 3, 4, 1, tierMetal[0]);
      px(11, 5, 2, 4, tierMetal[1]);
      px(12, 9, 2, 2, tierMetal[2]);
      return;
    }
    if (itemId === 'fishing_rod') {
      for (let i = 0; i < 10; i++) {
        px(2 + i, 13 - i, 2, 2, OUTLINE.warm);
        px(2 + i, 13 - i, 1, 1, MATERIALS.wood.light);
      }
      px(11, 3, 3, 2, OUTLINE.warm);
      px(12, 4, 1, 1, tierMetal[0]);
      px(13, 5, 1, 6, '#e6f2fa');
      px(12, 10, 3, 4, OUTLINE.warm);
      px(12, 10, 3, 2, '#e63939');
      px(12, 12, 3, 2, '#ffffff');
      px(4, 10, 3, 3, OUTLINE.metal);
      px(5, 11, 1, 1, tierMetal[0]);
      return;
    }
    if (itemId && itemId.startsWith('seed_')) {
      const cropId = itemId.slice(5);
      const col = CROP_COLORS[cropId]?.main || '#7dd455';
      px(3, 2, 10, 12, OUTLINE.warm);
      px(4, 3, 8, 10, '#e3be8a');
      px(5, 4, 6, 2, '#c49658');
      px(5, 7, 6, 5, col);
      px(6, 8, 2, 2, '#ffffff');
      return;
    }
    if (itemId === 'wood') {
      px(2, 6, 12, 6, OUTLINE.warm);
      px(3, 4, 10, 4, OUTLINE.warm);
      px(3, 7, 10, 4, MATERIALS.wood.mid);
      px(3, 7, 9, 1, MATERIALS.wood.light);
      px(4, 5, 8, 2, MATERIALS.wood.light);
      px(2, 7, 3, 4, MATERIALS.wood.highlight);
      px(3, 8, 1, 2, MATERIALS.wood.dark);
      px(8, 5, 2, 7, '#e8c468');
      return;
    }
    if (itemId === 'wool') {
      px(4, 4, 8, 8, OUTLINE.warm);
      px(2, 6, 12, 5, OUTLINE.warm);
      px(5, 3, 6, 10, OUTLINE.warm);
      px(3, 6, 10, 5, '#f2ede2');
      px(5, 4, 6, 8, '#fffcf5');
      px(4, 5, 4, 3, '#ffffff');
      px(7, 9, 5, 2, '#d9cfbe');
      return;
    }
    if (itemId === 'mushroom') {
      px(5, 9, 6, 5, OUTLINE.warm);
      px(6, 9, 4, 4, '#f5e8d0');
      px(2, 4, 12, 6, OUTLINE.warm);
      px(4, 2, 8, 3, OUTLINE.warm);
      px(3, 5, 10, 4, '#c46a3b');
      px(5, 3, 6, 3, '#d98452');
      px(5, 5, 2, 2, '#fff5e0');
      px(10, 6, 2, 2, '#fff5e0');
      return;
    }
    if (itemId === 'winter_holly') {
      px(2, 5, 5, 6, OUTLINE.foliage);
      px(9, 5, 5, 6, OUTLINE.foliage);
      px(3, 6, 3, 4, '#388547');
      px(10, 6, 3, 4, '#388547');
      px(5, 6, 6, 6, OUTLINE.warm);
      px(6, 6, 2, 2, '#e63946');
      px(9, 7, 2, 2, '#e63946');
      px(7, 9, 2, 2, '#ff6b78');
      return;
    }
    if (itemId === 'wild_berry') {
      px(4, 4, 8, 8, OUTLINE.foliage);
      px(5, 5, 6, 6, '#489938');
      px(5, 6, 3, 3, '#e63956');
      px(9, 7, 3, 3, '#e63956');
      px(6, 9, 3, 3, '#ff6b82');
      return;
    }
    if (itemId === 'wine') {
      px(6, 1, 4, 4, OUTLINE.warm);
      px(7, 2, 2, 3, '#c49658');
      px(5, 4, 6, 10, OUTLINE.warm);
      px(4, 6, 8, 8, OUTLINE.warm);
      px(5, 7, 6, 6, '#7a1f3d');
      px(6, 5, 4, 8, '#a62c52');
      px(6, 8, 4, 4, '#f5e4be');
      px(7, 9, 2, 2, '#9e2b4b');
      px(5, 7, 1, 4, '#d96c8e');
      return;
    }
    if (itemId === 'jam') {
      px(4, 3, 8, 3, OUTLINE.warm);
      px(5, 4, 6, 1, '#e84858');
      px(3, 5, 10, 9, OUTLINE.warm);
      px(4, 6, 8, 7, '#d93d54');
      px(5, 7, 6, 5, '#f05d72');
      px(5, 8, 6, 3, '#fff2d1');
      px(5, 6, 1, 5, '#ffb8c2');
      return;
    }
    if (itemId === 'cheese') {
      px(2, 6, 12, 7, OUTLINE.warm);
      px(4, 4, 9, 4, OUTLINE.warm);
      px(3, 7, 10, 5, '#f5c23b');
      px(5, 5, 7, 3, '#ffe169');
      px(5, 9, 2, 2, '#c98816');
      px(9, 8, 2, 2, '#c98816');
      return;
    }
    if (itemId === 'mayo') {
      px(5, 2, 6, 3, OUTLINE.warm);
      px(6, 3, 4, 1, '#e8a838');
      px(4, 5, 8, 9, OUTLINE.warm);
      px(5, 6, 6, 7, '#fff7d6');
      px(6, 6, 2, 6, '#ffffff');
      px(5, 9, 6, 2, '#f0d884');
      return;
    }
    if (itemId === 'artisan_bread') {
      px(2, 6, 12, 7, OUTLINE.warm);
      px(4, 4, 8, 4, OUTLINE.warm);
      px(3, 7, 10, 5, '#cf8038');
      px(4, 5, 8, 4, '#e8a556');
      px(5, 6, 2, 2, '#fff0c2');
      px(9, 6, 2, 2, '#fff0c2');
      return;
    }
    if (itemId === 'sprinkler' || itemId === 'quality_sprinkler') {
      const m = itemId === 'quality_sprinkler' ? MATERIALS.metal.gold : MATERIALS.metal.iron;
      px(3, 6, 10, 4, OUTLINE.metal);
      px(6, 3, 4, 10, OUTLINE.metal);
      px(4, 7, 8, 2, m[1]);
      px(7, 4, 2, 8, m[1]);
      px(6, 6, 4, 4, m[0]);
      px(7, 7, 2, 2, '#5cd4ff');
      return;
    }
    if (itemId === 'lantern') {
      px(6, 2, 4, 2, OUTLINE.warm);
      px(4, 4, 8, 9, OUTLINE.warm);
      px(5, 5, 6, 7, '#ffbe3b');
      px(6, 6, 4, 5, '#fff6b8');
      px(5, 13, 6, 2, '#4c525c');
      return;
    }
    if (FISH[itemId]) {
      const f = FISH[itemId];
      px(1, 5, 4, 6, OUTLINE.warm);
      px(2, 6, 2, 4, f.accent || f.color);
      px(4, 4, 10, 8, OUTLINE.warm);
      px(6, 3, 6, 10, OUTLINE.warm);
      px(5, 5, 8, 6, f.color);
      px(7, 4, 4, 8, f.color);
      px(6, 9, 6, 2, f.accent || '#f5eedc');
      px(7, 4, 4, 2, f.accent || '#fff5cc');
      px(11, 6, 2, 2, '#ffffff');
      px(12, 6, 1, 1, OUTLINE.deep);
      return;
    }

    // Warm parcel fallback
    const fallbackColor = ITEMS[itemId]?.color || '#e0b05c';
    px(3, 3, 10, 10, OUTLINE.warm);
    px(4, 4, 8, 8, fallbackColor);
    px(5, 5, 3, 3, '#ffffff');
  }

  drawItemIcon(ctx, itemId, x, y, size, opts = {}) {
    if (!itemId) return;
    ctx.imageSmoothingEnabled = false;
    const icon = this._bakeItemIconCanvas(itemId, opts.toolTier || 0);
    ctx.drawImage(icon, 0, 0, 32, 32, Math.round(x), Math.round(y), Math.round(size), Math.round(size));

    const q = opts.quality || 0;
    if (q === 1 || q === 2) {
      const starCol = q === 2 ? '#ffd84a' : '#dce8f5';
      const sx = Math.round(x + 1);
      const sy = Math.round(y + size - 7);
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(sx, sy, 6, 6);
      ctx.fillStyle = starCol;
      ctx.fillRect(sx + 2, sy, 2, 6);
      ctx.fillRect(sx, sy + 2, 6, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx + 2, sy + 2, 2, 2);
    }
  }

  getItemIconUrl(itemId, toolTier = 0) {
    if (!itemId) return '';
    const key = `${itemId}:${toolTier}`;
    if (this.iconUrlCache.has(key)) return this.iconUrlCache.get(key);
    const canvas = this._bakeItemIconCanvas(itemId, toolTier);
    const url = canvas.toDataURL('image/png');
    this.iconUrlCache.set(key, url);
    return url;
  }

  // --------------------------------------------------------------------------
  // 8. Painted Pixel Portraits & Foil Booster Packs (Lazy-loaded on Canvas only!)
  // --------------------------------------------------------------------------

  drawPortrait(ctx, entityId, kind, x, y, size) {
    ctx.imageSmoothingEnabled = false;
    const url = this.getPortraitUrl(entityId, kind);
    const img = this._lazyImg(url);

    ctx.fillStyle = MATERIALS.ui.oakDark;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = MATERIALS.ui.parchment;
    ctx.fillRect(x + 2, y + 2, size - 4, size - 4);

    if (img) {
      ctx.drawImage(img, x + 2, y + 2, size - 4, size - 4);
    } else {
      const spec = kind === 'villager' ? VILLAGER_MAP[entityId] : WORKER_MAP[entityId];
      ctx.fillStyle = (spec && spec.palette && spec.palette.outfit) || '#78a862';
      ctx.fillRect(x + Math.round(size * 0.25), y + Math.round(size * 0.55), Math.round(size * 0.5), Math.round(size * 0.35));
      ctx.fillStyle = (spec && spec.palette && spec.palette.skin) || '#f2c9a8';
      ctx.fillRect(x + Math.round(size * 0.32), y + Math.round(size * 0.22), Math.round(size * 0.36), Math.round(size * 0.34));
    }
  }

  drawPackArt(ctx, packId, x, y, w, h) {
    ctx.imageSmoothingEnabled = false;
    const url = this.getPackArtUrl(packId);
    const img = this._lazyImg(url);
    if (img) {
      const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const dw = Math.round(img.naturalWidth * scale);
      const dh = Math.round(img.naturalHeight * scale);
      ctx.drawImage(img, Math.round(x + (w - dw) / 2), Math.round(y + (h - dh) / 2), dw, dh);
      return;
    }

    const pack = PACK_MAP[packId] || {};
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = MATERIALS.ui.parchment;
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = pack.sealColor || '#c95b3c';
    ctx.fillRect(x + Math.round(w * 0.35), y + Math.round(h * 0.4), Math.round(w * 0.3), Math.round(h * 0.22));
  }
}
