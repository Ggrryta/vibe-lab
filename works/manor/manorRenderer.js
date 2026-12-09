// 星露谷风有机农场渲染器：烘焙草皮、波光池塘与木栈道、错落松树林、木栅栏大门、黄土大道、昼夜暖光与飘落花瓣
import { BUILDINGS, GRID_SIZE } from './data.js';
import { SEASON_PALETTES, TILES, artPack } from './artPack.js';

export const CELL = 64;

export class ManorRenderer {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;

    this.camX = 0;
    this.camY = 0;
    this.zoom = 1.08;

    this.hoverTile = null;
    this.selectedBuildingUid = null;
    this.buildModeType = null;

    this.isDragging = false;
    this.dragMoved = false;
    this.lastPtrX = 0;
    this.lastPtrY = 0;
    this.onTileClick = null;

    // 1. 有机错落森林（带像素抖动偏移，彻底告别军训方阵！）
    this.forestProps = this.buildOrganicForest();

    // 2. 庄园内零星自然小装饰（只显示在未建建筑的空地上，营造星露谷荒野开垦感）
    this.meadowDecor = this.buildMeadowDecor();

    // 3. 悠闲散步 + 偶尔停下低头吃草的农场小动物
    this.ambientAnimals = [
      { kind: 'cow', x: -1.6, y: 2.3, dir: 1, speed: 0.22, minX: -2.4, maxX: -0.7, pauseTimer: 0 },
      { kind: 'sheep', x: 11.4, y: 2.4, dir: -1, speed: 0.25, minX: 10.6, maxX: 12.6, pauseTimer: 1.5 },
      { kind: 'chicken', x: 3.2, y: 10.8, dir: 1, speed: 0.36, minX: 1.2, maxX: 5.5, pauseTimer: 0 },
      { kind: 'chicken', x: 6.5, y: 10.7, dir: -1, speed: 0.32, minX: 5.6, maxX: 8.8, pauseTimer: 2.0 },
      { kind: 'sheep', x: 11.6, y: 7.4, dir: 1, speed: 0.21, minX: 10.7, maxX: 12.8, pauseTimer: 0.8 },
    ];

    // 4. 随风飘荡的星露谷氛围微粒（春花瓣 / 夏蒲公英 / 秋落叶 / 冬雪花）
    this.ambientMotes = Array.from({ length: 24 }, () => ({
      x: Math.random() * 1400,
      y: Math.random() * 900,
      vx: 14 + Math.random() * 18,
      vy: 8 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      size: 3 + Math.floor(Math.random() * 2),
    }));

