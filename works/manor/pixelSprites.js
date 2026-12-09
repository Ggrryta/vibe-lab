// 开罗风斜 45° 等距像素美术引擎：纯像素块绘制地形、10种动态建筑、装饰与千亿差异化像素小人

export const TILE_W = 64;
export const TILE_H = 32;

// 辅助：画等距菱形（像素风格）
export function drawIsoDiamond(ctx, cx, cy, w, h, fill, stroke = null) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

// 辅助：画斜 45° 等距像素立体方块（顶面 + 左面 + 右面）
function drawIsoBox(ctx, cx, cy, halfW, halfH, height, topColor, leftColor, rightColor, outline = '#2d1e12') {
  const topY = cy - height;

  // 左面
  ctx.beginPath();
  ctx.moveTo(cx - halfW, topY);
  ctx.lineTo(cx, topY + halfH);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx - halfW, cy);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();

  // 右面
  ctx.beginPath();
  ctx.moveTo(cx + halfW, topY);
  ctx.lineTo(cx, topY + halfH);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx + halfW, cy);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();

  // 顶面
  ctx.beginPath();
  ctx.moveTo(cx, topY - halfH);
  ctx.lineTo(cx + halfW, topY);
  ctx.lineTo(cx, topY + halfH);
  ctx.lineTo(cx - halfW, topY);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();

  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, topY - halfH);
    ctx.lineTo(cx + halfW, topY);
    ctx.lineTo(cx + halfW, cy);
    ctx.lineTo(cx, cy + halfH);
    ctx.lineTo(cx - halfW, cy);
    ctx.lineTo(cx - halfW, topY);
    ctx.closePath();
    ctx.stroke();
  }
}

// 辅助：画等距尖顶屋顶
function drawIsoRoof(ctx, cx, cy, halfW, halfH, baseH, peakH, leftColor, rightColor, outline = '#2d1e12') {
  const baseY = cy - baseH;
  const peakY = baseY - peakH;

  // 左坡
  ctx.beginPath();
  ctx.moveTo(cx, peakY);
  ctx.lineTo(cx - halfW - 2, baseY);
  ctx.lineTo(cx, baseY + halfH + 1);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();

  // 右坡
  ctx.beginPath();
  ctx.moveTo(cx, peakY);
  ctx.lineTo(cx + halfW + 2, baseY);
  ctx.lineTo(cx, baseY + halfH + 1);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();

  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx, peakY);
  ctx.lineTo(cx - halfW - 2, baseY);
  ctx.lineTo(cx, baseY + halfH + 1);
  ctx.lineTo(cx + halfW + 2, baseY);
  ctx.closePath();
  ctx.stroke();
}

// 绘制草地/石板地块（带开罗明快色块与像素小花）
export function drawTerrainTile(ctx, cx, cy, gx, gy, season = 0, hasBuilding = false) {
  const palettes = [
    ['#7ec850', '#73be46', '#5aa134'], // 春
    ['#68bc45', '#5eb13c', '#4a962e'], // 夏
    ['#c5b84f', '#b8ab45', '#968b33'], // 秋
    ['#d7ecf2', '#c8e2ea', '#a4c7d2'], // 冬
  ];
  const [c1, c2, edge] = palettes[season % 4];
  const checker = (gx + gy) % 2 === 0;
  const baseFill = hasBuilding ? '#d8c39e' : checker ? c1 : c2;

  // 地块厚度边缘（仅最外侧两行显示泥土断面，超有立体感）
  drawIsoDiamond(ctx, cx, cy, TILE_W, TILE_H, baseFill, hasBuilding ? '#b9a27b' : edge);

  // 小草/野花点缀
  if (!hasBuilding) {
    const hash = (gx * 37 + gy * 73) % 19;
    if (hash === 2 || hash === 9) {
      ctx.fillStyle = season === 3 ? '#ffffff' : '#fff275';
      ctx.fillRect(cx - 8, cy - 2, 3, 3);
      ctx.fillStyle = season === 3 ? '#b3e5fc' : '#ff7b7b';
      ctx.fillRect(cx + 6, cy + 2, 3, 3);
    } else if (hash === 5) {
      ctx.fillStyle = edge;
      ctx.fillRect(cx - 4, cy + 1, 2, 3);
      ctx.fillRect(cx - 1, cy - 1, 2, 4);
    }
  }
}

