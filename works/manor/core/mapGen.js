// ============================================================================
// 星谷庄园物语 — Hand-Crafted 36x24 Cozy Valley Map Generator
// Exports createInitialMap() & tile coordinate helpers.
// ============================================================================

import { MAP_W, MAP_H, TILE_TYPE } from './config.js';

export function tileKey(tx, ty) {
  return `${tx},${ty}`;
}

export function parseTileKey(key) {
  const [tx, ty] = key.split(',').map(Number);
  return { tx, ty };
}

export function inBounds(tx, ty) {
  return tx >= 0 && tx < MAP_W && ty >= 0 && ty < MAP_H;
}

// Deterministic hash for natural-looking tile grass/stone variation (0..3)
function hashVariant(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return Math.floor((n - Math.floor(n)) * 4);
}

/**
 * Generates the initial 36x24 Stardew-grade valley map:
 * - West (x: 2..19): Farmhouse, Mailbox, Shipping Bin, Fertile Farm Clearing,
 *   Pasture/Building Area, Crystal Fishing Pond with Wooden Pier & Waterfall Inlet.
 * - Center (x: 20..22): Sparkling Valley Creek with 2 wide Wooden Footbridges.
 * - East (x: 23..33): Cozy Cobblestone Village Square with Seed Shop, Carpenter Shop,
 *   Community Bundles Shrine, Village Well, Recruitment Tavern, Blacksmith Stall,
 *   and South-East Wildflower Park.
 * - Perimeter: Lush pine & oak forest border with choppable trees & forage spots.
 */
