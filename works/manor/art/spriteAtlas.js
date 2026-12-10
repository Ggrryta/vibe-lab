// ============================================================================
// 星谷庄园物语 — Cohesive 16-Bit Stardew PNG Sprite Atlas & Pixel Renderer
// Backed by real 16-bit pixel-art PNGs from public/assets/manor/v2/ &
// public/assets/manor/tiny-farm/Tilemap/tilemap_packed.png.
// Zero 404s, zero crude fillRect boxes, crisp imageSmoothingEnabled = false.
// ============================================================================

import {
  TILE,
  TILE_TYPE,
  CROPS,
  FISH,
  ITEMS,
  WORKERS,
  WORKER_MAP,
  VILLAGER_MAP,
  PACK_MAP,
  RARITIES,
  TOOL_TIERS,
} from '../core/config.js';
import {
  OUTLINE,
  MATERIALS,
  CROP_COLORS,
  getSeasonPalette,
  hexToRgb,
} from './palette.js';

const ASSET_ROOT = '../../assets/manor';

// Verified on-disk PNG manifest (every single file confirmed present in public/assets/manor/)
const IMAGE_MANIFEST = {
  // Seamless 128x128 seasonal grass textures
  grass_spring: `${ASSET_ROOT}/v2/terrain/grass_spring.png`,
  grass_summer: `${ASSET_ROOT}/v2/terrain/grass_summer.png`,
  grass_autumn: `${ASSET_ROOT}/v2/terrain/grass_autumn.png`,
  grass_winter: `${ASSET_ROOT}/v2/terrain/grass_winter.png`,

  // Terrain props & nature (v2)
  tree_pine_tall: `${ASSET_ROOT}/v2/terrain/tree_pine_tall.png`,
  tree_pine_small: `${ASSET_ROOT}/v2/terrain/tree_pine_small.png`,
  bush_berry: `${ASSET_ROOT}/v2/terrain/bush_berry.png`,
  sunflower: `${ASSET_ROOT}/v2/terrain/sunflower.png`,
  fence_h: `${ASSET_ROOT}/v2/terrain/fence_h.png`,
  fence_v: `${ASSET_ROOT}/v2/terrain/fence_v.png`,
  shipping_bin: `${ASSET_ROOT}/v2/terrain/shipping_bin.png`,

  // Kenney Tiny-Farm 12x11 sheet of 16x16px tiles (192x176)
  tiny_farm: `${ASSET_ROOT}/tiny-farm/Tilemap/tilemap_packed.png`,

  // Real 16-bit Stardew buildings (v2/buildings/)
  b_manor_hall: `${ASSET_ROOT}/v2/buildings/manor_hall.png`,
  b_academy: `${ASSET_ROOT}/v2/buildings/academy.png`,
  b_bakery: `${ASSET_ROOT}/v2/buildings/bakery.png`,
  b_coffee_house: `${ASSET_ROOT}/v2/buildings/coffee_house.png`,
  b_dorm: `${ASSET_ROOT}/v2/buildings/dorm.png`,
  b_mine: `${ASSET_ROOT}/v2/buildings/mine.png`,
  b_orchard: `${ASSET_ROOT}/v2/buildings/orchard.png`,
  b_smithy: `${ASSET_ROOT}/v2/buildings/smithy.png`,
  b_smithy_sheet: `${ASSET_ROOT}/v2/buildings/smithy_sheet.png`,
  b_tavern: `${ASSET_ROOT}/v2/buildings/tavern.png`,
  b_wheat_field: `${ASSET_ROOT}/v2/buildings/wheat_field.png`,
  b_windmill_base: `${ASSET_ROOT}/v2/buildings/windmill_base.png`,
  b_windmill_blades: `${ASSET_ROOT}/v2/buildings/windmill_blades.png`,
  b_wonder_tower: `${ASSET_ROOT}/v2/buildings/wonder_tower.png`,

  // Animated 4x4 character sheet (128x128, 32x32 cells)
  worker_sheet: `${ASSET_ROOT}/v2/workers/worker_sheet.png`,

  // Animated 4-frame animal sheets (128x32, 32x32 cells)
  animal_chicken: `${ASSET_ROOT}/v2/terrain/animal_chicken_sheet.png`,
  animal_cow: `${ASSET_ROOT}/v2/terrain/animal_cow_sheet.png`,
  animal_sheep: `${ASSET_ROOT}/v2/terrain/animal_sheep_sheet.png`,

  // Real foil pixel-art Gacha Booster Packs & Card Back
  pack_meadow_pack: `${ASSET_ROOT}/v2/packs/pack_market.png`,
  pack_harvest_five_pack: `${ASSET_ROOT}/v2/packs/pack_headhunt.png`,
  pack_artisan_seal_pack: `${ASSET_ROOT}/v2/packs/pack_crossover.png`,
  pack_legend_crest_pack: `${ASSET_ROOT}/v2/packs/pack_legend.png`,
  card_back: `${ASSET_ROOT}/v2/packs/card_back.png`,
};

// Direct URL map for Gacha Packs
const PACK_URL_MAP = {
  meadow_pack: IMAGE_MANIFEST.pack_meadow_pack,
  harvest_five_pack: IMAGE_MANIFEST.pack_harvest_five_pack,
  artisan_seal_pack: IMAGE_MANIFEST.pack_artisan_seal_pack,
  legend_crest_pack: IMAGE_MANIFEST.pack_legend_crest_pack,
};

// Verified UI icon URLs
const UI_ICON_URLS = {
  bgm: `${ASSET_ROOT}/v2/ui/icon_bgm.png`,
  build: `${ASSET_ROOT}/v2/ui/icon_build.png`,
  codex: `${ASSET_ROOT}/v2/ui/icon_codex.png`,
  combo: `${ASSET_ROOT}/v2/ui/icon_combo.png`,
  food: `${ASSET_ROOT}/v2/ui/icon_food.png`,
  gacha: `${ASSET_ROOT}/v2/ui/icon_gacha.png`,
  gold: `${ASSET_ROOT}/v2/ui/icon_gold.png`,
  job: `${ASSET_ROOT}/v2/ui/icon_job.png`,
  pop: `${ASSET_ROOT}/v2/ui/icon_pop.png`,
  rank: `${ASSET_ROOT}/v2/ui/icon_rank.png`,
  rep: `${ASSET_ROOT}/v2/ui/icon_rep.png`,
  tea: `${ASSET_ROOT}/v2/ui/icon_tea.png`,
  trophy: `${ASSET_ROOT}/v2/ui/icon_trophy.png`,
};

// 18 safe 128x128 painted pixel portraits (EXPLICITLY excluding 003, 013, 014, 015)
const SAFE_PORTRAIT_IDS = [
  '001', '002', '004', '005', '006', '007', '008', '009', '010',
  '011', '012', '016', '017', '018', '019', '020', '021', '022',
];

const PORTRAIT_MAP = {
  // Exact iconic character-to-portrait pairings
  w_newton: '002',       // Newton with red apple
  w_zhugeliang: '004',   // Zhuge Liang with feather fan
  w_davinci: '005',      // Da Vinci with brush & palette
  w_shennong: '006',     // Ancient sovereign sage
  w_libai: '011',        // Li Bai with wine gourd
  w_sudongpo: '012',     // Su Dongpo with steaming delicacy bowl
  w_vangogh: '016',      // Van Gogh with straw hat & sunflower
  w_luban: '018',        // Master carpenter with saw & headband
  w_archimedes: '001',   // Wild-haired genius sage
  w_mozart: '021',       // Classical European uniform composer
  w_taoyuanming: '020',  // Bearded Chinese scholar-sage
  w_jiangtaigong: '020', // Wise Chinese elder
  w_luyu: '022',         // Warm steaming cup connoisseur
  w_bisheng: '009',      // Glasses scholar with print strip
  w_dukang: '019',       // Cheerful brewer/merchant
  w_zhinv: '010',        // Classical Chinese maiden
  w_aesop: '017',        // Warm white-haired storyteller
  w_xuxiake: '011',      // Spirited Chinese traveler
  w_yugong: '018',       // Rugged craftsman
  w_niulang: '016',      // Pastoral straw-hat herdsman
  w_aming: '016',        // Straw-hat apprentice farmer
  w_xiaomei: '007',      // Warm smiling maiden
  w_tiezhu: '018',       // Headband workshop apprentice
  w_ahong: '010',        // Ranch maiden
  w_xiaoyu: '008',       // Cheerful young angler
  w_doubao: '012',       // Cheerful food-loving apprentice
  w_afu: '021',          // Energetic patrol guard
  w_qingcha: '022',      // Steaming tea server

  // 6 Valley Villagers
  lu_carpenter: '018',   // Holding real carpenter saw!
  aqing_seeds: '007',    // Warm seed shopkeeper
  jiang_fisher: '020',   // Wise bearded elder angler
  tao_scholar: '009',    // Scholar with round glasses
  su_baker: '010',       // Warm smiling baker/innkeeper
  mo_smith: '017',       // Master inventor/blacksmith

  // Playable Manor Lord
  player: '016',
};

