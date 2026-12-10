// ============================================================================
// 星谷庄园物语 — Organic Hand-Crafted 36x24 Cozy Valley Map Generator
// Designed for 47-tile CC0 auto-tiling (organic curved creek, rounded crystal
// pond, rounded farm clearings, soft village plaza, staggered 4-season groves).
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
 * - West (x: 2..19): Farmhouse, Mailbox, Shipping Bin, Organic Rounded Farm
 *   Clearing & Pasture, Curving Footpaths, Crystal Oval Fishing Pond with
 *   Wooden Pier & Waterfall Inlet.
 * - Center (x: 19..22): Gently Meandering Valley Creek with 2 Wooden Bridges.
 * - East (x: 23..33): Organic Rounded Village Plaza with Seed Shop, Carpenter,
 *   Community Shrine, Ancient Well, Recruitment Tavern, Blacksmith, and Park.
 * - Perimeter: Staggered, unclipped 4-season Cherry/Pine/Oak forest groves.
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

  // 1. Gently Meandering Scenic Valley Creek (2-tile wide S-curve for lush banks)
  const creekColsByRow = [
    [19, 20], // y=0
    [19, 20], // y=1
    [19, 20], // y=2
    [20, 21], // y=3
    [20, 21], // y=4
    [20, 21], // y=5
    [20, 21], // y=6 (under North Bridge)
    [20, 21], // y=7 (under North Bridge)
    [21, 22], // y=8 (swings gracefully east)
    [21, 22], // y=9
    [21, 22], // y=10
    [20, 21], // y=11 (swings gently west)
    [20, 21], // y=12
    [20, 21], // y=13
    [20, 21], // y=14
    [20, 21], // y=15
    [20, 21], // y=16 (under South Bridge)
    [20, 21], // y=17 (under South Bridge)
    [19, 20], // y=18 (curves softly southwest)
    [19, 20], // y=19
    [19, 20], // y=20
    [18, 19, 20], // y=21 (serene south creek basin)
    [18, 19, 20], // y=22
    [18, 19, 20], // y=23
  ];
  for (let y = 0; y < MAP_H; y++) {
    for (const cx of creekColsByRow[y]) {
      setTile(cx, y, TILE_TYPE.WATER);
    }
  }

  // 2. Organic Rounded Crystal Fishing Pond (South-West Cove + Waterfall Inlet)
  const pondRows = [
    [16, 5, 6],  // north waterfall inlet
    [17, 4, 9],
    [18, 3, 9],
    [19, 3, 10],
    [20, 4, 9],
    [21, 5, 8],
  ];
  for (const [py, x0, x1] of pondRows) {
    for (let x = x0; x <= x1; x++) {
      setTile(x, py, TILE_TYPE.WATER);
    }
  }

  // Wooden Fishing Pier extending smoothly into the crystal pond
  setTile(9, 18, TILE_TYPE.PIER);
  setTile(10, 18, TILE_TYPE.PIER);
  setTile(11, 18, TILE_TYPE.PIER);

  // 3. Organic Rounded Farmstead Clearings (soft corners for 47-tile autotiling!)
  // Main West Crop Field
  fillRect(4, 8, 11, 14, TILE_TYPE.DIRT);
  setTile(4, 8, TILE_TYPE.GRASS);
  setTile(11, 8, TILE_TYPE.GRASS);
  setTile(4, 14, TILE_TYPE.GRASS);
  setTile(11, 14, TILE_TYPE.GRASS);

  // East Farm Pasture / Building Clearing
  fillRect(14, 8, 18, 14, TILE_TYPE.DIRT);
  setTile(14, 8, TILE_TYPE.GRASS);
  setTile(18, 8, TILE_TYPE.GRASS);
  setTile(14, 14, TILE_TYPE.GRASS);
  setTile(18, 14, TILE_TYPE.GRASS);

  // 4. Warm Curving Dirt Footpaths on Farm Side
  // Farmhouse porch to North Bridge (2-tile warm country lane)
  fillRect(5, 6, 19, 7, TILE_TYPE.PATH);
  setTile(4, 6, TILE_TYPE.PATH);
  // Central farm lane curving from Shipping Bin south to Pond Pier
  fillRect(12, 6, 13, 17, TILE_TYPE.PATH);
  setTile(12, 18, TILE_TYPE.PATH);
  // Gentle curved path from farm lane east to South Bridge
  fillRect(13, 16, 19, 17, TILE_TYPE.PATH);

  // 5. Two Warm Wooden Footbridges spanning the Meandering Creek
  fillRect(20, 6, 22, 7, TILE_TYPE.BRIDGE);
  fillRect(20, 16, 22, 17, TILE_TYPE.BRIDGE);

  // 6. East Cozy Village Courtyard (rounded corners for organic stone-earth plaza)
  fillRect(23, 6, 32, 13, TILE_TYPE.COBBLESTONE);
  setTile(23, 6, TILE_TYPE.GRASS);
  setTile(32, 6, TILE_TYPE.GRASS);
  setTile(23, 13, TILE_TYPE.GRASS);
  setTile(32, 13, TILE_TYPE.GRASS);

  // Southern Village Lane connecting South Bridge, Tavern & Blacksmith
  fillRect(23, 16, 32, 18, TILE_TYPE.COBBLESTONE);
  setTile(32, 18, TILE_TYPE.GRASS);
  setTile(23, 18, TILE_TYPE.GRASS);
  fillRect(23, 14, 23, 15, TILE_TYPE.COBBLESTONE);
  fillRect(28, 14, 28, 15, TILE_TYPE.COBBLESTONE);

  // 7. Decorative Wildflower Clusters (scattered organically near edges & park)
  const flowerSpots = [
    [3, 5], [4, 7], [11, 8], [14, 8], [15, 5],
    [11, 19], [12, 20], [13, 19], [7, 15], [9, 15],
    [24, 10], [24, 11], [23, 19], [24, 20], [26, 19],
    [27, 20], [29, 19], [30, 20], [31, 19], [19, 9],
  ];
  for (const [fx, fy] of flowerSpots) {
    if (ground[fy][fx] === TILE_TYPE.GRASS) {
      setTile(fx, fy, TILE_TYPE.FLOWERS);
    }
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

  // 10. Objects Layer (Staggered Forest Groves, Street Lanterns, Fences, Debris, Forage)
  const objects = {};
  const canPlaceObj = (tx, ty) => {
    if (!inBounds(tx, ty)) return false;
    const k = tileKey(tx, ty);
    if (occupied.has(k) || objects[k] || soil[k]) return false;
    const g = ground[ty][tx];
    return g !== TILE_TYPE.WATER && g !== TILE_TYPE.BRIDGE && g !== TILE_TYPE.PIER;
  };

  // Staggered, Natural Perimeter Forest Border (anchored at y >= 1 so top canopies are NEVER clipped!)
  const perimeterForest = [
    // North-West Forest Backdrop (staggered y=1..2)
    [1, 1, 'pine_cluster'], [3, 1, 'cherry'], [10, 1, 'oak'], [12, 1, 'pine'],
    [14, 1, 'cherry'], [16, 1, 'pine_cluster'], [18, 1, 'oak'],
    // North-East Village Backdrop (staggered y=1..2)
    [22, 1, 'cherry'], [24, 1, 'oak'], [27, 1, 'pine'], [30, 1, 'cherry'],
    [33, 1, 'pine_cluster'], [34, 2, 'oak'],
    // West Forest Edge (organic staggered clusters, never a flat line)
    [0, 3, 'pine'], [1, 4, 'oak'], [0, 6, 'cherry'], [1, 8, 'pine_cluster'],
    [0, 10, 'oak'], [1, 12, 'pine'], [0, 14, 'cherry'], [1, 16, 'pine_cluster'],
    [0, 19, 'pine'], [1, 21, 'oak_cluster'], [2, 22, 'pine'],
    // East Forest Edge (organic staggered clusters)
    [34, 4, 'pine'], [35, 6, 'cherry'], [34, 8, 'oak_cluster'],
    [35, 11, 'pine'], [34, 13, 'cherry'], [35, 16, 'pine_cluster'],
    [34, 18, 'oak'], [35, 20, 'pine'], [33, 22, 'cherry'],
    // South Valley Forest Frame (y=22..23)
    [4, 22, 'cherry'], [9, 22, 'pine'], [11, 22, 'oak_cluster'],
    [14, 22, 'cherry'], [16, 22, 'pine'], [22, 22, 'oak_cluster'],
    [25, 22, 'cherry'], [28, 22, 'pine'], [30, 22, 'oak'],
  ];
  for (const [tx, ty, v] of perimeterForest) {
    if (canPlaceObj(tx, ty)) {
      objects[tileKey(tx, ty)] = {
        type: 'tree',
        variant: v,
        hp: 99,
        maxHp: 99,
        choppable: false,
      };
    }
  }

  // Warm Wooden Street Lanterns along country lanes & village square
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

  // Choppable Valley Grove Trees (cherry, pine & oak scattered naturally for wood)
  const choppableTrees = [
    [2, 3, 'pine'], [2, 9, 'cherry'], [2, 13, 'oak'],
    [13, 2, 'oak'], [15, 3, 'cherry'], [17, 3, 'pine'],
    [15, 19, 'cherry'], [17, 20, 'pine'], [14, 20, 'oak'],
    [33, 4, 'pine'], [33, 10, 'cherry'], [33, 19, 'oak'],
    [23, 21, 'oak'], [31, 21, 'cherry'],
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

  // Starter Farm Debris (weeds, twigs, rocks, stumps) — light & inviting to clear
  const starterDebris = [
    // Weeds (scythe -> fiber)
    [4, 11, 'weed'], [5, 13, 'weed'], [9, 12, 'weed'], [10, 14, 'weed'],
    [14, 10, 'weed'], [16, 13, 'weed'], [17, 9, 'weed'], [18, 12, 'weed'],
    [6, 15, 'weed'], [8, 15, 'weed'],
    // Twigs (axe -> wood)
    [5, 10, 'twig'], [10, 9, 'twig'], [15, 11, 'twig'], [17, 13, 'twig'],
    [14, 13, 'twig'], [7, 14, 'twig'], [16, 8, 'twig'],
    // Rocks (pickaxe -> stone)
    [4, 13, 'rock'], [9, 10, 'rock'], [11, 13, 'rock'], [15, 9, 'rock'],
    [18, 10, 'rock'], [16, 14, 'rock'], [14, 18, 'rock'],
    // Stumps (axe -> extra wood)
    [3, 12, 'stump'], [18, 15, 'stump'], [15, 4, 'stump'],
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

  // Starter Spring Forageables in forest glades & village park
  const starterForage = [
    [12, 3, 'wild_berry'],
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
    [12, 3], [14, 4], [16, 4], [17, 4],
    [3, 10], [3, 15], [7, 16], [13, 19], [16, 20], [17, 19],
    [24, 20], [26, 19], [27, 19], [29, 19], [30, 20], [32, 19],
  ];

  // Zones for gameplay validation & autonomous worker AI
  const zones = {
    farmableBounds: { minX: 2, maxX: 19, minY: 2, maxY: 21 },
    farm: { minX: 4, maxX: 18, minY: 8, maxY: 14, anchor: { tx: 8, ty: 10 } },
    ranch: { minX: 14, maxX: 18, minY: 8, maxY: 14, anchor: { tx: 16, ty: 11 } },
    workshop: { minX: 13, maxX: 18, minY: 7, maxY: 14, anchor: { tx: 14, ty: 9 } },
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
