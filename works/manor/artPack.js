// 可插拔美术资源映射层（星露谷风增强版 · 基于 Kenney Tiny Farm + 离屏烘焙地表纹理）
// 以后更换任何新美术包，只需替换 public/assets/manor/ 下贴图并修改本文件映射即可。

const SHEET_URL = '../../assets/manor/tiny-farm/Tilemap/tilemap_packed.png';
const TILE_PX = 16;

export const TILES = {
  // 耕地与泥土
  dirtSingle: [3, 4],
  dirtDarkSingle: [3, 5],
  dirtHLeft: [0, 4],
  dirtHMid: [1, 4],
  dirtHRight: [2, 4],
  dirtVTop: [0, 1],
  dirtVMid: [0, 2],
  dirtVBot: [0, 3],

  // 树木与植被
  pineTop: [3, 0],
  pineBot: [3, 1],
  pineSmall: [3, 2],
  bush: [3, 3],
  berryBush: [6, 6],
  deadTreeTop: [2, 0],
  deadTreeBot: [2, 1],
  stump: [7, 6],
  grassTuft: [8, 6],
  seedling: [9, 6],
  sunflower: [11, 6],

  // 农作物
  wheatYoung: [5, 5],
  wheatGrown: [6, 5],
  wheatCrate: [11, 5],
  wheatSack: [9, 5],
  carrotGrown: [6, 0],
  carrotCrate: [11, 0],
  turnipGrown: [6, 1],
  cornGrown: [6, 2],
  cornCrate: [11, 2],
  tomatoGrown: [6, 3],
  tomatoCrate: [11, 3],
  cabbageGrown: [6, 4],

  // 道具与设施装饰
  bucketEmpty: [0, 6],
  bucketWater: [1, 6],
  sackClosed: [2, 6],
  sackOpen: [3, 6],
  crateEmpty: [4, 6],
  rocksSmall: [5, 6],
  wateringCan: [0, 7],
  barrel: [1, 7],
  shovel: [2, 7],
  axe: [3, 7],
  sickle: [4, 7],
  rocksLarge: [5, 7],
  haySquare: [0, 8],
  hayTied: [1, 8],
  woodTroughL: [2, 8],
  woodTroughR: [3, 8],
  metalTroughL: [4, 8],
  metalTroughR: [5, 8],
  waterTroughL: [2, 9],
  waterTroughR: [3, 9],
  grainTroughL: [4, 9],
  grainTroughR: [5, 9],
  milkJug: [3, 10],
  breadLoaf: [5, 10],

  // 谷仓/木屋组件
  barnTrussL: [6, 7],
  barnTrussM: [7, 7],
  barnTrussR: [8, 7],
  barnWallUL: [6, 8],
  barnWallUM: [7, 8],
  barnWallUR: [8, 8],
  barnWallLL: [6, 9],
  barnWallLM: [7, 9],
  barnWallLR: [8, 9],
  barnDoorBig: [6, 10],
  barnDoor: [7, 10],
  barnWindow: [8, 10],

  roofTopL: [9, 7],
  roofTopM: [10, 7],
  roofTopR: [11, 7],
  roofMidL: [9, 8],
  roofMidM: [10, 8],
  roofMidR: [11, 8],
  roofBotL: [9, 9],
  roofBotM: [10, 9],
  roofBotR: [11, 9],
  roofEaveL: [9, 10],
  roofEaveM: [10, 10],
  roofEaveR: [11, 10],

  // 人物与动物
  farmerPlain: [0, 9],
  farmerHat: [1, 9],
  sheep: [0, 10],
  cow: [1, 10],
  chicken: [2, 10],
};

// 星露谷四季草地色板（温暖细腻，告别刺眼纯绿）
export const SEASON_PALETTES = [
  // 春：暖阳嫩绿 + 浅黄高光 + 深绿草叶
  { base: '#79be55', light: '#8ed062', mid: '#6cb049', dark: '#56943a', dirt: '#d7a468', dirtEdge: '#b88248', flowerA: '#fff078', flowerB: '#ff8a93', water: '#469bc2', waterDeep: '#357fa8' },
  // 夏：浓郁盛夏草绿 + 金黄阳光
  { base: '#69b348', light: '#7ec656', mid: '#5ca33d', dark: '#48862e', dirt: '#d8a263', dirtEdge: '#b67d42', flowerA: '#ffd54f', flowerB: '#ff7043', water: '#3b97c4', waterDeep: '#2d7aa3' },
  // 秋：星露谷最经典的暖橙枫叶秋色！
  { base: '#c99742', light: '#dca951', mid: '#b78436', dark: '#946728', dirt: '#c48952', dirtEdge: '#9e6939', flowerA: '#ffe082', flowerB: '#e65100', water: '#4d8ca3', waterDeep: '#3b7187' },
  // 冬：柔和浅雪蓝白
  { base: '#cde0e8', light: '#e2f0f5', mid: '#b9d1dc', dark: '#98b4c2', dirt: '#b5a493', dirtEdge: '#8f7d6c', flowerA: '#ffffff', flowerB: '#81d4fa', water: '#5889a8', waterDeep: '#426e8c' },
];