export function createInitialMap() {
  const ground = [];
  const variant = [];

  for (let y = 0; y < MAP_H; y++) {
    const gRow = [];
    const vRow = [];
    for (let x = 0; x < MAP_W; x++) {
      gRow.push(TILE_TYPE.GRASS);
      vRow.push(hashVariant(x, y));
    }
    ground.push(gRow);
    variant.push(vRow);
  }

  const setTile = (x, y, type) => {
    if (inBounds(x, y)) ground[y][x] = type;
  };

  const fillRect = (x0, y0, x1, y1, type) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        setTile(x, y, type);
      }
    }
  };

  // 1. Sparkling Valley Creek running north-to-south around x = 20..21
  for (let y = 0; y < MAP_H; y++) {
    setTile(21, y, TILE_TYPE.WATER);
    if (y <= 3 || y >= 19 || (y >= 10 && y <= 13)) {
      setTile(20, y, TILE_TYPE.WATER);
    }
  }

  // 2. South-West Crystal Fishing Pond (organic rounded basin + waterfall inlet)
  fillRect(3, 17, 10, 21, TILE_TYPE.WATER);
  // Round off pond corners for natural shoreline
  setTile(3, 17, TILE_TYPE.GRASS);
  setTile(10, 17, TILE_TYPE.GRASS);
  setTile(3, 21, TILE_TYPE.GRASS);
  setTile(10, 21, TILE_TYPE.GRASS);
  // Waterfall inlet from north-west forest rock
  setTile(4, 16, TILE_TYPE.WATER);
  setTile(5, 16, TILE_TYPE.WATER);

  // Wooden Fishing Pier extending into pond
  setTile(9, 18, TILE_TYPE.PIER);
  setTile(10, 18, TILE_TYPE.PIER);
  setTile(11, 18, TILE_TYPE.PIER);

  // 3. Fertile Farm Clearing (west crop plot + east pasture plot)
  fillRect(4, 8, 11, 14, TILE_TYPE.DIRT);
  fillRect(14, 8, 18, 14, TILE_TYPE.DIRT);

  // 4. Warm Dirt Paths on Farm Side
  // Main horizontal road from farmhouse porch to North Bridge
  fillRect(4, 6, 19, 7, TILE_TYPE.PATH);
  // Vertical farm spine from Shipping Bin down to Pond Pier & South Bridge
  fillRect(12, 6, 13, 18, TILE_TYPE.PATH);
  // Connecting path from farm spine east to South Bridge
  fillRect(14, 16, 19, 17, TILE_TYPE.PATH);

  // 5. Two Wide Wooden Footbridges across the Creek
  fillRect(20, 6, 22, 7, TILE_TYPE.BRIDGE);
  fillRect(20, 16, 22, 17, TILE_TYPE.BRIDGE);

  // 6. East Cozy Cobblestone Village Square
  fillRect(23, 6, 32, 13, TILE_TYPE.COBBLESTONE);
  fillRect(23, 16, 32, 18, TILE_TYPE.COBBLESTONE);
  fillRect(23, 14, 23, 15, TILE_TYPE.COBBLESTONE);
  fillRect(28, 14, 28, 15, TILE_TYPE.COBBLESTONE);

  // 7. Decorative Wildflower Patches
  const flowerSpots = [
    [3, 5], [3, 4], [12, 5], [14, 5], [15, 5],
    [11, 19], [11, 20], [12, 20], [13, 20],
    [24, 10], [24, 11], [23, 19], [24, 19], [25, 19],
    [26, 20], [27, 20], [28, 19], [29, 20], [30, 19], [31, 19],
  ];
  for (const [fx, fy] of flowerSpots) {
    setTile(fx, fy, TILE_TYPE.FLOWERS);
  }

  // 8. Static Landmarks & Interactable Structures
  const staticStructures = [
    {
      id: 'farmhouse',
      type: 'farmhouse',
      name: '庄园农舍',
      tx: 4,
      ty: 2,
      w: 5,
      h: 4,
      interactAction: 'sleep',
      interactTiles: [[5, 6], [6, 6], [7, 6]],
      lightSource: { x: 6.5, y: 4.6, radius: 5.0 },
      chimney: { x: 8.15, y: 2.2 },
    },
    {
      id: 'mailbox',
      type: 'mailbox',
      name: '庄园邮箱',
      tx: 9,
      ty: 5,
      w: 1,
      h: 1,
      interactAction: 'mailbox',
      interactTiles: [[9, 6], [9, 4]],
    },
    {
      id: 'shipping_bin',
      type: 'shipping_bin',
      name: '出货箱',
      tx: 10,
      ty: 5,
      w: 2,
      h: 1,
      interactAction: 'shipping_bin',
      interactTiles: [[10, 6], [11, 6]],
    },
    {
      id: 'seed_shop',
      type: 'seed_shop',
      name: '阿青种子铺',
      tx: 24,
      ty: 3,
      w: 4,
      h: 3,
      interactAction: 'seed_shop',
      interactTiles: [[24, 6], [25, 6], [26, 6], [27, 6]],
      lightSource: { x: 26.0, y: 5.4, radius: 4.5 },
    },
    {
      id: 'carpenter_shop',
      type: 'carpenter_shop',
      name: '鲁叔木工铺',
      tx: 29,
      ty: 3,
      w: 4,
      h: 3,
      interactAction: 'carpenter_shop',
      interactTiles: [[29, 6], [30, 6], [31, 6], [32, 6]],
      lightSource: { x: 31.0, y: 5.4, radius: 4.5 },
    },
    {
      id: 'community_shrine',
      type: 'community_shrine',
      name: '星谷收集龛',
      tx: 27,
      ty: 8,
      w: 3,
      h: 2,
      interactAction: 'bundles',
      interactTiles: [[27, 10], [28, 10], [29, 10]],
      lightSource: { x: 28.5, y: 9.2, radius: 4.2 },
    },
    {
      id: 'village_well',
      type: 'village_well',
      name: '广场古井',
      tx: 25,
      ty: 10,
      w: 2,
      h: 2,
      interactAction: 'refill_water',
      interactTiles: [[24, 10], [24, 11], [25, 12], [26, 12], [27, 10], [27, 11]],
    },
    {
      id: 'recruitment_tavern',
      type: 'recruitment_tavern',
      name: '星谷招募酒馆',
      tx: 24,
      ty: 14,
      w: 4,
      h: 3,
      interactAction: 'gacha_tavern',
      interactTiles: [[24, 17], [25, 17], [26, 17], [27, 17]],
      lightSource: { x: 26.0, y: 16.4, radius: 5.4 },
    },
    {
      id: 'blacksmith_stall',
      type: 'blacksmith_stall',
      name: '莫师傅铁匠铺',
      tx: 29,
      ty: 14,
      w: 3,
      h: 2,
      interactAction: 'blacksmith',
      interactTiles: [[29, 16], [30, 16], [31, 16]],
      lightSource: { x: 30.5, y: 15.5, radius: 4.6 },
    },
  ];

  // Track occupied static tiles so we never spawn objects on top of structures
  const occupied = new Set();
  for (const s of staticStructures) {
    for (let dy = 0; dy < s.h; dy++) {
      for (let dx = 0; dx < s.w; dx++) {
        occupied.add(tileKey(s.tx + dx, s.ty + dy));
      }
    }
    for (const [ix, iy] of s.interactTiles) {
      occupied.add(tileKey(ix, iy));
    }
  }

  // 9. Starter Soil (6 pre-hoed tiles right outside the farmhouse so Day 1 is inviting!)
  const soil = {};
  for (let y = 8; y <= 9; y++) {
    for (let x = 6; x <= 8; x++) {
      soil[tileKey(x, y)] = {
        tilled: true,
        watered: false,
        crop: null,
      };
    }
  }

  // 10. Objects Layer (Trees, Street Lanterns, Fences, Starter Debris, Forage)
  const objects = {};
  const canPlaceObj = (tx, ty) => {
    if (!inBounds(tx, ty)) return false;
    const k = tileKey(tx, ty);
    if (occupied.has(k) || objects[k] || soil[k]) return false;
    const g = ground[ty][tx];
    return g !== TILE_TYPE.WATER && g !== TILE_TYPE.BRIDGE && g !== TILE_TYPE.PIER;
  };

  // Perimeter forest border (permanent scenic trees on outermost ring)
  for (let x = 0; x < MAP_W; x++) {
    for (const y of [0, 1, MAP_H - 1]) {
      if (x === 20 || x === 21 || x === 22) continue;
      if (y === 1 && (x >= 4 && x <= 11)) continue; // breathing room behind farmhouse
      if (y === 1 && (x >= 24 && x <= 32)) continue; // breathing room behind shops
      if ((x + y) % 2 === 0 || y === 0 || y === MAP_H - 1) {
        if (canPlaceObj(x, y)) {
          objects[tileKey(x, y)] = {
            type: 'tree',
            variant: (x * 3 + y) % 3 === 0 ? 'oak' : 'pine',
            hp: 99,
            maxHp: 99,
            choppable: false,
          };
        }
      }
    }
  }
  for (let y = 2; y < MAP_H - 1; y++) {
    for (const x of [0, 1, MAP_W - 2, MAP_W - 1]) {
      if ((x === 1 || x === MAP_W - 2) && y % 2 === 1) continue;
      if (canPlaceObj(x, y)) {
        objects[tileKey(x, y)] = {
          type: 'tree',
          variant: (x + y * 2) % 3 === 0 ? 'oak' : 'pine',
          hp: 99,
          maxHp: 99,
          choppable: false,
        };
      }
    }
  }

  // Warm Street Lanterns along paths & village square (cast warm pools of light at dusk/night)
  const lanternCoords = [
    [3, 6], [13, 5], [19, 5], [23, 5], [33, 6],
    [11, 17], [19, 15], [23, 15], [28, 17], [32, 16],
  ];
  for (const [lx, ly] of lanternCoords) {
    const k = tileKey(lx, ly);
    if (!occupied.has(k) && ground[ly][lx] !== TILE_TYPE.WATER) {
      objects[k] = {
        type: 'lantern',
        permanent: true,
        lightRadius: 4.5,
      };
    }
  }

  // Rustic wooden fence accents along upper farm edge (leaving generous walkways)
  const fenceCoords = [
    [4, 7], [5, 7],
    [14, 7], [15, 7], [16, 7], [17, 7],
  ];
  for (const [fx, fy] of fenceCoords) {
    const k = tileKey(fx, fy);
    if (!objects[k] && !occupied.has(k)) {
      objects[k] = { type: 'fence', hp: 2, maxHp: 2 };
    }
  }

  // Choppable Valley Trees (pine & oak inside farm groves for wood harvesting)
  const choppableTrees = [
    [2, 3, 'pine'], [3, 2, 'oak'], [2, 8, 'pine'], [2, 11, 'oak'], [2, 14, 'pine'],
    [14, 2, 'oak'], [16, 3, 'pine'], [18, 2, 'oak'], [18, 4, 'pine'],
    [15, 19, 'oak'], [17, 20, 'pine'], [18, 18, 'oak'],
    [33, 4, 'pine'], [33, 11, 'oak'], [33, 19, 'pine'], [23, 21, 'oak'], [31, 21, 'pine'],
  ];
  for (const [tx, ty, v] of choppableTrees) {
    if (canPlaceObj(tx, ty)) {
      objects[tileKey(tx, ty)] = {
        type: 'tree',
        variant: v,
        hp: 4,
        maxHp: 4,
        choppable: true,
      };
    }
  }

  // Starter Farm Debris (weeds, twigs, rocks, stumps) — light & rewarding to clear
  const starterDebris = [
    // Weeds (scythe -> fiber)
    [4, 11, 'weed'], [5, 13, 'weed'], [9, 12, 'weed'], [10, 14, 'weed'],
    [14, 10, 'weed'], [16, 13, 'weed'], [17, 9, 'weed'], [18, 12, 'weed'],
    [6, 15, 'weed'], [8, 15, 'weed'],
    // Twigs (axe -> wood)
    [5, 10, 'twig'], [10, 9, 'twig'], [15, 11, 'twig'], [17, 14, 'twig'],
    [14, 13, 'twig'], [7, 14, 'twig'], [16, 8, 'twig'],
    // Rocks (pickaxe -> stone)
    [4, 13, 'rock'], [9, 10, 'rock'], [11, 13, 'rock'], [15, 9, 'rock'],
    [18, 10, 'rock'], [16, 14, 'rock'], [14, 18, 'rock'],
    // Stumps (axe -> extra wood)
    [3, 12, 'stump'], [18, 14, 'stump'], [15, 4, 'stump'],
  ];
  for (const [dx, dy, kind] of starterDebris) {
    if (canPlaceObj(dx, dy)) {
      const hpMap = { weed: 1, twig: 1, rock: 2, stump: 3 };
      objects[tileKey(dx, dy)] = {
        type: kind,
        hp: hpMap[kind],
        maxHp: hpMap[kind],
      };
    }
  }

  // Starter Spring Forageables in forest & park
  const starterForage = [
    [13, 3, 'wild_berry'],
    [3, 15, 'daffodil'],
    [17, 19, 'mushroom'],
    [27, 19, 'daffodil'],
    [30, 20, 'wild_berry'],
  ];
  for (const [fx, fy, itemId] of starterForage) {
    if (canPlaceObj(fx, fy)) {
      objects[tileKey(fx, fy)] = {
        type: 'forage',
        itemId,
      };
    }
  }

  // Valid forage respawn pool (checked daily on morning roll)
  const forageSpawns = [
    [13, 3], [14, 4], [16, 4], [17, 3],
    [3, 10], [3, 15], [7, 16], [14, 19], [16, 20], [17, 19],
    [24, 20], [26, 19], [27, 19], [29, 19], [30, 20], [32, 19],
  ];

  // Zones for gameplay validation & autonomous worker AI
  const zones = {
    farmableBounds: { minX: 2, maxX: 19, minY: 2, maxY: 21 },
    farm: { minX: 4, maxX: 18, minY: 8, maxY: 14, anchor: { tx: 8, ty: 10 } },
    ranch: { minX: 14, maxX: 19, minY: 8, maxY: 15, anchor: { tx: 16, ty: 11 } },
    workshop: { minX: 13, maxX: 19, minY: 7, maxY: 14, anchor: { tx: 14, ty: 9 } },
    fishing: {
      anchor: { tx: 10, ty: 18 },
      spots: [
        { tx: 9, ty: 18, facing: 'left' },
        { tx: 10, ty: 18, facing: 'down' },
        { tx: 11, ty: 18, facing: 'down' },
        { tx: 19, ty: 11, facing: 'right' },
        { tx: 19, ty: 13, facing: 'right' },
      ],
    },
    tavern: {
      anchor: { tx: 26, ty: 17 },
      spots: [
        { tx: 24, ty: 17, facing: 'down' },
        { tx: 25, ty: 17, facing: 'down' },
        { tx: 26, ty: 17, facing: 'down' },
        { tx: 27, ty: 17, facing: 'down' },
      ],
    },
    hall: {
      anchor: { tx: 28, ty: 11 },
      spots: [
        { tx: 27, ty: 11, facing: 'down' },
        { tx: 28, ty: 11, facing: 'down' },
        { tx: 29, ty: 11, facing: 'down' },
        { tx: 26, ty: 12, facing: 'right' },
      ],
    },
  };

  return {
    width: MAP_W,
    height: MAP_H,
    ground,
    variant,
    soil,
    objects,
    staticStructures,
    forageSpawns,
    zones,
    playerSpawn: { tx: 6, ty: 6, facing: 'down' },
  };
}