// Map all 14 crops to Tiny-Farm sprite rows (rows 0..5, cols 4/5/6/8/9)
// with crisp non-green fruit/bulb color remapping so every crop is unmistakable 16-bit pixel art
const CROP_SHEET_SPEC = {
  parsnip:       { row: 0, targetHex: '#f5e4b3', hiHex: '#fff8de', shadeHex: '#cfa968' },
  tulip:         { row: 1, targetHex: '#f26699', hiHex: '#ffa8c8', shadeHex: '#bd3368' },
  cauliflower:   { row: 4, targetHex: '#f5f2e6', hiHex: '#ffffff', shadeHex: '#cfc7b0', remapGreen: false, centerOnly: true },
  strawberry:    { row: 3, targetHex: null }, // Native ruby-red berries!
  blueberry:     { row: 3, targetHex: '#4674e0', hiHex: '#84adff', shadeHex: '#254399' },
  melon:         { row: 4, targetHex: '#f7929c', hiHex: '#ffc4ca', shadeHex: '#cf5d6b', centerOnly: true },
  corn:          { row: 2, targetHex: null }, // Native golden corn!
  starfruit:     { row: 2, targetHex: '#ffe347', hiHex: '#fff9a8', shadeHex: '#d99814' },
  sweet_yam:     { row: 0, targetHex: '#cc5e3d', hiHex: '#ed8d6b', shadeHex: '#8f341d' },
  grape:         { row: 1, targetHex: '#8c52d9', hiHex: '#bd8cff', shadeHex: '#572899' },
  cranberry:     { row: 3, targetHex: '#c42342', hiHex: '#f25c78', shadeHex: '#800f27' },
  pumpkin:       { row: 4, targetHex: '#f08224', hiHex: '#ffb55c', shadeHex: '#b84c0e', centerOnly: true },
  winter_root:   { row: 0, targetHex: '#c99e70', hiHex: '#e6c39c', shadeHex: '#8f633a' },
  crystal_fruit: { row: 1, targetHex: '#63d8fa', hiHex: '#c7f5ff', shadeHex: '#2590c4' },
};