class ArtPack {
  constructor() {
    this.sheet = new Image();
    this.ready = false;
    this.sheet.onload = () => {
      this.ready = true;
    };
    this.sheet.src = SHEET_URL;
    this.grassPatterns = {};

    // v2/ 高清美术资产自动热插拔缓存（buildings / terrain / workers）
    this.v2Buildings = new Map();
    this.v2Terrain = new Map();
    this.v2WorkerSheet = null;
    this.v2GrassPatterns = {};

    this.preloadV2Map(this.v2Buildings, 'buildings', [
      'manor_hall', 'wheat_field', 'wheat_field_sheet', 'orchard', 'windmill_base', 'windmill_blades',
      'bakery', 'coffee_house', 'mine', 'smithy', 'smithy_sheet', 'tavern', 'dorm', 'academy', 'wonder_tower',
    ]);
    this.preloadV2Map(this.v2Terrain, 'terrain', [
      'grass_spring', 'grass_summer', 'grass_autumn', 'grass_winter',
      'tree_pine_tall', 'tree_pine_small', 'bush_berry', 'sunflower',
      'shipping_bin', 'fence_h', 'fence_v',
      'animal_cow', 'animal_sheep', 'animal_chicken',
      'animal_cow_sheet', 'animal_sheep_sheet', 'animal_chicken_sheet',
    ]);

    const ws = new Image();
    ws.onload = () => {
      if (ws.naturalWidth > 0) this.v2WorkerSheet = ws;
    };
    ws.src = '../../assets/manor/v2/workers/worker_sheet.png';
  }