// 绘制 10 种开罗风等距像素建筑（带帧动画）
export function drawBuildingSprite(ctx, type, cx, cy, time, level = 1, activeWorkers = 0) {
  const pulse = activeWorkers > 0 ? Math.sin(time * 6) * 0.5 + 0.5 : 0;

  switch (type) {
    case 'manor_hall': {
      // 底座石台
      drawIsoBox(ctx, cx, cy + 2, 26, 13, 5, '#d5c7b2', '#b5a48b', '#99876e');
      // 豪华二层白墙主楼
      drawIsoBox(ctx, cx, cy - 3, 22, 11, 22, '#fff8e7', '#f0e2c8', '#dfd0b2');
      // 红金尖顶屋顶
      drawIsoRoof(ctx, cx, cy - 3, 23, 11, 22, 17, '#d9483b', '#b53429');
      // 顶部金色小旗帜（随风飘动）
      const wave = Math.sin(time * 5) * 2;
      ctx.strokeStyle = '#3d2817';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 42);
      ctx.lineTo(cx, cy - 54);
      ctx.stroke();
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 54);
      ctx.lineTo(cx + 11, cy - 51 + wave);
      ctx.lineTo(cx, cy - 47);
      ctx.closePath();
      ctx.fill();
      // 大门与暖光窗户
      ctx.fillStyle = '#6d4c41';
      ctx.fillRect(cx - 4, cy - 7, 7, 10);
      ctx.fillStyle = '#ffe082';
      ctx.fillRect(cx - 14, cy - 16, 5, 5);
      ctx.fillRect(cx + 9, cy - 16, 5, 5);
      break;
    }

    case 'wheat_field': {
      // 耕地土块
      drawIsoDiamond(ctx, cx, cy, 52, 26, '#8d5b32', '#6b4222');
      // 随风摇曳的像素麦穗
      const sway = Math.sin(time * 3.2 + cx * 0.05) * 2;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const wx = cx + (c - r) * 6;
          const wy = cy + (c + r) * 3;
          ctx.fillStyle = '#d4a017';
          ctx.fillRect(wx - 1, wy - 7, 2, 7);
          ctx.fillStyle = '#ffe066';
          ctx.fillRect(wx - 2 + sway * 0.4, wy - 10, 4, 4);
        }
      }
      // 稻草人小装饰
      ctx.fillStyle = '#6d4c41';
      ctx.fillRect(cx + 12, cy - 14, 2, 12);
      ctx.fillRect(cx + 8, cy - 10, 10, 2);
      ctx.fillStyle = '#f4c430';
      ctx.fillRect(cx + 10, cy - 17, 6, 4);
      break;
    }

    case 'orchard': {
      drawIsoDiamond(ctx, cx, cy, 52, 26, '#65a844', '#4e8832');
      const trees = [[-11, -3], [11, -2], [0, 4]];
      trees.forEach(([ox, oy], idx) => {
        const tx = cx + ox;
        const ty = cy + oy;
        // 树干
        ctx.fillStyle = '#6d4c41';
        ctx.fillRect(tx - 2, ty - 9, 4, 10);
        // 像素树冠
        ctx.fillStyle = '#2e7d32';
        ctx.fillRect(tx - 8, ty - 18, 16, 11);
        ctx.fillStyle = '#43a047';
        ctx.fillRect(tx - 6, ty - 21, 12, 9);
        // 红彤彤的“大饼果”
        const bob = Math.sin(time * 2.5 + idx) > 0.3 ? 1 : 0;
        ctx.fillStyle = '#ff5252';
        ctx.fillRect(tx - 5, ty - 15 + bob, 3, 3);
        ctx.fillRect(tx + 2, ty - 17, 3, 3);
        ctx.fillRect(tx - 1, ty - 12, 3, 3);
      });
      break;
    }

    case 'windmill': {
      // 塔身
      drawIsoBox(ctx, cx, cy, 14, 7, 28, '#f5e6cc', '#e8d4b4', '#d4be9b');
      drawIsoRoof(ctx, cx, cy, 15, 7, 28, 11, '#d35400', '#a04000');
      // 门
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(cx - 3, cy - 4, 6, 8);
      // 旋转风车叶片
      const hubX = cx - 4;
      const hubY = cy - 26;
      const angle = time * (activeWorkers > 0 ? 2.6 : 1.1);
      ctx.save();
      ctx.translate(hubX, hubY);
      ctx.rotate(angle);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#5d4037';
        ctx.fillRect(-1, 0, 2, 18);
        ctx.fillStyle = '#fff8e7';
        ctx.strokeStyle = '#3d2817';
        ctx.lineWidth = 1;
        ctx.fillRect(1, 4, 6, 13);
        ctx.strokeRect(1, 4, 6, 13);
      }
      ctx.fillStyle = '#d35400';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
      break;
    }

    case 'bakery': {
      drawIsoBox(ctx, cx, cy, 20, 10, 17, '#fff3e0', '#f5cba7', '#e5b288');
      drawIsoRoof(ctx, cx, cy, 21, 10, 17, 12, '#c05621', '#9c4221');
      // 烟囱 + 飘烟动画
      drawIsoBox(ctx, cx + 10, cy - 20, 4, 2, 10, '#7f8c8d', '#95a5a6', '#616a6b');
      for (let i = 0; i < 3; i++) {
        const t = (time * 0.8 + i * 0.33) % 1;
        ctx.fillStyle = `rgba(255,255,255,${(1 - t) * 0.75})`;
        ctx.fillRect(cx + 9 + Math.sin(t * 6) * 3, cy - 32 - t * 18, 5 + t * 3, 4 + t * 2);
      }
      // 招牌大饼
      ctx.fillStyle = '#ffd54f';
      ctx.fillRect(cx - 10, cy - 11, 8, 6);
      ctx.strokeStyle = '#6d4c41';
      ctx.strokeRect(cx - 10, cy - 11, 8, 6);
      break;
    }

    case 'coffee_house': {
      drawIsoBox(ctx, cx, cy, 19, 9, 16, '#efebe9', '#d7ccc8', '#bcaaa4');
      // 咖啡条纹遮阳棚 + 平顶
      drawIsoBox(ctx, cx, cy - 16, 20, 10, 4, '#5d4037', '#4e342e', '#3e2723');
      // 屋顶大咖啡杯招牌
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 6, cy - 30, 12, 10);
      ctx.strokeStyle = '#3d2817';
      ctx.strokeRect(cx - 6, cy - 30, 12, 10);
      ctx.fillStyle = '#6d4c41';
      ctx.fillRect(cx - 4, cy - 28, 8, 3);
      // 咖啡热气
      const steam = Math.sin(time * 4) * 2;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(cx - 2 + steam * 0.5, cy - 35, 2, 4);
      ctx.fillRect(cx + 2 - steam * 0.5, cy - 37, 2, 4);
      // 门窗
      ctx.fillStyle = '#ffe082';
      ctx.fillRect(cx - 12, cy - 10, 7, 6);
      ctx.fillStyle = '#4e342e';
      ctx.fillRect(cx + 4, cy - 7, 6, 10);
      break;
    }

    case 'mine': {
      // 岩石山包
      drawIsoBox(ctx, cx, cy, 22, 11, 14, '#78909c', '#607d8b', '#455a64');
      drawIsoBox(ctx, cx - 2, cy - 12, 14, 7, 10, '#90a4ae', '#78909c', '#546e7a');
      // 漆黑矿洞口 + 木梁
      ctx.fillStyle = '#1c2429';
      ctx.fillRect(cx - 11, cy - 9, 12, 11);
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(cx - 12, cy - 10, 14, 2);
      ctx.fillRect(cx - 12, cy - 10, 2, 12);
      ctx.fillRect(cx, cy - 10, 2, 12);
      // 闪亮 KPI 金矿石
      ctx.fillStyle = pulse > 0.5 ? '#fff176' : '#ffd54f';
      ctx.fillRect(cx + 8, cy - 10, 4, 4);
      ctx.fillRect(cx + 12, cy - 6, 3, 3);
      break;
    }

    case 'smithy': {
      drawIsoBox(ctx, cx, cy, 20, 10, 16, '#546e7a', '#455a64', '#37474f');
      drawIsoRoof(ctx, cx, cy, 21, 10, 16, 10, '#bf360c', '#8e2400');
      // 熔炉火光
      ctx.fillStyle = pulse > 0.4 ? '#ffab00' : '#ff5722';
      ctx.fillRect(cx - 12, cy - 8, 8, 8);
      // 打铁火星动画
      if (activeWorkers > 0) {
        const sp = (time * 5) % 1;
        ctx.fillStyle = '#fff176';
        ctx.fillRect(cx - 10 + sp * 8, cy - 10 - sp * 10, 2, 2);
        ctx.fillRect(cx - 6 - sp * 7, cy - 12 - sp * 8, 2, 2);
      }
      // 铁砧
      ctx.fillStyle = '#263238';
      ctx.fillRect(cx + 6, cy - 3, 8, 5);
      break;
    }

    case 'tavern': {
      drawIsoBox(ctx, cx, cy, 20, 10, 18, '#f5e1c8', '#e5c8a6', '#cfa982');
      drawIsoRoof(ctx, cx, cy, 21, 10, 18, 12, '#8e44ad', '#6c3483');
      // 门口大酒桶 + 霓虹灯笼
      ctx.fillStyle = '#8d5524';
      ctx.fillRect(cx + 10, cy - 5, 7, 8);
      ctx.fillStyle = '#3d2817';
      ctx.fillRect(cx + 10, cy - 3, 7, 1);
      ctx.fillRect(cx + 10, cy, 7, 1);
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(cx - 13, cy - 12, 5, 6);
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(cx - 3, cy - 7, 7, 10);
      break;
    }

    case 'dorm': {
      drawIsoBox(ctx, cx, cy, 20, 10, 21, '#e3f2fd', '#bbdefb', '#90caf9');
      drawIsoRoof(ctx, cx, cy, 21, 10, 21, 10, '#2980b9', '#1f618d');
      // 整齐两排宿舍小窗
      ctx.fillStyle = '#fff59d';
      ctx.fillRect(cx - 14, cy - 17, 4, 4);
      ctx.fillRect(cx - 7, cy - 14, 4, 4);
      ctx.fillRect(cx + 4, cy - 14, 4, 4);
      ctx.fillRect(cx + 11, cy - 17, 4, 4);
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(cx - 3, cy - 6, 6, 9);
      break;
    }
  }

  // 等级小星星
  if (level > 1) {
    for (let i = 0; i < Math.min(3, level - 1); i++) {
      ctx.fillStyle = '#ffd700';
      ctx.fillRect(cx - 6 + i * 5, cy + 8, 3, 3);
    }
  }
}