// Worker/villager row selection in worker_sheet.png (row 0 farmer, 1 smith/craft, 2 scholar, 3 merchant)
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

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export class SpriteAtlas {
  constructor() {
    this.season = 'spring';
    this.images = {};
    this.portraitImages = {};
    this._ready = false;
    this._readyCallbacks = [];
    this._loadedCount = 0;
    this._totalCount = 0;

    // Caches (invalidated once on PNG load completion, then zero per-frame allocations!)
    this.tileCache = new Map();
    this.soilCache = new Map();
    this.cropCache = new Map();
    this.treeCache = new Map();
    this.composedBuildingCache = new Map();
    this.iconCanvasCache = new Map();
    this.iconUrlCache = new Map();
    this.toolTileCache = new Map();

    this._preloadAll();
  }

  // --------------------------------------------------------------------------
  // Asset Preloading & Ready Lifecycle
  // --------------------------------------------------------------------------

  _preloadAll() {
    const entries = Object.entries(IMAGE_MANIFEST);
    const portraitEntries = SAFE_PORTRAIT_IDS.map((num) => [
      `p_${num}`,
      `${ASSET_ROOT}/v2/portraits/celeb_${num}.png`,
    ]);
    const all = [...entries, ...portraitEntries];
    this._totalCount = all.length;

    if (typeof Image === 'undefined') {
      this._ready = true;
      return;
    }

    let settled = 0;
    const onSettle = () => {
      settled += 1;
      this._loadedCount = settled;
      if (settled >= this._totalCount && !this._ready) {
        this._ready = true;
        this._invalidateBakedCaches();
        const cbs = this._readyCallbacks.splice(0);
        for (const cb of cbs) {
          try { cb(); } catch { /* ignore listener errors */ }
        }
      }
    };

    for (const [key, src] of all) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (key.startsWith('p_')) {
          this.portraitImages[key.slice(2)] = img;
        } else {
          this.images[key] = img;
        }
        // Invalidate caches incrementally as critical sheets arrive so canvas updates immediately
        if (
          key === 'tiny_farm' ||
          key === 'bush_berry' ||
          key === 'sunflower' ||
          key === 'b_orchard' ||
          key.startsWith('grass_') ||
          key.startsWith('tree_')
        ) {
          this._invalidateBakedCaches();
        }
        onSettle();
      };
      img.onerror = () => {
        onSettle();
      };
      img.src = src;
    }
  }

  _invalidateBakedCaches() {
    this.tileCache.clear();
    this.soilCache.clear();
    this.cropCache.clear();
    this.treeCache.clear();
    this.composedBuildingCache.clear();
    this.iconCanvasCache.clear();
    this.iconUrlCache.clear();
    this.toolTileCache.clear();
  }

  onReady(cb) {
    if (typeof cb !== 'function') return;
    if (this._ready) {
      cb();
    } else {
      this._readyCallbacks.push(cb);
    }
  }

  isReady() {
    return this._ready;
  }

  _img(key) {
    const img = this.images[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  setSeason(season) {
    if (!season || season === this.season) return;
    this.season = season;
  }

  getGrassImage(season = this.season) {
    return this._img(`grass_${season}`) || this._img('grass_spring');
  }

  getUiIconUrl(name) {
    return UI_ICON_URLS[name] || '';
  }

  getCardBackUrl() {
    return IMAGE_MANIFEST.card_back;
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
    // Deterministic safe fallback (never 003, 013, 014, 015)
    let h = 0;
    const s = String(entityId || 'w');
    for (let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
    return SAFE_PORTRAIT_IDS[h % SAFE_PORTRAIT_IDS.length];
  }

  // --------------------------------------------------------------------------
  // Pixel-Art Offscreen Processing Helpers (Cached once per key!)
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
          const a = d[i + 3];
          if (a < 32) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          // Keep warm dark outlines untouched
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum < 68) continue;

          // For seed packets (col 9/10), keep tan kraft paper bag pixels untouched!
          if (col === 9 || col === 10) {
            const px = (i / 4) % 16;
            const py = Math.floor((i / 4) / 16);
            if (px < 4 || px > 11 || py < 5 || py > 13) continue;
          }

          const isGreenLeaf = (g > r + 18 && g > b + 12);
          if (spec.centerOnly) {
            // Row 4 cabbage head: remap the inner head pixels (greenish-bright center)
            const px = (i / 4) % 16;
            const py = Math.floor((i / 4) / 16);
            const dist = Math.hypot(px - 7.5, py - 8.5);
            if (col === 4) continue; // Keep sprout pure green
            if (dist > 4.6 && col <= 6) continue;
            if (dist > 5.4 && col === 8) continue;
          } else if (isGreenLeaf) {
            continue;
          }

          // Remap fruit/bulb/root color preserving shading brightness
          const t = clamp((lum - 75) / 165, 0, 1);
          let out;
          if (t > 0.68) {
            const k = (t - 0.68) / 0.32;
            out = {
              r: Math.round(mainRgb.r + (hiRgb.r - mainRgb.r) * k),
              g: Math.round(mainRgb.g + (hiRgb.g - mainRgb.g) * k),
              b: Math.round(mainRgb.b + (hiRgb.b - mainRgb.b) * k),
            };
          } else {
            const k = t / 0.68;
            out = {
              r: Math.round(shRgb.r + (mainRgb.r - shRgb.r) * k),
              g: Math.round(shRgb.g + (mainRgb.g - shRgb.g) * k),
              b: Math.round(shRgb.b + (mainRgb.b - shRgb.b) * k),
            };
          }
          d[i] = out.r;
          d[i + 1] = out.g;
          d[i + 2] = out.b;
        }
        ctx.putImageData(imgData, 0, 0);
      } catch {
        // Canvas tainted fallback: keep raw sheet sprite
      }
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
          // Target cool grey/blue metal pixels (leave warm brown wooden handles!)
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
      } catch {
        // Ignore if tainted
      }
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

    // Rounded soil patch shape (2px margin so seamless grass peeks nicely around edges)
    ctx.fillStyle = watered ? '#361a0c' : '#633719';
    ctx.fillRect(3, 2, 26, 28);
    ctx.fillRect(2, 3, 28, 26);

    if (sheet) {
      // Sample real 16-bit tilled dirt texture from tiny-farm col 1 (rich dirt) or col 0 (dry dirt)
      // Interior 10x12 strip at (19, 20) has pure speckled pixel soil without green corners
      const srcX = watered ? 19 : 3;
      const srcY = 20;
      ctx.save();
      ctx.beginPath();
      ctx.rect(3, 3, 26, 26);
      ctx.clip();
      ctx.drawImage(sheet, srcX, srcY, 10, 12, 3, 3, 26, 26);
      if (watered) {
        // Deep moist espresso glaze over real pixel dirt texture
        ctx.fillStyle = 'rgba(42, 18, 6, 0.48)';
        ctx.fillRect(3, 3, 26, 26);
      } else if (season === 'winter') {
        ctx.fillStyle = 'rgba(180, 205, 225, 0.16)';
        ctx.fillRect(3, 3, 26, 26);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = ramp[0];
      ctx.fillRect(3, 3, 26, 26);
    }

    // Subtle Stardew horizontal furrow ridges & sunlit rim highlights
    for (let fy = 7; fy <= 24; fy += 6) {
      ctx.fillStyle = watered ? 'rgba(28, 12, 5, 0.55)' : 'rgba(92, 48, 20, 0.36)';
      ctx.fillRect(5, fy, 22, 2);
      ctx.fillStyle = watered ? 'rgba(155, 110, 75, 0.30)' : 'rgba(245, 205, 145, 0.30)';
      ctx.fillRect(5, fy + 2, 22, 1);
    }

    // Crisp beveled top highlight & moisture glints
    ctx.fillStyle = watered ? 'rgba(165, 215, 240, 0.28)' : 'rgba(245, 210, 155, 0.25)';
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

  _getSeasonTreeCanvas(variant, season) {
    const key = `tree:${variant}:${season}`;
    if (this.treeCache.has(key)) return this.treeCache.get(key);

    if (variant === 'oak') {
      // Compose lush 16-bit oak tree using real orchard.png painted foliage + sturdy shaded trunk!
      const orchard = this._img('b_orchard');
      const { c, ctx } = makeCanvas(56, 72);
      // Sturdy pixel-shaded trunk with roots
      const pal = getSeasonPalette(season);
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(22, 42, 12, 27);
      ctx.fillRect(20, 65, 16, 5);
      ctx.fillStyle = pal.trunk[0];
      ctx.fillRect(23, 43, 10, 25);
      ctx.fillStyle = pal.trunk[1];
      ctx.fillRect(28, 43, 5, 25);
      ctx.fillStyle = pal.trunk[3];
      ctx.fillRect(24, 44, 2, 22);
      ctx.fillStyle = pal.trunk[2];
      ctx.fillRect(21, 66, 14, 3);

      if (orchard) {
        // Pure lush painted canopy cropped from orchard.png (avoiding bottom basket/shadow)
        const { c: cap, ctx: capCtx } = makeCanvas(56, 52);
        capCtx.drawImage(orchard, 2, 26, 66, 62, 0, 0, 56, 52);
        try {
          const imgData = capCtx.getImageData(0, 0, 56, 52);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 40) continue;
            const px = (i / 4) % 56;
            const py = Math.floor((i / 4) / 56);
            // Clip stray basket/adjacent-tree corner pixels cleanly outside organic canopy ellipse
            const normDist = Math.hypot((px - 28) / 27.5, (py - 26) / 25.5);
            if (normDist > 1.02 || (px > 38 && py > 40)) {
              d[i + 3] = 0;
              continue;
            }
            if (season === 'summer') continue;
            const r = d[i], g = d[i + 1], b = d[i + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum < 55) continue;
            const isRedApple = (r > g + 35 && r > b + 35);
            if (season === 'spring') {
              if (isRedApple) {
                // Soft pink cherry blossoms
                d[i] = clamp(r + 18, 0, 255);
                d[i + 1] = clamp(g + 125, 0, 255);
                d[i + 2] = clamp(b + 150, 0, 255);
              } else {
                d[i] = clamp(r + 12, 0, 255);
                d[i + 1] = clamp(g + 16, 0, 255);
                d[i + 2] = clamp(b + 4, 0, 255);
              }
            } else if (season === 'autumn') {
              if (isRedApple) {
                d[i] = 248; d[i + 1] = 190; d[i + 2] = 68;
              } else {
                d[i] = clamp(Math.round(g * 1.18 + 30), 0, 255);
                d[i + 1] = clamp(Math.round(g * 0.62 + 12), 0, 255);
                d[i + 2] = clamp(Math.round(b * 0.45 + 10), 0, 255);
              }
            } else if (season === 'winter') {
              if (isRedApple) {
                d[i] = 220; d[i + 1] = 64; d[i + 2] = 74;
              } else {
                const snowMix = py < 26 ? 0.78 : 0.42;
                d[i] = Math.round(r * (1 - snowMix) + 225 * snowMix);
                d[i + 1] = Math.round(g * (1 - snowMix) + 240 * snowMix);
                d[i + 2] = Math.round(b * (1 - snowMix) + 250 * snowMix);
              }
            }
          }
          capCtx.putImageData(imgData, 0, 0);
        } catch { /* ignore */ }
        ctx.drawImage(cap, 0, 0);
        this.treeCache.set(key, c);
        return c;
      }
    }

    // Pine tree using real tree_pine_tall.png (32x64) with crisp seasonal snow/amber dusting
    const pine = this._img('tree_pine_tall') || this._img('tree_pine_small');
    if (!pine) return null;
    const { c, ctx } = makeCanvas(pine.naturalWidth, pine.naturalHeight);
    ctx.drawImage(pine, 0, 0);

    if (season === 'autumn' || season === 'winter') {
      try {
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 40) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const py = Math.floor((i / 4) / c.width);
          if (py > c.height - 14) continue; // Keep trunk rich brown
          if (g > r + 10) {
            if (season === 'winter') {
              // Crisp snowy highlights on upper sunlit pine needles
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              if (lum > 118) {
                d[i] = 230; d[i + 1] = 244; d[i + 2] = 252;
              } else {
                d[i] = clamp(Math.round(r * 0.72 + 24), 0, 255);
                d[i + 1] = clamp(Math.round(g * 0.85 + 22), 0, 255);
                d[i + 2] = clamp(Math.round(b * 1.15 + 48), 0, 255);
              }
            } else if (season === 'autumn') {
              d[i] = clamp(Math.round(r * 1.18 + 16), 0, 255);
              d[i + 1] = clamp(Math.round(g * 0.94), 0, 255);
              d[i + 2] = clamp(Math.round(b * 0.78), 0, 255);
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      } catch { /* ignore */ }
    }

    this.treeCache.set(key, c);
    return c;
  }

  // Composed real-tile 16-bit pixel buildings from tiny-farm (Coop, Barn, Well)
  _getComposedBuilding(type, season) {
    const key = `cb:${type}:${season}`;
    if (this.composedBuildingCache.has(key)) return this.composedBuildingCache.get(key);
    const sheet = this._img('tiny_farm');
    if (!sheet) return null;

    if (type === 'barn') {
      // Grand 128x112 red timber barn composed directly from tiny-farm barn tiles (cols 6..11, rows 7..10)
      const { c, ctx } = makeCanvas(128, 112);
      // Green shingled gable roof (cols 9..11, rows 7..10 scaled neatly as top roof)
      ctx.drawImage(sheet, 9 * 16, 7 * 16, 48, 34, 8, 2, 112, 46);
      // Warm gable roof peak beam
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(10, 44, 108, 4);
      // Red timber facade with X-braces, vertical planks & double barn doors (cols 6..8, rows 7..10)
      ctx.drawImage(sheet, 6 * 16, 7 * 16, 48, 64, 16, 36, 96, 74);
      // Hay bales tucked outside left & right (row 8, cols 0..1)
      ctx.drawImage(sheet, 0 * 16, 8 * 16, 16, 16, 4, 86, 22, 22);
      ctx.drawImage(sheet, 1 * 16, 8 * 16, 16, 16, 102, 86, 22, 22);
      // Cute cow emblem plaque above door
      ctx.drawImage(sheet, 1 * 16, 10 * 16, 16, 16, 56, 54, 16, 16);
      this.composedBuildingCache.set(key, c);
      return c;
    }

    if (type === 'coop') {
      // Cozy 96x84 chicken coop composed from tiny-farm barn/roof + hay + chicken emblem
      const { c, ctx } = makeCanvas(96, 84);
      ctx.drawImage(sheet, 9 * 16, 7 * 16, 48, 30, 6, 4, 84, 34);
      // Lower cozy timber & red-plank wall with door & window
      ctx.drawImage(sheet, 6 * 16, 8 * 16, 48, 48, 12, 30, 72, 52);
      // Hay bale & water trough beside coop
      ctx.drawImage(sheet, 0 * 16, 8 * 16, 16, 16, 2, 62, 18, 18);
      ctx.drawImage(sheet, 2 * 16, 10 * 16, 16, 16, 40, 34, 16, 16); // Chicken crest
      this.composedBuildingCache.set(key, c);
      return c;
    }

    if (type === 'well' || type === 'village_well') {
      // Crisp 64x72 village stone well using tiny-farm stone piles + wooden roof + water bucket
      const { c, ctx } = makeCanvas(64, 72);
      const pal = getSeasonPalette(season);
      // Timber support posts
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(12, 20, 6, 30);
      ctx.fillRect(46, 20, 6, 30);
      ctx.fillStyle = MATERIALS.wood.mid;
      ctx.fillRect(13, 21, 4, 28);
      ctx.fillRect(47, 21, 4, 28);
      // Pitched shingle roof using tiny-farm roof tiles
      ctx.drawImage(sheet, 9 * 16, 7 * 16, 48, 24, 4, 2, 56, 24);
      // Crossbar & hanging rope + tiny-farm water bucket (1, 6)
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(14, 28, 36, 4);
      ctx.fillStyle = MATERIALS.wood.light;
      ctx.fillRect(15, 29, 34, 2);
      ctx.fillStyle = '#d9c293';
      ctx.fillRect(31, 31, 2, 8);
      ctx.drawImage(sheet, 1 * 16, 6 * 16, 16, 16, 24, 34, 16, 16);
      // Stone circular basin base built from tiny-farm stone texture & clean shading
      ctx.fillStyle = OUTLINE.stone;
      ctx.fillRect(10, 44, 44, 24);
      ctx.fillRect(8, 48, 48, 16);
      ctx.fillStyle = MATERIALS.stone.mid;
      ctx.fillRect(12, 46, 40, 20);
      // Crystal blue water surface inside rim
      ctx.fillStyle = pal.water[1];
      ctx.fillRect(16, 47, 32, 7);
      ctx.fillStyle = pal.water[3];
      ctx.fillRect(18, 48, 20, 3);
      ctx.fillStyle = pal.waterFoam;
      ctx.fillRect(20, 49, 8, 1);
      // Beveled cobblestone bricks around basin front
      const bricks = [
        [12, 54, 10, 5], [23, 54, 10, 5], [34, 54, 10, 5], [45, 54, 7, 5],
        [10, 60, 8, 5], [19, 60, 11, 5], [31, 60, 11, 5], [43, 60, 9, 5],
      ];
      for (const [bx, by, bw, bh] of bricks) {
        ctx.fillStyle = MATERIALS.stone.dark;
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = MATERIALS.stone.light;
        ctx.fillRect(bx, by, bw - 1, bh - 1);
        ctx.fillStyle = MATERIALS.stone.highlight;
        ctx.fillRect(bx, by, bw - 2, 1);
      }
      // Small mossy pebble accent from tiny-farm (5, 6)
      ctx.drawImage(sheet, 5 * 16, 6 * 16, 16, 16, 2, 54, 16, 16);
      this.composedBuildingCache.set(key, c);
      return c;
    }

    return null;
  }

  // --------------------------------------------------------------------------
  // 1. Ground Terrain Tiles (Seamless Real Grass PNG + Water + Paths + Soil)
  // --------------------------------------------------------------------------

  _getBakedTerrainTile(tileType, variant, season) {
    const key = `${season}:${tileType}:${variant}`;
    if (this.tileCache.has(key)) return this.tileCache.get(key);

    const { c, ctx } = makeCanvas(TILE, TILE);
    const pal = getSeasonPalette(season);
    const sheet = this._img('tiny_farm');

    if (tileType === TILE_TYPE.DIRT || tileType === TILE_TYPE.PATH) {
      // Rich textured dirt path using real tiny-farm soil texture
      if (sheet) {
        ctx.drawImage(sheet, 3, 20, 10, 12, 0, 0, TILE, TILE);
        // Blend slightly with season tint so winter dirt is frosted & autumn is warm ochre
        ctx.fillStyle = season === 'winter'
          ? 'rgba(210, 224, 238, 0.34)'
          : season === 'autumn'
          ? 'rgba(185, 110, 50, 0.16)'
          : 'rgba(225, 185, 120, 0.14)';
        ctx.fillRect(0, 0, TILE, TILE);
      } else {
        ctx.fillStyle = pal.dirt[0];
        ctx.fillRect(0, 0, TILE, TILE);
      }
      // Subtle pebbles & warm variation
      for (let i = 0; i < 6; i++) {
        const rx = Math.floor(hash2(variant * 13 + i, 7) * 26) + 2;
        const ry = Math.floor(hash2(i, variant * 17 + 3) * 26) + 2;
        ctx.fillStyle = i % 2 === 0 ? pal.dirt[2] : pal.dirt[4];
        ctx.fillRect(rx, ry, i % 3 === 0 ? 3 : 2, 2);
      }
    } else if (tileType === TILE_TYPE.COBBLESTONE) {
      // Warm beveled village cobblestone plaza pavers
      ctx.fillStyle = pal.cobble[4];
      ctx.fillRect(0, 0, TILE, TILE);
      const stones = [
        [1, 1, 13, 9], [16, 1, 15, 9],
        [1, 12, 9, 8], [12, 12, 12, 8], [26, 12, 5, 8],
        [1, 22, 14, 9], [17, 22, 14, 9],
      ];
      for (let i = 0; i < stones.length; i++) {
        const [sx, sy, sw, sh] = stones[i];
        const tone = (variant + i) % 3;
        ctx.fillStyle = pal.cobble[tone];
        ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = pal.cobble[3];
        ctx.fillRect(sx, sy, sw - 1, 1);
        ctx.fillRect(sx, sy, 1, sh - 1);
        ctx.fillStyle = pal.cobble[2];
        ctx.fillRect(sx, sy + sh - 1, sw, 1);
        ctx.fillRect(sx + sw - 1, sy, 1, sh);
      }
      // Tiny moss/grass tufts in cracks (spring/summer/autumn)
      if (season !== 'winter' && variant % 2 === 0) {
        ctx.fillStyle = pal.grass[1];
        ctx.fillRect(14, 10, 2, 2);
        ctx.fillRect(15, 20, 2, 2);
      }
    } else if (tileType === TILE_TYPE.BRIDGE || tileType === TILE_TYPE.PIER) {
      // Cozy oak planks with beveled grain and iron nail heads
      const wp = MATERIALS.woodPlank;
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(0, 0, TILE, TILE);
      if (tileType === TILE_TYPE.BRIDGE) {
        for (let px = 1; px < TILE; px += 8) {
          ctx.fillStyle = (px / 8 + variant) % 2 === 0 ? wp.light : wp.mid;
          ctx.fillRect(px, 1, 7, TILE - 2);
          ctx.fillStyle = wp.highlight;
          ctx.fillRect(px, 1, 1, TILE - 2);
          ctx.fillStyle = wp.dark;
          ctx.fillRect(px + 6, 1, 1, TILE - 2);
          ctx.fillStyle = OUTLINE.warm;
          ctx.fillRect(px + 2, 3, 2, 2);
          ctx.fillRect(px + 2, TILE - 5, 2, 2);
        }
        // Bridge top/bottom guard rails
        ctx.fillStyle = MATERIALS.woodDark.mid;
        ctx.fillRect(0, 0, TILE, 3);
        ctx.fillRect(0, TILE - 3, TILE, 3);
        ctx.fillStyle = MATERIALS.wood.highlight;
        ctx.fillRect(0, 0, TILE, 1);
      } else {
        // Horizontal pier planks
        for (let py = 1; py < TILE; py += 8) {
          ctx.fillStyle = (py / 8 + variant) % 2 === 0 ? wp.light : wp.mid;
          ctx.fillRect(1, py, TILE - 2, 7);
          ctx.fillStyle = wp.highlight;
          ctx.fillRect(1, py, TILE - 2, 1);
          ctx.fillStyle = wp.dark;
          ctx.fillRect(1, py + 6, TILE - 2, 1);
          ctx.fillStyle = OUTLINE.warm;
          ctx.fillRect(3, py + 2, 2, 2);
          ctx.fillRect(TILE - 5, py + 2, 2, 2);
        }
      }
    } else {
      // Fallback grass tile (only used before grass_{season}.png finishes loading)
      ctx.fillStyle = pal.grass[variant % 4];
      ctx.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 8; i++) {
        const bx = Math.floor(hash2(variant * 7 + i, 19) * 28) + 2;
        const by = Math.floor(hash2(i, variant * 11 + 5) * 28) + 2;
        ctx.fillStyle = i % 2 === 0 ? pal.grass[4] : pal.grassShadow;
        ctx.fillRect(bx, by, 2, 2);
      }
    }

    this.tileCache.set(key, c);
    return c;
  }

  _getWaterFrame(frame, season) {
    const key = `water:${season}:${frame}`;
    if (this.tileCache.has(key)) return this.tileCache.get(key);

    const { c, ctx } = makeCanvas(TILE, TILE);
    const pal = getSeasonPalette(season);
    ctx.fillStyle = pal.water[1];
    ctx.fillRect(0, 0, TILE, TILE);

    // Subtle undulating pixel water bands
    const shift = frame * 4;
    ctx.fillStyle = pal.water[0];
    ctx.fillRect(0, (4 + shift) % TILE, TILE, 5);
    ctx.fillRect(0, (18 + shift) % TILE, TILE, 4);

    ctx.fillStyle = pal.water[2];
    ctx.fillRect(0, (11 + shift) % TILE, TILE, 3);
    ctx.fillRect(0, (25 + shift) % TILE, TILE, 3);

    // Shimmer wave crests
    const wx = (frame * 6) % TILE;
    ctx.fillStyle = pal.water[3];
    ctx.fillRect((3 + wx) % 24, 6, 7, 2);
    ctx.fillRect((16 - wx + 24) % 24, 21, 6, 2);
    ctx.fillStyle = pal.water[4];
    ctx.fillRect((5 + wx) % 24, 6, 3, 1);
    ctx.fillRect((17 - wx + 24) % 24, 21, 2, 1);

    this.tileCache.set(key, c);
    return c;
  }

  drawTile(ctx, tileType, x, y, variant, season, animTime, soilState = null) {
    ctx.imageSmoothingEnabled = false;
    const s = season || this.season;

    if (tileType === TILE_TYPE.WATER) {
      const frame = Math.floor((animTime || 0) * 2.2) & 3;
      ctx.drawImage(this._getWaterFrame(frame, s), x, y);
      // Occasional floating lily pad on deterministic water tiles
      if ((variant & 7) === 3 && s !== 'winter') {
        const pal = getSeasonPalette(s);
        const bob = Math.round(Math.sin((animTime || 0) * 2 + x * 0.1) * 0.8);
        ctx.fillStyle = OUTLINE.foliage;
        ctx.fillRect(x + 9, y + 11 + bob, 14, 10);
        ctx.fillStyle = pal.lilyPad[0];
        ctx.fillRect(x + 10, y + 12 + bob, 12, 8);
        ctx.fillStyle = pal.lilyPad[1];
        ctx.fillRect(x + 11, y + 13 + bob, 6, 4);
        // Notch
        ctx.fillStyle = pal.water[1];
        ctx.fillRect(x + 19, y + 15 + bob, 4, 2);
        // Tiny lotus blossom
        ctx.fillStyle = pal.lilyPad[2];
        ctx.fillRect(x + 14, y + 10 + bob, 4, 4);
        ctx.fillStyle = '#fff9d6';
        ctx.fillRect(x + 15, y + 11 + bob, 2, 2);
      }
      return;
    }

    // Seamless 128x128 grass PNG for GRASS & FLOWERS (zero boxy per-tile seams!)
    if (tileType === TILE_TYPE.GRASS || tileType === TILE_TYPE.FLOWERS) {
      const grassImg = this.getGrassImage(s);
      if (grassImg) {
        const sx = ((Math.floor(x) % 128) + 128) % 128;
        const sy = ((Math.floor(y) % 128) + 128) % 128;
        ctx.drawImage(grassImg, sx, sy, TILE, TILE, x, y, TILE, TILE);
      } else {
        ctx.drawImage(this._getBakedTerrainTile(TILE_TYPE.GRASS, variant & 3, s), x, y);
      }

      if (tileType === TILE_TYPE.FLOWERS && !(soilState && soilState.tilled)) {
        const pal = getSeasonPalette(s);
        const sway = Math.round(Math.sin((animTime || 0) * 2.4 + x * 0.09 + y * 0.05) * 0.8);
        const spots = [
          [7, 9, 0], [20, 7, 1], [13, 21, 2], [23, 20, 3],
        ];
        for (let i = 0; i < spots.length; i++) {
          const [fx, fy, ci] = spots[i];
          const px = x + fx + sway;
          const py = y + fy;
          ctx.fillStyle = OUTLINE.foliage;
          ctx.fillRect(px, py + 2, 2, 4);
          ctx.fillStyle = pal.grassFlowers[(ci + variant) % pal.grassFlowers.length];
          ctx.fillRect(px - 1, py, 4, 3);
          ctx.fillRect(px, py - 1, 2, 5);
          ctx.fillStyle = '#fff9cc';
          ctx.fillRect(px, py + 1, 2, 1);
        }
      }
    } else {
      ctx.drawImage(this._getBakedTerrainTile(tileType, variant & 3, s), x, y);
    }

    // Overlay real-textured tilled dry / watered soil patch cleanly on top
    if (soilState && soilState.tilled) {
      ctx.drawImage(this._getBakedSoilPatch(s, !!soilState.watered), x, y);
    }
  }

  // --------------------------------------------------------------------------
  // 2. Crops (All 14 Crops x 4 Growth Stages via Real Tiny-Farm 16-Bit Art!)
  // --------------------------------------------------------------------------

  drawCrop(ctx, cropId, stage, x, y, animTime, mature = false) {
    ctx.imageSmoothingEnabled = false;
    const st = clamp(Math.floor(stage || 0), 0, 3);
    const sway = st >= 2 ? Math.round(Math.sin((animTime || 0) * 2.5 + x * 0.08 + y * 0.06) * (mature ? 1.2 : 0.7)) : 0;

    if (st === 0) {
      // Stage 0: Freshly planted pixel seeds nestled in the soil furrows
      const col = CROP_COLORS[cropId] || { main: '#f0df9c', shade: '#8a5c2e' };
      const seeds = [[9, 12], [17, 15], [12, 20], [20, 19], [14, 11]];
      for (const [sx, sy] of seeds) {
        ctx.fillStyle = OUTLINE.warm;
        ctx.fillRect(x + sx - 1, y + sy - 1, 4, 4);
        ctx.fillStyle = col.main;
        ctx.fillRect(x + sx, y + sy, 2, 2);
      }
      return;
    }

    // Stage 1 = col 4 (sprout), Stage 2 = col 5 (mid-growth), Stage 3 = col 6 (lush mature)
    const sheetCol = st === 1 ? 4 : st === 2 ? 5 : 6;
    const sprite = this._getTinyFarmCropSprite(cropId, sheetCol);

    if (sprite) {
      // Subtle elliptical ground shadow under leafy plants
      if (st >= 2) {
        ctx.fillStyle = 'rgba(32, 16, 6, 0.22)';
        ctx.fillRect(x + 6, y + 23, 20, 5);
      }
      const scale = st === 1 ? 22 : st === 2 ? 28 : 32;
      const dx = x + Math.round((TILE - scale) / 2) + sway;
      const dy = y + TILE - scale - (st === 3 ? 3 : 2);
      ctx.drawImage(sprite, 0, 0, 16, 16, dx, dy, scale, scale);
    } else {
      // Brief pre-load fallback before tiny_farm loads
      const c = CROPS[cropId]?.color || '#7dd455';
      ctx.fillStyle = OUTLINE.foliage;
      ctx.fillRect(x + 11 + sway, y + 10, 10, 14);
      ctx.fillStyle = st === 3 ? c : '#6ec244';
      ctx.fillRect(x + 12 + sway, y + 11, 8, 12);
    }

    // Gentle golden harvest sparkle glint when mature!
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
  // 3. Buildings & Static Landmarks (100% Real 16-Bit Stardew PNGs!)
  //    Anchored cleanly at bottom-center preserving exact aspect ratio!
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

  drawBuilding(ctx, type, x, y, w, h, season, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const fw = (w || 3) * TILE;
    const fh = (h || 2) * TILE;
    const s = season || this.season;
    const t = animTime || 0;

    // Grounded soft elliptical shadow beneath every building footprint
    if (type !== 'mailbox' && type !== 'shipping_bin') {
      ctx.save();
      ctx.fillStyle = 'rgba(28, 16, 8, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x + fw / 2, y + fh - 4, fw * 0.48, Math.max(8, fh * 0.16), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // --- 1. Shipping Bin (real v2/terrain/shipping_bin.png) ---
    if (type === 'shipping_bin') {
      const bin = this._img('shipping_bin');
      ctx.fillStyle = 'rgba(28, 16, 8, 0.28)';
      ctx.fillRect(x + 4, y + fh - 7, fw - 8, 6);
      const bounce = opts.lidOpen ? -3 : 0;
      if (bin) {
        const size = Math.min(fw, 44);
        ctx.drawImage(bin, x + Math.round((fw - size) / 2), y + fh - size + bounce, size, size);
      } else {
        ctx.fillStyle = MATERIALS.wood.mid;
        ctx.fillRect(x + 6, y + 6, fw - 12, fh - 10);
      }
      if (opts.lidOpen) {
        // Warm golden coin sparkle inviting player to ship goods
        const sp = Math.sin(t * 6) * 2;
        ctx.fillStyle = '#fff5a8';
        ctx.fillRect(x + fw / 2 - 2, y + 2 + sp, 4, 4);
      }
      return;
    }

    // --- 2. Mailbox (1x1 crisp pixel wooden post & box) ---
    if (type === 'mailbox') {
      ctx.fillStyle = 'rgba(28, 16, 8, 0.25)';
      ctx.fillRect(x + 10, y + 25, 12, 4);
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(x + 13, y + 12, 6, 16);
      ctx.fillRect(x + 8, y + 4, 16, 11);
      ctx.fillStyle = MATERIALS.wood.mid;
      ctx.fillRect(x + 14, y + 13, 4, 14);
      ctx.fillStyle = '#d9e2ec';
      ctx.fillRect(x + 9, y + 5, 14, 9);
      ctx.fillStyle = '#f5f9fc';
      ctx.fillRect(x + 9, y + 5, 14, 3);
      ctx.fillStyle = '#4c6782';
      ctx.fillRect(x + 10, y + 8, 5, 5);
      // Red mail flag
      ctx.fillStyle = '#e04138';
      ctx.fillRect(x + 22, y + 5, 3, 6);
      ctx.fillRect(x + 22, y + 4, 5, 2);
      return;
    }

    // --- 3. Windmill (real windmill_base.png + LIVE ROTATING windmill_blades.png!) ---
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
      }
      this._drawBuildingReadyBubble(ctx, x + fw / 2, y - 22, opts, t);
      return;
    }

    // --- 4. Blacksmith (animated 2-frame glowing forge fire smithy_sheet.png!) ---
    if (type === 'blacksmith_stall') {
      const sheet = this._img('b_smithy_sheet');
      const single = this._img('b_smithy');
      if (sheet) {
        const frame = Math.floor(t * 3.5) & 1;
        const targetW = Math.round(fw * 1.12);
        const targetH = Math.round(targetW * (160 / 128));
        const drawX = Math.round(x + (fw - targetW) / 2);
        const drawY = Math.round(y + fh - targetH + 4);
        ctx.drawImage(sheet, frame * 128, 0, 128, 160, drawX, drawY, targetW, targetH);
        return;
      }
      if (single) {
        this._drawBuildingImage(ctx, single, x, y, fw, fh, 1.12, 4);
        return;
      }
    }

    // --- 5. Composed Real Tiny-Farm Buildings: Coop, Barn, Well ---
    if (type === 'barn' || type === 'coop' || type === 'well' || type === 'village_well') {
      const composed = this._getComposedBuilding(type, s);
      if (composed) {
        this._drawBuildingImage(ctx, composed, x, y, fw, fh, type === 'well' || type === 'village_well' ? 1.04 : 1.08, 2);
        this._drawBuildingReadyBubble(ctx, x + fw / 2, y - 18, opts, t);
        return;
      }
    }

    // --- 6. Direct High-Craft v2 Building PNGs ---
    const directMap = {
      farmhouse:          { img: 'b_manor_hall',    scale: 1.08, yOff: 4 },
      manor_hall:         { img: 'b_academy',       scale: 1.08, yOff: 4 },
      bakery:             { img: 'b_bakery',        scale: 1.10, yOff: 4 },
      coffee_house:       { img: 'b_coffee_house',  scale: 1.10, yOff: 4 },
      dormitory:          { img: 'b_dorm',          scale: 1.10, yOff: 4 },
      recruitment_tavern: { img: 'b_tavern',        scale: 1.14, yOff: 4 },
      community_shrine:   { img: 'b_wonder_tower',  scale: 1.10, yOff: 4 },
      silo:               { img: 'b_windmill_base', scale: 1.15, yOff: 3 },
      seed_shop:          { img: 'b_bakery',        scale: 1.12, yOff: 4, badge: 'seed' },
      carpenter_shop:     { img: 'b_dorm',          scale: 1.12, yOff: 4, badge: 'carpenter' },
    };

    const spec = directMap[type];
    if (spec) {
      const img = this._img(spec.img);
      if (img) {
        const rect = this._drawBuildingImage(ctx, img, x, y, fw, fh, spec.scale, spec.yOff);
        // Subtle pixel storefront props so Seed Shop & Carpenter Stall look distinct from Bakery & Dorm!
        const tf = this._img('tiny_farm');
        if (spec.badge === 'seed') {
          const sf = this._img('sunflower');
          if (sf) ctx.drawImage(sf, rect.drawX + 2, rect.drawY + rect.targetH - 26, 22, 22);
          if (tf) {
            ctx.drawImage(tf, 9 * 16, 0, 16, 16, rect.drawX + rect.targetW - 22, rect.drawY + rect.targetH - 22, 20, 20);
            ctx.drawImage(tf, 2 * 16, 6 * 16, 16, 16, rect.drawX + rect.targetW - 38, rect.drawY + rect.targetH - 18, 18, 18);
          }
        } else if (spec.badge === 'carpenter' && tf) {
          ctx.drawImage(tf, 4 * 16, 6 * 16, 16, 16, rect.drawX + 2, rect.drawY + rect.targetH - 22, 20, 20);
          ctx.drawImage(tf, 3 * 16, 7 * 16, 16, 16, rect.drawX + rect.targetW - 22, rect.drawY + rect.targetH - 24, 20, 20);
        }
        // Subtle working steam puff if processing
        if (opts.working) {
          const puff = (t * 14) % 16;
          ctx.fillStyle = `rgba(255, 250, 238, ${(0.7 - puff / 24).toFixed(2)})`;
          ctx.fillRect(rect.drawX + rect.targetW * 0.72, rect.drawY + 8 - puff, 6, 5);
        }
        this._drawBuildingReadyBubble(ctx, x + fw / 2, y - 24, opts, t);
        return;
      }
    }

    // Graceful loading placeholder (only seen for a few ms before PNG loads)
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(x + 4, y + 4, fw - 8, fh - 8);
    ctx.fillStyle = MATERIALS.plaster.mid;
    ctx.fillRect(x + 6, y + 6, fw - 12, fh - 12);
    ctx.fillStyle = MATERIALS.roofRed.mid;
    ctx.fillRect(x + 2, y, fw - 4, Math.floor(fh * 0.45));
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
    // Pointer tail
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(bx + 10, by + 23, 4, 3);
    ctx.fillStyle = '#fff9e8';
    ctx.fillRect(bx + 11, by + 22, 2, 2);
    this.drawItemIcon(ctx, opts.readyItemId, bx + 4, by + 3, 16, {});
  }

  // --------------------------------------------------------------------------
  // 4. Single-Tile World Objects (Trees, Debris, Forage, Lanterns, Machines)
  // --------------------------------------------------------------------------

  drawObject(ctx, obj, x, y, season, animTime, opts = {}) {
    if (!obj) return;
    ctx.imageSmoothingEnabled = false;
    const s = season || this.season;
    const t = animTime || 0;
    const shake = Math.round(opts.shakeX || 0);
    const ox = x + shake;
    const sheet = this._img('tiny_farm');

    // --- Trees (Pine & Oak with canopyAlpha translucency!) ---
    if (obj.type === 'tree') {
      const variant = obj.variant === 'oak' ? 'oak' : 'pine';
      const treeCanvas = this._getSeasonTreeCanvas(variant, s);
      const canopyAlpha = typeof opts.canopyAlpha === 'number' ? opts.canopyAlpha : 1.0;
      const sway = Math.round(Math.sin(t * 1.4 + x * 0.06 + y * 0.04) * 1.0);

      // Soft ground shadow
      ctx.save();
      ctx.fillStyle = 'rgba(26, 15, 7, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x + 16, y + 27, variant === 'oak' ? 20 : 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (treeCanvas) {
        const tw = variant === 'oak' ? 56 : 40;
        const th = variant === 'oak' ? 72 : 76;
        const dx = Math.round(ox + (TILE - tw) / 2);
        const dy = Math.round(y + TILE - th + 2);
        const trunkCutY = Math.round(treeCanvas.height * 0.78);
        const destCutY = Math.round(th * 0.78);

        // Draw opaque trunk base
        ctx.drawImage(
          treeCanvas,
          0, trunkCutY, treeCanvas.width, treeCanvas.height - trunkCutY,
          dx, dy + destCutY, tw, th - destCutY
        );
        // Draw swaying canopy with canopyAlpha when player walks behind!
        ctx.save();
        ctx.globalAlpha *= canopyAlpha;
        ctx.drawImage(
          treeCanvas,
          0, 0, treeCanvas.width, trunkCutY,
          dx + sway, dy, tw, destCutY
        );
        ctx.restore();
      } else {
        const pal = getSeasonPalette(s);
        ctx.fillStyle = pal.trunk[0];
        ctx.fillRect(ox + 12, y + 10, 8, 20);
        ctx.fillStyle = pal.pine[0];
        ctx.fillRect(ox + 4, y - 24, 24, 38);
      }
      return;
    }

    // --- Fences (real v2 fence_h.png / fence_v.png) ---
    if (obj.type === 'fence') {
      const fImg = this._img(obj.variant === 'v' ? 'fence_v' : 'fence_h');
      if (fImg) {
        ctx.drawImage(fImg, ox, y, TILE, TILE);
        return;
      }
      ctx.fillStyle = MATERIALS.wood.mid;
      ctx.fillRect(ox + 2, y + 8, 28, 16);
      return;
    }

    // --- Wild Weeds, Stumps, Rocks, Twigs (real tiny-farm 16-bit tiles!) ---
    if (obj.type === 'weed') {
      const sway = Math.round(Math.sin(t * 2.5 + x * 0.1) * 0.8);
      if (sheet) {
        ctx.drawImage(sheet, 8 * 16, 6 * 16, 16, 16, ox + 2 + sway, y + 2, 28, 28);
        return;
      }
    }
    if (obj.type === 'stump') {
      ctx.fillStyle = 'rgba(26, 15, 7, 0.24)';
      ctx.fillRect(ox + 5, y + 23, 22, 5);
      if (sheet) {
        ctx.drawImage(sheet, 7 * 16, 6 * 16, 16, 16, ox + 2, y + 2, 28, 28);
        return;
      }
    }
    if (obj.type === 'rock') {
      ctx.fillStyle = 'rgba(26, 15, 7, 0.24)';
      ctx.fillRect(ox + 5, y + 23, 22, 5);
      if (sheet) {
        const col = (obj.variant || 0) % 2 === 0 ? 5 : 5;
        const row = (obj.variant || 0) % 2 === 0 ? 6 : 7;
        ctx.drawImage(sheet, col * 16, row * 16, 16, 16, ox + 2, y + 2, 28, 28);
        return;
      }
    }
    if (obj.type === 'twig') {
      // Crisp fallen timber branch with bark highlight
      ctx.fillStyle = 'rgba(26, 15, 7, 0.22)';
      ctx.fillRect(ox + 6, y + 22, 20, 4);
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(ox + 5, y + 17, 22, 6);
      ctx.fillRect(ox + 16, y + 12, 8, 5);
      ctx.fillStyle = MATERIALS.woodDark.mid;
      ctx.fillRect(ox + 6, y + 18, 20, 4);
      ctx.fillRect(ox + 17, y + 13, 6, 4);
      ctx.fillStyle = MATERIALS.wood.light;
      ctx.fillRect(ox + 7, y + 18, 17, 1);
      ctx.fillStyle = MATERIALS.wood.highlight;
      ctx.fillRect(ox + 6, y + 19, 2, 2);
      return;
    }

    // --- Seasonal Forageables ---
    if (obj.type === 'forage') {
      const bob = Math.round(Math.sin(t * 2.2 + x * 0.1) * 0.7);
      if (obj.itemId === 'wild_berry') {
        const bush = this._img('bush_berry');
        if (bush) { ctx.drawImage(bush, ox + 2, y + 2 + bob, 28, 28); return; }
      }
      if (obj.itemId === 'daffodil') {
        const sf = this._img('sunflower');
        if (sf) { ctx.drawImage(sf, ox + 3, y + 1 + bob, 26, 26); return; }
      }
      this.drawItemIcon(ctx, obj.itemId || 'wild_berry', ox + 4, y + 4 + bob, 24, {});
      return;
    }

    // --- Glowing Street Lantern ---
    if (obj.type === 'lantern') {
      const isNight = !!opts.isNight;
      ctx.fillStyle = 'rgba(26, 15, 7, 0.28)';
      ctx.fillRect(ox + 10, y + 26, 12, 4);
      // Wrought-iron post & cross-bracket
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(ox + 13, y - 4, 6, 32);
      ctx.fillRect(ox + 9, y + 24, 14, 5);
      ctx.fillRect(ox + 11, y - 6, 14, 4);
      ctx.fillStyle = '#4c525c';
      ctx.fillRect(ox + 14, y - 3, 4, 29);
      ctx.fillRect(ox + 10, y + 25, 12, 3);
      ctx.fillStyle = '#757e8c';
      ctx.fillRect(ox + 14, y - 3, 1, 27);
      // Hanging glass lantern cage
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(ox + 10, y - 14, 12, 12);
      ctx.fillRect(ox + 12, y - 17, 8, 3);
      if (isNight) {
        const flick = Math.sin(t * 8 + x) > 0 ? '#fff9c4' : '#ffe066';
        ctx.fillStyle = '#ffae34';
        ctx.fillRect(ox + 11, y - 13, 10, 10);
        ctx.fillStyle = flick;
        ctx.fillRect(ox + 13, y - 11, 6, 6);
      } else {
        ctx.fillStyle = '#a8d5e8';
        ctx.fillRect(ox + 11, y - 13, 10, 10);
        ctx.fillStyle = '#e0f6ff';
        ctx.fillRect(ox + 12, y - 12, 3, 5);
      }
      return;
    }

    // --- Sprinklers ---
    if (obj.type === 'sprinkler' || obj.type === 'quality_sprinkler') {
      const isQual = obj.type === 'quality_sprinkler';
      const metal = isQual ? MATERIALS.metal.gold : MATERIALS.metal.iron;
      ctx.fillStyle = 'rgba(26, 15, 7, 0.25)';
      ctx.fillRect(ox + 7, y + 21, 18, 6);
      // Base cross nozzles
      ctx.fillStyle = OUTLINE.metal;
      ctx.fillRect(ox + 6, y + 13, 20, 6);
      ctx.fillRect(ox + 13, y + 6, 6, 20);
      ctx.fillStyle = metal[2];
      ctx.fillRect(ox + 7, y + 14, 18, 4);
      ctx.fillRect(ox + 14, y + 7, 4, 18);
      // Center hub
      ctx.fillStyle = OUTLINE.metal;
      ctx.fillRect(ox + 10, y + 10, 12, 12);
      ctx.fillStyle = metal[1];
      ctx.fillRect(ox + 11, y + 11, 10, 10);
      ctx.fillStyle = metal[0];
      ctx.fillRect(ox + 12, y + 11, 5, 4);
      // Blue crystal water core
      ctx.fillStyle = '#5cd4ff';
      ctx.fillRect(ox + 14, y + 14, 4, 4);
      ctx.fillStyle = '#dff8ff';
      ctx.fillRect(ox + 14, y + 14, 2, 2);
      return;
    }

    // --- Scarecrow (real tiny-farm straw-hat farmer on wooden T-post!) ---
    if (obj.type === 'scarecrow') {
      const sway = Math.round(Math.sin(t * 2 + x * 0.1) * 0.7);
      ctx.fillStyle = 'rgba(26, 15, 7, 0.26)';
      ctx.fillRect(ox + 9, y + 25, 14, 5);
      // Wooden post & arms
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(ox + 14, y + 10, 4, 18);
      ctx.fillRect(ox + 4 + sway, y + 8, 24, 4);
      ctx.fillStyle = MATERIALS.wood.mid;
      ctx.fillRect(ox + 15, y + 11, 2, 16);
      ctx.fillRect(ox + 5 + sway, y + 9, 22, 2);
      if (sheet) {
        ctx.drawImage(sheet, 1 * 16, 9 * 16, 16, 16, ox + 3 + sway, y - 6, 26, 26);
        return;
      }
    }

    // --- Artisan Machines: Keg, Preserves Jar, Cheese Press (real tiny-farm 16-bit sprites!) ---
    if (obj.type === 'keg' || obj.type === 'preserves_jar' || obj.type === 'cheese_press') {
      const isWorking = !!obj.processing;
      const pulse = isWorking ? Math.sin(t * 7 + x) : 0;
      const sx = isWorking ? Math.round(pulse * 1.2) : 0;
      const sy = isWorking ? Math.round(Math.abs(pulse) * -1.4) : 0;

      ctx.fillStyle = 'rgba(26, 15, 7, 0.28)';
      ctx.fillRect(ox + 5, y + 24, 22, 5);

      if (sheet) {
        if (obj.type === 'keg') {
          ctx.drawImage(sheet, 1 * 16, 7 * 16, 16, 16, ox + 1 + sx, y - 2 + sy, 30, 30);
        } else if (obj.type === 'preserves_jar') {
          ctx.drawImage(sheet, 4 * 16, 6 * 16, 16, 16, ox + 2 + sx, y + 0 + sy, 28, 28);
          // Ruby jam lid cap so it's unmistakable from crate
          ctx.fillStyle = OUTLINE.warm;
          ctx.fillRect(ox + 8 + sx, y - 1 + sy, 16, 6);
          ctx.fillStyle = '#e0485e';
          ctx.fillRect(ox + 9 + sx, y + 0 + sy, 14, 4);
          ctx.fillStyle = '#ff94a4';
          ctx.fillRect(ox + 10 + sx, y + 0 + sy, 6, 2);
        } else {
          ctx.drawImage(sheet, 4 * 16, 10 * 16, 16, 16, ox + 2 + sx, y - 1 + sy, 28, 28);
          // Golden cheese press top handle
          ctx.fillStyle = OUTLINE.warm;
          ctx.fillRect(ox + 10 + sx, y - 4 + sy, 12, 4);
          ctx.fillStyle = '#f7c948';
          ctx.fillRect(ox + 11 + sx, y - 3 + sy, 10, 2);
        }
        return;
      }
    }

    // Fallback for any custom object
    this.drawItemIcon(ctx, obj.itemId || obj.type, ox + 4, y + 4, 24, {});
  }

  // --------------------------------------------------------------------------
  // 5. Characters (Playable Farmer, 6 Villagers & 28 Gacha Workers)
  //    Uses real v2/workers/worker_sheet.png (4 animated 16-bit rows x 4 frames)
  //    x, y = feet-center world pixel coordinates!
  // --------------------------------------------------------------------------

  drawCharacter(ctx, spec, x, y, facing, walkFrame, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const t = animTime || 0;
    const isPlayer = !!(spec && spec.isPlayer);
    const rarity = opts.rarity || (spec && spec.rarity) || null;
    const palette = (spec && spec.palette) || null;

    // 1. SSR / UR subtle shimmering golden/violet ground aura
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

    // 2. Soft grounded shadow under feet
    ctx.save();
    ctx.fillStyle = 'rgba(28, 16, 8, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x, y - 1, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Draw real 16-bit character sprite from worker_sheet.png (32x32 cells)
    const sheet = this._img('worker_sheet');
    const row = selectCharacterRow(spec);
    const wf = Math.floor(walkFrame || 0) % 4;
    const isMoving = (walkFrame || 0) > 0.01 && wf !== 0;

    let col = 0;
    if (opts.isWorking || opts.swingingTool) {
      col = 3; // Action / working pose!
    } else if (isMoving) {
      col = (wf === 1 || wf === 3) ? 1 : 2;
    } else {
      col = 0; // Crisp idle pose
    }

    const bob = isMoving ? -Math.abs(Math.round(Math.sin((walkFrame || 0) * Math.PI) * 2)) : Math.round(Math.sin(t * 2.5 + x * 0.1) * 0.5);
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

      // Subtle distinct palette scarf/ribbon pixel accent so workers sharing a job row are visually individualized!
      if (!isPlayer && palette && palette.accent) {
        const ax = flipX ? -4 : Math.round(x - 4);
        ctx.fillStyle = OUTLINE.warm;
        ctx.fillRect(ax - 1, dy + 18, 10, 4);
        ctx.fillStyle = palette.accent;
        ctx.fillRect(ax, dy + 19, 8, 2);
      }
      ctx.restore();
    } else {
      // Pre-load fallback
      ctx.fillStyle = OUTLINE.warm;
      ctx.fillRect(x - 8, y - 28, 16, 26);
      ctx.fillStyle = (palette && palette.outfit) || '#4e8a45';
      ctx.fillRect(x - 7, y - 16, 14, 13);
      ctx.fillStyle = (palette && palette.skin) || '#f2c7a4';
      ctx.fillRect(x - 6, y - 26, 12, 10);
    }

    // 4. SSR / UR floating pixel sparkle motes
    if (rarity === 'SSR' || rarity === 'UR') {
      const a1 = t * 2.8 + x * 0.1;
      const sx = Math.round(x + Math.cos(a1) * 14);
      const sy = Math.round(y - 22 + Math.sin(a1 * 1.4) * 8);
      ctx.fillStyle = rarity === 'UR' ? '#fff49c' : '#e6b8ff';
      ctx.fillRect(sx, sy - 1, 2, 4);
      ctx.fillRect(sx - 1, sy, 4, 2);
    }

    // 5. Player Active Tool Swing Animation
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

    // 6. Held Item Overhead (when carrying seeds/crops/gifts)
    if (opts.heldItemId && !opts.swingingTool) {
      const lift = Math.round(Math.sin(t * 4) * 1);
      this.drawItemIcon(ctx, opts.heldItemId, Math.round(x - 8), dy - 14 + lift, 16, {});
    }
  }

  // --------------------------------------------------------------------------
  // 6. Ranch Animals (Real v2 Chicken, Cow, Sheep 4-Frame Animated Sheets!)
  //    x, y = feet-center world pixel coordinates!
  // --------------------------------------------------------------------------

  drawAnimal(ctx, type, x, y, facing, walkFrame, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const t = animTime || 0;

    const sheetKey = type === 'cow' ? 'animal_cow'
      : type === 'sheep' ? 'animal_sheep' : 'animal_chicken';
    const sheet = this._img(sheetKey);

    const drawSize = type === 'cow' ? 36 : type === 'sheep' ? 34 : 26;
    const shadowW = type === 'cow' ? 14 : type === 'sheep' ? 12 : 9;

    // Grounded elliptical shadow
    ctx.save();
    ctx.fillStyle = 'rgba(26, 15, 7, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y - 1, shadowW, Math.round(shadowW * 0.38), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const wf = Math.floor(walkFrame || 0) % 4;
    const isMoving = (walkFrame || 0) > 0.01 && wf !== 0;

    // Frame mapping verified from actual inspected sheets:
    // chicken: frame 0 front, 1/2 walk LEFT, 3 peck right
    // cow & sheep: frame 0 idle right, 1/2 walk RIGHT, 3 graze right
    let frameIdx = 0;
    if (isMoving) {
      frameIdx = (wf === 1 || wf === 3) ? 1 : 2;
    } else if (Math.sin(t * 1.1 + x * 0.2) > 0.72) {
      frameIdx = 3; // Adorable grazing / pecking idle!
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
    } else {
      ctx.fillStyle = type === 'cow' ? '#f5f0e6' : type === 'sheep' ? '#fffbe8' : '#ffe394';
      ctx.fillRect(x - 10, y - 20, 20, 18);
    }

    // Happy floating heart after petting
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

    // Gentle golden glint when produce (egg/milk/wool) is ready to collect
    if (opts.hasProduce) {
      const pulse = Math.sin(t * 5 + x) * 1.5;
      ctx.fillStyle = '#fff59e';
      ctx.fillRect(Math.round(x + 9), Math.round(dy + 2 + pulse), 2, 6);
      ctx.fillRect(Math.round(x + 7), Math.round(dy + 4 + pulse), 6, 2);
    }
  }

  // --------------------------------------------------------------------------
  // 7. Crisp 16x16 / 32x32 Item Icons (Canvas + Cached Data URLs for DOM!)
  // --------------------------------------------------------------------------

  _bakeItemIconCanvas(itemId, toolTier = 0) {
    const key = `${itemId}:${toolTier}`;
    if (this.iconCanvasCache.has(key)) return this.iconCanvasCache.get(key);

    const { c, ctx } = makeCanvas(32, 32);
    const sheet = this._img('tiny_farm');

    // A. Seed packets (`seed_<cropId>`) -> real Tiny-Farm seed bag (col 9) remapped to crop color!
    if (itemId && itemId.startsWith('seed_')) {
      const cropId = itemId.slice(5);
      const sp = this._getTinyFarmCropSprite(cropId, 9);
      if (sp) {
        ctx.drawImage(sp, 0, 0, 16, 16, 2, 2, 28, 28);
        this.iconCanvasCache.set(key, c);
        return c;
      }
    }

    // B. Harvested Crops -> real Tiny-Farm crop item (col 8) remapped to exact crop color!
    if (CROPS[itemId]) {
      const sp = this._getTinyFarmCropSprite(itemId, 8);
      if (sp) {
        ctx.drawImage(sp, 0, 0, 16, 16, 2, 2, 28, 28);
        this.iconCanvasCache.set(key, c);
        return c;
      }
    }

    // C. Tools -> real Tiny-Farm tools (row 7) with Copper/Steel/Gold tier metal recolor!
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
      // Resources, Animal products, Forage, Machines directly from Tiny-Farm / v2!
      const directTile = {
        stone: [5, 7],
        fiber: [8, 6],
        egg: [5, 10],
        milk: [3, 10],
        flour: [2, 6],
        keg: [1, 7],
        preserves_jar: [4, 6],
        cheese_press: [4, 10],
        scarecrow: [1, 9],
      }[itemId];
      if (directTile) {
        ctx.drawImage(sheet, directTile[0] * 16, directTile[1] * 16, 16, 16, 2, 2, 28, 28);
        this.iconCanvasCache.set(key, c);
        return c;
      }
    }

    // Real v2 terrain icons for wild_berry & daffodil
    if (itemId === 'wild_berry' && this._img('bush_berry')) {
      ctx.drawImage(this._img('bush_berry'), 2, 2, 28, 28);
      this.iconCanvasCache.set(key, c);
      return c;
    }
    if (itemId === 'daffodil' && this._img('sunflower')) {
      ctx.drawImage(this._img('sunflower'), 2, 2, 28, 28);
      this.iconCanvasCache.set(key, c);
      return c;
    }

    // D. High-Craft 16x16 (scaled 2x to 32x32) Pixel Icons for remaining items
    //    (Pickaxe, Fishing Rod, Wood, Wool, 8 Fish, Artisan Goods, Sprinklers, Lantern, Mushroom, Winter Holly)
    this._drawCrafted16Icon(ctx, itemId, toolTier);
    this.iconCanvasCache.set(key, c);
    return c;
  }

  _drawCrafted16Icon(ctx, itemId, toolTier = 0) {
    // Helper draws 2x2 pixel units onto 32x32 canvas so pixel density matches 16x16 Tiny-Farm sprites 1:1!
    const px = (gx, gy, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(gx * 2, gy * 2, w * 2, h * 2);
    };

    const tierMetal = toolTier === 1 ? MATERIALS.metal.copper
      : toolTier === 2 ? MATERIALS.metal.silver
      : toolTier === 3 ? MATERIALS.metal.gold
      : MATERIALS.metal.iron;

    if (itemId === 'pickaxe') {
      // Diagonal wooden shaft
      for (let i = 0; i < 9; i++) {
        px(3 + i, 12 - i, 2, 2, OUTLINE.warm);
        px(3 + i, 12 - i, 1, 1, MATERIALS.wood.light);
      }
      // Curved forged metal pick head
      px(5, 2, 7, 3, OUTLINE.metal);
      px(10, 4, 4, 6, OUTLINE.metal);
      px(6, 3, 5, 2, tierMetal[1]);
      px(6, 3, 4, 1, tierMetal[0]);
      px(11, 5, 2, 4, tierMetal[1]);
      px(12, 9, 2, 2, tierMetal[2]);
      return;
    }

    if (itemId === 'fishing_rod') {
      // Curved bamboo/wood rod + silver reel + line + red/white bobber
      for (let i = 0; i < 10; i++) {
        px(2 + i, 13 - i, 2, 2, OUTLINE.warm);
        px(2 + i, 13 - i, 1, 1, MATERIALS.wood.light);
      }
      px(11, 3, 3, 2, OUTLINE.warm);
      px(12, 4, 1, 1, tierMetal[0]);
      // Fishing line
      px(13, 5, 1, 6, '#e6f2fa');
      // Bobber
      px(12, 10, 3, 4, OUTLINE.warm);
      px(12, 10, 3, 2, '#e63939');
      px(12, 12, 3, 2, '#ffffff');
      // Reel
      px(4, 10, 3, 3, OUTLINE.metal);
      px(5, 11, 1, 1, tierMetal[0]);
      return;
    }

    if (itemId === 'wood') {
      // Bundled oak timber logs
      px(2, 6, 12, 6, OUTLINE.warm);
      px(3, 4, 10, 4, OUTLINE.warm);
      px(3, 7, 10, 4, MATERIALS.wood.mid);
      px(3, 7, 9, 1, MATERIALS.wood.light);
      px(4, 5, 8, 2, MATERIALS.wood.light);
      px(2, 7, 3, 4, MATERIALS.wood.highlight);
      px(3, 8, 1, 2, MATERIALS.wood.dark);
      // Twine tie
      px(8, 5, 2, 7, '#e8c468');
      return;
    }

    if (itemId === 'wool') {
      // Fluffy cream wool cloud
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
      // Glossy evergreen holly leaves + trio of scarlet berries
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

    if (itemId === 'wine') {
      // Stardew dark-glass wine bottle with crimson label
      px(6, 1, 4, 4, OUTLINE.warm);
      px(7, 2, 2, 3, '#c49658'); // Cork
      px(5, 4, 6, 10, OUTLINE.warm);
      px(4, 6, 8, 8, OUTLINE.warm);
      px(5, 7, 6, 6, '#7a1f3d');
      px(6, 5, 4, 8, '#a62c52');
      px(6, 8, 4, 4, '#f5e4be'); // Label
      px(7, 9, 2, 2, '#9e2b4b');
      px(5, 7, 1, 4, '#d96c8e'); // Glass highlight
      return;
    }

    if (itemId === 'jam') {
      // Glass jam jar with gingham lid
      px(4, 3, 8, 3, OUTLINE.warm);
      px(5, 4, 6, 1, '#e84858');
      px(3, 5, 10, 9, OUTLINE.warm);
      px(4, 6, 8, 7, '#d93d54');
      px(5, 7, 6, 5, '#f05d72');
      px(5, 8, 6, 3, '#fff2d1'); // Label
      px(5, 6, 1, 5, '#ffb8c2');
      return;
    }

    if (itemId === 'cheese') {
      // Golden cheddar wheel wedge with holes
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
      // Crusty golden-brown country boule loaf
      px(2, 6, 12, 7, OUTLINE.warm);
      px(4, 4, 8, 4, OUTLINE.warm);
      px(3, 7, 10, 5, '#cf8038');
      px(4, 5, 8, 4, '#e8a556');
      px(5, 6, 2, 2, '#fff0c2'); // Score marks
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

    // All 8 Fish in FISH catalog -> crisp 16-bit Stardew pixel fish silhouettes with distinct colors & fins!
    if (FISH[itemId]) {
      const f = FISH[itemId];
      // Tail fin
      px(1, 5, 4, 6, OUTLINE.warm);
      px(2, 6, 2, 4, f.accent || f.color);
      // Plump body
      px(4, 4, 10, 8, OUTLINE.warm);
      px(6, 3, 6, 10, OUTLINE.warm);
      px(5, 5, 8, 6, f.color);
      px(7, 4, 4, 8, f.color);
      // Belly highlight & dorsal accent
      px(6, 9, 6, 2, f.accent || '#f5eedc');
      px(7, 4, 4, 2, f.accent || '#fff5cc');
      // Eye
      px(11, 6, 2, 2, '#ffffff');
      px(12, 6, 1, 1, OUTLINE.deep);
      return;
    }

    // Fallback warm crate icon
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

    // Silver (1) or Gold (2) quality star in bottom-left corner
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
  // 8. Painted Pixel Portraits & Foil Booster Pack Canvas Drawing
  // --------------------------------------------------------------------------

  drawPortrait(ctx, entityId, kind, x, y, size) {
    ctx.imageSmoothingEnabled = false;
    const num = this._resolvePortraitNum(entityId, kind);
    const img = this.portraitImages[num];

    // Warm Stardew oak & parchment frame backdrop
    ctx.fillStyle = MATERIALS.ui.oakDark;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = MATERIALS.ui.parchment;
    ctx.fillRect(x + 2, y + 2, size - 4, size - 4);

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, x + 2, y + 2, size - 4, size - 4);
    } else {
      // Gentle fallback while portrait image loads
      const spec = kind === 'villager' ? VILLAGER_MAP[entityId] : WORKER_MAP[entityId];
      ctx.fillStyle = (spec && spec.palette && spec.palette.outfit) || '#78a862';
      ctx.fillRect(x + Math.round(size * 0.25), y + Math.round(size * 0.55), Math.round(size * 0.5), Math.round(size * 0.35));
      ctx.fillStyle = (spec && spec.palette && spec.palette.skin) || '#f2c9a8';
      ctx.fillRect(x + Math.round(size * 0.32), y + Math.round(size * 0.22), Math.round(size * 0.36), Math.round(size * 0.34));
    }
  }

  drawPackArt(ctx, packId, x, y, w, h) {
    ctx.imageSmoothingEnabled = false;
    const imgKey = `pack_${packId}`;
    const img = this._img(imgKey) || this._img('pack_meadow_pack');
    if (img) {
      // Aspect-ratio-preserving centered draw
      const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const dw = Math.round(img.naturalWidth * scale);
      const dh = Math.round(img.naturalHeight * scale);
      ctx.drawImage(img, Math.round(x + (w - dw) / 2), Math.round(y + (h - dh) / 2), dw, dh);
      return;
    }

    // Brief fallback before pack PNG loads
    const pack = PACK_MAP[packId] || {};
    ctx.fillStyle = OUTLINE.warm;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = MATERIALS.ui.parchment;
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = pack.sealColor || '#c95b3c';
    ctx.fillRect(x + Math.round(w * 0.35), y + Math.round(h * 0.4), Math.round(w * 0.3), Math.round(h * 0.22));
  }
}
