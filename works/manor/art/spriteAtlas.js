// ============================================================================
// 星谷庄园物语 — Stardew-Grade Procedural 16x16 / 32x32 Pixel Art Sprite Atlas
// 100% crisp integer pixel art (imageSmoothingEnabled = false), warm brown
// outlines (#3a2012), offscreen-baked seasonal caching for silky 60 FPS.
// ============================================================================

import {
  TILE,
  CROPS,
  FISH,
  ITEMS,
  PACK_MAP,
  WORKER_MAP,
  VILLAGER_MAP,
} from '../core/config.js';
import {
  OUTLINE,
  MATERIALS,
  CROP_COLORS,
  getSeasonPalette,
  hexToRgb,
} from './palette.js';

// ============================================================================
// Pixel Drawing Primitives
// ============================================================================

const HAS_DOM = typeof document !== 'undefined';

function makeCanvas(w, h) {
  if (!HAS_DOM) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return c;
}

function makeScaledCanvas(logicalW, logicalH, scale, drawFn) {
  const small = makeCanvas(logicalW, logicalH);
  if (!small) return null;
  const sctx = small.getContext('2d');
  sctx.imageSmoothingEnabled = false;
  drawFn(sctx, logicalW, logicalH);
  if (scale === 1) return small;
  const big = makeCanvas(logicalW * scale, logicalH * scale);
  const bctx = big.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(small, 0, 0, big.width, big.height);
  return big;
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function dot(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function shadeHex(hex, delta) {
  if (!hex || hex[0] !== '#') return hex || '#888888';
  const { r, g, b } = hexToRgb(hex);
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const nr = clamp(r + delta);
  const ng = clamp(g + delta * 0.96);
  const nb = clamp(b + delta * 0.92);
  return `#${((1 << 24) + (nr << 16) + (ng << 8) + nb).toString(16).slice(1)}`;
}

function pxBox(ctx, x, y, w, h, fill, border = OUTLINE.warm, hi = null, shade = null) {
  px(ctx, x, y, w, h, border);
  if (w > 2 && h > 2) {
    px(ctx, x + 1, y + 1, w - 2, h - 2, fill);
    if (hi) px(ctx, x + 1, y + 1, w - 2, 1, hi);
    if (shade) px(ctx, x + 1, y + h - 2, w - 2, 1, shade);
  }
}

function pxOval(ctx, cx, cy, rx, ry, fill, outline = null) {
  const x0 = Math.floor(cx - rx - 1);
  const x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1);
  const y1 = Math.ceil(cy + ry + 1);
  if (outline) {
    ctx.fillStyle = outline;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / (rx + 0.65);
        const dy = (y - cy) / (ry + 0.65);
        if (dx * dx + dy * dy <= 1.0) ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  ctx.fillStyle = fill;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) ctx.fillRect(x, y, 1, 1);
    }
  }
}

function pxShingledRoof(ctx, x, y, w, h, ramp, gable = false) {
  for (let row = 0; row < h; row++) {
    const inset = gable ? Math.max(0, Math.floor((h - 1 - row) * 0.45)) : (row === 0 ? 1 : 0);
    const rx = x + inset;
    const rw = Math.max(2, w - inset * 2);
    const py = y + row;
    // Outer outline left/right
    px(ctx, rx, py, rw, 1, OUTLINE.warm);
    if (row === 0) {
      px(ctx, rx + 1, py, Math.max(0, rw - 2), 1, ramp.highlight);
      continue;
    }
    const baseCol = row < h * 0.35 ? ramp.light : (row < h * 0.78 ? ramp.mid : ramp.dark);
    if (rw > 2) {
      px(ctx, rx + 1, py, rw - 2, 1, baseCol);
      // Shingle scallop pattern every 2 rows
      if (row % 2 === 1 && row < h - 1) {
        for (let sx = rx + 2 + ((row >> 1) % 2) * 2; sx < rx + rw - 2; sx += 4) {
          dot(ctx, sx, py, ramp.deep);
          if (sx + 1 < rx + rw - 1) dot(ctx, sx + 1, py, ramp.highlight);
        }
      }
    }
  }
  // Bottom eaves outline & shadow
  px(ctx, x, y + h - 1, w, 1, OUTLINE.warm);
}

function pxWindow(ctx, x, y, w, h, isNight, frameCol = MATERIALS.woodDark.mid) {
  px(ctx, x, y, w, h, OUTLINE.warm);
  if (w <= 2 || h <= 2) return;
  px(ctx, x + 1, y + 1, w - 2, h - 2, frameCol);
  const glass = isNight ? MATERIALS.window.night : MATERIALS.window.day;
  if (w > 4 && h > 4) {
    px(ctx, x + 2, y + 2, w - 4, h - 4, glass[0]);
    px(ctx, x + 2, y + h - 3, w - 4, 1, glass[1]);
    dot(ctx, x + 2, y + 2, glass[2]);
    // Window cross-mullion
    const mx = x + Math.floor(w / 2);
    const my = y + Math.floor(h / 2);
    px(ctx, mx, y + 2, 1, h - 4, frameCol);
    px(ctx, x + 2, my, w - 4, 1, frameCol);
  } else {
    px(ctx, x + 1, y + 1, w - 2, h - 2, glass[0]);
    dot(ctx, x + 1, y + 1, glass[2]);
  }
  // Wooden window sill
  px(ctx, x - 1, y + h, w + 2, 1, MATERIALS.wood.dark);
}

function pxTimberWall(ctx, x, y, w, h, plaster = false) {
  const mat = plaster ? MATERIALS.plaster : MATERIALS.woodPlank;
  px(ctx, x, y, w, h, OUTLINE.warm);
  px(ctx, x + 1, y + 1, w - 2, h - 2, mat.mid);
  // Subtle roof shadow under eaves
  px(ctx, x + 1, y + 1, w - 2, 2, mat.dark);
  // Horizontal planks or timber framing
  if (!plaster) {
    for (let ry = y + 4; ry < y + h - 2; ry += 3) {
      px(ctx, x + 1, ry, w - 2, 1, mat.dark);
      if (ry + 1 < y + h - 1) px(ctx, x + 1, ry + 1, w - 2, 1, mat.light);
    }
  } else {
    // Timber corner posts & foundation beam
    px(ctx, x + 1, y + 1, 2, h - 2, MATERIALS.woodDark.mid);
    px(ctx, x + w - 3, y + 1, 2, h - 2, MATERIALS.woodDark.mid);
    px(ctx, x + 1, y + h - 3, w - 2, 2, MATERIALS.stone.mid);
    for (let sx = x + 3; sx < x + w - 3; sx += 4) {
      dot(ctx, sx, y + h - 3, MATERIALS.stone.dark);
    }
  }
  // Stone foundation trim
  px(ctx, x + 1, y + h - 2, w - 2, 1, MATERIALS.stone.dark);
}

function pxDoor(ctx, x, y, w, h, col = MATERIALS.woodDark) {
  px(ctx, x, y, w, h, OUTLINE.warm);
  px(ctx, x + 1, y + 1, w - 2, h - 1, col.mid);
  px(ctx, x + 1, y + 1, w - 2, 1, col.highlight);
  // Vertical plank seam
  if (w >= 6) {
    px(ctx, x + Math.floor(w / 2), y + 2, 1, h - 2, col.deep);
  }
  // Brass doorknob
  dot(ctx, x + w - 2, y + Math.floor(h / 2) + 1, MATERIALS.metal.gold[0]);
}

function drawQualityStar(ctx, x, y, size, quality) {
  if (!quality || quality < 1) return;
  const ramp = quality === 2 ? MATERIALS.quality.gold : MATERIALS.quality.silver;
  const s = Math.max(6, Math.round(size * 0.34));
  const u = Math.max(1, Math.floor(s / 5));
  const ox = Math.round(x);
  const oy = Math.round(y + size - u * 5);
  // 5x5 crisp pixel star with dark-brown outline
  const shape = [
    '  o  ',
    ' oHo ',
    'oHMHo',
    ' oMo ',
    'o   o',
  ];
  // Outline backing
  ctx.fillStyle = OUTLINE.warm;
  ctx.fillRect(ox, oy + u, u * 5, u * 3);
  ctx.fillRect(ox + u, oy, u * 3, u * 5);
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const ch = shape[r][c];
      if (ch === ' ') continue;
      ctx.fillStyle = ch === 'H' ? ramp[0] : (ch === 'M' ? ramp[1] : ramp[2]);
      ctx.fillRect(ox + c * u, oy + r * u, u, u);
    }
  }
}

// ============================================================================
// Player Default Appearance Palette
// ============================================================================

const PLAYER_PALETTE = {
  skin: '#f5cba7',
  hair: '#6b3f24',
  outfit: '#c94c38',   // cozy red flannel under blue denim overalls
  pants: '#3d6b99',    // classic Stardew denim overalls
  accent: '#f0c44d',   // golden straw hat
  hat: 'straw',
  accessory: 'overalls',
};

// ============================================================================
// SpriteAtlas Class
// ============================================================================

export class SpriteAtlas {
  constructor() {
    this.season = 'spring';
    this.tileCache = new Map();
    this.soilCache = new Map();
    this.cropCache = new Map();
    this.buildingCache = new Map();
    this.objectCache = new Map();
    this.iconCache = new Map();
    this.iconUrlCache = new Map();
    this.portraitCache = new Map();
    this.portraitUrlCache = new Map();
    this.packCache = new Map();
    this.packUrlCache = new Map();
    this.charCache = new Map();
    this.animalCache = new Map();

    if (HAS_DOM) {
      this._prewarmSeason('spring');
    }
  }

  setSeason(season) {
    if (!season || season === this.season) return;
    this.season = season;
    if (HAS_DOM) {
      this._prewarmSeason(season);
    }
  }

  _prewarmSeason(season) {
    const types = ['grass', 'dirt', 'path', 'cobblestone', 'bridge', 'pier', 'flowers'];
    for (const t of types) {
      for (let v = 0; v < 4; v++) {
        this._getTileCanvas(t, v, season, 0);
      }
    }
    for (let f = 0; f < 4; f++) {
      this._getTileCanvas('water', 0, season, f);
      this._getTileCanvas('water', 3, season, f);
    }
    this._getSoilCanvas(false, season);
    this._getSoilCanvas(true, season);
  }

  // ==========================================================================
  // 1. GROUND TERRAIN TILES (16x16 logical -> 32x32 crisp)
  // ==========================================================================

  _getTileCanvas(tileType, variant, season, waterFrame = 0) {
    const v = ((variant | 0) & 3);
    const wf = tileType === 'water' ? (waterFrame & 3) : 0;
    const isLily = tileType === 'water' && v === 3;
    const key = `${season}:${tileType}:${tileType === 'water' ? (isLily ? 3 : 0) : v}:${wf}`;
    let c = this.tileCache.get(key);
    if (c) return c;

    const pal = getSeasonPalette(season);
    c = makeScaledCanvas(16, 16, 2, (ctx) => {
      if (tileType === 'grass' || tileType === 'flowers') {
        this._bakeGrassTile(ctx, pal, v, tileType === 'flowers');
      } else if (tileType === 'dirt') {
        this._bakeDirtTile(ctx, pal, v);
      } else if (tileType === 'path') {
        this._bakePathTile(ctx, pal, v);
      } else if (tileType === 'cobblestone') {
        this._bakeCobbleTile(ctx, pal, v);
      } else if (tileType === 'water') {
        this._bakeWaterTile(ctx, pal, wf, isLily);
      } else if (tileType === 'bridge') {
        this._bakeBridgeTile(ctx, pal, v);
      } else if (tileType === 'pier') {
        this._bakePierTile(ctx, pal, v);
      } else {
        this._bakeGrassTile(ctx, pal, v, false);
      }
    });
    this.tileCache.set(key, c);
    return c;
  }

  _bakeGrassTile(ctx, pal, v, withFlowers) {
    px(ctx, 0, 0, 16, 16, pal.grass[1]);
    // Soft dappled light & shadow patches
    px(ctx, 1, 2, 5, 3, pal.grass[0]);
    px(ctx, 9, 9, 5, 4, pal.grass[0]);
    px(ctx, 10, 1, 4, 3, pal.grass[2]);
    px(ctx, 2, 11, 5, 3, pal.grass[2]);

    // Delicate grass blades vary by tile variant so meadow looks lush & hand-painted
    const bladeSets = [
      [[3, 4], [12, 6], [6, 13]],
      [[2, 9], [8, 3], [13, 12]],
      [[4, 2], [10, 11], [14, 4]],
      [[2, 13], [7, 7], [11, 2]],
    ];
    for (const [bx, by] of bladeSets[v]) {
      dot(ctx, bx, by, pal.grass[3]);
      dot(ctx, bx + 1, by, pal.grass[3]);
      dot(ctx, bx, by - 1, pal.grass[4]);
      dot(ctx, bx + 2, by - 1, pal.grass[0]);
    }

    // Extra subtle variant charm (tiny clover / sunlit tuft / pebble / winter frost glint)
    if (v === 1) {
      dot(ctx, 12, 3, pal.grass[4]);
      dot(ctx, 13, 4, pal.grass[3]);
    } else if (v === 2) {
      dot(ctx, 5, 9, pal.grass[4]);
      dot(ctx, 6, 8, pal.grass[4]);
      dot(ctx, 5, 10, pal.grass[3]);
    } else if (v === 3) {
      dot(ctx, 9, 13, pal.grassFlowers[0]);
      dot(ctx, 8, 13, pal.grass[3]);
    }

    if (withFlowers) {
      const fl = pal.grassFlowers;
      const spots = [
        [3, 3, fl[0]], [11, 4, fl[1]], [6, 10, fl[2]], [12, 12, fl[3]], [2, 12, fl[4]],
      ];
      for (const [fx, fy, col] of spots) {
        dot(ctx, fx, fy + 1, pal.grass[3]);
        dot(ctx, fx - 1, fy, col);
        dot(ctx, fx + 1, fy, col);
        dot(ctx, fx, fy - 1, col);
        dot(ctx, fx, fy, pal.id === 'winter' ? '#ffffff' : '#ffe45e');
      }
    }
  }

  _bakeDirtTile(ctx, pal, v) {
    px(ctx, 0, 0, 16, 16, pal.dirt[1]);
    px(ctx, 1, 1, 6, 4, pal.dirt[0]);
    px(ctx, 8, 8, 6, 5, pal.dirt[0]);
    px(ctx, 10, 2, 4, 3, pal.dirt[2]);
    px(ctx, 2, 11, 5, 3, pal.dirt[2]);
    // Earth grain & tiny pebbles
    const pebbles = [
      [[3, 5], [11, 10], [7, 14]],
      [[5, 2], [13, 7], [3, 12]],
      [[2, 8], [9, 4], [12, 13]],
      [[6, 10], [11, 3], [4, 14]],
    ][v];
    for (const [x, y] of pebbles) {
      dot(ctx, x, y, pal.dirt[3]);
      dot(ctx, x + 1, y, pal.dirt[2]);
      dot(ctx, x, y - 1, pal.dirt[4]);
    }
  }

  _bakePathTile(ctx, pal, v) {
    px(ctx, 0, 0, 16, 16, pal.dirt[0]);
    // Warm sunlit packed gravel/sandstone path with subtle stone flagstones
    px(ctx, 1, 1, 6, 6, pal.dirt[4]);
    px(ctx, 8, 2, 7, 5, pal.dirt[1]);
    px(ctx, 2, 8, 6, 6, pal.dirt[1]);
    px(ctx, 9, 8, 6, 6, pal.dirt[4]);
    // Soft grout lines
    px(ctx, 0, 7, 16, 1, pal.dirt[2]);
    px(ctx, 7, 0, 1, 16, pal.dirt[2]);
    // Tiny warm highlight specks
    dot(ctx, 2 + v, 2, '#f5dec0');
    dot(ctx, 11, 9 + (v % 3), '#f5dec0');
    dot(ctx, 4, 12, pal.dirt[3]);
    dot(ctx, 13, 5, pal.dirt[3]);
  }

  _bakeCobbleTile(ctx, pal, v) {
    const c = pal.cobble;
    px(ctx, 0, 0, 16, 16, c[4]); // warm mortar
    const stones = [
      [1, 1, 6, 4, c[0]], [8, 1, 7, 4, c[1]],
      [0, 6, 4, 4, c[1]], [5, 6, 6, 4, c[0]], [12, 6, 4, 4, c[2]],
      [1, 11, 7, 4, c[1]], [9, 11, 6, 4, c[0]],
    ];
    for (const [sx, sy, sw, sh, fill] of stones) {
      px(ctx, sx, sy, sw, sh, fill);
      px(ctx, sx, sy, sw, 1, c[3]); // sunlit bevel top
      px(ctx, sx, sy + sh - 1, sw, 1, c[2]); // bottom bevel
    }
    // Subtle moss or frost speck in mortar by season
    if (v === 1 || v === 3) {
      dot(ctx, 7, 5, pal.grass[2]);
      dot(ctx, 8, 10, pal.grass[1]);
    }
  }