// 绘制程序化像素小人（16x22 逻辑像素，用于地图实时走动 + 卡面放大肖像）
export function drawPixelWorker(ctx, palette, x, y, scale = 1, frame = 0, state = 'walk', rarity = 'N') {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);

  const p = palette || { skin: '#f5cfa8', hair: '#2c3e50', outfit: '#3498db', hat: 'none', acc: 'none' };
  const bob = state === 'work' ? (frame % 2 === 0 ? -1 : 0) : state === 'walk' ? (frame % 2 === 0 ? -1 : 0) : 0;

  // UR/SSR 脚底光环
  if (rarity === 'UR' || rarity === 'SSR') {
    ctx.fillStyle = rarity === 'UR' ? 'rgba(255, 80, 140, 0.35)' : 'rgba(255, 200, 40, 0.32)';
    ctx.fillRect(-7, -1, 14, 4);
  }

  // 阴影
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(-5, -1, 10, 3);

  // 腿（走路交替动画）
  ctx.fillStyle = '#2d3436';
  if (state === 'walk') {
    const legL = frame % 2 === 0 ? -4 : -3;
    const legR = frame % 2 === 0 ? -3 : -4;
    ctx.fillRect(-3, legL, 2, 4);
    ctx.fillRect(1, legR, 2, 4);
  } else {
    ctx.fillRect(-3, -4, 2, 4);
    ctx.fillRect(1, -4, 2, 4);
  }

  // 身体衣服
  ctx.fillStyle = '#2d1e12';
  ctx.fillRect(-5, -12 + bob, 10, 9);
  ctx.fillStyle = p.outfit;
  ctx.fillRect(-4, -11 + bob, 8, 7);
  // 领带/背带细节
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-1, -11 + bob, 2, 4);

  // 手臂（干活时挥动）
  ctx.fillStyle = p.skin;
  if (state === 'work') {
    const armY = frame % 2 === 0 ? -13 : -9;
    ctx.fillRect(-6, armY + bob, 2, 4);
    ctx.fillRect(4, -10 + bob, 2, 4);
  } else {
    ctx.fillRect(-6, -10 + bob, 2, 4);
    ctx.fillRect(4, -10 + bob, 2, 4);
  }

  // 头部轮廓 + 脸
  ctx.fillStyle = '#2d1e12';
  ctx.fillRect(-5, -20 + bob, 10, 9);
  ctx.fillStyle = p.skin;
  ctx.fillRect(-4, -19 + bob, 8, 7);

  // 眼睛（开罗豆豆眼）
  ctx.fillStyle = '#1e1e1e';
  if (state === 'rest') {
    ctx.fillRect(-3, -15 + bob, 2, 1);
    ctx.fillRect(1, -15 + bob, 2, 1);
  } else {
    ctx.fillRect(-3, -16 + bob, 2, 2);
    ctx.fillRect(1, -16 + bob, 2, 2);
  }

  // 腮红
  ctx.fillStyle = 'rgba(255,110,110,0.45)';
  ctx.fillRect(-4, -14 + bob, 1, 1);
  ctx.fillRect(3, -14 + bob, 1, 1);

  // 眼镜配饰
  if (p.acc === 'glasses') {
    ctx.fillStyle = '#34495e';
    ctx.fillRect(-4, -17 + bob, 3, 1);
    ctx.fillRect(1, -17 + bob, 3, 1);
    ctx.fillRect(-1, -16 + bob, 2, 1);
  }

  // 头发
  ctx.fillStyle = p.hair;
  ctx.fillRect(-5, -21 + bob, 10, 3);
  ctx.fillRect(-5, -19 + bob, 2, 3);
  ctx.fillRect(3, -19 + bob, 2, 3);

  // 帽子（根据职业/稀有度）
  if (p.hat === 'crown') {
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(-4, -24 + bob, 8, 3);
    ctx.fillRect(-4, -26 + bob, 2, 2);
    ctx.fillRect(-1, -26 + bob, 2, 2);
    ctx.fillRect(2, -26 + bob, 2, 2);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-1, -23 + bob, 2, 1);
  } else if (p.hat === 'straw') {
    ctx.fillStyle = '#f4c430';
    ctx.fillRect(-7, -21 + bob, 14, 2);
    ctx.fillRect(-4, -24 + bob, 8, 3);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-4, -22 + bob, 8, 1);
  } else if (p.hat === 'cap') {
    ctx.fillStyle = p.outfit;
    ctx.fillRect(-5, -23 + bob, 10, 3);
    ctx.fillRect(-3, -21 + bob, 9, 1);
  } else if (p.hat === 'chef') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4, -26 + bob, 8, 5);
    ctx.fillRect(-5, -25 + bob, 10, 3);
  } else if (p.hat === 'scholar') {
    ctx.fillStyle = '#2c3e50';
    ctx.fillRect(-6, -23 + bob, 12, 2);
    ctx.fillRect(-3, -25 + bob, 6, 3);
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(5, -22 + bob, 1, 4);
  } else if (p.hat === 'bandana') {
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-5, -20 + bob, 10, 2);
    ctx.fillRect(5, -19 + bob, 2, 2);
  }

  ctx.restore();
}