    this.resize();
    this.centerCamera();
    this.bindEvents();
  }

  // 有机错落的周边树林（避开西侧池塘与东侧小镇大道）
  buildOrganicForest() {
    const props = [];
    for (let gy = -4; gy <= GRID_SIZE + 3; gy++) {
      for (let gx = -5; gx <= GRID_SIZE + 5; gx++) {
        if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) continue;
        // 避开西侧池塘区域
        if (gx >= -4 && gx <= -1 && gy >= 4 && gy <= 8) continue;
        // 避开东侧小镇黄土大道
        if (gx >= GRID_SIZE && gy >= 4 && gy <= 5) continue;

        const h1 = Math.abs(Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453) % 1;
        const h2 = Math.abs(Math.sin(gx * 269.5 + gy * 183.3) * 19452.1234) % 1;
        const dist = Math.max(
          gx < 0 ? -gx : gx >= GRID_SIZE ? gx - GRID_SIZE + 1 : 0,
          gy < 0 ? -gy : gy >= GRID_SIZE ? gy - GRID_SIZE + 1 : 0
        );

        // 随机像素偏移，彻底打破死板格子感！
        const ox = Math.round((h1 - 0.5) * 28);
        const oy = Math.round((h2 - 0.5) * 22);

        if (dist === 1) {
          if (h1 < 0.16) props.push({ gx, gy, ox, oy, type: 'sunflower' });
          else if (h1 < 0.30) props.push({ gx, gy, ox, oy, type: 'berryBush' });
          else if (h1 < 0.40) props.push({ gx, gy, ox, oy, type: 'rocksSmall' });
          else if (h1 < 0.52) props.push({ gx, gy, ox, oy, type: 'grassTuft' });
        } else {
          if (h1 < 0.44) props.push({ gx, gy, ox, oy, type: 'tallPine' });
          else if (h1 < 0.66) props.push({ gx, gy, ox, oy, type: 'pineSmall' });
          else if (h1 < 0.77) props.push({ gx, gy, ox, oy, type: 'bush' });
          else if (h1 < 0.85) props.push({ gx, gy, ox, oy, type: 'berryBush' });
          else if (h1 < 0.90) props.push({ gx, gy, ox, oy, type: 'rocksLarge' });
        }
      }
    }
    return props;
  }

  // 庄园内部空地上的零星野花/小草/碎石（建了建筑自动消失，让开局草地不空旷！）
  buildMeadowDecor() {
    const decors = [];
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        // 避开中心主路
        if (gy === 4 || gy === 5) continue;
        const h = Math.abs(Math.sin(gx * 91.7 + gy * 47.3) * 12345.678) % 1;
        if (h < 0.08) decors.push({ gx, gy, type: 'sunflower', ox: 12, oy: 12 });
        else if (h < 0.17) decors.push({ gx, gy, type: 'grassTuft', ox: 14, oy: 18 });
        else if (h < 0.22) decors.push({ gx, gy, type: 'rocksSmall', ox: 16, oy: 20 });
        else if (h < 0.27) decors.push({ gx, gy, type: 'seedling', ox: 18, oy: 18 });
      }
    }
    return decors;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.imageSmoothingEnabled = false;
    this.vigGradient = this.ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.36,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.75
    );
    this.vigGradient.addColorStop(0, 'rgba(0,0,0,0)');
    this.vigGradient.addColorStop(1, 'rgba(38, 22, 8, 0.24)');
  }

  centerCamera() {
    const worldCenter = (GRID_SIZE * CELL) / 2;
    this.camX = this.width / 2 - worldCenter * this.zoom;
    this.camY = this.height / 2 - worldCenter * this.zoom;
  }

  screenToGrid(sx, sy) {
    const wx = (sx - this.camX) / this.zoom;
    const wy = (sy - this.camY) / this.zoom;
    const gx = Math.floor(wx / CELL);
    const gy = Math.floor(wy / CELL);
    if (gx < 0 || gy < 0 || gx >= GRID_SIZE || gy >= GRID_SIZE) return null;
    return { gx, gy };
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());
    this.canvas.style.touchAction = 'none';
    const activePtrs = new Map();
    let pinchStartDist = 0;
    let pinchStartZoom = this.zoom;

    this.canvas.addEventListener('pointerdown', (e) => {
      activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePtrs.size === 2) {
        const pts = [...activePtrs.values()];
        pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchStartZoom = this.zoom;
        this.isDragging = false;
        this.dragMoved = true;
        return;
      }
      this.isDragging = true;
      this.dragMoved = false;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.hoverTile = this.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);

      if (activePtrs.has(e.pointerId)) {
        activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePtrs.size === 2 && pinchStartDist > 10) {
        const pts = [...activePtrs.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const nextZoom = Math.max(0.65, Math.min(2.0, pinchStartZoom * (dist / pinchStartDist)));
        const mx = (pts[0].x + pts[1].x) / 2 - rect.left;
        const my = (pts[0].y + pts[1].y) / 2 - rect.top;
        const ratio = nextZoom / this.zoom;
        this.camX = mx - (mx - this.camX) * ratio;
        this.camY = my - (my - this.camY) * ratio;
        this.zoom = nextZoom;
        return;
      }

      if (this.isDragging) {
        const dx = e.clientX - this.lastPtrX;
        const dy = e.clientY - this.lastPtrY;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        this.camX += dx;
        this.camY += dy;
        this.lastPtrX = e.clientX;
        this.lastPtrY = e.clientY;
      }
    });

    const onPtrUp = (e) => {
      activePtrs.delete(e.pointerId);
      if (activePtrs.size < 2) pinchStartDist = 0;
      if (!this.isDragging) return;
      this.isDragging = false;
      if (!this.dragMoved && e.target === this.canvas) {
        const rect = this.canvas.getBoundingClientRect();
        const tile = this.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
        if (tile && this.onTileClick) {
          this.onTileClick(tile.gx, tile.gy);
        }
      }
    };
    window.addEventListener('pointerup', onPtrUp);
    window.addEventListener('pointercancel', onPtrUp);

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.92 : 1.09;
      const nextZoom = Math.max(0.65, Math.min(2.0, this.zoom * factor));
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const ratio = nextZoom / this.zoom;
      this.camX = mx - (mx - this.camX) * ratio;
      this.camY = my - (my - this.camY) * ratio;
      this.zoom = nextZoom;
    }, { passive: false });
  }

  // 绘制星露谷风西侧波光池塘 + 木栈道
  drawFarmPond(ctx, pal, timeSec) {
    const px = -3.3 * CELL;
    const py = 4.6 * CELL;
    const pw = 2.6 * CELL;
    const ph = 3.2 * CELL;

    // 1. 泥土水岸外圈
    ctx.fillStyle = pal.dirtEdge;
    ctx.beginPath();
    ctx.roundRect(px - 8, py - 8, pw + 16, ph + 16, 28);
    ctx.fill();
    ctx.fillStyle = pal.dirt;
    ctx.beginPath();
    ctx.roundRect(px - 4, py - 4, pw + 8, ph + 8, 24);
    ctx.fill();

    // 2. 深水底 + 浅水内层
    ctx.fillStyle = pal.waterDeep;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 20);
    ctx.fill();
    ctx.fillStyle = pal.water;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 10, pw - 12, ph - 16, 16);
    ctx.fill();

    // 3. 动态闪烁像素水波纹
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (let i = 0; i < 6; i++) {
      const rx = px + 24 + ((i * 41) % (pw - 54)) + Math.sin(timeSec * 1.8 + i) * 5;
      const ry = py + 28 + i * 28;
      const w = 12 + Math.sin(timeSec * 2.5 + i * 1.7) * 5;
      ctx.fillRect(rx, ry, w, 3);
    }

    // 4. 伸入池塘的星露谷经典钓鱼木栈道
    const dockX = px + pw - 22;
    const dockY = py + ph * 0.42;
    ctx.fillStyle = 'rgba(20, 48, 66, 0.35)';
    ctx.fillRect(dockX - 24, dockY + 26, 48, 8);
    ctx.fillStyle = '#4a2810';
    ctx.fillRect(dockX - 24, dockY - 2, 50, 30);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#c98c50' : '#b87a40';
      ctx.fillRect(dockX - 22 + i * 9, dockY, 8, 26);
    }

    // 5. 池塘边芦苇/荷叶点缀
    artPack.drawTile(ctx, TILES.grassTuft, px + 8, py - 14, 28);
    artPack.drawTile(ctx, TILES.berryBush, px + pw - 14, py - 16, 30);
    artPack.drawTile(ctx, TILES.sunflower, px + 14, py + ph - 4, 28);
  }

  // 绘制温暖黄土农场主路 + 建筑间自动连路踏脚石
  drawRoadsAndCourtyards(ctx, pal) {
    const mapPx = GRID_SIZE * CELL;

    // 1. 庄园主大宅门口通往东侧小镇出口的暖色黄土大道
    const roadY = 4.55 * CELL;
    ctx.fillStyle = pal.dirtEdge;
    ctx.fillRect(4.2 * CELL, roadY - 2, mapPx + 4 * CELL, 48);
    ctx.fillStyle = pal.dirt;
    ctx.fillRect(4.2 * CELL, roadY + 2, mapPx + 4 * CELL, 40);

    // 路边零星暖色踏脚石
    ctx.fillStyle = 'rgba(255, 240, 200, 0.35)';
    for (let rx = 4.6 * CELL; rx < mapPx + 3 * CELL; rx += 54) {
      ctx.fillRect(rx, roadY + 10, 14, 8);
      ctx.fillRect(rx + 26, roadY + 24, 12, 7);
    }

    // 2. 建筑脚下的柔和圆角泥土庭院垫 + 相邻建筑之间的自动小路
    for (const b of this.engine.buildings) {
      const x = b.gx * CELL;
      const y = b.gy * CELL;
      if (b.type !== 'wheat_field' && b.type !== 'orchard') {
        ctx.fillStyle = pal.dirtEdge;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 8, CELL - 4, CELL - 10, 10);
        ctx.fill();
        ctx.fillStyle = pal.dirt;
        ctx.beginPath();
        ctx.roundRect(x + 5, y + 11, CELL - 10, CELL - 16, 8);
        ctx.fill();
      }
      // 如果向右或向下有相邻建筑，自动铺设踏脚石连廊
      const rightB = this.engine.getBuildingAt(b.gx + 1, b.gy);
      if (rightB) {
        ctx.fillStyle = pal.dirt;
        ctx.fillRect(x + CELL - 8, y + CELL * 0.45, 16, 16);
      }
      const downB = this.engine.getBuildingAt(b.gx, b.gy + 1);
      if (downB) {
        ctx.fillStyle = pal.dirt;
        ctx.fillRect(x + CELL * 0.42, y + CELL - 8, 16, 16);
      }
    }
  }

  // 绘制星露谷农场外围手工木栅栏（东侧留大门通向小镇，西侧留缺口通向池塘）
  drawFarmFences(ctx) {
    const mapPx = GRID_SIZE * CELL;
    // 北边整排木栅栏
    artPack.drawFenceH(ctx, -6, -12, mapPx + 12);
    // 南边整排木栅栏
    artPack.drawFenceH(ctx, -6, mapPx + 2, mapPx + 12);
    // 西边木栅栏（在池塘木栈道处留缺口）
    artPack.drawFenceV(ctx, -10, -8, 4.6 * CELL);
    artPack.drawFenceV(ctx, -10, 6.4 * CELL, 3.6 * CELL);
    // 东边木栅栏（在小镇大道处留宽大门）
    artPack.drawFenceV(ctx, mapPx + 4, -8, 4.3 * CELL);
    artPack.drawFenceV(ctx, mapPx + 4, 5.5 * CELL, 4.5 * CELL);
  }

  render(timeSec, dtRaw = 0.016) {
    const stepDt = Math.min(0.05, Math.max(0, dtRaw));
    const simDt = stepDt * this.engine.speed;
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.imageSmoothingEnabled = false;

    const season = Math.floor((this.engine.month - 1) / 3) % 4;
    const pal = SEASON_PALETTES[season];

    // 昼夜暖阳周期（0 = 清晨微亮，0.5 = 午后金阳，0.85 = 黄昏琥珀橙，始终温暖舒适）
    const dayPhase = (this.engine.monthTimer / this.engine.monthDuration) % 1;
    const sunsetFactor = Math.max(0, Math.sin((dayPhase - 0.55) * Math.PI * 2.2));
    const warmGlow = sunsetFactor * 0.9;

    // 1. 满屏烘焙像素草皮纹理（彻底告别单调纯色块！）
    ctx.save();
    ctx.translate(this.camX, this.camY);
    ctx.scale(this.zoom, this.zoom);

    const grassPat = artPack.getGrassPattern(ctx, season);
    ctx.fillStyle = grassPat;
    // 覆盖整个视口范围（含拖拽边距）
    const viewL = -this.camX / this.zoom - 256;
    const viewT = -this.camY / this.zoom - 256;
    const viewW = this.width / this.zoom + 512;
    const viewH = this.height / this.zoom + 512;
    ctx.fillRect(viewL, viewT, viewW, viewH);

    // 2. 西侧波光池塘 + 暖色黄土大道 + 建筑庭院自动连路
    this.drawFarmPond(ctx, pal, timeSec);
    this.drawRoadsAndCourtyards(ctx, pal);

    // 3. 建造模式才显示轻柔网格线（平时是纯净自然农场！）
    if (this.buildModeType) {
      ctx.strokeStyle = 'rgba(74, 40, 16, 0.22)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= GRID_SIZE; i++) {
        ctx.beginPath();
        ctx.moveTo(i * CELL, 0);
        ctx.lineTo(i * CELL, GRID_SIZE * CELL);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * CELL);
        ctx.lineTo(GRID_SIZE * CELL, i * CELL);
        ctx.stroke();
      }
    }

    // 选中建筑高亮
    if (this.selectedBuildingUid) {
      const sb = this.engine.getBuildingByUid(this.selectedBuildingUid);
      if (sb) {
        ctx.fillStyle = 'rgba(255, 224, 102, 0.28)';
        ctx.fillRect(sb.gx * CELL, sb.gy * CELL, CELL, CELL);
        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 3;
        ctx.strokeRect(sb.gx * CELL + 1.5, sb.gy * CELL + 1.5, CELL - 3, CELL - 3);
      }
    }

    // 4. 建造悬停预览 + 金色相性连线
    if (this.hoverTile) {
      const { gx, gy } = this.hoverTile;
      const x = gx * CELL;
      const y = gy * CELL;
      if (this.buildModeType) {
        const occupied = !!this.engine.getBuildingAt(gx, gy);
        const actualCost = this.engine.getBuildingCost(this.buildModeType);
        const ok = !occupied && this.engine.gold >= actualCost;
        ctx.fillStyle = ok ? 'rgba(76, 175, 80, 0.34)' : 'rgba(231, 76, 60, 0.38)';
        ctx.fillRect(x, y, CELL, CELL);
        ctx.strokeStyle = ok ? '#2ecc71' : '#e74c3c';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);

        ctx.save();
        ctx.globalAlpha = 0.75;
        artPack.drawBuilding(ctx, this.buildModeType, x, y, CELL, timeSec, 1, 0, warmGlow);
        ctx.restore();

        if (ok) {
          const previewCombos = this.engine.previewCombosAt(this.buildModeType, gx, gy);
          for (const pc of previewCombos) {
            for (const uid of pc.buildingUids) {
              if (uid === '__preview__') continue;
              const partner = this.engine.getBuildingByUid(uid);
              if (!partner) continue;
              ctx.strokeStyle = '#ffd700';
              ctx.lineWidth = 3;
              ctx.setLineDash([6, 4]);
              ctx.beginPath();
              ctx.moveTo(x + CELL / 2, y + CELL / 2);
              ctx.lineTo(partner.gx * CELL + CELL / 2, partner.gy * CELL + CELL / 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#4a2810';
            ctx.strokeText(`★ 相性：${pc.name}`, x + CELL / 2, y - 16);
            ctx.fillStyle = '#ffe066';
            ctx.fillText(`★ 相性：${pc.name}`, x + CELL / 2, y - 16);
          }
        }
      } else {
        ctx.strokeStyle = 'rgba(255, 248, 220, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
      }
    }

    // 5. 星露谷手工木栅栏围院
    this.drawFarmFences(ctx);

    // 6. 统一 Y 轴深度排序：有机树林 + 空地野花 + 动物 + 建筑 + 像素打工人
    const drawList = [];

    for (const prop of this.forestProps) {
      drawList.push({ sortY: (prop.gy + 0.85) * CELL + prop.oy, kind: 'prop', prop });
    }
    for (const d of this.meadowDecor) {
      if (this.engine.getBuildingAt(d.gx, d.gy)) continue;
      drawList.push({ sortY: (d.gy + 0.7) * CELL, kind: 'decor', d });
    }
    for (const a of this.ambientAnimals) {
      if (simDt > 0) {
        if (a.pauseTimer > 0) {
          a.pauseTimer -= simDt;
        } else {
          a.x += a.dir * a.speed * simDt;
          if (a.x > a.maxX) {
            a.dir = -1;
            a.pauseTimer = 1.6 + Math.random() * 2.2;
          } else if (a.x < a.minX) {
            a.dir = 1;
            a.pauseTimer = 1.6 + Math.random() * 2.2;
          }
        }
      }
      drawList.push({ sortY: (a.y + 0.6) * CELL, kind: 'animal', a });
    }
    for (const b of this.engine.buildings) {
      const activeWorkers = this.engine.getWorkersAtBuilding(b.uid).length;
      drawList.push({ sortY: (b.gy + 0.82) * CELL, kind: 'building', b, activeWorkers });
    }
    for (const w of this.engine.workers) {
      const ag = this.engine.agents.get(w.uid);
      if (!ag) continue;
      drawList.push({ sortY: (ag.y + 0.88) * CELL, kind: 'worker', w, ag });
    }

    drawList.sort((a, b) => a.sortY - b.sortY);

    let activeBubble = null;

    for (const item of drawList) {
      if (item.kind === 'prop') {
        const { gx, gy, ox, oy, type } = item.prop;
        artPack.drawProp(ctx, type, gx * CELL + ox, gy * CELL + oy);
      } else if (item.kind === 'decor') {
        const { gx, gy, type, ox, oy } = item.d;
        if (type === 'sunflower') {
          artPack.drawProp(ctx, 'sunflower', gx * CELL + ox - 16, gy * CELL + oy - 14);
        } else {
          artPack.drawTile(ctx, TILES[type], gx * CELL + ox, gy * CELL + oy, 26);
        }
      } else if (item.kind === 'animal') {
        const { a } = item;
        const ax = a.x * CELL + CELL / 2;
        const ay = a.y * CELL + CELL / 2;
        artPack.drawAnimal(ctx, a.kind, ax, ay, a.dir, timeSec, a.pauseTimer <= 0);
      } else if (item.kind === 'building') {
        const { b, activeWorkers } = item;
        const x = b.gx * CELL;
        const y = b.gy * CELL;
        artPack.drawBuilding(ctx, b.type, x, y, CELL, timeSec, b.level, activeWorkers, warmGlow);

        const def = BUILDINGS[b.type];
        const combo = this.engine.getBuildingComboBonus(b.uid);
        if (combo.names.length > 0) {
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'right';
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#4a2810';
          ctx.strokeText('★', x + CELL - 3, y + 12);
          ctx.fillStyle = '#ffd700';
          ctx.fillText('★', x + CELL - 3, y + 12);
        }
        if (def.maxWorkers > 0) {
          ctx.fillStyle = 'rgba(58, 32, 14, 0.82)';
          ctx.fillRect(x + CELL - 26, y + CELL - 14, 24, 12);
          ctx.fillStyle = activeWorkers > 0 ? '#a8f5a2' : '#ffe0a3';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${activeWorkers}/${def.maxWorkers}`, x + CELL - 14, y + CELL - 5);
        }
      } else if (item.kind === 'worker') {
        const { w, ag } = item;
        const sx = (ag.x + 0.5) * CELL;
        const sy = (ag.y + 0.75) * CELL;
        const spriteState = ag.state === 'work' ? 'work' : ag.state === 'rest' ? 'rest' : 'walk';
        artPack.drawWorkerSprite(ctx, w, sx, sy, ag.animTime, spriteState, ag.facing || 1);

        // 稀有度标识名牌（在地图上一眼认出每位传奇名士）
        const rarityColors = { UR: '#ff5252', SSR: '#ffb300', SR: '#ce93d8', R: '#81d4fa', N: '#eceff1' };
        const nameCol = rarityColors[w.rarity] || '#ffffff';
        ctx.font = w.rarity === 'UR' || w.rarity === 'SSR' ? 'bold 10px sans-serif' : 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#3b200c';
        ctx.strokeText(w.name, sx, sy - 34);
        ctx.fillStyle = nameCol;
        ctx.fillText(w.name, sx, sy - 34);

        if (ag.state === 'rest') {
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#4a2810';
          ctx.strokeText('Zzz', sx + 14, sy - 44 - Math.sin(timeSec * 4) * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillText('Zzz', sx + 14, sy - 44 - Math.sin(timeSec * 4) * 2);
        } else if (ag.quip && ag.quipTimer > 0 && (!activeBubble || ag.quipTimer > activeBubble.timer)) {
          activeBubble = { text: ag.quip, sx, sy, timer: ag.quipTimer };
        }
      }
    }

    // 7. 粒子特效
    for (const p of this.engine.particles) {
      const sx = (p.gx + 0.5) * CELL;
      const sy = (p.gy + 0.4) * CELL;
      ctx.fillStyle = p.color;
      ctx.fillRect(sx - 2, sy - 2, 5, 5);
    }

    // 8. 飘字放在建筑下半区飘起，最多同屏显示 10 条，爽感更足
    const visibleFloats = this.engine.floats.slice(-10);
    visibleFloats.forEach((f, idx) => {
      const t = f.life / f.maxLife;
      const jitterX = ((idx % 3) - 1) * 18;
      const sx = (f.gx + 0.5) * CELL + jitterX;
      const sy = (f.gy + 0.65) * CELL - t * 28;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.pow(t, 2.2));
      ctx.font = f.big ? 'bold 14px sans-serif' : 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#3b200c';
      ctx.strokeText(f.text, sx, sy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx, sy);
      ctx.restore();
    });

    // 9. 精选单条气泡（位于人物头顶上方清晰可读）
    if (activeBubble) {
      const { text, sx, sy } = activeBubble;
      ctx.font = 'bold 10px sans-serif';
      const tw = Math.min(138, ctx.measureText(text).width + 14);
      const bx = sx - tw / 2;
      const by = sy - 58;
      ctx.fillStyle = '#fcf2d9';
      ctx.strokeStyle = '#5c3317';
      ctx.lineWidth = 2;
      ctx.fillRect(bx, by, tw, 18);
      ctx.strokeRect(bx, by, tw, 18);
      ctx.fillStyle = '#4a250d';
      ctx.textAlign = 'center';
      ctx.fillText(text, sx, by + 12.5);
    }

    ctx.restore();

    // 10. 屏幕空间星露谷氛围层：漂浮花瓣/蒲公英 + 黄昏暖金滤镜 + 柔和暖色暗角
    const moteColor = ['#ffd6e0', '#fff9c4', '#ffab40', '#ffffff'][season];
    ctx.fillStyle = moteColor;
    for (const m of this.ambientMotes) {
      if (this.engine.speed > 0) {
        m.x = (m.x + m.vx * stepDt) % (this.width + 40);
        m.y = (m.y + m.vy * stepDt) % (this.height + 40);
      }
      const swayX = Math.sin(timeSec * 1.6 + m.phase) * 10;
      ctx.globalAlpha = 0.65;
      ctx.fillRect(m.x + swayX - 20, m.y - 20, m.size, m.size);
    }
    ctx.globalAlpha = 1;

    // 黄昏琥珀暖光滤镜（极柔和）
    if (sunsetFactor > 0.02) {
      ctx.fillStyle = `rgba(255, 148, 56, ${sunsetFactor * 0.12})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 缓存的暖木暗角（避免每帧重复创建 RadialGradient）
    if (this.vigGradient) {
      ctx.fillStyle = this.vigGradient;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }
}