  _bakeWaterTile(ctx, pal, wf, isLily) {
    const w = pal.water;
    px(ctx, 0, 0, 16, 16, w[1]);
    // Layered shimmering water bands
    px(ctx, 0, (wf * 4) % 16, 16, 3, w[0]);
    px(ctx, 0, (wf * 4 + 8) % 16, 16, 2, w[2]);
    // Animated drifting pixel wave sparkles
    const shift = wf * 4;
    px(ctx, (2 + shift) % 13, 3, 4, 1, w[3]);
    dot(ctx, (3 + shift) % 13, 3, pal.waterFoam);
    px(ctx, (9 - shift + 16) % 12, 9, 4, 1, w[3]);
    dot(ctx, (10 - shift + 16) % 12, 9, w[4]);
    px(ctx, (5 + shift) % 12, 13, 3, 1, w[3]);

    if (isLily) {
      // Cute floating lily pad & seasonal blossom (or ice floe in winter)
      const lp = pal.lilyPad;
      px(ctx, 5, 6, 6, 5, OUTLINE.water);
      px(ctx, 6, 7, 4, 3, lp[0]);
      px(ctx, 6, 7, 3, 1, lp[1]);
      dot(ctx, 10, 8, w[1]); // notch in lily pad
      dot(ctx, 7, 7, lp[2]); // tiny waterlily bud
      dot(ctx, 8, 6, lp[2]);
    }
  }

  _bakeBridgeTile(ctx, pal, v) {
    // Water peeking under top & bottom edge
    px(ctx, 0, 0, 16, 16, pal.water[2]);
    const wd = MATERIALS.woodPlank;
    // Top & bottom oak railing beams
    px(ctx, 0, 0, 16, 2, OUTLINE.warm);
    px(ctx, 0, 1, 16, 1, MATERIALS.wood.light);
    px(ctx, 0, 14, 16, 2, OUTLINE.warm);
    px(ctx, 0, 14, 16, 1, MATERIALS.wood.dark);
    // Vertical bridge planks with wood grain & iron nails
    for (let bx = 0; bx < 16; bx += 4) {
      px(ctx, bx, 2, 3, 12, (bx + v * 4) % 8 === 0 ? wd.light : wd.mid);
      px(ctx, bx + 3, 2, 1, 12, OUTLINE.warm);
      px(ctx, bx, 2, 3, 1, wd.highlight);
      px(ctx, bx, 13, 3, 1, wd.dark);
      dot(ctx, bx + 1, 3, OUTLINE.deep);
      dot(ctx, bx + 1, 12, OUTLINE.deep);
    }
  }

  _bakePierTile(ctx, pal, v) {
    px(ctx, 0, 0, 16, 16, pal.water[1]);
    const wd = MATERIALS.woodPlank;
    // Horizontal pier deck planks
    px(ctx, 0, 1, 16, 13, OUTLINE.warm);
    for (let by = 2; by < 13; by += 3) {
      px(ctx, 0, by, 16, 2, by % 6 === 2 ? wd.light : wd.mid);
      px(ctx, 0, by + 2, 16, 1, wd.deep);
      dot(ctx, 2 + (v % 2), by, OUTLINE.deep);
      dot(ctx, 13, by, OUTLINE.deep);
    }
    // Sturdy corner pier posts & water reflection
    px(ctx, 0, 1, 3, 3, OUTLINE.warm);
    px(ctx, 1, 2, 1, 1, MATERIALS.wood.highlight);
    px(ctx, 0, 13, 3, 3, MATERIALS.woodDark.dark);
    px(ctx, 13, 13, 3, 3, MATERIALS.woodDark.dark);
    px(ctx, 3, 14, 10, 1, pal.waterFoam);
  }

  _getSoilCanvas(watered, season) {
    const key = `${season}:${watered ? 'wet' : 'dry'}`;
    let c = this.soilCache.get(key);
    if (c) return c;
    const pal = getSeasonPalette(season);
    const s = watered ? pal.soilWet : pal.soilDry;
    c = makeScaledCanvas(16, 16, 2, (ctx) => {
      // Rounded Stardew tilled soil plot with raised furrows
      px(ctx, 1, 1, 14, 14, s[4]);
      px(ctx, 2, 1, 12, 14, s[1]);
      px(ctx, 1, 2, 14, 12, s[1]);
      // Three cozy horizontal tilled ridges
      for (const ry of [3, 7, 11]) {
        px(ctx, 2, ry, 12, 2, s[0]);
        px(ctx, 3, ry, 10, 1, s[3]); // sunlit crest
        px(ctx, 2, ry + 2, 12, 1, s[2]); // furrow shadow
      }
      // Subtle soil clods & wet moisture glint
      dot(ctx, 4, 4, s[2]);
      dot(ctx, 11, 8, s[2]);
      dot(ctx, 6, 12, s[2]);
      if (watered) {
        dot(ctx, 3, 3, '#a37b63');
        dot(ctx, 10, 7, '#a37b63');
        dot(ctx, 5, 11, '#a37b63');
      }
    });
    this.soilCache.set(key, c);
    return c;
  }

  drawTile(ctx, tileType, x, y, variant, season, animTime, soilState = null) {
    ctx.imageSmoothingEnabled = false;
    const activeSeason = season || this.season;
    const wf = tileType === 'water' ? Math.floor((animTime * 2.2 + (variant || 0)) % 4) : 0;
    const tileCanvas = this._getTileCanvas(tileType, variant || 0, activeSeason, wf);
    if (tileCanvas) {
      ctx.drawImage(tileCanvas, Math.round(x), Math.round(y), TILE, TILE);
    }
    if (soilState && soilState.tilled) {
      const soilCanvas = this._getSoilCanvas(!!soilState.watered, activeSeason);
      if (soilCanvas) {
        ctx.drawImage(soilCanvas, Math.round(x), Math.round(y), TILE, TILE);
      }
    }
  }

  // ==========================================================================
  // 2. ALL 14 SEASONAL CROPS ACROSS 4 GROWTH STAGES
  // ==========================================================================

  _getCropCanvas(cropId, stage) {
    const st = Math.max(0, Math.min(3, stage | 0));
    const key = `${cropId}:${st}`;
    let c = this.cropCache.get(key);
    if (c) return c;

    const cc = CROP_COLORS[cropId] || { main: '#f2d379', hi: '#fff5c2', shade: '#bd9236', leaf: '#55ab38' };
    c = makeScaledCanvas(16, 18, 2, (ctx) => {
      if (st === 0) {
        // Stage 0: Cute scattered seeds in soil mounds
        const seeds = [[4, 13], [8, 12], [11, 14], [6, 15]];
        for (const [sx, sy] of seeds) {
          px(ctx, sx - 1, sy, 3, 2, OUTLINE.soft);
          dot(ctx, sx, sy, cc.hi);
          dot(ctx, sx + 1, sy, cc.main);
        }
        dot(ctx, 8, 11, MATERIALS.leaf.sprout);
      } else if (st === 1) {
        // Stage 1: Tender baby sprout
        px(ctx, 7, 12, 2, 4, OUTLINE.foliage);
        px(ctx, 7, 12, 1, 3, MATERIALS.leaf.mid);
        // Two cute spreading cotyledon leaves
        px(ctx, 4, 10, 4, 3, OUTLINE.foliage);
        px(ctx, 5, 11, 2, 1, MATERIALS.leaf.sprout);
        px(ctx, 8, 10, 4, 3, OUTLINE.foliage);
        px(ctx, 9, 11, 2, 1, MATERIALS.leaf.bright);
      } else if (st === 2) {
        // Stage 2: Lush mid-growth foliage with emerging bud
        pxOval(ctx, 8, 11, 4.5, 3.8, cc.leaf, OUTLINE.foliage);
        pxOval(ctx, 6, 10, 2.5, 2.2, MATERIALS.leaf.bright);
        pxOval(ctx, 10, 10, 2.3, 2.0, MATERIALS.leaf.mid);
        px(ctx, 7, 13, 2, 3, OUTLINE.foliage);
        // Hint of crop color bud
        px(ctx, 7, 8, 2, 2, cc.main);
        dot(ctx, 7, 8, cc.hi);
      } else {
        // Stage 3: Unmistakable lush mature Stardew crop!
        this._bakeMatureCrop(ctx, cropId, cc);
      }
    });
    this.cropCache.set(key, c);
    return c;
  }

  _bakeMatureCrop(ctx, cropId, cc) {
    const lf = cc.leaf || MATERIALS.leaf.mid;
    const lfHi = MATERIALS.leaf.bright;
    const lfDk = OUTLINE.foliage;

    switch (cropId) {
      case 'parsnip':
        // Lush feathered green top + creamy parsnip root peeking from soil
        pxOval(ctx, 8, 7, 4.5, 3.5, lf, lfDk);
        px(ctx, 5, 5, 2, 3, lfHi);
        px(ctx, 9, 5, 2, 3, lfHi);
        px(ctx, 5, 10, 6, 5, OUTLINE.warm);
        px(ctx, 6, 11, 4, 4, cc.main);
        px(ctx, 6, 11, 2, 2, cc.hi);
        px(ctx, 7, 15, 2, 2, cc.shade);
        break;
      case 'tulip':
        // Tall slender stem, sleek leaves & vivid rose goblet blossom
        px(ctx, 7, 9, 2, 7, lfDk);
        px(ctx, 7, 9, 1, 6, lfHi);
        px(ctx, 4, 11, 3, 4, lfDk);
        px(ctx, 5, 12, 2, 2, lf);
        px(ctx, 9, 11, 3, 4, lfDk);
        px(ctx, 9, 12, 2, 2, lfHi);
        // Flower cup
        px(ctx, 4, 3, 8, 7, OUTLINE.warm);
        px(ctx, 5, 4, 6, 5, cc.main);
        px(ctx, 5, 3, 2, 2, cc.hi);
        px(ctx, 9, 3, 2, 2, cc.hi);
        px(ctx, 7, 4, 2, 4, cc.hi);
        px(ctx, 5, 8, 6, 1, cc.shade);
        break;
      case 'cauliflower':
        // Huge broad dark leaves cradling a puffy ivory head
        pxOval(ctx, 8, 11, 6.2, 4.5, lf, lfDk);
        pxOval(ctx, 8, 10, 4.2, 3.8, cc.main, OUTLINE.warm);
        pxOval(ctx, 7, 9, 2.2, 2.0, cc.hi);
        dot(ctx, 9, 10, cc.shade);
        dot(ctx, 6, 11, cc.shade);
        break;
      case 'strawberry':
        // Bushy green mound studded with ruby berries & tiny yellow seeds
        pxOval(ctx, 8, 10, 5.8, 4.6, lf, lfDk);
        pxOval(ctx, 8, 8, 4.0, 2.5, lfHi);
        for (const [bx, by] of [[4, 10], [8, 11], [11, 9]]) {
          px(ctx, bx, by, 3, 4, OUTLINE.warm);
          px(ctx, bx + 1, by + 1, 2, 2, cc.main);
          dot(ctx, bx + 1, by + 1, cc.hi);
          dot(ctx, bx + 2, by + 2, '#ffe680');
        }
        break;
      case 'blueberry':
        // Rich leafy bush packed with glossy indigo berry clusters
        pxOval(ctx, 8, 10, 6.0, 4.8, lf, lfDk);
        pxOval(ctx, 7, 8, 4.2, 2.6, lfHi);
        for (const [bx, by] of [[4, 9], [8, 8], [11, 10], [6, 12], [10, 12]]) {
          px(ctx, bx, by, 3, 3, OUTLINE.warm);
          px(ctx, bx + 1, by + 1, 1, 1, cc.main);
          dot(ctx, bx, by + 1, cc.hi);
        }
        break;
      case 'melon':
        // Big plump pink-coral striped melon nestled on curled green vines
        px(ctx, 2, 13, 12, 3, lfDk);
        px(ctx, 3, 14, 10, 1, lfHi);
        pxOval(ctx, 8, 10, 5.2, 4.8, cc.main, OUTLINE.warm);
        px(ctx, 6, 6, 1, 8, cc.shade);
        px(ctx, 10, 6, 1, 8, cc.shade);
        px(ctx, 7, 6, 2, 3, cc.hi);
        // Curly stem
        px(ctx, 7, 4, 2, 2, lfDk);
        dot(ctx, 9, 4, lfHi);
        break;
      case 'corn':
        // Tall golden stalks with two plump yellow ears of corn
        px(ctx, 6, 3, 4, 13, lfDk);
        px(ctx, 7, 3, 2, 13, lf);
        px(ctx, 3, 8, 4, 2, lfHi);
        px(ctx, 9, 10, 4, 2, lfHi);
        // Corn cobs
        px(ctx, 4, 5, 3, 5, OUTLINE.warm);
        px(ctx, 5, 6, 1, 3, cc.main);
        dot(ctx, 5, 6, cc.hi);
        px(ctx, 9, 6, 3, 5, OUTLINE.warm);
        px(ctx, 10, 7, 1, 3, cc.main);
        dot(ctx, 10, 7, cc.hi);
        break;
      case 'starfruit':
        // Luminous golden 5-point starfruit atop lush tropical leaves
        pxOval(ctx, 8, 13, 5.2, 2.8, lf, lfDk);
        // Star shape
        px(ctx, 7, 2, 2, 11, OUTLINE.warm);
        px(ctx, 3, 6, 10, 3, OUTLINE.warm);
        px(ctx, 5, 4, 6, 7, OUTLINE.warm);
        px(ctx, 4, 10, 3, 3, OUTLINE.warm);
        px(ctx, 9, 10, 3, 3, OUTLINE.warm);
        px(ctx, 6, 5, 4, 5, cc.main);
        px(ctx, 7, 3, 2, 8, cc.main);
        px(ctx, 4, 7, 8, 1, cc.main);
        px(ctx, 6, 5, 2, 3, cc.hi);
        dot(ctx, 7, 4, '#ffffff');
        break;
      case 'sweet_yam':
        // Trailing leafy vine with warm russet-red plump yams peeking out
        pxOval(ctx, 8, 8, 5.2, 3.2, lf, lfDk);
        px(ctx, 5, 6, 5, 2, lfHi);
        pxOval(ctx, 6, 12, 3.2, 2.4, cc.main, OUTLINE.warm);
        pxOval(ctx, 10, 13, 3.0, 2.2, cc.main, OUTLINE.warm);
        dot(ctx, 5, 11, cc.hi);
        dot(ctx, 9, 12, cc.hi);
        break;
      case 'grape':
        // Wooden trellis stake with cascading purple grape clusters
        px(ctx, 7, 2, 2, 14, MATERIALS.woodDark.mid);
        pxOval(ctx, 8, 6, 5.0, 3.2, lf, lfDk);
        // Hanging grape cluster
        for (const [gx, gy] of [[5, 8], [8, 8], [10, 8], [6, 10], [9, 10], [7, 12]]) {
          px(ctx, gx, gy, 3, 3, OUTLINE.warm);
          px(ctx, gx + 1, gy + 1, 1, 1, cc.main);
          dot(ctx, gx, gy + 1, cc.hi);
        }
        break;
      case 'cranberry':
        // Autumn olive-green bush brimming with glossy crimson berries
        pxOval(ctx, 8, 10, 5.8, 4.6, lf, lfDk);
        for (const [bx, by] of [[4, 8], [9, 7], [11, 10], [5, 12], [8, 12]]) {
          px(ctx, bx, by, 3, 3, OUTLINE.warm);
          px(ctx, bx + 1, by + 1, 1, 1, cc.main);
          dot(ctx, bx, by + 1, cc.hi);
        }
        break;
      case 'pumpkin':
        // Big harvest-orange ribbed pumpkin with curly green vine
        px(ctx, 7, 4, 2, 3, lfDk);
        dot(ctx, 9, 4, lfHi);
        pxOval(ctx, 8, 11, 5.8, 4.5, cc.main, OUTLINE.warm);
        px(ctx, 6, 7, 1, 8, cc.shade);
        px(ctx, 10, 7, 1, 8, cc.shade);
        px(ctx, 7, 8, 2, 4, cc.hi);
        break;
      case 'winter_root':
        // Frosted icy-teal leaves over sturdy tan winter root
        pxOval(ctx, 8, 7, 4.8, 3.0, '#6db3bd', '#2e5d6b');
        px(ctx, 6, 5, 4, 2, '#b8ecf5');
        pxOval(ctx, 8, 12, 3.6, 3.5, cc.main, OUTLINE.warm);
        px(ctx, 6, 10, 2, 2, cc.hi);
        break;
      case 'crystal_fruit':
        // Faceted glowing cyan crystal berry on frosted foliage
        pxOval(ctx, 8, 13, 4.8, 2.5, '#4b98ad', '#245263');
        px(ctx, 7, 3, 2, 10, OUTLINE.water);
        px(ctx, 5, 5, 6, 7, OUTLINE.water);
        px(ctx, 4, 7, 8, 3, OUTLINE.water);
        px(ctx, 6, 6, 4, 5, cc.main);
        px(ctx, 7, 4, 2, 7, cc.hi);
        px(ctx, 6, 6, 2, 2, '#ffffff');
        break;
      default:
        pxOval(ctx, 8, 11, 5, 4, lf, lfDk);
        pxOval(ctx, 8, 9, 3, 3, cc.main, OUTLINE.warm);
        break;
    }
  }