// 生成卡面高清像素肖像 DataURL（缓存友好）
export function renderWorkerPortraitDataURL(worker) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // 背景像素格子 + 稀有度微光
  const bgMap = {
    N: ['#eef2f3', '#dfe6e9'],
    R: ['#d6eeff', '#bfe2ff'],
    SR: ['#f3e5ff', '#e4c9ff'],
    SSR: ['#fff3cf', '#ffe29a'],
    UR: ['#ffe0eb', '#ffd0f0'],
  };
  const [c1, c2] = bgMap[worker.rarity] || bgMap.N;
  for (let y = 0; y < 96; y += 12) {
    for (let x = 0; x < 96; x += 12) {
      ctx.fillStyle = ((x + y) / 12) % 2 === 0 ? c1 : c2;
      ctx.fillRect(x, y, 12, 12);
    }
  }

  // 像素星星点缀
  if (worker.rarity === 'SSR' || worker.rarity === 'UR') {
    ctx.fillStyle = worker.rarity === 'UR' ? '#ff4081' : '#f39c12';
    [[14, 16], [80, 20], [18, 72], [78, 68]].forEach(([sx, sy]) => {
      ctx.fillRect(sx, sy - 3, 2, 8);
      ctx.fillRect(sx - 3, sy, 8, 2);
    });
  }

  // 绘制放大 3x 的像素小人
  drawPixelWorker(ctx, worker.palette, 48, 86, 3, 0, 'idle', worker.rarity);
  return c.toDataURL();
}