  preloadV2Map(map, folder, names) {
    for (const name of names) {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) map.set(name, img);
      };
      img.onerror = () => {};
      img.src = `../../assets/manor/v2/${folder}/${name}.png`;
    }
  }

  // 优先使用 v2/terrain/grass_*.png 无缝像素草皮，未加载前无缝回退离屏烘焙草皮
  getGrassPattern(ctx, seasonIdx) {
    const seasonKeys = ['grass_spring', 'grass_summer', 'grass_autumn', 'grass_winter'];
    const key = seasonKeys[seasonIdx % 4];
    const v2Grass = this.v2Terrain.get(key);
    if (v2Grass) {
      if (!this.v2GrassPatterns[key]) {
        this.v2GrassPatterns[key] = ctx.createPattern(v2Grass, 'repeat');
      }
      return this.v2GrassPatterns[key];
    }

    if (this.grassPatterns[seasonIdx]) return this.grassPatterns[seasonIdx];
    const pal = SEASON_PALETTES[seasonIdx % 4];
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = pal.base;
    g.fillRect(0, 0, 128, 128);

    // 4px 像素块绘制柔和斑驳草地 + 细碎草叶 + 小花
    const px = 4;
    for (let y = 0; y < 128; y += px) {
      for (let x = 0; x < 128; x += px) {
        const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        if (h < 0.16) {
          g.fillStyle = pal.light;
          g.fillRect(x, y, px, px);
        } else if (h < 0.30) {
          g.fillStyle = pal.mid;
          g.fillRect(x, y, px, px);
        } else if (h < 0.34) {
          // 像素小草簇 (v字两叶)
          g.fillStyle = pal.dark;
          g.fillRect(x, y + 1, 2, 3);
          g.fillRect(x + 2, y, 2, 3);
        } else if (h > 0.992) {
          g.fillStyle = h > 0.996 ? pal.flowerA : pal.flowerB;
          g.fillRect(x, y, 3, 3);
        }
      }
    }
    const pat = ctx.createPattern(c, 'repeat');
    this.grassPatterns[seasonIdx] = pat;
    return pat;
  }

  drawTile(ctx, tileCoord, dx, dy, size = 48) {
    if (!this.ready || !tileCoord) return;
    const [col, row] = tileCoord;
    ctx.drawImage(
      this.sheet,
      col * TILE_PX,
      row * TILE_PX,
      TILE_PX,
      TILE_PX,
      Math.round(dx),
      Math.round(dy),
      Math.round(size),
      Math.round(size)
    );
  }

  drawRegion(ctx, col, row, wTiles, hTiles, dx, dy, dw, dh) {
    if (!this.ready) return;
    ctx.drawImage(
      this.sheet,
      col * TILE_PX,
      row * TILE_PX,
      wTiles * TILE_PX,
      hTiles * TILE_PX,
      Math.round(dx),
      Math.round(dy),
      Math.round(dw),
      Math.round(dh)
    );
  }

  // 星露谷风斜向柔和地面投影（统一朝右下方投射）
  drawShadow(ctx, cx, cy, rx, ry) {
    ctx.save();
    ctx.fillStyle = 'rgba(32, 48, 22, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx + 4, cy + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 星露谷风木质栅栏段（优先使用 v2/terrain/fence_h.png 与 fence_v.png 无缝拼接！）
  drawFenceH(ctx, x, y, width) {
    const v2 = this.v2Terrain.get('fence_h');
    if (v2) {
      const step = 32;
      for (let px = x; px < x + width; px += step) {
        const w = Math.min(step, x + width - px);
        ctx.drawImage(v2, 0, 0, (w / step) * v2.naturalWidth, v2.naturalHeight, Math.round(px), Math.round(y - 10), Math.round(w), 32);
      }
      return;
    }
    // 兜底程序绘制
    ctx.fillStyle = 'rgba(32, 48, 22, 0.25)';
    ctx.fillRect(x, y + 12, width, 4);
    ctx.fillStyle = '#5c3317';
    ctx.fillRect(x, y + 3, width, 4);
    ctx.fillStyle = '#c4884c';
    ctx.fillRect(x, y + 4, width, 2);
    ctx.fillStyle = '#5c3317';
    ctx.fillRect(x, y + 9, width, 3);
    ctx.fillStyle = '#a86d38';
    ctx.fillRect(x, y + 10, width, 1);
    for (let px = x; px <= x + width - 6; px += 16) {
      ctx.fillStyle = '#4a2810';
      ctx.fillRect(px, y - 2, 7, 15);
      ctx.fillStyle = '#d49a5a';
      ctx.fillRect(px + 1, y - 1, 5, 12);
      ctx.fillStyle = '#f0be7e';
      ctx.fillRect(px + 1, y - 1, 5, 2);
    }
  }

  drawFenceV(ctx, x, y, height) {
    const v2 = this.v2Terrain.get('fence_v');
    if (v2) {
      const step = 32;
      for (let py = y; py < y + height; py += step) {
        const h = Math.min(step, y + height - py);
        ctx.drawImage(v2, 0, 0, v2.naturalWidth, (h / step) * v2.naturalHeight, Math.round(x - 10), Math.round(py), 28, Math.round(h));
      }
      return;
    }
    for (let py = y; py <= y + height - 10; py += 16) {
      ctx.fillStyle = 'rgba(32, 48, 22, 0.22)';
      ctx.fillRect(x + 2, py + 12, 8, 4);
      ctx.fillStyle = '#4a2810';
      ctx.fillRect(x, py, 7, 15);
      ctx.fillStyle = '#c4884c';
      ctx.fillRect(x + 1, py + 1, 5, 12);
      ctx.fillStyle = '#f0be7e';
      ctx.fillRect(x + 1, py + 1, 5, 2);
    }
  }

  // 星露谷经典像素出货箱（优先使用 v2/terrain/shipping_bin.png）
  drawShippingBin(ctx, x, y) {
    this.drawShadow(ctx, x + 14, y + 20, 14, 5);
    const v2 = this.v2Terrain.get('shipping_bin');
    if (v2) {
      ctx.drawImage(v2, Math.round(x - 2), Math.round(y - 6), 32, 32);
      return;
    }
    ctx.fillStyle = '#4a2810';
    ctx.fillRect(x, y + 2, 26, 17);
    ctx.fillStyle = '#b9783e';
    ctx.fillRect(x + 2, y + 4, 22, 13);
    ctx.fillStyle = '#dfa05e';
    ctx.fillRect(x + 2, y + 4, 22, 4);
    ctx.fillStyle = '#4a2810';
    ctx.fillRect(x + 2, y + 8, 22, 2);
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(x + 11, y + 7, 4, 4);
  }

  // 绘制自然装饰（松树、灌木、向日葵）优先使用 v2/terrain/*.png
  drawProp(ctx, type, px, py) {
    if (type === 'tallPine') {
      this.drawShadow(ctx, px + 32, py + 54, 18, 7);
      const v2 = this.v2Terrain.get('tree_pine_tall');
      if (v2) {
        ctx.drawImage(v2, Math.round(px + 10), Math.round(py - 22), 44, 80);
        return;
      }
      this.drawTile(ctx, TILES.pineTop, px + 13, py - 6, 38);
      this.drawTile(ctx, TILES.pineBot, px + 13, py + 26, 38);
      return;
    }
    if (type === 'pineSmall') {
      this.drawShadow(ctx, px + 32, py + 50, 14, 6);
      const v2 = this.v2Terrain.get('tree_pine_small');
      if (v2) {
        ctx.drawImage(v2, Math.round(px + 14), Math.round(py - 4), 36, 58);
        return;
      }
    }
    if (type === 'berryBush' || type === 'bush') {
      this.drawShadow(ctx, px + 32, py + 48, 13, 5);
      const v2 = this.v2Terrain.get('bush_berry');
      if (v2) {
        ctx.drawImage(v2, Math.round(px + 14), Math.round(py + 16), 36, 36);
        return;
      }
    }
    if (type === 'sunflower') {
      this.drawShadow(ctx, px + 32, py + 48, 10, 4);
      const v2 = this.v2Terrain.get('sunflower');
      if (v2) {
        ctx.drawImage(v2, Math.round(px + 16), Math.round(py + 14), 32, 36);
        return;
      }
    }
    this.drawShadow(ctx, px + 32, py + 48, 12, 5);
    this.drawTile(ctx, TILES[type], px + 16, py + 18, 32);
  }

  // 绘制游荡农场动物（优先使用 4 帧真实动作精灵表：0站立 1迈步A 2迈步B 3低头吃草/啄米！）
  drawAnimal(ctx, kind, ax, ay, dir = 1, timeSec = 0, isMoving = true) {
    const sheet = this.v2Terrain.get(`animal_${kind}_sheet`);
    this.drawShadow(ctx, ax, ay + 12, isMoving ? 11 : 12.5, 4);

    if (sheet) {
      const fw = sheet.naturalWidth / 4;
      const fh = sheet.naturalHeight;
      const walkCycle = [1, 2];
      // 走动时在 1/2 迈步帧之间真实切帧，停顿时在 3(低头吃草) 与 0(抬头) 间切换
      const col = isMoving
        ? walkCycle[Math.floor(timeSec * 5.2 + ax * 0.05) % 2]
        : Math.floor(timeSec * 1.4 + ax * 0.1) % 3 === 0
        ? 0
        : 3;
      const sz = kind === 'chicken' ? 30 : 40;
      // 牛/羊走路帧默认朝右；小鸡走路帧(col 1,2)默认朝左，吃米帧(col 3)朝右
      const defaultFacesLeft = kind === 'chicken' && (col === 1 || col === 2);
      const flipX = defaultFacesLeft ? dir > 0 : dir < 0;

      ctx.save();
      ctx.translate(Math.round(ax), Math.round(ay + 12));
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(sheet, col * fw, 0, fw, fh, -sz / 2, -sz + 3, sz, sz);
      ctx.restore();
      return;
    }

    const hop = isMoving ? Math.abs(Math.sin(timeSec * 7.5 + ax * 0.1)) * 4.5 : 0;
    const tilt = isMoving ? Math.sin(timeSec * 7.5 + ax * 0.1) * 0.11 : 0;
    const breathe = isMoving ? 1 : 1 + Math.sin(timeSec * 3.2 + ax) * 0.04;
    const v2 = this.v2Terrain.get(`animal_${kind}`);
    ctx.save();
    ctx.translate(Math.round(ax), Math.round(ay + 12 - hop));
    ctx.scale(dir < 0 ? -1 : 1, breathe);
    ctx.rotate(tilt);
    if (v2) {
      const sz = kind === 'chicken' ? 28 : 38;
      ctx.drawImage(v2, -sz / 2, -sz + 2, sz, sz);
    } else {
      this.drawTile(ctx, TILES[kind], -15, -28, 30);
    }
    ctx.restore();
  }

  // 窗户暖光光晕（黄昏/夜晚自动点亮，氛围感拉满！）
  drawWarmGlow(ctx, cx, cy, radius, intensity) {
    if (intensity <= 0.05) return;
    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius);
    grad.addColorStop(0, `rgba(255, 214, 102, ${0.55 * intensity})`);
    grad.addColorStop(0.5, `rgba(255, 168, 52, ${0.22 * intensity})`);
    grad.addColorStop(1, 'rgba(255, 168, 52, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 12 种庄园设施（优先自动使用 v2/ 高清贴图，未落盘时无缝回退 Tiny Farm 占位拼装）
  drawBuilding(ctx, type, x, y, cell, time, level = 1, activeWorkers = 0, warmGlow = 0) {
    if (!this.ready) return;
    const u = cell / 2;
    const cx = x + cell / 2;

    this.drawShadow(ctx, cx, y + cell - 5, cell * 0.46, cell * 0.18);

    // 若存在 2 帧动态建筑精灵表（wheat_field_sheet / smithy_sheet），优先播放真实动画帧！
    const v2Sheet = this.v2Buildings.get(`${type}_sheet`);
    if (v2Sheet) {
      const fw = v2Sheet.naturalWidth / 2;
      const fh = v2Sheet.naturalHeight;
      const speed = type === 'smithy' ? (activeWorkers > 0 ? 4.5 : 2.0) : 2.2;
      const frameIdx = Math.floor(time * speed + x * 0.03) % 2;
      const isFlat = type === 'wheat_field' || type === 'orchard';
      const drawW = isFlat ? cell : Math.round(cell * 1.12);
      const drawH = isFlat ? cell : Math.round(drawW * (fh / fw));
      const drawX = Math.round(cx - drawW / 2);
      const drawY = Math.round(y + cell - drawH + 2);
      ctx.drawImage(v2Sheet, frameIdx * fw, 0, fw, fh, drawX, drawY, drawW, drawH);
      this.drawWarmGlow(ctx, cx, y + cell - 16, 30, type === 'smithy' ? Math.max(0.35, warmGlow) : warmGlow);
      if (level > 1) {
        for (let i = 0; i < Math.min(3, level - 1); i++) {
          ctx.fillStyle = '#4a2810';
          ctx.fillRect(x + 4 + i * 9, y + 2, 7, 7);
          ctx.fillStyle = '#ffd700';
          ctx.fillRect(x + 5 + i * 9, y + 3, 5, 5);
        }
      }
      return;
    }

    // 若 v2/buildings/<type>.png 已存在，直接热插拔绘制高清贴图！
    const v2Img = this.v2Buildings.get(type === 'windmill' ? 'windmill_base' : type);
    if (v2Img) {
      const isFlat = type === 'wheat_field' || type === 'orchard';
      const drawW = isFlat ? cell : Math.round(cell * 1.12);
      const drawH = isFlat ? cell : Math.round(drawW * (v2Img.naturalHeight / v2Img.naturalWidth));
      const drawX = Math.round(cx - drawW / 2);
      const drawY = Math.round(y + cell - drawH + 2);
      ctx.drawImage(v2Img, drawX, drawY, drawW, drawH);

      if (type === 'manor_hall') {
        this.drawShippingBin(ctx, x + cell - 10, y + cell - 18);
      }
      if (type === 'windmill' && this.v2Buildings.has('windmill_blades')) {
        const blades = this.v2Buildings.get('windmill_blades');
        ctx.save();
        ctx.translate(cx, drawY + drawH * 0.34);
        ctx.rotate(time * (activeWorkers > 0 ? 2.4 : 0.9));
        const bSize = Math.round(cell * 0.96);
        ctx.drawImage(blades, -bSize / 2, -bSize / 2, bSize, bSize);
        ctx.restore();
      }
      this.drawWarmGlow(ctx, cx, y + cell - 16, 30, warmGlow);
      if (level > 1) {
        for (let i = 0; i < Math.min(3, level - 1); i++) {
          ctx.fillStyle = '#4a2810';
          ctx.fillRect(x + 4 + i * 9, y + 2, 7, 7);
          ctx.fillStyle = '#ffd700';
          ctx.fillRect(x + 5 + i * 9, y + 3, 5, 5);
        }
      }
      return;
    }

    switch (type) {
      case 'manor_hall': {
        this.drawRegion(ctx, 6, 8, 3, 2, x + 1, y + 8, cell - 2, cell * 0.56);
        this.drawRegion(ctx, 6, 10, 3, 1, x + 1, y + cell - 20, cell - 2, 20);
        this.drawRegion(ctx, 9, 7, 3, 4, x - 4, y - 26, cell + 8, cell * 0.74);
        this.drawTile(ctx, TILES.sunflower, x - 12, y + cell - 24, 24);
        // 门前星露谷经典出货箱！
        this.drawShippingBin(ctx, x + cell - 14, y + cell - 18);
        // 屋顶暖金小旗
        const wave = Math.sin(time * 4.5) * 2;
        ctx.fillStyle = '#4a2810';
        ctx.fillRect(cx - 1, y - 36, 2, 13);
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath();
        ctx.moveTo(cx + 1, y - 36);
        ctx.lineTo(cx + 13, y - 32 + wave);
        ctx.lineTo(cx + 1, y - 27);
        ctx.closePath();
        ctx.fill();
        this.drawWarmGlow(ctx, cx, y + cell - 14, 34, warmGlow);
        break;
      }

      case 'wheat_field': {
        this.drawTile(ctx, TILES.dirtHLeft, x + 2, y + 6, u);
        this.drawTile(ctx, TILES.dirtHRight, x + u - 2, y + 6, u);
        this.drawTile(ctx, TILES.dirtHLeft, x + 2, y + u, u);
        this.drawTile(ctx, TILES.dirtHRight, x + u - 2, y + u, u);
        const sway = Math.round(Math.sin(time * 2.8 + x * 0.05) * 1.5);
        this.drawTile(ctx, TILES.wheatGrown, x + 4 + sway, y + 2, 28);
        this.drawTile(ctx, TILES.wheatGrown, x + 30 + sway, y + 2, 28);
        this.drawTile(ctx, TILES.wheatGrown, x + 4 - sway, y + 28, 28);
        this.drawTile(ctx, TILES.wheatCrate, x + 34, y + 32, 26);
        break;
      }

      case 'orchard': {
        this.drawTile(ctx, TILES.berryBush, x + 4, y + 4, 28);
        this.drawTile(ctx, TILES.tomatoGrown, x + 32, y + 4, 28);
        this.drawTile(ctx, TILES.sunflower, x + 6, y + 28, 28);
        this.drawTile(ctx, TILES.tomatoCrate, x + 32, y + 32, 28);
        break;
      }

      case 'windmill': {
        this.drawRegion(ctx, 7, 8, 1, 2, x + 14, y - 2, 36, 40);
        this.drawTile(ctx, TILES.barnDoor, x + 18, y + 34, 28);
        this.drawRegion(ctx, 9, 7, 3, 2, x + 8, y - 18, 48, 26);
        this.drawTile(ctx, TILES.wheatSack, x + 2, y + 36, 22);
        const angle = time * (activeWorkers > 0 ? 2.4 : 0.9);
        ctx.save();
        ctx.translate(cx, y + 4);
        ctx.rotate(angle);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = '#5c3317';
          ctx.fillRect(-1.5, 0, 3, 22);
          ctx.fillStyle = '#fff8e7';
          ctx.strokeStyle = '#4a2810';
          ctx.lineWidth = 1.5;
          ctx.fillRect(1.5, 5, 7, 15);
          ctx.strokeRect(1.5, 5, 7, 15);
        }
        ctx.fillStyle = '#d35400';
        ctx.fillRect(-3.5, -3.5, 7, 7);
        ctx.restore();
        break;
      }

      case 'bakery': {
        this.drawRegion(ctx, 6, 8, 3, 1, x + 4, y + 14, cell - 8, 20);
        this.drawTile(ctx, TILES.barnWindow, x + 6, y + 32, 26);
        this.drawTile(ctx, TILES.barnDoor, x + 32, y + 32, 26);
        this.drawRegion(ctx, 9, 7, 3, 3, x, y - 14, cell, 36);
        this.drawTile(ctx, TILES.breadLoaf, x + 20, y + 2, 24);
        this.drawTile(ctx, TILES.wheatCrate, x + 42, y + 38, 22);
        for (let i = 0; i < 3; i++) {
          const t = (time * 0.7 + i * 0.33) % 1;
          ctx.fillStyle = `rgba(255,250,235,${(1 - t) * 0.78})`;
          ctx.fillRect(x + 44 + Math.sin(t * 5) * 3, y - 16 - t * 20, 6 + t * 3, 5 + t * 2);
        }
        this.drawWarmGlow(ctx, x + 19, y + 44, 28, Math.max(0.25, warmGlow));
        break;
      }

      case 'coffee_house': {
        this.drawRegion(ctx, 6, 7, 3, 1, x + 4, y + 14, cell - 8, 18);
        this.drawTile(ctx, TILES.barnDoor, x + 8, y + 32, 26);
        this.drawTile(ctx, TILES.barnWindow, x + 32, y + 32, 26);
        this.drawRegion(ctx, 9, 8, 3, 2, x + 2, y - 8, cell - 4, 28);
        this.drawTile(ctx, TILES.barrel, x - 4, y + 36, 24);
        this.drawTile(ctx, TILES.milkJug, x + 44, y + 38, 22);
        const st = Math.sin(time * 3.8) * 2;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(cx - 4 + st * 0.4, y - 14, 3, 6);
        ctx.fillRect(cx + 3 - st * 0.4, y - 18, 3, 6);
        this.drawWarmGlow(ctx, x + 44, y + 44, 28, Math.max(0.2, warmGlow));
        break;
      }

      case 'mine': {
        this.drawTile(ctx, TILES.dirtDarkSingle, x + 6, y + 20, 52);
        this.drawTile(ctx, TILES.rocksLarge, x + 6, y + 4, 34);
        this.drawTile(ctx, TILES.rocksLarge, x + 26, y + 14, 32);
        this.drawTile(ctx, TILES.rocksSmall, x + 4, y + 34, 26);
        this.drawTile(ctx, TILES.shovel, x + 38, y + 28, 24);
        this.drawTile(ctx, TILES.crateEmpty, x + 22, y + 36, 24);
        if (Math.sin(time * 5) > 0.1) {
          ctx.fillStyle = '#ffe066';
          ctx.fillRect(x + 18, y + 16, 4, 4);
          ctx.fillRect(x + 40, y + 24, 3, 3);
        }
        break;
      }

      case 'smithy': {
        this.drawRegion(ctx, 6, 9, 3, 1, x + 4, y + 14, cell - 8, 18);
        this.drawTile(ctx, TILES.barnDoorBig, x + 6, y + 30, 28);
        this.drawRegion(ctx, 4, 8, 2, 1, x + 32, y + 36, 30, 22);
        this.drawRegion(ctx, 9, 7, 3, 2, x + 2, y - 10, cell - 4, 28);
        this.drawTile(ctx, TILES.axe, x + 38, y + 10, 22);
        if (activeWorkers > 0) {
          const sp = (time * 4.5) % 1;
          ctx.fillStyle = '#ffab00';
          ctx.fillRect(x + 20 + sp * 10, y + 24 - sp * 14, 3, 3);
          ctx.fillStyle = '#fff176';
          ctx.fillRect(x + 16 - sp * 8, y + 22 - sp * 12, 3, 3);
        }
        this.drawWarmGlow(ctx, x + 20, y + 42, 30, Math.max(0.35, warmGlow));
        break;
      }

      case 'tavern': {
        this.drawRegion(ctx, 6, 7, 3, 2, x + 4, y + 10, cell - 8, 26);
        this.drawTile(ctx, TILES.barnDoor, x + 8, y + 32, 26);
        this.drawTile(ctx, TILES.barnWindow, x + 32, y + 32, 26);
        this.drawRegion(ctx, 9, 7, 3, 3, x, y - 16, cell, 34);
        this.drawTile(ctx, TILES.barrel, x - 4, y + 36, 24);
        this.drawTile(ctx, TILES.barrel, x + 44, y + 36, 24);
        this.drawWarmGlow(ctx, x + 44, y + 44, 32, Math.max(0.35, warmGlow));
        break;
      }

      case 'dorm': {
        this.drawRegion(ctx, 6, 8, 3, 1, x + 4, y + 12, cell - 8, 20);
        this.drawTile(ctx, TILES.barnWindow, x + 4, y + 30, 24);
        this.drawTile(ctx, TILES.barnDoor, x + 22, y + 30, 22);
        this.drawTile(ctx, TILES.barnWindow, x + 38, y + 30, 24);
        this.drawRegion(ctx, 9, 8, 3, 2, x, y - 10, cell, 28);
        this.drawTile(ctx, TILES.sunflower, x + 44, y + 38, 22);
        this.drawWarmGlow(ctx, cx, y + 42, 28, warmGlow);
        break;
      }

      case 'academy': {
        // 🏛️ 群星大书院（紫金学者风奇观占位）
        this.drawRegion(ctx, 6, 7, 3, 2, x + 2, y + 4, cell - 4, 34);
        this.drawTile(ctx, TILES.barnWindow, x + 4, y + 34, 22);
        this.drawTile(ctx, TILES.barnDoorBig, x + 21, y + 32, 24);
        this.drawTile(ctx, TILES.barnWindow, x + 40, y + 34, 22);
        // 紫金殿顶
        ctx.fillStyle = '#4a250d';
        ctx.fillRect(x, y - 12, cell, 18);
        ctx.fillStyle = '#6c3483';
        ctx.fillRect(x + 2, y - 10, cell - 4, 14);
        ctx.fillStyle = '#f7dc6f';
        ctx.fillRect(cx - 5, y - 18, 10, 8);
        this.drawWarmGlow(ctx, cx, y + 38, 36, Math.max(0.3, warmGlow));
        break;
      }

      case 'wonder_tower': {
        // 🗼 千亿巴别塔（金辉终极奇观占位）
        ctx.fillStyle = '#4a250d';
        ctx.fillRect(x + 6, y + 26, cell - 12, 34);
        ctx.fillStyle = '#d4ac0d';
        ctx.fillRect(x + 8, y + 28, cell - 16, 30);
        ctx.fillStyle = '#4a250d';
        ctx.fillRect(x + 12, y + 4, cell - 24, 26);
        ctx.fillStyle = '#f4d03f';
        ctx.fillRect(x + 14, y + 6, cell - 28, 22);
        ctx.fillStyle = '#4a250d';
        ctx.fillRect(x + 18, y - 18, cell - 36, 24);
        ctx.fillStyle = '#fff176';
        ctx.fillRect(x + 20, y - 16, cell - 40, 20);
        // 塔顶星辰脉冲光环
        const glowR = 26 + Math.sin(time * 4) * 5;
        this.drawWarmGlow(ctx, cx, y - 14, glowR, 0.9);
        break;
      }
    }

    if (level > 1) {
      for (let i = 0; i < Math.min(3, level - 1); i++) {
        ctx.fillStyle = '#4a2810';
        ctx.fillRect(x + 4 + i * 9, y + 2, 7, 7);
        ctx.fillStyle = '#ffd700';
        ctx.fillRect(x + 5 + i * 9, y + 3, 5, 5);
      }
    }
  }

  drawWorkerSprite(ctx, worker, sx, sy, animTime = 0, state = 'walk', facing = 1) {
    const frame = Math.floor(animTime) % 4;
    const phase = animTime * Math.PI * 0.9;
    const walkHop = state === 'walk' ? Math.abs(Math.sin(phase)) * 4.2 : 0;
    const walkTilt = state === 'walk' ? Math.sin(phase) * 0.08 : 0;
    const workStrike = state === 'work' && frame % 2 === 0;
    const scaleX = (facing < 0 ? -1 : 1) * (workStrike ? 1.07 : 1);
    const scaleY = workStrike ? 0.93 : state === 'rest' ? 0.96 + Math.sin(animTime * 1.4) * 0.03 : 1;

    this.drawShadow(ctx, sx, sy + 2, state === 'walk' ? 10 : 11.5, 4);
    if (worker.rarity === 'UR' || worker.rarity === 'SSR') {
      ctx.save();
      ctx.strokeStyle = worker.rarity === 'UR' ? '#ff4081' : '#ffb300';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, 13, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 优先使用 v2/workers/worker_sheet.png（4行职业装束 × 4列动画帧：0站立 1/2走路 3干活！）
    if (this.v2WorkerSheet) {
      const sw = this.v2WorkerSheet.naturalWidth / 4;
      const sh = this.v2WorkerSheet.naturalHeight / 4;
      let row = 0;
      const j = worker.jobId || 'apprentice';
      if (j === 'artisan' || j === 'miner' || j === 'industry_titan') row = 1;
      else if (j === 'innkeeper' || j === 'slacker' || j === 'culture_godfather') row = 2;
      else if (j === 'steward' || j === 'manor_deity' || j === 'agro_tycoon' || worker.rarity === 'UR') row = 3;
      else if (worker.palette?.hat === 'scholar') row = 2;

      // 四拍步态循环 [0, 1, 2, 1] + 干活挥动 [3, 0]
      const walkCols = [0, 1, 2, 1];
      const col = state === 'work' ? (workStrike ? 3 : 0) : state === 'walk' ? walkCols[frame] : 0;
      const size = 40;

      ctx.save();
      ctx.translate(Math.round(sx), Math.round(sy + 4 - walkHop));
      ctx.scale(scaleX, scaleY);
      ctx.rotate(walkTilt);
      ctx.drawImage(this.v2WorkerSheet, col * sw, row * sh, sw, sh, -size / 2, -size + 2, size, size);
      ctx.restore();
      return;
    }

    if (!this.ready) return;
    const size = 34;
    const useHat = worker.palette?.hat && worker.palette.hat !== 'none';
    const tile = useHat ? TILES.farmerHat : TILES.farmerPlain;
    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy + 2 - walkHop));
    ctx.scale(scaleX, scaleY);
    ctx.rotate(walkTilt);
    this.drawTile(ctx, tile, -size / 2, -size + 2, size);
    ctx.restore();
  }
}

export const artPack = new ArtPack();