  drawCrop(ctx, cropId, stage, x, y, animTime, mature = false) {
    ctx.imageSmoothingEnabled = false;
    const st = Math.max(0, Math.min(3, stage | 0));
    const c = this._getCropCanvas(cropId, st);
    if (!c) return;
    const sway = st >= 2 ? Math.round(Math.sin(animTime * 2.4 + x * 0.13 + y * 0.07)) : 0;
    ctx.drawImage(c, Math.round(x + sway), Math.round(y - 4), 32, 36);

    if (mature || st >= 3) {
      // Twinkling Stardew ready-to-harvest golden pixel sparkle
      const phase = (animTime * 3.2 + x * 0.21 + y * 0.17) % (Math.PI * 2);
      if (Math.sin(phase) > 0.25) {
        const sx = Math.round(x + 22 + Math.cos(phase) * 3);
        const sy = Math.round(y + 2 + Math.sin(phase * 1.5) * 2);
        px(ctx, sx, sy - 2, 2, 6, '#fff8b8');
        px(ctx, sx - 2, sy, 6, 2, '#fff8b8');
        px(ctx, sx, sy, 2, 2, '#ffffff');
      }
    }
  }

  // ==========================================================================
  // 3. BUILDINGS & STATIC LANDMARKS (ALL 18 TYPES!)
  // ==========================================================================

  _getBuildingCanvas(type, w, h, season, isNight, lidOpen) {
    const key = `${type}:${w}x${h}:${season}:${isNight ? 1 : 0}:${lidOpen ? 1 : 0}`;
    let c = this.buildingCache.get(key);
    if (c) return c;

    // Logical resolution: 16px per tile + headroom for tall roofs & shadows
    const padTop = 14;
    const padX = 3;
    const padBot = 3;
    const lw = w * 16 + padX * 2;
    const lh = h * 16 + padTop + padBot;
    const ox = padX;
    const oy = padTop;
    const bw = w * 16;
    const bh = h * 16;
    const pal = getSeasonPalette(season);

    c = makeScaledCanvas(lw, lh, 2, (ctx) => {
      // Soft ground drop shadow beneath footprint
      if (type !== 'mailbox') {
        ctx.fillStyle = 'rgba(35, 22, 12, 0.22)';
        ctx.fillRect(ox + 1, oy + bh - 3, bw - 1, 5);
      }
      this._bakeBuildingArt(ctx, type, ox, oy, bw, bh, pal, isNight, lidOpen);
    });
    this.buildingCache.set(key, c);
    return c;
  }

  _bakeBuildingArt(ctx, type, x, y, w, h, pal, isNight, lidOpen) {
    switch (type) {
      case 'farmhouse': {
        // Cozy Stardew Farmhouse (5x4 -> 80x64)
        // Brick chimney on right roof matching mapGen chimney {x:8.15, y:2.2}
        pxBox(ctx, x + w - 18, y - 10, 9, 18, MATERIALS.brick.mid, OUTLINE.warm, MATERIALS.brick.light, MATERIALS.brick.dark);
        px(ctx, x + w - 19, y - 11, 11, 2, MATERIALS.stone.light);
        px(ctx, x + w - 19, y - 12, 11, 1, OUTLINE.warm);
        // Main timber & plaster cabin body
        pxTimberWall(ctx, x + 3, y + 18, w - 6, h - 22, false);
        // Cozy wooden front porch + railing + steps
        pxBox(ctx, x + 8, y + h - 10, w - 16, 8, MATERIALS.woodPlank.mid, OUTLINE.warm, MATERIALS.woodPlank.highlight, MATERIALS.woodPlank.dark);
        px(ctx, x + Math.floor(w / 2) - 6, y + h - 4, 12, 4, MATERIALS.wood.light);
        px(ctx, x + Math.floor(w / 2) - 6, y + h - 2, 12, 1, MATERIALS.wood.dark);
        // Porch posts
        for (const pxPos of [x + 10, x + 26, x + w - 28, x + w - 12]) {
          px(ctx, pxPos, y + h - 20, 2, 12, MATERIALS.woodDark.mid);
        }
        // Iconic red shingled Stardew roof
        pxShingledRoof(ctx, x, y - 4, w, 26, MATERIALS.roofRed, true);
        // Decorative wooden gable dormer
        pxShingledRoof(ctx, x + 28, y + 2, 24, 10, MATERIALS.roofRed, true);
        // Front oak door
        pxDoor(ctx, x + Math.floor(w / 2) - 5, y + h - 22, 10, 14, MATERIALS.woodDark);
        // Two glowing windows with flower boxes
        pxWindow(ctx, x + 12, y + 28, 12, 10, isNight);
        pxWindow(ctx, x + w - 24, y + 28, 12, 10, isNight);
        // Cute flower boxes under windows
        for (const fx of [x + 12, x + w - 24]) {
          px(ctx, fx, y + 39, 12, 3, MATERIALS.woodDark.dark);
          dot(ctx, fx + 2, y + 38, pal.grassFlowers[0]);
          dot(ctx, fx + 5, y + 38, pal.grassFlowers[1]);
          dot(ctx, fx + 9, y + 38, pal.grassFlowers[2]);
        }
        break;
      }

      case 'mailbox': {
        // Cute Stardew Wooden Post Mailbox (1x1 -> 16x16)
        px(ctx, x + 6, y + 6, 4, 9, OUTLINE.warm);
        px(ctx, x + 7, y + 7, 2, 7, MATERIALS.wood.mid);
        pxBox(ctx, x + 3, y + 1, 10, 7, MATERIALS.woodPlank.light, OUTLINE.warm, MATERIALS.woodPlank.highlight, MATERIALS.woodPlank.dark);
        // Red metal arched top + mail flag
        px(ctx, x + 3, y, 10, 3, MATERIALS.roofRed.mid);
        px(ctx, x + 4, y, 8, 1, MATERIALS.roofRed.highlight);
        px(ctx, x + 12, y + 2, 2, 3, '#f0483e');
        dot(ctx, x + 13, y + 1, '#ffd54f');
        break;
      }

      case 'shipping_bin': {
        // Classic Sturdy Oak & Iron Shipping Bin (2x1 -> 32x16)
        pxBox(ctx, x + 2, y + 3, w - 4, h - 4, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.light, MATERIALS.wood.deep);
        // Plank dividers & iron corner straps
        for (let sx = x + 6; sx < x + w - 4; sx += 5) {
          px(ctx, sx, y + 5, 1, h - 7, MATERIALS.wood.deep);
        }
        px(ctx, x + 3, y + 5, 2, h - 7, MATERIALS.metal.iron[2]);
        px(ctx, x + w - 5, y + 5, 2, h - 7, MATERIALS.metal.iron[2]);
        // Gold clasp
        px(ctx, x + Math.floor(w / 2) - 2, y + 7, 4, 3, MATERIALS.metal.gold[1]);
        dot(ctx, x + Math.floor(w / 2) - 1, y + 8, MATERIALS.metal.gold[0]);
        // Hinged lid (opens upward when player approaches!)
        if (lidOpen) {
          px(ctx, x + 3, y + 2, w - 6, 3, OUTLINE.deep); // dark interior
          pxBox(ctx, x + 1, y - 5, w - 2, 7, MATERIALS.wood.light, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.dark);
          px(ctx, x + 4, y - 3, w - 8, 1, MATERIALS.wood.dark);
        } else {
          pxBox(ctx, x + 1, y, w - 2, 5, MATERIALS.wood.light, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.dark);
        }
        break;
      }

      case 'seed_shop': {
        // 阿青种子杂货铺 (4x3 -> 64x48): Cozy green-and-cream striped awning stall
        pxTimberWall(ctx, x + 3, y + 14, w - 6, h - 16, true);
        pxShingledRoof(ctx, x, y - 3, w, 18, MATERIALS.roofGreen, true);
        // Striped canvas market awning
        for (let ax = x + 4; ax < x + w - 4; ax += 4) {
          const isGreen = ((ax - x) / 4) % 2 === 0;
          px(ctx, ax, y + 16, 4, 7, isGreen ? '#4da649' : '#f7edd5');
          px(ctx, ax, y + 22, 4, 1, isGreen ? '#327830' : '#d6c5a3');
        }
        px(ctx, x + 3, y + 23, w - 6, 1, OUTLINE.warm);
        // Shop counter, seed sacks & glowing shop window
        pxWindow(ctx, x + 8, y + 26, 16, 10, isNight);
        pxDoor(ctx, x + 28, y + 26, 10, 18, MATERIALS.woodDark);
        // Colorful seed sacks & flower pots outside
        pxBox(ctx, x + 42, y + 32, 7, 10, '#e3c796', OUTLINE.warm, '#f5e4c3', '#bd9f6d');
        px(ctx, x + 44, y + 35, 3, 3, '#eb4b5c'); // seed emblem
        pxBox(ctx, x + 50, y + 34, 7, 8, '#d9ba86', OUTLINE.warm, '#edd4a6', '#ab8c59');
        px(ctx, x + 52, y + 36, 3, 3, '#6dc24b');
        break;
      }

      case 'carpenter_shop': {
        // 鲁叔木工铺 (4x3 -> 64x48): Warm log cabin workshop with stacked timber
        pxTimberWall(ctx, x + 3, y + 14, w - 6, h - 16, false);
        pxShingledRoof(ctx, x, y - 4, w, 20, MATERIALS.roofWarm, true);
        pxDoor(ctx, x + 10, y + 26, 10, 18, MATERIALS.woodDark);
        pxWindow(ctx, x + 25, y + 24, 16, 11, isNight);
        // Hanging wooden saw emblem signboard
        pxBox(ctx, x + 25, y + 14, 16, 7, MATERIALS.ui.parchment, OUTLINE.warm);
        px(ctx, x + 28, y + 17, 10, 2, MATERIALS.metal.iron[1]);
        px(ctx, x + 27, y + 16, 3, 3, MATERIALS.wood.dark);
        // Stacked fresh logs by right wall
        for (let ly = y + 32; ly <= y + 40; ly += 4) {
          pxBox(ctx, x + 45, ly, 13, 4, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.deep);
          px(ctx, x + 55, ly + 1, 2, 2, '#f2d9ae');
        }
        break;
      }

      case 'community_shrine': {
        // 星谷收集龛 (3x2 -> 48x32): Ancient mossy stone shrine arch with golden star
        // Stone stepped platform
        pxBox(ctx, x + 2, y + h - 8, w - 4, 7, MATERIALS.stone.mid, OUTLINE.stone, MATERIALS.stone.highlight, MATERIALS.stone.deep);
        // Two carved stone pillars
        pxBox(ctx, x + 6, y + 4, 7, h - 11, MATERIALS.stone.light, OUTLINE.stone, MATERIALS.stone.highlight, MATERIALS.stone.dark);
        pxBox(ctx, x + w - 13, y + 4, 7, h - 11, MATERIALS.stone.light, OUTLINE.stone, MATERIALS.stone.highlight, MATERIALS.stone.dark);
        // Ornate mossy stone lintel & curved roof
        pxShingledRoof(ctx, x + 2, y - 6, w - 4, 12, MATERIALS.roofGreen, true);
        // Golden Valley Star centerpiece glowing in the shrine alcove
        pxBox(ctx, x + 15, y + 8, w - 30, h - 16, '#40544a', OUTLINE.stone);
        px(ctx, x + 22, y + 10, 4, 8, '#ffe45e');
        px(ctx, x + 19, y + 13, 10, 3, '#ffe45e');
        px(ctx, x + 23, y + 13, 2, 2, '#ffffff');
        // Spirit lanterns
        const glowCol = isNight ? '#ffe678' : '#f2c14e';
        px(ctx, x + 8, y + 14, 3, 4, glowCol);
        px(ctx, x + w - 11, y + 14, 3, 4, glowCol);
        break;
      }

      case 'village_well':
      case 'well': {
        // Stone Well (2x2 -> 32x32)
        // Round stone basin
        pxBox(ctx, x + 3, y + 14, w - 6, 15, MATERIALS.stone.mid, OUTLINE.stone, MATERIALS.stone.highlight, MATERIALS.stone.deep);
        // Stone brick lines
        for (let bx = x + 6; bx < x + w - 6; bx += 5) {
          px(ctx, bx, y + 18, 1, 9, MATERIALS.stone.deep);
        }
        px(ctx, x + 4, y + 22, w - 8, 1, MATERIALS.stone.deep);
        // Sparkling blue water inside well rim
        px(ctx, x + 6, y + 15, w - 12, 4, pal.water[1]);
        px(ctx, x + 8, y + 16, 6, 1, pal.waterFoam);
        // Two wooden support posts
        px(ctx, x + 5, y + 2, 3, 14, MATERIALS.woodDark.mid);
        px(ctx, x + w - 8, y + 2, 3, 14, MATERIALS.woodDark.mid);
        // Crossbar & hanging wooden bucket
        px(ctx, x + 7, y + 8, w - 14, 2, MATERIALS.wood.dark);
        px(ctx, x + Math.floor(w / 2), y + 10, 1, 4, '#d9c59c');
        pxBox(ctx, x + Math.floor(w / 2) - 2, y + 12, 5, 4, MATERIALS.wood.mid, OUTLINE.warm);
        // Cute shingled well roof
        pxShingledRoof(ctx, x + 1, y - 5, w - 2, 9, type === 'village_well' ? MATERIALS.roofBlue : MATERIALS.roofRed, true);
        break;
      }

      case 'recruitment_tavern': {
        // 星谷招募酒馆 (4x3 -> 64x48) — CENTERPIECE GACHA TAVERN!
        pxTimberWall(ctx, x + 2, y + 13, w - 4, h - 15, true);
        // Brick chimney
        pxBox(ctx, x + w - 12, y - 10, 7, 14, MATERIALS.brick.mid, OUTLINE.warm, MATERIALS.brick.light);
        // Grand blue-slate shingled gabled tavern roof with golden ridge trim
        pxShingledRoof(ctx, x - 1, y - 5, w + 2, 20, MATERIALS.roofBlue, true);
        px(ctx, x + 8, y - 4, w - 16, 1, MATERIALS.metal.gold[0]);
        // Warm stained-glass pub windows
        pxWindow(ctx, x + 7, y + 23, 13, 11, true); // Tavern always feels warmly lit!
        pxWindow(ctx, x + w - 20, y + 23, 13, 11, true);
        // Grand arched double tavern doors
        pxDoor(ctx, x + 25, y + 24, 14, 20, MATERIALS.woodDark);
        // Swinging Golden Wax-Seal Gacha Signboard over door!
        pxBox(ctx, x + 23, y + 14, 18, 8, MATERIALS.ui.parchment, OUTLINE.warm, '#ffffff', MATERIALS.ui.parchmentDark);
        // Wax-seal card icon on tavern sign
        px(ctx, x + 29, y + 15, 6, 6, '#d93d48');
        px(ctx, x + 31, y + 17, 2, 2, '#ffe45e');
        // Oak wine barrels beside tavern entrance
        pxBox(ctx, x + 5, y + 36, 7, 8, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.deep);
        px(ctx, x + 6, y + 38, 5, 1, MATERIALS.metal.iron[2]);
        px(ctx, x + 6, y + 41, 5, 1, MATERIALS.metal.iron[2]);
        pxBox(ctx, x + w - 12, y + 36, 7, 8, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.deep);
        px(ctx, x + w - 11, y + 38, 5, 1, MATERIALS.metal.iron[2]);
        break;
      }

      case 'blacksmith_stall': {
        // 莫师傅铁匠铺 (3x2 -> 48x32)
        pxBox(ctx, x + 2, y + 8, w - 4, h - 10, MATERIALS.stone.mid, OUTLINE.stone, MATERIALS.stone.light, MATERIALS.stone.deep);
        pxShingledRoof(ctx, x, y - 3, w, 13, MATERIALS.roofWarm, false);
        // Glowing orange brick forge furnace
        pxBox(ctx, x + 5, y + 12, 14, 15, MATERIALS.brick.mid, OUTLINE.warm, MATERIALS.brick.light, MATERIALS.brick.dark);
        px(ctx, x + 8, y + 17, 8, 8, '#40180e');
        px(ctx, x + 9, y + 19, 6, 5, '#ff7b29');
        px(ctx, x + 10, y + 20, 4, 3, '#ffe45e');
        // Chimney stack
        pxBox(ctx, x + 8, y - 10, 7, 13, MATERIALS.stone.dark, OUTLINE.stone);
        // Heavy iron anvil on wooden block
        px(ctx, x + 26, y + 21, 8, 6, MATERIALS.woodDark.mid);
        px(ctx, x + 24, y + 17, 12, 4, OUTLINE.metal);
        px(ctx, x + 25, y + 18, 10, 2, MATERIALS.metal.iron[1]);
        px(ctx, x + 25, y + 18, 8, 1, MATERIALS.metal.iron[0]);
        // Hanging hammer & tool rack
        px(ctx, x + 38, y + 12, 6, 12, MATERIALS.woodDark.dark);
        px(ctx, x + 40, y + 14, 2, 7, MATERIALS.metal.gold[1]);
        break;
      }

      case 'coop': {
        // 木制鸡舍 (3x2 -> 48x32)
        pxTimberWall(ctx, x + 3, y + 10, w - 6, h - 12, false);
        pxShingledRoof(ctx, x, y - 4, w, 16, MATERIALS.roofStraw, true);
        // Cozy round window + little chicken hatch door with ramp
        pxWindow(ctx, x + 7, y + 15, 8, 7, isNight);
        pxDoor(ctx, x + 19, y + 15, 9, 14, MATERIALS.woodDark);
        // Tiny side chicken flap door & wooden ramp
        px(ctx, x + 32, y + 20, 8, 8, OUTLINE.warm);
        px(ctx, x + 33, y + 21, 6, 6, '#382012');
        px(ctx, x + 33, y + 27, 7, 4, MATERIALS.woodPlank.light);
        // Cute hay tuft
        px(ctx, x + 6, y + 26, 6, 4, MATERIALS.roofStraw.mid);
        px(ctx, x + 7, y + 26, 4, 2, MATERIALS.roofStraw.highlight);
        break;
      }

      case 'barn': {
        // 暖红畜棚 (4x3 -> 64x48): Classic Stardew Red Gambrel Barn
        pxBox(ctx, x + 3, y + 14, w - 6, h - 16, MATERIALS.roofRed.mid, OUTLINE.warm, MATERIALS.roofRed.light, MATERIALS.roofRed.deep);
        // Vertical red barn siding stripes
        for (let sx = x + 7; sx < x + w - 5; sx += 5) {
          px(ctx, sx, y + 16, 1, h - 19, MATERIALS.roofRed.dark);
        }
        // Gambrel dark shingled roof with white trim
        pxShingledRoof(ctx, x, y - 6, w, 22, MATERIALS.roofWarm, true);
        // Hay loft shutter window
        pxBox(ctx, x + Math.floor(w / 2) - 5, y + 6, 10, 8, '#3d2415', '#f7f1e3');
        px(ctx, x + Math.floor(w / 2) - 3, y + 10, 6, 3, MATERIALS.roofStraw.highlight);
        // Iconic white-framed X-braced double barn doors
        const dx = x + Math.floor(w / 2) - 10;
        pxBox(ctx, dx, y + 24, 20, 21, MATERIALS.roofRed.dark, '#f7f1e3');
        px(ctx, dx + 9, y + 24, 2, 21, '#f7f1e3');
        // Crisp diagonal X white beams
        for (let i = 0; i < 8; i++) {
          dot(ctx, dx + 2 + i, y + 26 + i * 2, '#f7f1e3');
          dot(ctx, dx + 8 - i, y + 26 + i * 2, '#f7f1e3');
          dot(ctx, dx + 11 + i, y + 26 + i * 2, '#f7f1e3');
          dot(ctx, dx + 18 - i, y + 26 + i * 2, '#f7f1e3');
        }
        pxWindow(ctx, x + 8, y + 26, 9, 9, isNight, '#f7f1e3');
        pxWindow(ctx, x + w - 17, y + 26, 9, 9, isNight, '#f7f1e3');
        break;
      }

      case 'windmill': {
        // 风车磨坊 (3x3 -> 48x48): Stone & timber tower (rotating sails drawn live in drawBuilding!)
        // Tapered stone-and-plaster tower
        pxBox(ctx, x + 8, y + 18, w - 16, h - 20, MATERIALS.plaster.mid, OUTLINE.warm, MATERIALS.plaster.highlight, MATERIALS.plaster.dark);
        pxBox(ctx, x + 6, y + 32, w - 12, h - 34, MATERIALS.stone.mid, OUTLINE.stone, MATERIALS.stone.light, MATERIALS.stone.deep);
        pxBox(ctx, x + 11, y + 4, w - 22, 16, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.light, MATERIALS.wood.dark);
        // Conical red shingled windmill cap
        pxShingledRoof(ctx, x + 8, y - 8, w - 16, 13, MATERIALS.roofRed, true);
        // Door & upper miller window
        pxDoor(ctx, x + Math.floor(w / 2) - 4, y + 33, 8, 13, MATERIALS.woodDark);
        pxWindow(ctx, x + Math.floor(w / 2) - 4, y + 20, 8, 7, isNight);
        // Center axle hub where rotating sails attach
        pxBox(ctx, x + Math.floor(w / 2) - 3, y + 8, 6, 6, MATERIALS.woodDark.dark, OUTLINE.warm, MATERIALS.metal.gold[1]);
        break;
      }

      case 'bakery': {
        // 砖窑烘焙屋 (3x3 -> 48x48)
        pxBox(ctx, x + w - 12, y - 10, 7, 15, MATERIALS.brick.mid, OUTLINE.warm, MATERIALS.brick.light);
        pxTimberWall(ctx, x + 3, y + 14, w - 6, h - 16, true);
        pxShingledRoof(ctx, x, y - 4, w, 20, MATERIALS.roofWarm, true);
        // Cozy arched brick hearth oven on right side
        pxBox(ctx, x + 28, y + 24, 14, 18, MATERIALS.brick.mid, OUTLINE.warm, MATERIALS.brick.light, MATERIALS.brick.dark);
        px(ctx, x + 31, y + 30, 8, 8, '#3b180e');
        px(ctx, x + 32, y + 32, 6, 5, '#ff8e38');
        px(ctx, x + 33, y + 33, 4, 3, '#ffe978');
        // Bakery door & bread display window
        pxDoor(ctx, x + 16, y + 28, 9, 16, MATERIALS.woodDark);
        pxWindow(ctx, x + 5, y + 24, 9, 9, isNight);
        // Golden croissant/bread sign
        pxBox(ctx, x + 14, y + 15, 16, 7, MATERIALS.ui.parchment, OUTLINE.warm);
        px(ctx, x + 18, y + 17, 8, 3, '#d98838');
        px(ctx, x + 19, y + 17, 6, 1, '#f7c873');
        break;
      }

      case 'silo': {
        // 谷仓筒仓 (2x3 -> 32x48)
        pxBox(ctx, x + 4, y + 6, w - 8, h - 8, MATERIALS.brick.mid, OUTLINE.warm, MATERIALS.brick.light, MATERIALS.brick.dark);
        // Cylindrical highlight stripe
        px(ctx, x + 7, y + 8, 5, h - 12, MATERIALS.brick.light);
        // Horizontal iron reinforcing bands
        for (const by of [y + 15, y + 26, y + 37]) {
          px(ctx, x + 4, by, w - 8, 2, MATERIALS.metal.iron[2]);
          px(ctx, x + 7, by, 5, 1, MATERIALS.metal.iron[0]);
        }
        // Domed slate-blue metal silo roof
        pxShingledRoof(ctx, x + 2, y - 7, w - 4, 14, MATERIALS.roofBlue, true);
        px(ctx, x + Math.floor(w / 2) - 2, y - 10, 4, 4, MATERIALS.metal.gold[1]);
        // Small hatch door
        pxDoor(ctx, x + Math.floor(w / 2) - 3, y + h - 13, 6, 10, MATERIALS.woodDark);
        break;
      }

      case 'dormitory': {
        // 田园宿舍 (3x2 -> 48x32)
        pxTimberWall(ctx, x + 2, y + 9, w - 4, h - 11, false);
        pxShingledRoof(ctx, x, y - 4, w, 15, MATERIALS.roofRed, true);
        pxDoor(ctx, x + 10, y + 17, 8, 13, MATERIALS.woodDark);
        pxDoor(ctx, x + w - 18, y + 17, 8, 13, MATERIALS.woodDark);
        pxWindow(ctx, x + 20, y + 15, 8, 8, isNight);
        // Cute lantern between doors
        px(ctx, x + 23, y + 25, 2, 3, isNight ? '#ffe678' : '#d99e42');
        break;
      }

      case 'coffee_house': {
        // 星谷咖啡馆 (3x2 -> 48x32)
        pxTimberWall(ctx, x + 2, y + 10, w - 4, h - 12, true);
        pxShingledRoof(ctx, x, y - 4, w, 15, MATERIALS.roofWarm, true);
        // Burgundy & cream striped cafe awning
        for (let ax = x + 3; ax < x + w - 3; ax += 4) {
          const red = ((ax - x) / 4) % 2 === 0;
          px(ctx, ax, y + 11, 4, 5, red ? '#a63844' : '#f7edd5');
        }
        px(ctx, x + 2, y + 16, w - 4, 1, OUTLINE.warm);
        pxDoor(ctx, x + 6, y + 18, 8, 12, MATERIALS.woodDark);
        pxWindow(ctx, x + 18, y + 18, 12, 8, true);
        // Steaming golden coffee cup emblem!
        pxBox(ctx, x + 33, y + 18, 10, 9, MATERIALS.ui.parchment, OUTLINE.warm);
        px(ctx, x + 36, y + 21, 4, 4, '#6e3f24');
        dot(ctx, x + 40, y + 22, '#6e3f24');
        dot(ctx, x + 37, y + 19, '#ffffff');
        break;
      }

      case 'manor_hall': {
        // 庄园议事厅 (4x3 -> 64x48): Grand Estate Manor Hall with gold-trimmed blue roof & crest banner
        pxTimberWall(ctx, x + 2, y + 14, w - 4, h - 16, true);
        // Ornate pitched roof with gold ridge
        pxShingledRoof(ctx, x - 1, y - 7, w + 2, 23, MATERIALS.roofBlue, true);
        px(ctx, x + 10, y - 6, w - 20, 2, MATERIALS.metal.gold[1]);
        px(ctx, x + 12, y - 6, w - 24, 1, MATERIALS.metal.gold[0]);
        // Stone classical pillars
        for (const cx of [x + 6, x + 20, x + w - 23, x + w - 9]) {
          pxBox(ctx, cx, y + 18, 4, h - 20, MATERIALS.stone.light, OUTLINE.stone, '#ffffff', MATERIALS.stone.dark);
        }
        // Grand double oak doors
        pxDoor(ctx, x + Math.floor(w / 2) - 7, y + 26, 14, 18, MATERIALS.woodDark);
        // Tall arched windows
        pxWindow(ctx, x + 11, y + 23, 8, 12, isNight);
        pxWindow(ctx, x + w - 19, y + 23, 8, 12, isNight);
        // Crimson & Gold Manor Crest Banner in center pediment
        pxBox(ctx, x + Math.floor(w / 2) - 5, y + 8, 10, 12, '#b82e3d', MATERIALS.metal.gold[1]);
        px(ctx, x + Math.floor(w / 2) - 2, y + 11, 4, 5, MATERIALS.metal.gold[0]);
        break;
      }

      default:
        pxTimberWall(ctx, x + 2, y + 10, w - 4, h - 12, false);
        pxShingledRoof(ctx, x, y - 2, w, 14, MATERIALS.roofRed, true);
        break;
    }
  }

  _drawWindmillSails(ctx, cx, cy, angle) {
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(angle);
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      // Wooden main spar
      px(ctx, -2, -38, 4, 38, OUTLINE.warm);
      px(ctx, -1, -37, 2, 36, MATERIALS.wood.light);
      // Cream canvas lattice sail on right side of spar
      px(ctx, 2, -35, 11, 26, OUTLINE.warm);
      px(ctx, 3, -34, 9, 24, '#f5ebd1');
      // Lattice crossbars
      for (let sy = -30; sy <= -14; sy += 6) {
        px(ctx, 2, sy, 10, 2, MATERIALS.wood.mid);
      }
      px(ctx, 7, -34, 2, 24, MATERIALS.wood.dark);
    }
    // Center brass/wood cap
    px(ctx, -5, -5, 10, 10, OUTLINE.warm);
    px(ctx, -3, -3, 6, 6, MATERIALS.metal.gold[1]);
    px(ctx, -2, -2, 3, 3, MATERIALS.metal.gold[0]);
    ctx.restore();
  }

  drawBuilding(ctx, type, x, y, w, h, season, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const isNight = !!opts.isNight;
    const lidOpen = !!opts.lidOpen;
    const activeSeason = season || this.season;
    const c = this._getBuildingCanvas(type, w, h, activeSeason, isNight, lidOpen);
    if (c) {
      // Logical padding was padX=3, padTop=14 scaled 2x -> offset (-6, -28)
      ctx.drawImage(c, Math.round(x - 6), Math.round(y - 28));
    }

    // Live rotating Windmill sails!
    if (type === 'windmill') {
      const sailAngle = typeof opts.sailAngle === 'number' ? opts.sailAngle : animTime * 0.65;
      this._drawWindmillSails(ctx, x + (w * TILE) / 2, y + 22, sailAngle);
    }

    // Subtle pulsing working glow
    if (opts.working) {
      const pulse = 0.5 + 0.5 * Math.sin(animTime * 5.0);
      ctx.save();
      ctx.fillStyle = `rgba(255, 224, 110, ${(0.25 + pulse * 0.25).toFixed(2)})`;
      ctx.fillRect(Math.round(x + w * TILE * 0.5 - 6), Math.round(y - 8), 12, 4);
      ctx.restore();
    }

    // Ready-to-collect floating parchment bubble (if caller passes readyItemId)
    if (opts.readyItemId) {
      const bob = Math.round(Math.sin(animTime * 4.0) * 3);
      const bx = Math.round(x + (w * TILE) / 2 - 14);
      const by = Math.round(y - 34 + bob);
      pxBox(ctx, bx, by, 28, 28, MATERIALS.ui.parchment, OUTLINE.warm, '#ffffff', MATERIALS.ui.parchmentDark);
      px(ctx, bx + 11, by + 27, 6, 4, OUTLINE.warm);
      px(ctx, bx + 12, by + 27, 4, 3, MATERIALS.ui.parchment);
      this.drawItemIcon(ctx, opts.readyItemId, bx + 4, by + 4, 20);
    }
  }

  // ==========================================================================
  // 4. SINGLE-TILE MAP OBJECTS (TREES, DEBRIS, FORAGE, LANTERNS, MACHINES)
  // ==========================================================================

  _getTreeParts(variant, season) {
    const v = variant === 'oak' ? 'oak' : 'pine';
    const key = `tree:${season}:${v}`;
    let parts = this.objectCache.get(key);
    if (parts) return parts;

    const pal = getSeasonPalette(season);
    // Split into trunk & canopy so canopy can fade cleanly when player walks behind!
    const trunk = makeScaledCanvas(24, 36, 2, (ctx) => {
      // Soft ground shadow
      ctx.fillStyle = 'rgba(30, 20, 10, 0.24)';
      ctx.fillRect(4, 30, 16, 4);
      // Textured sturdy trunk with roots
      px(ctx, 9, 17, 6, 15, OUTLINE.warm);
      px(ctx, 10, 18, 4, 13, pal.trunk[0]);
      px(ctx, 10, 18, 1, 12, pal.trunk[3]); // sunlit bark edge
      px(ctx, 13, 18, 1, 13, pal.trunk[2]); // shaded bark
      // Flared roots
      px(ctx, 7, 30, 10, 3, OUTLINE.warm);
      px(ctx, 8, 30, 8, 2, pal.trunk[1]);
      px(ctx, 9, 30, 3, 1, pal.trunk[3]);
    });

    const canopy = makeScaledCanvas(24, 36, 2, (ctx) => {
      if (v === 'pine') {
        const pn = pal.pine;
        // Layered lush evergreen pine tiers
        const tiers = [
          [12, 2, 4, 6],
          [12, 7, 7, 7],
          [12, 13, 9, 7],
          [12, 18, 10, 6],
        ];
        for (const [cx, topY, halfW, th] of tiers) {
          for (let r = 0; r < th; r++) {
            const w = Math.max(2, Math.round(((r + 1) / th) * halfW * 2));
            const lx = Math.round(cx - w / 2);
            px(ctx, lx - 1, topY + r, w + 2, 1, OUTLINE.foliage);
            px(ctx, lx, topY + r, w, 1, r < th * 0.45 ? pn[0] : pn[1]);
            // Sunlit left highlights
            if (w >= 4) px(ctx, lx + 1, topY + r, Math.ceil(w * 0.35), 1, pn[3]);
            // Winter snow caps or pine tips
            if (pal.id === 'winter' && r < 2) {
              px(ctx, lx + 1, topY + r, Math.max(1, w - 2), 1, pn[4]);
            }
          }
        }
      } else {
        // Lush rounded oak canopy (spring blossoms on some accents, fiery autumn, frosty winter)
        const ok = pal.oak;
        const bl = pal.oakBlossom;
        pxOval(ctx, 12, 13, 9.5, 8.8, ok[1], OUTLINE.foliage);
        pxOval(ctx, 9, 10, 6.0, 5.5, ok[0]);
        pxOval(ctx, 15, 11, 5.2, 5.0, ok[0]);
        pxOval(ctx, 11, 8, 5.0, 3.8, ok[3]);
        // Sunlit leaf dapple & blossoms
        for (const [dx, dy] of [[7, 8], [11, 6], [15, 9], [8, 13], [14, 14]]) {
          px(ctx, dx, dy, 2, 2, pal.id === 'spring' ? bl[3] : ok[4]);
        }
        if (pal.id === 'spring') {
          dot(ctx, 9, 10, bl[0]);
          dot(ctx, 13, 12, bl[0]);
          dot(ctx, 6, 12, bl[3]);
        }
      }
    });

    parts = { trunk, canopy };
    this.objectCache.set(key, parts);
    return parts;
  }

  _getStaticObjectCanvas(type, variant, itemId, season, isNight) {
    const key = `obj:${type}:${variant || ''}:${itemId || ''}:${season}:${isNight ? 1 : 0}`;
    let c = this.objectCache.get(key);
    if (c) return c;

    const pal = getSeasonPalette(season);
    c = makeScaledCanvas(16, 20, 2, (ctx) => {
      // Base y=4..19 corresponds to the tile (16x16), y=0..3 gives slight headroom
      const ty = 4;
      switch (type) {
        case 'weed':
          px(ctx, 3, ty + 11, 10, 4, OUTLINE.foliage);
          px(ctx, 4, ty + 8, 2, 6, MATERIALS.leaf.mid);
          px(ctx, 7, ty + 6, 2, 8, MATERIALS.leaf.bright);
          px(ctx, 10, ty + 7, 2, 7, MATERIALS.leaf.mid);
          px(ctx, 2, ty + 10, 2, 4, MATERIALS.leaf.dark);
          px(ctx, 12, ty + 10, 2, 4, MATERIALS.leaf.dark);
          dot(ctx, 7, ty + 6, MATERIALS.leaf.sprout);
          dot(ctx, 10, ty + 7, pal.grassFlowers[0]);
          break;

        case 'twig':
          px(ctx, 3, ty + 11, 10, 3, OUTLINE.warm);
          px(ctx, 4, ty + 12, 8, 1, MATERIALS.wood.light);
          px(ctx, 7, ty + 8, 5, 2, OUTLINE.warm);
          px(ctx, 8, ty + 9, 3, 1, MATERIALS.wood.mid);
          dot(ctx, 11, ty + 8, MATERIALS.leaf.bright);
          break;

        case 'rock':
          pxOval(ctx, 8, ty + 11, 5.5, 4.2, MATERIALS.stone.mid, OUTLINE.stone);
          pxOval(ctx, 7, ty + 9, 3.2, 2.0, MATERIALS.stone.light);
          px(ctx, 6, ty + 8, 2, 1, MATERIALS.stone.highlight);
          px(ctx, 9, ty + 11, 2, 2, MATERIALS.stone.deep);
          break;

        case 'stump':
          px(ctx, 3, ty + 8, 10, 7, OUTLINE.warm);
          px(ctx, 4, ty + 9, 8, 5, pal.trunk[0]);
          px(ctx, 4, ty + 9, 2, 5, pal.trunk[3]);
          // Cut top with concentric rings
          px(ctx, 4, ty + 7, 8, 3, OUTLINE.warm);
          px(ctx, 5, ty + 8, 6, 2, '#ebd1a4');
          px(ctx, 7, ty + 8, 2, 1, '#c99f65');
          break;

        case 'fence':
          // Rustic oak fence post & side rails
          pxBox(ctx, 0, ty + 6, 16, 3, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.dark);
          pxBox(ctx, 0, ty + 11, 16, 3, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.light, MATERIALS.wood.deep);
          pxBox(ctx, 5, ty + 2, 6, 13, MATERIALS.wood.light, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.dark);
          dot(ctx, 7, ty + 7, OUTLINE.deep);
          dot(ctx, 7, ty + 12, OUTLINE.deep);
          break;

        case 'lantern':
          // Street lantern post (tall, warm glowing glass at night)
          px(ctx, 5, ty + 13, 6, 3, MATERIALS.stone.dark);
          px(ctx, 7, ty + 3, 2, 11, OUTLINE.metal);
          px(ctx, 7, ty + 4, 1, 10, MATERIALS.metal.iron[1]);
          // Lantern cap & housing
          px(ctx, 4, ty - 1, 8, 2, OUTLINE.metal);
          px(ctx, 5, ty - 2, 6, 1, MATERIALS.metal.iron[2]);
          pxBox(ctx, 5, ty + 1, 6, 5, isNight ? '#ffe678' : '#b8d7e6', OUTLINE.metal, isNight ? '#ffffff' : '#e0f4ff');
          break;

        case 'sprinkler':
          // 4-way Copper & Iron Sprinkler
          px(ctx, 5, ty + 9, 6, 5, OUTLINE.metal);
          px(ctx, 6, ty + 10, 4, 3, MATERIALS.metal.iron[1]);
          px(ctx, 3, ty + 10, 10, 2, MATERIALS.metal.copper[1]);
          px(ctx, 7, ty + 7, 2, 6, MATERIALS.metal.copper[0]);
          dot(ctx, 7, ty + 7, '#a8ecff');
          break;

        case 'quality_sprinkler':
          // Gleaming Gold & Steel 3x3 Quality Sprinkler
          pxBox(ctx, 4, ty + 8, 8, 7, MATERIALS.metal.silver[1], OUTLINE.metal, '#ffffff', MATERIALS.metal.silver[3]);
          px(ctx, 2, ty + 10, 12, 2, MATERIALS.metal.gold[1]);
          px(ctx, 7, ty + 6, 2, 7, MATERIALS.metal.gold[0]);
          dot(ctx, 7, ty + 6, '#bdf4ff');
          break;

        case 'scarecrow':
          // Adorable Stardew Straw-Hat Scarecrow!
          px(ctx, 7, ty + 9, 2, 7, MATERIALS.woodDark.mid);
          px(ctx, 2, ty + 6, 12, 2, MATERIALS.wood.mid);
          // Patchy plaid tunic
          pxBox(ctx, 5, ty + 5, 6, 7, '#5882b0', OUTLINE.warm, '#7ea8d6', '#395a80');
          dot(ctx, 8, ty + 8, '#e39642'); // patch
          // Turnip head
          pxOval(ctx, 8, ty + 3, 3.0, 2.5, '#f2d9ae', OUTLINE.warm);
          dot(ctx, 7, ty + 3, OUTLINE.warm);
          dot(ctx, 9, ty + 3, OUTLINE.warm);
          // Straw hat
          px(ctx, 3, ty, 10, 2, MATERIALS.roofStraw.mid);
          px(ctx, 5, ty - 2, 6, 2, MATERIALS.roofStraw.highlight);
          px(ctx, 5, ty, 6, 1, '#c94338');
          break;

        case 'keg':
          // Banded Oak Wine Keg
          pxBox(ctx, 3, ty + 2, 10, 13, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.deep);
          px(ctx, 4, ty + 5, 8, 1, MATERIALS.metal.iron[2]);
          px(ctx, 4, ty + 11, 8, 1, MATERIALS.metal.iron[2]);
          px(ctx, 6, ty + 3, 2, 11, MATERIALS.wood.light);
          // Tap spigot
          px(ctx, 7, ty + 9, 2, 2, MATERIALS.metal.gold[1]);
          break;

        case 'preserves_jar':
          // Plump Oak & Copper Preserves Jar
          pxBox(ctx, 3, ty + 4, 10, 11, MATERIALS.woodPlank.mid, OUTLINE.warm, MATERIALS.woodPlank.highlight, MATERIALS.woodPlank.dark);
          pxBox(ctx, 4, ty + 2, 8, 3, MATERIALS.woodDark.light, OUTLINE.warm, MATERIALS.wood.highlight);
          px(ctx, 4, ty + 8, 8, 2, MATERIALS.metal.copper[1]);
          px(ctx, 6, ty + 6, 4, 3, '#e04f5f'); // berry jam crest
          break;

        case 'cheese_press':
          // Wooden Screw-Press Cheese Maker
          pxBox(ctx, 3, ty + 9, 10, 6, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.light, MATERIALS.wood.deep);
          px(ctx, 4, ty + 3, 2, 7, MATERIALS.woodDark.mid);
          px(ctx, 10, ty + 3, 2, 7, MATERIALS.woodDark.mid);
          px(ctx, 3, ty + 2, 10, 2, MATERIALS.woodDark.dark);
          // Golden press screw & cheese wheel inside
          px(ctx, 7, ty, 2, 9, MATERIALS.metal.iron[1]);
          px(ctx, 5, ty, 6, 1, MATERIALS.metal.gold[0]);
          px(ctx, 6, ty + 8, 4, 3, '#f7cf48');
          break;

        case 'forage':
          this._bakeForageGround(ctx, itemId || 'wild_berry', ty);
          break;

        default:
          pxOval(ctx, 8, ty + 10, 4, 4, MATERIALS.stone.mid, OUTLINE.stone);
          break;
      }
    });
    this.objectCache.set(key, c);
    return c;
  }

  _bakeForageGround(ctx, itemId, ty) {
    if (itemId === 'daffodil') {
      px(ctx, 7, ty + 8, 2, 6, OUTLINE.foliage);
      px(ctx, 5, ty + 10, 2, 3, MATERIALS.leaf.bright);
      px(ctx, 9, ty + 10, 2, 3, MATERIALS.leaf.bright);
      px(ctx, 5, ty + 4, 6, 5, '#f5df5b');
      px(ctx, 6, ty + 5, 4, 3, '#ffffff');
      px(ctx, 7, ty + 6, 2, 2, '#f29e2e');
    } else if (itemId === 'mushroom') {
      px(ctx, 6, ty + 10, 4, 5, OUTLINE.warm);
      px(ctx, 7, ty + 11, 2, 3, '#f2e6cf');
      pxOval(ctx, 8, ty + 8, 5.0, 3.2, '#b86842', OUTLINE.warm);
      dot(ctx, 6, ty + 7, '#f7ebd2');
      dot(ctx, 9, ty + 6, '#f7ebd2');
      dot(ctx, 10, ty + 8, '#f7ebd2');
    } else if (itemId === 'winter_holly') {
      pxOval(ctx, 8, ty + 10, 5.2, 3.8, '#3d7d5e', '#1e4533');
      px(ctx, 6, ty + 8, 2, 2, '#e33b49');
      px(ctx, 9, ty + 9, 2, 2, '#e33b49');
      px(ctx, 7, ty + 11, 2, 2, '#ff6b78');
      dot(ctx, 5, ty + 7, '#ffffff');
    } else {
      // wild_berry
      pxOval(ctx, 8, ty + 10, 5.2, 4.0, MATERIALS.leaf.mid, OUTLINE.foliage);
      px(ctx, 5, ty + 8, 2, 2, '#e34262');
      px(ctx, 9, ty + 8, 2, 2, '#e34262');
      px(ctx, 7, ty + 11, 2, 2, '#ff738f');
    }
  }

  drawObject(ctx, obj, x, y, season, animTime, opts = {}) {
    if (!obj) return;
    ctx.imageSmoothingEnabled = false;
    const activeSeason = season || this.season;
    const shakeX = Math.round(opts.shakeX || 0);

    if (obj.type === 'tree') {
      const parts = this._getTreeParts(obj.variant, activeSeason);
      if (!parts) return;
      const drawX = Math.round(x - 8 + shakeX);
      const drawY = Math.round(y - 38);
      ctx.drawImage(parts.trunk, drawX, drawY);
      const sway = Math.round(Math.sin(animTime * 1.7 + x * 0.05 + y * 0.08));
      const alpha = typeof opts.canopyAlpha === 'number' ? opts.canopyAlpha : 1;
      if (alpha < 0.99) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(parts.canopy, drawX + sway, drawY);
        ctx.restore();
      } else {
        ctx.drawImage(parts.canopy, drawX + sway, drawY);
      }
      return;
    }

    const isNight = !!opts.isNight;
    const c = this._getStaticObjectCanvas(obj.type, obj.variant, obj.itemId, activeSeason, isNight);
    if (!c) return;

    // Processing machines bounce gently like Stardew Kegs / Jars!
    let scaleX = 1;
    let scaleY = 1;
    if (obj.processing) {
      const pulse = Math.sin(animTime * 7.0 + x * 0.1);
      scaleX = 1 + pulse * 0.05;
      scaleY = 1 - pulse * 0.06;
    }

    const dw = Math.round(32 * scaleX);
    const dh = Math.round(40 * scaleY);
    const dx = Math.round(x + (32 - dw) / 2 + shakeX);
    const dy = Math.round(y - 8 + (40 - dh));
    ctx.drawImage(c, dx, dy, dw, dh);

    // Subtle sparkle on forageables or ready machines
    if (obj.type === 'forage' || obj.readyItemId) {
      const sp = Math.sin(animTime * 4.0 + x * 0.17);
      if (sp > 0.35) {
        const sx = Math.round(x + 21);
        const sy = Math.round(y + 4);
        px(ctx, sx, sy - 2, 2, 6, '#fff6a6');
        px(ctx, sx - 2, sy, 6, 2, '#fff6a6');
      }
    }
  }

  // ==========================================================================
  // 5. CHARACTERS (PLAYER FARMER + 6 VILLAGERS + ALL 28 GACHA WORKERS!)
  // ==========================================================================

  _resolvePalette(spec) {
    if (!spec || spec.isPlayer) return PLAYER_PALETTE;
    if (spec.palette) return spec.palette;
    if (spec.workerId && WORKER_MAP[spec.workerId]) return WORKER_MAP[spec.workerId].palette;
    if (spec.id && WORKER_MAP[spec.id]) return WORKER_MAP[spec.id].palette;
    if (spec.id && VILLAGER_MAP[spec.id]) return VILLAGER_MAP[spec.id].palette;
    return PLAYER_PALETTE;
  }

  _getCharSprite(spec, facing, walkFrame) {
    const pal = this._resolvePalette(spec);
    const f = facing || 'down';
    const wf = (walkFrame | 0) & 3;
    const idTag = spec?.isPlayer ? 'player' : (spec?.id || spec?.workerId || JSON.stringify(pal));
    const key = `${idTag}:${f}:${wf}`;
    let c = this.charCache.get(key);
    if (c) return c;

    // 16x24 pixel-art Stardew character scaled 2x -> 32x48px
    c = makeScaledCanvas(16, 24, 2, (ctx) => {
      this._bakeCharacter(ctx, pal, f, wf);
    });
    this.charCache.set(key, c);
    return c;
  }

  _bakeCharacter(ctx, pal, facing, wf) {
    const skin = pal.skin || '#f2c8a4';
    const skinDk = shadeHex(skin, -26);
    const hair = pal.hair || '#4a3525';
    const hairHi = shadeHex(hair, 24);
    const hairDk = shadeHex(hair, -22);
    const outfit = pal.outfit || '#5a8f49';
    const outfitHi = shadeHex(outfit, 22);
    const outfitDk = shadeHex(outfit, -26);
    const pants = pal.pants || '#455d7a';
    const pantsDk = shadeHex(pants, -22);
    const accent = pal.accent || '#f0c44d';

    // Walk animation bob & leg stride (wf: 0 idle, 1 left-step, 2 idle, 3 right-step)
    const bob = (wf === 1 || wf === 3) ? -1 : 0;
    const legL = wf === 1 ? -1 : (wf === 3 ? 1 : 0);
    const legR = -legL;
    const armSwing = wf === 1 ? 1 : (wf === 3 ? -1 : 0);

    // --- Boots & Legs (y: 17..22) ---
    if (facing === 'left' || facing === 'right') {
      const dir = facing === 'right' ? 1 : -1;
      px(ctx, 6 + legL * dir, 18, 3, 4, OUTLINE.warm);
      px(ctx, 7 + legL * dir, 18, 2, 3, pants);
      px(ctx, 6 + legL * dir, 21, 3, 2, MATERIALS.woodDark.dark);
      px(ctx, 7 + legR * dir, 18, 3, 4, OUTLINE.warm);
      px(ctx, 7 + legR * dir, 18, 2, 3, pantsDk);
      px(ctx, 7 + legR * dir, 21, 3, 2, MATERIALS.woodDark.deep);
    } else {
      // Left leg
      px(ctx, 4, 18 + Math.min(0, legL), 4, 5, OUTLINE.warm);
      px(ctx, 5, 18 + Math.min(0, legL), 2, 3, pants);
      px(ctx, 5, 21 + Math.min(0, legL), 2, 1, MATERIALS.woodDark.dark);
      // Right leg
      px(ctx, 8, 18 + Math.min(0, legR), 4, 5, OUTLINE.warm);
      px(ctx, 9, 18 + Math.min(0, legR), 2, 3, pants);
      px(ctx, 9, 21 + Math.min(0, legR), 2, 1, MATERIALS.woodDark.dark);
    }

    // --- Torso / Outfit (y: 11..18 + bob) ---
    const ty = 12 + bob;
    px(ctx, 4, ty, 8, 7, OUTLINE.warm);
    px(ctx, 5, ty + 1, 6, 5, outfit);
    px(ctx, 5, ty + 1, 6, 1, outfitHi);
    px(ctx, 5, ty + 5, 6, 1, outfitDk);

    // Player overalls / apron / scarf accents
    if (pal.accessory === 'overalls') {
      px(ctx, 5, ty + 3, 6, 3, pants);
      px(ctx, 5, ty + 1, 1, 3, pants);
      px(ctx, 10, ty + 1, 1, 3, pants);
      dot(ctx, 5, ty + 3, accent);
      dot(ctx, 10, ty + 3, accent);
    } else if (pal.accessory === 'apron') {
      px(ctx, 6, ty + 2, 4, 4, '#f7f1e3');
      px(ctx, 5, ty + 3, 6, 1, accent);
    } else if (pal.accessory === 'scarf') {
      px(ctx, 4, ty, 8, 2, accent);
      px(ctx, 9, ty + 2, 2, 3, accent);
    } else {
      // Cozy collar / sash accent
      px(ctx, 7, ty + 1, 2, 2, accent);
      px(ctx, 5, ty + 4, 6, 1, shadeHex(accent, -15));
    }

    // --- Arms ---
    if (facing === 'left' || facing === 'right') {
      const ax = facing === 'right' ? 7 : 6;
      px(ctx, ax + armSwing, ty + 1, 3, 5, OUTLINE.warm);
      px(ctx, ax + 1 + armSwing, ty + 2, 1, 2, outfitHi);
      dot(ctx, ax + 1 + armSwing, ty + 4, skin);
    } else {
      px(ctx, 2, ty + 1 + armSwing, 3, 5, OUTLINE.warm);
      px(ctx, 3, ty + 2 + armSwing, 1, 2, outfit);
      dot(ctx, 3, ty + 4 + armSwing, skin);
      px(ctx, 11, ty + 1 - armSwing, 3, 5, OUTLINE.warm);
      px(ctx, 12, ty + 2 - armSwing, 1, 2, outfit);
      dot(ctx, 12, ty + 4 - armSwing, skin);
    }

    // --- Head (y: 3..11 + bob) ---
    const hy = 4 + bob;
    px(ctx, 3, hy, 10, 9, OUTLINE.warm);
    px(ctx, 4, hy + 1, 8, 7, skin);
    px(ctx, 4, hy + 7, 8, 1, skinDk);

    if (facing === 'up') {
      // Back of head covered in hair
      px(ctx, 4, hy + 1, 8, 7, hair);
      px(ctx, 5, hy + 2, 6, 2, hairHi);
      px(ctx, 4, hy + 6, 8, 2, hairDk);
    } else if (facing === 'down') {
      // Hair bangs + side locks
      px(ctx, 4, hy + 1, 8, 2, hair);
      px(ctx, 5, hy + 1, 5, 1, hairHi);
      px(ctx, 4, hy + 2, 1, 4, hairDk);
      px(ctx, 11, hy + 2, 1, 4, hairDk);
      // Expressive Stardew eyes
      px(ctx, 5, hy + 4, 2, 2, OUTLINE.deep);
      px(ctx, 9, hy + 4, 2, 2, OUTLINE.deep);
      dot(ctx, 5, hy + 4, '#ffffff');
      dot(ctx, 9, hy + 4, '#ffffff');
      // Rosy cheeks
      dot(ctx, 4, hy + 6, MATERIALS.skin.cheek);
      dot(ctx, 11, hy + 6, MATERIALS.skin.cheek);
      // Glasses / Beard
      if (pal.accessory === 'glasses') {
        px(ctx, 5, hy + 4, 2, 2, '#d6f2ff');
        px(ctx, 9, hy + 4, 2, 2, '#d6f2ff');
        dot(ctx, 6, hy + 5, OUTLINE.deep);
        dot(ctx, 10, hy + 5, OUTLINE.deep);
        dot(ctx, 7, hy + 4, '#5e4b3c');
        dot(ctx, 8, hy + 4, '#5e4b3c');
      }
      if (pal.accessory === 'beard') {
        px(ctx, 5, hy + 6, 6, 3, hair);
        px(ctx, 6, hy + 7, 4, 2, hairHi);
      }
    } else {
      // Side profile (left or right)
      const isR = facing === 'right';
      px(ctx, 4, hy + 1, 8, 2, hair);
      px(ctx, isR ? 4 : 9, hy + 2, 3, 5, hair);
      px(ctx, isR ? 5 : 9, hy + 2, 2, 2, hairHi);
      const ex = isR ? 9 : 5;
      px(ctx, ex, hy + 4, 2, 2, OUTLINE.deep);
      dot(ctx, ex, hy + 4, '#ffffff');
      if (pal.accessory === 'glasses') {
        px(ctx, ex, hy + 4, 2, 2, '#d6f2ff');
        dot(ctx, ex + (isR ? 1 : 0), hy + 5, OUTLINE.deep);
      }
      if (pal.accessory === 'beard') {
        px(ctx, isR ? 8 : 4, hy + 6, 4, 3, hair);
      }
    }

    // --- Hats (All 12 hat types!) ---
    this._drawSpriteHat(ctx, pal.hat, accent, hair, hy);

    // --- Handheld/Side Accessories (fan, flute, flower) ---
    if (pal.accessory === 'fan') {
      px(ctx, 12, ty + 2, 3, 4, '#ffffff');
      px(ctx, 13, ty + 3, 2, 2, accent);
    } else if (pal.accessory === 'flute') {
      px(ctx, 1, ty + 3, 5, 1, '#e8c86b');
    } else if (pal.accessory === 'flower') {
      px(ctx, 10, hy + 1, 2, 2, '#ffe047');
      dot(ctx, 11, hy + 1, '#ffffff');
    }
  }

  _drawSpriteHat(ctx, hat, accent, hair, hy) {
    if (!hat || hat === 'none') return;
    switch (hat) {
      case 'straw':
        px(ctx, 1, hy + 1, 14, 2, OUTLINE.warm);
        px(ctx, 2, hy + 1, 12, 1, MATERIALS.roofStraw.light);
        px(ctx, 3, hy - 2, 10, 3, OUTLINE.warm);
        px(ctx, 4, hy - 1, 8, 2, MATERIALS.roofStraw.highlight);
        px(ctx, 4, hy, 8, 1, '#c94638');
        break;
      case 'ribbon':
        px(ctx, 4, hy - 1, 3, 2, accent);
        px(ctx, 9, hy - 1, 3, 2, accent);
        px(ctx, 7, hy, 2, 1, shadeHex(accent, -25));
        break;
      case 'bandana':
        px(ctx, 3, hy, 10, 2, accent);
        px(ctx, 12, hy + 1, 2, 2, shadeHex(accent, -20));
        break;
      case 'kerchief':
        px(ctx, 3, hy - 1, 10, 3, OUTLINE.warm);
        px(ctx, 4, hy, 8, 2, accent);
        px(ctx, 5, hy, 6, 1, shadeHex(accent, 25));
        break;
      case 'cap':
        px(ctx, 3, hy - 1, 10, 3, OUTLINE.warm);
        px(ctx, 4, hy, 8, 2, '#355c7d');
        px(ctx, 3, hy + 1, 11, 1, accent);
        break;
      case 'chef':
        px(ctx, 4, hy - 3, 8, 5, OUTLINE.warm);
        px(ctx, 5, hy - 2, 6, 3, '#ffffff');
        px(ctx, 5, hy, 6, 1, '#e6dfd3');
        break;
      case 'scholar':
        px(ctx, 4, hy - 2, 8, 4, OUTLINE.warm);
        px(ctx, 5, hy - 1, 6, 2, '#383d4a');
        px(ctx, 2, hy, 12, 1, '#383d4a');
        dot(ctx, 7, hy - 1, accent);
        break;
      case 'wig':
        px(ctx, 3, hy - 2, 10, 4, '#ede8de');
        px(ctx, 2, hy + 1, 2, 5, '#dfd8ca');
        px(ctx, 12, hy + 1, 2, 5, '#dfd8ca');
        px(ctx, 5, hy - 1, 6, 1, '#ffffff');
        break;
      case 'crown':
        px(ctx, 5, hy - 3, 6, 4, OUTLINE.warm);
        px(ctx, 6, hy - 2, 4, 2, MATERIALS.metal.gold[1]);
        dot(ctx, 7, hy - 2, '#ffffff');
        px(ctx, 4, hy, 8, 1, accent);
        break;
      case 'beret':
        px(ctx, 2, hy - 2, 11, 4, OUTLINE.warm);
        px(ctx, 3, hy - 1, 9, 2, '#7d344e');
        px(ctx, 4, hy - 1, 5, 1, '#a84b6b');
        break;
      case 'leaf_crown':
        px(ctx, 3, hy - 1, 10, 2, '#4ba346');
        dot(ctx, 4, hy - 2, '#8be063');
        dot(ctx, 7, hy - 2, '#ffe047');
        dot(ctx, 11, hy - 2, '#8be063');
        break;
      default:
        break;
    }
  }

  _drawToolSwing(ctx, toolId, tier, cx, cy, facing, progress) {
    const t = Math.max(0, Math.min(1, progress));
    const sweep = -0.9 + t * 1.9;
    let baseAngle = Math.PI * 0.5;
    let ox = 0;
    let oy = -14;
    if (facing === 'right') { baseAngle = 0; ox = 8; }
    else if (facing === 'left') { baseAngle = Math.PI; ox = -8; }
    else if (facing === 'up') { baseAngle = -Math.PI * 0.5; oy = -22; }
    else { baseAngle = Math.PI * 0.5; oy = -8; }

    const metalRamp = [
      MATERIALS.metal.iron,
      MATERIALS.metal.copper,
      MATERIALS.metal.silver,
      MATERIALS.metal.gold,
    ][Math.max(0, Math.min(3, tier | 0))];

    ctx.save();
    ctx.translate(Math.round(cx + ox), Math.round(cy + oy));
    ctx.rotate(baseAngle + sweep * (facing === 'left' ? -1 : 1));
    ctx.imageSmoothingEnabled = false;

    if (toolId === 'watering_can') {
      pxBox(ctx, 2, -6, 12, 10, metalRamp[1], OUTLINE.metal, metalRamp[0], metalRamp[2]);
      px(ctx, 14, -4, 6, 4, metalRamp[0]);
      // Water droplets spraying out
      if (t > 0.3) {
        px(ctx, 21, -2, 3, 3, '#69d4f5');
        px(ctx, 24, 2, 3, 3, '#c2f3ff');
      }
    } else if (toolId === 'fishing_rod') {
      px(ctx, 0, -2, 26, 3, MATERIALS.wood.mid);
      px(ctx, 24, 0, 2, 12, '#e6f4ff');
    } else {
      // Wooden handle + forged head (hoe / axe / pickaxe / scythe)
      px(ctx, 0, -2, 18, 4, OUTLINE.warm);
      px(ctx, 1, -1, 16, 2, MATERIALS.wood.light);
      if (toolId === 'hoe') {
        pxBox(ctx, 15, -2, 6, 11, metalRamp[1], OUTLINE.metal, metalRamp[0], metalRamp[2]);
      } else if (toolId === 'axe') {
        pxBox(ctx, 14, -7, 8, 12, metalRamp[1], OUTLINE.metal, metalRamp[0], metalRamp[2]);
      } else if (toolId === 'pickaxe') {
        pxBox(ctx, 15, -9, 5, 18, metalRamp[1], OUTLINE.metal, metalRamp[0], metalRamp[2]);
      } else if (toolId === 'scythe') {
        pxBox(ctx, 14, -10, 10, 5, metalRamp[0], OUTLINE.metal, '#ffffff', metalRamp[2]);
      }
    }
    ctx.restore();
  }

  drawCharacter(ctx, spec, x, y, facing, walkFrame, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.round(x);
    const cy = Math.round(y);

    // Soft elliptical pixel ground shadow
    ctx.fillStyle = 'rgba(32, 18, 10, 0.28)';
    ctx.fillRect(cx - 10, cy - 3, 20, 6);
    ctx.fillRect(cx - 8, cy - 5, 16, 10);

    // SSR / UR subtle stardew sparkle aura
    const rarity = opts.rarity || spec?.rarity || (spec?.workerId && WORKER_MAP[spec.workerId]?.rarity) || null;
    if (rarity === 'SSR' || rarity === 'UR') {
      const auraCol = rarity === 'UR' ? '#ffd954' : '#c98aff';
      const pulse = 0.5 + 0.5 * Math.sin(animTime * 4.5 + cx * 0.1);
      ctx.fillStyle = rarity === 'UR'
        ? `rgba(255, 215, 75, ${(0.22 + pulse * 0.18).toFixed(2)})`
        : `rgba(195, 125, 255, ${(0.18 + pulse * 0.16).toFixed(2)})`;
      ctx.fillRect(cx - 12, cy - 6, 24, 8);
      // Floating orbital pixel sparkles
      const sx = Math.round(cx + Math.cos(animTime * 3.0) * 14);
      const sy = Math.round(cy - 22 + Math.sin(animTime * 4.2) * 8);
      px(ctx, sx, sy, 3, 3, auraCol);
      px(ctx, sx + 1, sy - 1, 1, 5, '#ffffff');
    }

    // Active working bounce or cozy resting settle
    let dyOff = 0;
    if (opts.isWorking) {
      dyOff = Math.round(Math.sin(animTime * 11) * 1.5);
    } else if (opts.isResting) {
      dyOff = 2 + Math.round(Math.sin(animTime * 2.5));
    }

    const sprite = this._getCharSprite(spec, facing || 'down', walkFrame || 0);
    if (sprite) {
      // Anchored so feet sit cleanly at (cx, cy)
      ctx.drawImage(sprite, cx - 16, cy - 44 + dyOff, 32, 48);
    }

    // Tool swing pose overlay
    if (opts.swingingTool) {
      this._drawToolSwing(
        ctx,
        opts.swingingTool,
        opts.toolTier || 0,
        cx,
        cy + dyOff,
        facing || 'down',
        opts.swingProgress ?? 0.5
      );
    }

    // Overhead held item (classic Stardew carry pose!)
    if (opts.heldItemId && !opts.swingingTool) {
      const bob = Math.round(Math.sin(animTime * 5) * 1);
      this.drawItemIcon(ctx, opts.heldItemId, cx - 10, cy - 62 + dyOff + bob, 20);
    }
  }

  // ==========================================================================
  // 6. RANCH ANIMALS (CHICKEN, COW, SHEEP)
  // ==========================================================================

  _getAnimalSprite(type, facing, walkFrame) {
    const f = facing || 'right';
    const wf = (walkFrame | 0) & 3;
    const key = `${type}:${f}:${wf}`;
    let c = this.animalCache.get(key);
    if (c) return c;

    const size = type === 'chicken' ? 16 : 22;
    c = makeScaledCanvas(size, size, 2, (ctx) => {
      const flip = f === 'left';
      if (flip) {
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
      }
      const bob = (wf === 1 || wf === 3) ? -1 : 0;
      const step = wf === 1 ? 1 : (wf === 3 ? -1 : 0);

      if (type === 'chicken') {
        // Adorable plump cream Stardew hen!
        px(ctx, 5 + step, 12, 2, 3, '#e8932c');
        px(ctx, 9 - step, 12, 2, 3, '#e8932c');
        pxOval(ctx, 8, 9 + bob, 4.8, 3.8, '#faf2dc', OUTLINE.warm);
        pxOval(ctx, 9, 8 + bob, 3.2, 2.2, '#ffffff');
        // Little wing
        px(ctx, 5, 8 + bob, 4, 3, '#e3d4b5');
        // Red comb + orange beak + bright eye
        px(ctx, 10, 4 + bob, 3, 2, '#e03e3e');
        px(ctx, 13, 7 + bob, 2, 2, '#f29e2e');
        dot(ctx, 11, 7 + bob, OUTLINE.deep);
      } else if (type === 'cow') {
        // Chubby white & charcoal spotted dairy cow!
        px(ctx, 5 + step, 16, 3, 5, OUTLINE.warm);
        px(ctx, 13 - step, 16, 3, 5, OUTLINE.warm);
        px(ctx, 6 + step, 17, 1, 3, '#f7f2e8');
        px(ctx, 14 - step, 17, 1, 3, '#f7f2e8');
        // Plump body
        pxBox(ctx, 4, 8 + bob, 13, 9, '#faf7f0', OUTLINE.warm, '#ffffff', '#ddd5c7');
        // Cute dark spots
        px(ctx, 6, 10 + bob, 4, 4, '#453e3b');
        px(ctx, 11, 12 + bob, 3, 3, '#453e3b');
        // Tail
        px(ctx, 2, 10 + bob, 2, 4, OUTLINE.warm);
        // Head + pink snout + tiny golden horns
        pxBox(ctx, 13, 6 + bob, 7, 7, '#faf7f0', OUTLINE.warm, '#ffffff');
        px(ctx, 16, 10 + bob, 4, 3, '#f2a4a8');
        dot(ctx, 17, 8 + bob, OUTLINE.deep);
        px(ctx, 14, 4 + bob, 2, 2, '#e3c786');
        px(ctx, 18, 4 + bob, 2, 2, '#e3c786');
      } else {
        // Fluffy cloud-puff sheep!
        px(ctx, 6 + step, 16, 2, 5, '#473e3a');
        px(ctx, 13 - step, 16, 2, 5, '#473e3a');
        // Fluffy wool puffs
        pxOval(ctx, 9, 12 + bob, 6.2, 5.0, '#f5efe2', OUTLINE.warm);
        pxOval(ctx, 7, 10 + bob, 3.2, 2.8, '#ffffff');
        pxOval(ctx, 11, 10 + bob, 3.2, 2.8, '#ffffff');
        pxOval(ctx, 10, 14 + bob, 4.0, 2.2, '#e3d9c6');
        // Cozy dark face & cute ears
        pxBox(ctx, 14, 8 + bob, 6, 6, '#574c47', OUTLINE.warm, '#756861');
        px(ctx, 14, 7 + bob, 4, 2, '#ffffff'); // wool bangs
        dot(ctx, 17, 10 + bob, '#ffffff');
        dot(ctx, 18, 10 + bob, OUTLINE.deep);
      }
    });
    this.animalCache.set(key, c);
    return c;
  }

  drawAnimal(ctx, type, x, y, facing, walkFrame, animTime, opts = {}) {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.round(x);
    const cy = Math.round(y);
    const isSmall = type === 'chicken';
    const w = isSmall ? 32 : 44;
    const h = isSmall ? 32 : 44;

    // Ground shadow
    ctx.fillStyle = 'rgba(30, 18, 10, 0.24)';
    ctx.fillRect(cx - Math.round(w * 0.34), cy - 3, Math.round(w * 0.68), 6);

    const sp = this._getAnimalSprite(type, facing || 'right', walkFrame || 0);
    if (sp) {
      ctx.drawImage(sp, cx - Math.round(w / 2), cy - h + 4, w, h);
    }

    // Subtle produce ready sparkle
    if (opts.hasProduce) {
      const p = Math.sin(animTime * 4.5 + cx * 0.1);
      if (p > 0.2) {
        px(ctx, cx + 10, cy - h + 6, 4, 4, '#ffe66d');
        px(ctx, cx + 11, cy - h + 4, 2, 8, '#ffffff');
      }
    }

    // Happy heart shimmer
    if (opts.happy) {
      const bob = Math.round(Math.sin(animTime * 5) * 2);
      const hx = cx - 4;
      const hy = cy - h - 4 + bob;
      px(ctx, hx, hy + 1, 3, 3, MATERIALS.ui.heartFull);
      px(ctx, hx + 4, hy + 1, 3, 3, MATERIALS.ui.heartFull);
      px(ctx, hx + 1, hy + 2, 5, 4, MATERIALS.ui.heartFull);
      px(ctx, hx + 2, hy + 5, 3, 2, MATERIALS.ui.heartFull);
      dot(ctx, hx + 1, hy + 2, MATERIALS.ui.heartHighlight);
    }
  }

  // ==========================================================================
  // 7. CRISP 16x16 ITEM ICONS (TOOLS, SEEDS, CROPS, FISH, RESOURCES, ARTISAN, MACHINES)
  // ==========================================================================

  _getIconCanvas(itemId, toolTier = 0) {
    const tier = ITEMS[itemId]?.category === 'tool' ? Math.max(0, Math.min(3, toolTier | 0)) : 0;
    const key = `${itemId}:${tier}`;
    let c = this.iconCache.get(key);
    if (c) return c;

    c = makeScaledCanvas(16, 16, 2, (ctx) => {
      this._bakeItemIcon(ctx, itemId, tier);
    });
    this.iconCache.set(key, c);
    return c;
  }

  _bakeItemIcon(ctx, itemId, tier) {
    if (!itemId) return;
    const metal = [
      MATERIALS.metal.iron,
      MATERIALS.metal.copper,
      MATERIALS.metal.silver,
      MATERIALS.metal.gold,
    ][tier] || MATERIALS.metal.iron;

    // --- TOOLS (6) ---
    if (itemId === 'hoe') {
      for (let i = 0; i < 9; i++) {
        px(ctx, 2 + i, 12 - i, 2, 2, OUTLINE.warm);
        dot(ctx, 2 + i, 12 - i, MATERIALS.wood.light);
      }
      pxBox(ctx, 8, 2, 6, 4, metal[1], OUTLINE.metal, metal[0], metal[2]);
      pxBox(ctx, 11, 5, 3, 5, metal[1], OUTLINE.metal, metal[0], metal[2]);
      return;
    }
    if (itemId === 'watering_can') {
      pxBox(ctx, 4, 6, 8, 8, metal[1], OUTLINE.metal, metal[0], metal[2]);
      px(ctx, 5, 3, 6, 3, OUTLINE.metal);
      px(ctx, 6, 4, 4, 2, metal[0]);
      // Spout & rose
      px(ctx, 12, 6, 3, 3, metal[1]);
      px(ctx, 13, 5, 2, 2, '#8be6ff');
      // Handle
      px(ctx, 2, 7, 2, 5, OUTLINE.metal);
      return;
    }
    if (itemId === 'scythe') {
      for (let i = 0; i < 9; i++) {
        px(ctx, 3 + i, 13 - i, 2, 2, MATERIALS.wood.mid);
      }
      px(ctx, 4, 2, 9, 3, OUTLINE.metal);
      px(ctx, 5, 3, 7, 1, metal[0]);
      px(ctx, 3, 4, 4, 2, metal[1]);
      return;
    }
    if (itemId === 'axe') {
      for (let i = 0; i < 9; i++) {
        px(ctx, 3 + i, 12 - i, 2, 2, MATERIALS.wood.light);
      }
      pxBox(ctx, 7, 2, 6, 7, metal[1], OUTLINE.metal, metal[0], metal[2]);
      px(ctx, 12, 3, 1, 5, '#ffffff');
      return;
    }
    if (itemId === 'pickaxe') {
      for (let i = 0; i < 9; i++) {
        px(ctx, 3 + i, 12 - i, 2, 2, MATERIALS.wood.light);
      }
      px(ctx, 5, 2, 7, 3, OUTLINE.metal);
      px(ctx, 10, 4, 4, 6, OUTLINE.metal);
      px(ctx, 6, 3, 5, 1, metal[0]);
      px(ctx, 11, 4, 2, 5, metal[1]);
      return;
    }
    if (itemId === 'fishing_rod') {
      for (let i = 0; i < 10; i++) {
        px(ctx, 2 + i, 13 - i, 2, 2, MATERIALS.wood.mid);
      }
      px(ctx, 4, 11, 3, 3, metal[1]); // reel
      px(ctx, 12, 4, 1, 7, '#dceeff'); // fishing line
      px(ctx, 11, 10, 3, 3, '#e84343'); // red-white bobber
      dot(ctx, 12, 10, '#ffffff');
      return;
    }

    // --- SEED PACKETS (14) ---
    if (itemId.startsWith('seed_')) {
      const cropId = itemId.slice(5);
      const cc = CROP_COLORS[cropId] || { main: '#7dc24b', hi: '#b8f078', shade: '#46872d' };
      pxBox(ctx, 2, 1, 12, 14, MATERIALS.ui.parchment, OUTLINE.warm, '#ffffff', MATERIALS.ui.parchmentDark);
      // Colored top banner matching crop
      px(ctx, 3, 2, 10, 3, cc.main);
      px(ctx, 3, 2, 10, 1, cc.hi);
      // Mini crop emblem in center
      pxOval(ctx, 8, 9, 3.0, 3.0, cc.main, OUTLINE.warm);
      dot(ctx, 7, 8, cc.hi);
      px(ctx, 7, 5, 2, 2, MATERIALS.leaf.bright);
      return;
    }

    // --- CROPS (14) ---
    if (CROPS[itemId]) {
      const cc = CROP_COLORS[itemId] || { main: CROPS[itemId].color, hi: '#ffffff', shade: OUTLINE.soft, leaf: '#58b34b' };
      this._bakeMatureCrop(ctx, itemId, cc);
      return;
    }

    // --- FISH (8) ---
    if (FISH[itemId]) {
      const f = FISH[itemId];
      const main = f.color || '#5da8cf';
      const acc = f.accent || '#d9f2ff';
      const dk = shadeHex(main, -32);
      // Tail fin
      px(ctx, 1, 5, 4, 6, OUTLINE.warm);
      px(ctx, 2, 6, 2, 4, acc);
      // Fish body
      pxOval(ctx, 9, 8, 5.2, 3.8, main, OUTLINE.warm);
      px(ctx, 6, 6, 6, 2, acc);
      px(ctx, 6, 10, 5, 1, dk);
      // Dorsal fin
      px(ctx, 7, 3, 4, 2, acc);
      // Bright eye
      px(ctx, 11, 7, 2, 2, '#ffffff');
      dot(ctx, 12, 7, OUTLINE.deep);
      return;
    }

    // --- RESOURCES & FORAGEABLES ---
    if (itemId === 'wood') {
      pxBox(ctx, 2, 6, 12, 5, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.highlight, MATERIALS.wood.deep);
      pxBox(ctx, 3, 9, 11, 5, MATERIALS.wood.dark, OUTLINE.warm, MATERIALS.wood.light, MATERIALS.wood.deep);
      px(ctx, 12, 7, 2, 3, '#f2d9ae');
      px(ctx, 12, 10, 2, 3, '#e3c391');
      return;
    }
    if (itemId === 'stone') {
      pxOval(ctx, 8, 9, 5.8, 4.8, MATERIALS.stone.mid, OUTLINE.stone);
      pxOval(ctx, 7, 7, 3.2, 2.2, MATERIALS.stone.light);
      px(ctx, 6, 6, 2, 1, '#ffffff');
      px(ctx, 10, 10, 2, 2, MATERIALS.stone.deep);
      return;
    }
    if (itemId === 'fiber') {
      px(ctx, 4, 2, 8, 12, OUTLINE.foliage);
      px(ctx, 5, 3, 2, 10, MATERIALS.leaf.bright);
      px(ctx, 7, 3, 2, 10, MATERIALS.leaf.mid);
      px(ctx, 9, 3, 2, 10, MATERIALS.leaf.sprout);
      px(ctx, 4, 8, 8, 2, MATERIALS.roofStraw.mid); // tied twine
      return;
    }
    if (itemId === 'wild_berry' || itemId === 'daffodil' || itemId === 'mushroom' || itemId === 'winter_holly') {
      this._bakeForageGround(ctx, itemId, 0);
      return;
    }

    // --- ANIMAL PRODUCTS ---
    if (itemId === 'egg') {
      pxOval(ctx, 8, 9, 4.4, 5.4, '#faf0dc', OUTLINE.warm);
      px(ctx, 6, 6, 2, 3, '#ffffff');
      px(ctx, 9, 11, 2, 2, '#decbb0');
      return;
    }
    if (itemId === 'milk') {
      pxBox(ctx, 4, 5, 8, 9, '#f2f7fa', OUTLINE.warm, '#ffffff', '#c7d6e0');
      pxBox(ctx, 5, 2, 6, 3, '#e3ecf2', OUTLINE.warm);
      px(ctx, 5, 8, 6, 3, '#5899d4'); // blue dairy label
      dot(ctx, 7, 9, '#ffffff');
      return;
    }
    if (itemId === 'wool') {
      pxOval(ctx, 8, 8, 5.5, 5.0, '#f5efe2', OUTLINE.warm);
      pxOval(ctx, 6, 6, 2.6, 2.4, '#ffffff');
      pxOval(ctx, 10, 7, 2.5, 2.4, '#ffffff');
      px(ctx, 4, 8, 8, 2, '#d95865'); // ribbon tie
      return;
    }

    // --- ARTISAN GOODS ---
    if (itemId === 'wine') {
      pxBox(ctx, 6, 1, 4, 4, '#c9935b', OUTLINE.warm); // cork & neck
      pxBox(ctx, 4, 5, 8, 10, '#8f2445', OUTLINE.warm, '#c44569', '#591128');
      px(ctx, 5, 8, 6, 4, MATERIALS.ui.parchment);
      px(ctx, 7, 9, 2, 2, '#f5c542');
      return;
    }
    if (itemId === 'jam') {
      pxBox(ctx, 4, 2, 8, 3, '#d94c57', OUTLINE.warm, '#ff858f'); // gingham lid
      pxBox(ctx, 3, 5, 10, 9, '#e0415c', OUTLINE.warm, '#ff7a90', '#9c1c34');
      px(ctx, 5, 8, 6, 4, MATERIALS.ui.parchment);
      dot(ctx, 8, 10, '#c92647');
      return;
    }
    if (itemId === 'cheese') {
      // Classic golden triangular cheese wheel wedge!
      px(ctx, 2, 7, 12, 7, OUTLINE.warm);
      px(ctx, 4, 4, 9, 4, OUTLINE.warm);
      px(ctx, 3, 8, 10, 5, '#f2be38');
      px(ctx, 5, 5, 7, 3, '#ffe375');
      dot(ctx, 5, 10, '#c98818');
      dot(ctx, 9, 9, '#c98818');
      dot(ctx, 11, 11, '#c98818');
      return;
    }
    if (itemId === 'mayo') {
      pxBox(ctx, 5, 2, 6, 3, MATERIALS.metal.gold[1], OUTLINE.warm);
      pxBox(ctx, 4, 5, 8, 9, '#faf0c2', OUTLINE.warm, '#ffffff', '#e0cc84');
      px(ctx, 5, 8, 6, 3, '#f29e2e');
      return;
    }
    if (itemId === 'flour') {
      pxBox(ctx, 3, 4, 10, 10, '#f2e8d5', OUTLINE.warm, '#ffffff', '#cfc0a5');
      px(ctx, 5, 2, 6, 2, '#d9c4a3');
      px(ctx, 5, 4, 6, 1, '#c94c38'); // red tie
      px(ctx, 7, 7, 2, 5, '#d49d35'); // wheat stalk
      return;
    }
    if (itemId === 'artisan_bread') {
      pxOval(ctx, 8, 9, 6.2, 4.4, '#d4873b', OUTLINE.warm);
      pxOval(ctx, 8, 7, 4.8, 2.2, '#f0b665');
      // Scored bread slashes
      px(ctx, 5, 7, 2, 2, '#99531c');
      px(ctx, 8, 6, 2, 2, '#99531c');
      px(ctx, 11, 7, 2, 2, '#99531c');
      return;
    }

    // --- PLACEABLE MACHINES (7) ---
    if (['sprinkler', 'quality_sprinkler', 'scarecrow', 'lantern', 'keg', 'preserves_jar', 'cheese_press'].includes(itemId)) {
      const mc = this._getStaticObjectCanvas(itemId, null, null, this.season, false);
      if (mc) {
        ctx.drawImage(mc, 0, 2, 32, 36, 0, 0, 16, 16);
      }
      return;
    }

    // Fallback coin/crate icon
    pxBox(ctx, 3, 3, 10, 10, MATERIALS.wood.mid, OUTLINE.warm, MATERIALS.wood.highlight);
  }

  drawItemIcon(ctx, itemId, x, y, size, opts = {}) {
    if (!itemId) return;
    ctx.imageSmoothingEnabled = false;
    const c = this._getIconCanvas(itemId, opts.toolTier || 0);
    if (c) {
      ctx.drawImage(c, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
    }
    if (opts.quality && opts.quality > 0) {
      drawQualityStar(ctx, x, y, size, opts.quality);
    }
  }

  getItemIconUrl(itemId, toolTier = 0) {
    if (!itemId) return '';
    const tier = ITEMS[itemId]?.category === 'tool' ? Math.max(0, Math.min(3, toolTier | 0)) : 0;
    const key = `${itemId}:${tier}`;
    let url = this.iconUrlCache.get(key);
    if (url) return url;
    const c = this._getIconCanvas(itemId, tier);
    url = c ? c.toDataURL('image/png') : '';
    this.iconUrlCache.set(key, url);
    return url;
  }

  // ==========================================================================
  // 8. CRISP 48x48 PIXEL-ART PORTRAITS (PLAYER + 6 VILLAGERS + ALL 28 WORKERS!)
  // ==========================================================================

  _getPortraitCanvas(entityId, kind = 'worker') {
    const key = `${kind}:${entityId || 'player'}`;
    let c = this.portraitCache.get(key);
    if (c) return c;

    let pal = PLAYER_PALETTE;
    let rarity = null;
    if (kind === 'worker' && WORKER_MAP[entityId]) {
      pal = WORKER_MAP[entityId].palette;
      rarity = WORKER_MAP[entityId].rarity;
    } else if (kind === 'villager' && VILLAGER_MAP[entityId]) {
      pal = VILLAGER_MAP[entityId].palette;
    } else if (kind !== 'player') {
      // Smart fallback if caller passed id without exact kind
      if (WORKER_MAP[entityId]) {
        pal = WORKER_MAP[entityId].palette;
        rarity = WORKER_MAP[entityId].rarity;
      } else if (VILLAGER_MAP[entityId]) {
        pal = VILLAGER_MAP[entityId].palette;
      }
    }

    // 24x24 pixel portrait scaled 2x -> 48x48 crisp!
    c = makeScaledCanvas(24, 24, 2, (ctx) => {
      this._bakePortrait(ctx, pal, rarity);
    });
    this.portraitCache.set(key, c);
    return c;
  }

  _bakePortrait(ctx, pal, rarity) {
    const skin = pal.skin || '#f2c8a4';
    const skinHi = shadeHex(skin, 18);
    const skinDk = shadeHex(skin, -24);
    const hair = pal.hair || '#4a3525';
    const hairHi = shadeHex(hair, 26);
    const hairDk = shadeHex(hair, -22);
    const outfit = pal.outfit || '#5a8f49';
    const outfitHi = shadeHex(outfit, 20);
    const outfitDk = shadeHex(outfit, -24);
    const accent = pal.accent || '#f0c44d';

    // Warm parchment or rarity-tinted portrait background
    const rMeta = rarity && MATERIALS.rarity[rarity];
    const bgCol = rMeta ? rMeta.bg : '#f2dfc0';
    const borderCol = rMeta ? rMeta.border : MATERIALS.ui.oakFrame;
    px(ctx, 0, 0, 24, 24, borderCol);
    px(ctx, 1, 1, 22, 22, bgCol);
    // Soft diagonal sunlit stripe
    px(ctx, 2, 2, 10, 4, rMeta ? rMeta.hi : '#faf0db');
    px(ctx, 2, 6, 5, 4, rMeta ? rMeta.hi : '#faf0db');

    // SSR / UR corner star sparkles
    if (rarity === 'SSR' || rarity === 'UR') {
      const spCol = rarity === 'UR' ? '#f5b82e' : '#a85ce0';
      dot(ctx, 3, 3, spCol);
      dot(ctx, 20, 4, spCol);
      dot(ctx, 19, 3, '#ffffff');
      dot(ctx, 4, 15, spCol);
    }

    // --- Shoulders & Outfit Collar (y: 17..22) ---
    px(ctx, 3, 17, 18, 6, OUTLINE.warm);
    px(ctx, 4, 18, 16, 5, outfit);
    px(ctx, 5, 18, 14, 1, outfitHi);
    px(ctx, 4, 21, 16, 2, outfitDk);
    // Collar / Neck / Scarf / Overalls
    px(ctx, 10, 16, 4, 3, skinDk);
    if (pal.accessory === 'overalls') {
      px(ctx, 6, 18, 2, 5, pal.pants);
      px(ctx, 16, 18, 2, 5, pal.pants);
      px(ctx, 8, 20, 8, 3, pal.pants);
      dot(ctx, 7, 20, accent);
      dot(ctx, 16, 20, accent);
    } else if (pal.accessory === 'scarf') {
      px(ctx, 6, 17, 12, 3, accent);
      px(ctx, 13, 19, 3, 4, shadeHex(accent, -16));
    } else {
      px(ctx, 9, 18, 6, 3, accent);
      px(ctx, 11, 18, 2, 2, skin);
    }

    // --- Hair Back Layer ---
    px(ctx, 5, 5, 14, 12, OUTLINE.warm);
    px(ctx, 6, 6, 12, 10, hairDk);

    // --- Expressive Head (y: 6..16) ---
    px(ctx, 6, 6, 12, 11, OUTLINE.warm);
    px(ctx, 7, 7, 10, 9, skin);
    px(ctx, 8, 7, 6, 2, skinHi);
    px(ctx, 7, 15, 10, 1, skinDk);
    // Ears
    px(ctx, 5, 10, 2, 3, skinDk);
    px(ctx, 17, 10, 2, 3, skinDk);

    // Hair bangs & side locks
    px(ctx, 6, 6, 12, 3, hair);
    px(ctx, 8, 6, 6, 1, hairHi);
    px(ctx, 6, 8, 2, 5, hair);
    px(ctx, 16, 8, 2, 5, hair);

    // Bright Stardew Eyes + Eyebrows + Cheeks + Smile
    px(ctx, 8, 9, 2, 1, hairDk);
    px(ctx, 14, 9, 2, 1, hairDk);
    px(ctx, 8, 10, 2, 3, OUTLINE.deep);
    px(ctx, 14, 10, 2, 3, OUTLINE.deep);
    dot(ctx, 8, 10, '#ffffff');
    dot(ctx, 14, 10, '#ffffff');
    // Rosy cheeks
    px(ctx, 7, 13, 2, 1, MATERIALS.skin.cheek);
    px(ctx, 15, 13, 2, 1, MATERIALS.skin.cheek);
    // Warm smile
    px(ctx, 10, 14, 4, 1, OUTLINE.skin);
    dot(ctx, 11, 14, '#d97a6c');

    // Portrait Accessories
    if (pal.accessory === 'glasses') {
      px(ctx, 7, 10, 4, 3, '#4a3d36');
      px(ctx, 13, 10, 4, 3, '#4a3d36');
      px(ctx, 8, 11, 2, 1, '#d6f2ff');
      px(ctx, 14, 11, 2, 1, '#d6f2ff');
      px(ctx, 11, 11, 2, 1, '#4a3d36');
    }
    if (pal.accessory === 'beard') {
      px(ctx, 7, 13, 10, 4, hair);
      px(ctx, 9, 14, 6, 3, hairHi);
      px(ctx, 10, 14, 4, 1, '#d97a6c');
    }
    if (pal.accessory === 'fan') {
      px(ctx, 17, 14, 5, 6, '#ffffff');
      px(ctx, 18, 15, 3, 3, accent);
    }
    if (pal.accessory === 'flute') {
      px(ctx, 2, 16, 7, 2, '#f0cb65');
    }
    if (pal.accessory === 'flower') {
      px(ctx, 16, 7, 3, 3, '#ffe047');
      dot(ctx, 17, 8, '#ffffff');
    }

    // --- Portrait Hat Styles (All 12!) ---
    switch (pal.hat) {
      case 'straw':
        px(ctx, 2, 5, 20, 3, OUTLINE.warm);
        px(ctx, 3, 6, 18, 1, MATERIALS.roofStraw.light);
        px(ctx, 5, 2, 14, 4, OUTLINE.warm);
        px(ctx, 6, 3, 12, 2, MATERIALS.roofStraw.highlight);
        px(ctx, 6, 5, 12, 1, '#c94638');
        break;
      case 'ribbon':
        px(ctx, 5, 4, 5, 3, accent);
        px(ctx, 14, 4, 5, 3, accent);
        px(ctx, 10, 5, 4, 2, shadeHex(accent, -25));
        break;
      case 'bandana':
        px(ctx, 6, 5, 12, 3, accent);
        px(ctx, 17, 6, 3, 4, shadeHex(accent, -22));
        break;
      case 'kerchief':
        px(ctx, 5, 4, 14, 4, OUTLINE.warm);
        px(ctx, 6, 5, 12, 2, accent);
        px(ctx, 7, 5, 10, 1, shadeHex(accent, 22));
        break;
      case 'cap':
        px(ctx, 5, 3, 14, 4, OUTLINE.warm);
        px(ctx, 6, 4, 12, 2, '#355c7d');
        px(ctx, 4, 6, 16, 1, accent);
        break;
      case 'chef':
        px(ctx, 6, 1, 12, 6, OUTLINE.warm);
        px(ctx, 7, 2, 10, 4, '#ffffff');
        px(ctx, 7, 5, 10, 1, '#e3dac8');
        break;
      case 'scholar':
        px(ctx, 6, 2, 12, 5, OUTLINE.warm);
        px(ctx, 7, 3, 10, 3, '#383d4a');
        px(ctx, 3, 5, 18, 2, '#383d4a');
        px(ctx, 11, 3, 2, 2, accent);
        break;
      case 'wig':
        px(ctx, 5, 2, 14, 5, '#ede8de');
        px(ctx, 4, 6, 3, 9, '#ded7c8');
        px(ctx, 17, 6, 3, 9, '#ded7c8');
        px(ctx, 7, 3, 10, 2, '#ffffff');
        break;
      case 'crown':
        px(ctx, 7, 1, 10, 6, OUTLINE.warm);
        px(ctx, 8, 2, 8, 4, MATERIALS.metal.gold[1]);
        px(ctx, 10, 2, 4, 2, '#ffffff');
        px(ctx, 6, 5, 12, 2, accent);
        break;
      case 'beret':
        px(ctx, 4, 2, 16, 5, OUTLINE.warm);
        px(ctx, 5, 3, 14, 3, '#7d344e');
        px(ctx, 7, 3, 8, 1, '#b35474');
        break;
      case 'leaf_crown':
        px(ctx, 5, 4, 14, 3, '#4ba346');
        px(ctx, 6, 2, 3, 2, '#8be063');
        px(ctx, 11, 2, 2, 3, '#ffe047');
        px(ctx, 15, 2, 3, 2, '#8be063');
        break;
      default:
        break;
    }
  }

  drawPortrait(ctx, entityId, kind, x, y, size) {
    ctx.imageSmoothingEnabled = false;
    const c = this._getPortraitCanvas(entityId, kind || 'worker');
    if (c) {
      ctx.drawImage(c, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
    }
  }

  getPortraitUrl(entityId, kind = 'worker') {
    const key = `${kind}:${entityId || 'player'}`;
    let url = this.portraitUrlCache.get(key);
    if (url) return url;
    const c = this._getPortraitCanvas(entityId, kind);
    url = c ? c.toDataURL('image/png') : '';
    this.portraitUrlCache.set(key, url);
    return url;
  }

  // ==========================================================================
  // 9. WAX-SEALED RECRUITMENT PACK ART (ALL 4 GACHA PACKS!)
  // ==========================================================================

  _getPackCanvas(packId) {
    let c = this.packCache.get(packId);
    if (c) return c;

    const pack = PACK_MAP[packId] || {
      id: packId,
      sealColor: '#c95b3c',
      ribbonColor: '#78b84b',
      count: 1,
    };
    const isLegend = packId === 'legend_crest_pack';
    const isArtisan = packId === 'artisan_seal_pack';
    const isFive = packId === 'harvest_five_pack';

    // 32x40 crisp pixel recruitment envelope scaled 2x -> 64x80
    c = makeScaledCanvas(32, 40, 2, (ctx) => {
      // Soft drop shadow
      ctx.fillStyle = 'rgba(42, 24, 12, 0.25)';
      ctx.fillRect(4, 36, 26, 4);

      // Stacked envelopes effect for multi-packs
      if (isFive || isLegend) {
        pxBox(ctx, 6, 1, 24, 32, '#e3cba0', OUTLINE.warm, '#f5e4c3', '#c2a372');
      }

      // Main parchment recruitment letter body
      const paperMain = isLegend ? '#fff0c4' : '#f7e5c1';
      const paperHi = isLegend ? '#fffbe6' : '#fff5de';
      const paperDk = isLegend ? '#dec278' : '#d6ba8b';
      const borderCol = isLegend ? '#b57b12' : OUTLINE.warm;
      pxBox(ctx, 3, 4, 24, 32, paperMain, borderCol, paperHi, paperDk);

      // Inner decorative stitched frame
      ctx.fillStyle = paperDk;
      ctx.fillRect(5, 6, 20, 1);
      ctx.fillRect(5, 33, 20, 1);
      ctx.fillRect(5, 6, 1, 28);
      ctx.fillRect(24, 6, 1, 28);

      // Envelope flap V-fold lines
      for (let i = 0; i < 11; i++) {
        dot(ctx, 4 + i, 5 + i, borderCol);
        dot(ctx, 25 - i, 5 + i, borderCol);
        dot(ctx, 4 + i, 6 + i, paperDk);
        dot(ctx, 25 - i, 6 + i, paperDk);
      }

      // Silk ribbon band wrapping horizontally & vertically
      const rib = pack.ribbonColor || '#78b84b';
      const ribHi = shadeHex(rib, 28);
      const ribDk = shadeHex(rib, -26);
      px(ctx, 4, 17, 22, 4, rib);
      px(ctx, 4, 17, 22, 1, ribHi);
      px(ctx, 4, 20, 22, 1, ribDk);
      px(ctx, 13, 5, 4, 30, rib);
      px(ctx, 13, 5, 1, 30, ribHi);
      px(ctx, 16, 5, 1, 30, ribDk);

      // Embossed Wax Seal Medallion in center!
      const seal = pack.sealColor || '#c95b3c';
      const sealHi = shadeHex(seal, 36);
      const sealDk = shadeHex(seal, -32);
      pxOval(ctx, 15, 19, 5.6, 5.6, seal, OUTLINE.warm);
      pxOval(ctx, 15, 19, 4.2, 4.2, sealDk);
      pxOval(ctx, 15, 19, 3.4, 3.4, seal);
      dot(ctx, 13, 16, sealHi);
      // Golden emblem stamped into wax seal
      px(ctx, 14, 17, 2, 4, '#fff099');
      px(ctx, 13, 18, 4, 2, '#ffe052');

      // Corner gold flourishes & sparkles on high-tier packs
      if (isLegend || isArtisan || isFive) {
        const gem = isLegend ? '#ffd942' : (isArtisan ? '#78b8ff' : '#f7b93e');
        px(ctx, 5, 6, 3, 3, gem);
        px(ctx, 22, 6, 3, 3, gem);
        px(ctx, 5, 31, 3, 3, gem);
        px(ctx, 22, 31, 3, 3, gem);
      }
      if (isLegend) {
        // Floating star glints
        px(ctx, 27, 8, 3, 1, '#fff8a6');
        px(ctx, 28, 7, 1, 3, '#fff8a6');
        px(ctx, 1, 25, 3, 1, '#fff8a6');
        px(ctx, 2, 24, 1, 3, '#fff8a6');
      }
    });
    this.packCache.set(packId, c);
    return c;
  }

  drawPackArt(ctx, packId, x, y, w, h) {
    ctx.imageSmoothingEnabled = false;
    const c = this._getPackCanvas(packId);
    if (c) {
      ctx.drawImage(c, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }
  }

  getPackArtUrl(packId) {
    let url = this.packUrlCache.get(packId);
    if (url) return url;
    const c = this._getPackCanvas(packId);
    url = c ? c.toDataURL('image/png') : '';
    this.packUrlCache.set(packId, url);
    return url;
  }
}
