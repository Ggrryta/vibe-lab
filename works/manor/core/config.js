// ============================================================================
// 星谷庄园物语 (Stardew Valley × Manor Lord Worker Gacha & Dispatch)
// Core Game Configuration & Data Catalog — Single Source of Truth
// Zero real living people, zero trademarked studio terms, crisp warm Chinese.
// ============================================================================

export const MAP_W = 36;
export const MAP_H = 24;
export const TILE = 32;

export const DAYS_PER_SEASON = 14;
export const DAY_START_MIN = 360;   // 6:00 AM
export const DAY_DROWSY_MIN = 1320; // 10:00 PM
export const DAY_END_MIN = 1440;    // 12:00 AM (Midnight)
export const GAME_MIN_PER_REAL_SEC = 4.0; // ~4.5 real minutes per full day

export const HOTBAR_SIZE = 9;
export const INVENTORY_SIZE = 27;
export const BASE_MAX_ENERGY = 120;
export const STARTER_GOLD = 520;
export const BASE_WORKER_CAP = 5;
export const SAVE_KEY = 'vibe_manor_stardew_v2';

export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

export const SEASON_META = {
  spring: {
    id: 'spring',
    name: '春',
    fullName: '春季',
    icon: '🌸',
    accent: '#6dc24b',
    skyTint: '#eaf6dc',
    particleType: 'petals',
    weatherWeights: { sunny: 55, windy: 20, rain: 20, storm: 5, snow: 0 },
  },
  summer: {
    id: 'summer',
    name: '夏',
    fullName: '夏季',
    icon: '☀️',
    accent: '#e8a825',
    skyTint: '#fff4d4',
    particleType: 'fireflies',
    weatherWeights: { sunny: 58, windy: 12, rain: 15, storm: 15, snow: 0 },
  },
  autumn: {
    id: 'autumn',
    name: '秋',
    fullName: '秋季',
    icon: '🍁',
    accent: '#d66524',
    skyTint: '#fce2c8',
    particleType: 'leaves',
    weatherWeights: { sunny: 48, windy: 27, rain: 20, storm: 5, snow: 0 },
  },
  winter: {
    id: 'winter',
    name: '冬',
    fullName: '冬季',
    icon: '❄️',
    accent: '#5caee0',
    skyTint: '#dceefa',
    particleType: 'snow',
    weatherWeights: { sunny: 45, windy: 10, rain: 0, storm: 0, snow: 45 },
  },
};

export const WEATHERS = {
  sunny: {
    id: 'sunny',
    name: '晴朗',
    icon: '☀️',
    autoWater: false,
    desc: '微暖的阳光洒满山谷，适合耕作、招募与漫步。',
  },
  windy: {
    id: 'windy',
    name: '微风',
    icon: '🍃',
    autoWater: false,
    desc: '清风拂过树梢，花瓣或落叶轻轻飘散。',
  },
  rain: {
    id: 'rain',
    name: '细雨',
    icon: '🌧️',
    autoWater: true,
    desc: '细雨润泽农田，今天所有作物都会自动浇水！',
  },
  storm: {
    id: 'storm',
    name: '雷雨',
    icon: '⛈️',
    autoWater: true,
    desc: '大雨倾盆而下，农田自动浇透，雨鲶鱼格外活跃。',
  },
  snow: {
    id: 'snow',
    name: '飘雪',
    icon: '❄️',
    autoWater: false,
    desc: '细雪静静飘落，山谷披上柔软银装。',
  },
};

export const TILE_TYPE = {
  GRASS: 'grass',
  DIRT: 'dirt',
  PATH: 'path',
  COBBLESTONE: 'cobblestone',
  WATER: 'water',
  BRIDGE: 'bridge',
  PIER: 'pier',
  FLOWERS: 'flowers',
};

export const QUALITY = {
  0: { id: 0, key: 'normal', name: '普通', mult: 1.0, badge: '', color: '#d8cfc0' },
  1: { id: 1, key: 'silver', name: '银星', mult: 1.25, badge: '★', color: '#c8d8e8' },
  2: { id: 2, key: 'gold', name: '金星', mult: 1.5, badge: '★', color: '#f7c948' },
};

// ============================================================================
// Tools & Upgrade Tiers
// ============================================================================

export const TOOL_TIERS = [
  {
    tier: 0,
    name: '初制',
    prefix: '',
    upgradeCost: 0,
    woodCost: 0,
    stoneCost: 0,
    energySave: 0,
    areaPattern: 'single',
    waterCap: 24,
    power: 1,
    color: '#9aa0a6',
  },
  {
    tier: 1,
    name: '赤铜',
    prefix: '铜',
    upgradeCost: 550,
    woodCost: 12,
    stoneCost: 15,
    energySave: 0,
    areaPattern: 'line3',
    waterCap: 42,
    power: 2,
    color: '#d97a41',
  },
  {
    tier: 2,
    name: '精钢',
    prefix: '钢',
    upgradeCost: 1500,
    woodCost: 22,
    stoneCost: 30,
    energySave: 1,
    areaPattern: 'line5',
    waterCap: 64,
    power: 3,
    color: '#b7c9d9',
  },
  {
    tier: 3,
    name: '黄金',
    prefix: '金',
    upgradeCost: 3200,
    woodCost: 35,
    stoneCost: 45,
    energySave: 1,
    areaPattern: 'box3x3',
    waterCap: 96,
    power: 4,
    color: '#f5c542',
  },
];

export const TOOLS = {
  hoe: {
    id: 'hoe',
    name: '锄头',
    energyCost: 2,
    upgradable: true,
    desc: '翻耕草地或泥土为耕地，升阶后可一次翻耕多格。',
  },
  watering_can: {
    id: 'watering_can',
    name: '水壶',
    energyCost: 2,
    upgradable: true,
    desc: '浇灌已翻耕的农田；靠近池塘、小溪或水井可装满水。',
  },
  scythe: {
    id: 'scythe',
    name: '镰刀',
    energyCost: 0,
    upgradable: false,
    desc: '轻松割除杂草获取纤维，不消耗体力。',
  },
  axe: {
    id: 'axe',
    name: '斧头',
    energyCost: 3,
    upgradable: true,
    desc: '劈开树枝、树桩与树木收集木材。',
  },
  pickaxe: {
    id: 'pickaxe',
    name: '十字镐',
    energyCost: 3,
    upgradable: true,
    desc: '敲碎农田石块收集石料，也可复原空耕地。',
  },
  fishing_rod: {
    id: 'fishing_rod',
    name: '鱼竿',
    energyCost: 4,
    upgradable: true,
    desc: '面朝池塘或小溪抛竿垂钓，升阶可加宽钓鱼绿条。',
  },
};

// ============================================================================
// Seasonal Crops (14 Crops across 4 Seasons)
// ============================================================================

export const CROPS = {
  // --- SPRING ---
  parsnip: {
    id: 'parsnip',
    name: '防风草',
    seasons: ['spring'],
    seedCost: 20,
    sellPrice: 45,
    days: 3,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 22,
    xp: 8,
    color: '#f3e3b4',
    accent: '#74b843',
    desc: '春季生长最快的根茎作物，清甜爽口，庄园开荒的首选。',
  },
  tulip: {
    id: 'tulip',
    name: '郁金香',
    seasons: ['spring'],
    seedCost: 30,
    sellPrice: 75,
    days: 4,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 18,
    xp: 10,
    color: '#f06595',
    accent: '#58b34b',
    desc: '明艳优雅的春日花卉，村民尤其喜爱收到它作为礼物。',
  },
  cauliflower: {
    id: 'cauliflower',
    name: '花椰菜',
    seasons: ['spring'],
    seedCost: 80,
    sellPrice: 215,
    days: 6,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 45,
    xp: 18,
    color: '#f4f3e6',
    accent: '#4d9e48',
    desc: '饱满硕大的春季名产，生长期稍长但售价十分可观。',
  },
  strawberry: {
    id: 'strawberry',
    name: '草莓',
    seasons: ['spring'],
    seedCost: 100,
    sellPrice: 125,
    days: 5,
    stages: 4,
    regrowDays: 3,
    harvestYield: 1,
    energy: 35,
    xp: 16,
    color: '#e63956',
    accent: '#4ea845',
    isFruit: true,
    desc: '香甜多汁的红宝石浆果，成熟后每3天可反复采摘！',
  },

  // --- SUMMER ---
  blueberry: {
    id: 'blueberry',
    name: '蓝莓',
    seasons: ['summer'],
    seedCost: 90,
    sellPrice: 58,
    days: 5,
    stages: 4,
    regrowDays: 3,
    harvestYield: 3,
    energy: 25,
    xp: 15,
    color: '#4674d9',
    accent: '#3d8f4a',
    isFruit: true,
    desc: '每次收获可摘下3颗饱满蓝莓，每3天再次挂果！',
  },
  melon: {
    id: 'melon',
    name: '甜瓜',
    seasons: ['summer'],
    seedCost: 85,
    sellPrice: 265,
    days: 6,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 60,
    xp: 22,
    color: '#f48fa1',
    accent: '#59a646',
    isFruit: true,
    desc: '夏日限定的香甜蜜瓜，清凉解暑，酿酒品质极佳。',
  },
  corn: {
    id: 'corn',
    name: '甜玉米',
    seasons: ['summer', 'autumn'],
    seedCost: 75,
    sellPrice: 85,
    days: 5,
    stages: 4,
    regrowDays: 3,
    harvestYield: 1,
    energy: 30,
    xp: 14,
    color: '#f2cc3d',
    accent: '#5da642',
    desc: '横跨夏秋两季生长的坚韧作物，成熟后持续结穗。',
  },
  starfruit: {
    id: 'starfruit',
    name: '杨桃',
    seasons: ['summer'],
    seedCost: 260,
    sellPrice: 740,
    days: 8,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 75,
    xp: 34,
    color: '#ffd644',
    accent: '#63b548',
    isFruit: true,
    desc: '宛如金色星辰般的珍稀夏果，是酿造顶级果酒的瑰宝。',
  },

  // --- AUTUMN ---
  sweet_yam: {
    id: 'sweet_yam',
    name: '蜜红薯',
    seasons: ['autumn'],
    seedCost: 50,
    sellPrice: 135,
    days: 4,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 38,
    xp: 13,
    color: '#bd5539',
    accent: '#6b9e3f',
    desc: '秋风里香气扑鼻的甘甜红薯，也可送入磨坊加工面粉。',
  },
  grape: {
    id: 'grape',
    name: '紫葡萄',
    seasons: ['autumn'],
    seedCost: 65,
    sellPrice: 92,
    days: 4,
    stages: 4,
    regrowDays: 3,
    harvestYield: 1,
    energy: 32,
    xp: 14,
    color: '#8854d0',
    accent: '#559641',
    isFruit: true,
    desc: '晶莹剔透的成串秋葡萄，成熟后每3天再次结果。',
  },
  cranberry: {
    id: 'cranberry',
    name: '蔓越莓',
    seasons: ['autumn'],
    seedCost: 110,
    sellPrice: 78,
    days: 4,
    stages: 4,
    regrowDays: 3,
    harvestYield: 2,
    energy: 24,
    xp: 16,
    color: '#c92a42',
    accent: '#548c3e',
    isFruit: true,
    desc: '酸甜可口的红浆果，每次收获2颗，整个秋季稳健丰收。',
  },
  pumpkin: {
    id: 'pumpkin',
    name: '金南瓜',
    seasons: ['autumn'],
    seedCost: 100,
    sellPrice: 325,
    days: 6,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 55,
    xp: 26,
    color: '#e87924',
    accent: '#4a8c3c',
    desc: '象征丰收节的金黄大南瓜，深秋最具代表性的高价作物。',
  },

  // --- WINTER ---
  winter_root: {
    id: 'winter_root',
    name: '冬雪根',
    seasons: ['winter'],
    seedCost: 45,
    sellPrice: 125,
    days: 4,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 32,
    xp: 14,
    color: '#c49668',
    accent: '#73b3c9',
    desc: '耐寒的冬日根茎，即便在飘雪季节也能茁壮成长。',
  },
  crystal_fruit: {
    id: 'crystal_fruit',
    name: '冰晶果',
    seasons: ['winter'],
    seedCost: 90,
    sellPrice: 245,
    days: 5,
    stages: 4,
    regrowDays: 0,
    harvestYield: 1,
    energy: 48,
    xp: 22,
    color: '#67d4f6',
    accent: '#9ee8ff',
    isFruit: true,
    desc: '如霜花凝结般的奇异冬果，入口沁甜，价值不菲。',
  },
};

// ============================================================================
// Fish Catalog (8 Valley Pond & Creek Fish)
// ============================================================================

export const FISH = {
  carp: {
    id: 'carp',
    name: '锦鲤鲫',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    minHour: 6,
    maxHour: 24,
    weather: 'any',
    sellPrice: 48,
    energy: 20,
    xp: 10,
    difficulty: 0.22,
    behavior: 'calm',
    color: '#c98a4b',
    accent: '#f0c78e',
    desc: '性情温和的池塘常客，非常适合新手练习控竿。',
  },
  sunfish: {
    id: 'sunfish',
    name: '太阳鱼',
    seasons: ['spring', 'summer'],
    minHour: 6,
    maxHour: 19,
    weather: ['sunny', 'windy'],
    sellPrice: 72,
    energy: 26,
    xp: 14,
    difficulty: 0.34,
    behavior: 'smooth',
    color: '#f2b138',
    accent: '#e36436',
    desc: '喜爱晴朗白天的暖橙色小鱼，鳞片在阳光下闪耀。',
  },
  trout: {
    id: 'trout',
    name: '溪红鳟',
    seasons: ['spring', 'summer'],
    minHour: 6,
    maxHour: 20,
    weather: 'any',
    sellPrice: 98,
    energy: 30,
    xp: 16,
    difficulty: 0.42,
    behavior: 'smooth',
    color: '#cf6f5e',
    accent: '#91b8b4',
    desc: '栖息在清澈山谷溪水中的红斑鳟鱼，肉质鲜嫩。',
  },
  catfish: {
    id: 'catfish',
    name: '雨鲶鱼',
    seasons: ['spring', 'autumn'],
    minHour: 6,
    maxHour: 24,
    weather: ['rain', 'storm'],
    sellPrice: 190,
    energy: 42,
    xp: 26,
    difficulty: 0.62,
    behavior: 'dart',
    color: '#637a8c',
    accent: '#a2b7c4',
    desc: '只在雨天现身的敏捷大鲶鱼，挣扎颇有力道！',
  },
  bass: {
    id: 'bass',
    name: '翡翠鲈',
    seasons: ['summer', 'autumn'],
    minHour: 6,
    maxHour: 22,
    weather: 'any',
    sellPrice: 125,
    energy: 34,
    xp: 19,
    difficulty: 0.48,
    behavior: 'mixed',
    color: '#4e9665',
    accent: '#b6db9c',
    desc: '通体泛着翡翠绿泽的湖鲈，夏秋两季极为常见。',
  },
  salmon: {
    id: 'salmon',
    name: '秋鲑鱼',
    seasons: ['autumn'],
    minHour: 6,
    maxHour: 20,
    weather: 'any',
    sellPrice: 158,
    energy: 38,
    xp: 22,
    difficulty: 0.54,
    behavior: 'dart',
    color: '#e07a68',
    accent: '#6f919c',
    desc: '秋天洄游至星谷的肥美鲑鱼，游速迅捷。',
  },
  ice_perch: {
    id: 'ice_perch',
    name: '冰湖鲈',
    seasons: ['winter'],
    minHour: 6,
    maxHour: 22,
    weather: 'any',
    sellPrice: 165,
    energy: 36,
    xp: 24,
    difficulty: 0.56,
    behavior: 'sinker',
    color: '#63b5db',
    accent: '#d6f2ff',
    desc: '严冬寒水里游弋的冰蓝色鲈鱼，常潜向水底。',
  },
  golden_koi: {
    id: 'golden_koi',
    name: '星谷金鲤',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    minHour: 18,
    maxHour: 24,
    weather: 'any',
    sellPrice: 320,
    energy: 55,
    xp: 38,
    difficulty: 0.76,
    behavior: 'dart',
    color: '#f7c331',
    accent: '#ff6b4a',
    desc: '仅在暮色星光下现身的传说锦鲤，身姿灵动难驯。',
  },
};

// ============================================================================
// Resources, Forageables, Animal Products, Artisan Goods
// ============================================================================

export const RESOURCES = {
  wood: {
    id: 'wood',
    name: '木材',
    category: 'resource',
    sellPrice: 4,
    energy: 0,
    color: '#9c6639',
    desc: '伐木获得的结实原木，建造农舍与工坊的必备材料。',
  },
  stone: {
    id: 'stone',
    name: '石料',
    category: 'resource',
    sellPrice: 5,
    energy: 0,
    color: '#8e969e',
    desc: '采石获得的灰白山岩，用于砌井、建棚与升级工具。',
  },
  fiber: {
    id: 'fiber',
    name: '植物纤维',
    category: 'resource',
    sellPrice: 3,
    energy: 0,
    color: '#73a84f',
    desc: '割除杂草收集的柔韧草丝，可用于扎稻草人。',
  },
};

export const FORAGEABLES = {
  wild_berry: {
    id: 'wild_berry',
    name: '野山莓',
    category: 'forage',
    seasons: ['spring', 'summer'],
    sellPrice: 35,
    energy: 26,
    color: '#d94862',
    desc: '林间自然成熟的酸甜野莓，直接食用能快速恢复体力。',
  },
  daffodil: {
    id: 'daffodil',
    name: '水仙花',
    category: 'forage',
    seasons: ['spring'],
    sellPrice: 40,
    energy: 15,
    color: '#f5df5b',
    desc: '清雅芬芳的春日野花，送给村民很受欢迎。',
  },
  mushroom: {
    id: 'mushroom',
    name: '松林菇',
    category: 'forage',
    seasons: ['spring', 'autumn'],
    sellPrice: 55,
    energy: 34,
    color: '#b8764b',
    desc: '林荫下采到的肥厚鲜菇，香气浓郁。',
  },
  winter_holly: {
    id: 'winter_holly',
    name: '雪铃果',
    category: 'forage',
    seasons: ['winter'],
    sellPrice: 65,
    energy: 24,
    color: '#d44444',
    desc: '白雪中格外醒目的绯红冬果，点缀寒冬的山谷。',
  },
};

export const ANIMAL_PRODUCTS = {
  egg: {
    id: 'egg',
    name: '农场鸡蛋',
    category: 'animal',
    sellPrice: 62,
    energy: 28,
    color: '#f7efe1',
    desc: '散养小鸡清晨产下的新鲜鸡蛋，可加工为蛋黄酱或烘焙。',
  },
  milk: {
    id: 'milk',
    name: '鲜牛奶',
    category: 'animal',
    sellPrice: 128,
    energy: 42,
    color: '#f2f7fa',
    desc: '香醇浓郁的牧场鲜奶，放入奶酪压榨机可大幅增值！',
  },
  wool: {
    id: 'wool',
    name: '软羊毛',
    category: 'animal',
    sellPrice: 250,
    energy: 0,
    color: '#ede9df',
    desc: '柔软蓬松的优质绵羊毛，在集市上颇受青睐。',
  },
};

export const ARTISAN_GOODS = {
  wine: {
    id: 'wine',
    name: '醇香果酒',
    category: 'artisan',
    sellPrice: 340,
    energy: 50,
    color: '#9e2b4b',
    desc: '橡木桶慢酿而成的甘醇果酒，山谷最抢手的特产。',
  },
  jam: {
    id: 'jam',
    name: '手工果酱',
    category: 'artisan',
    sellPrice: 215,
    energy: 45,
    color: '#d94c57',
    desc: '果香浓郁的自制果酱，让普通作物身价倍增。',
  },
  cheese: {
    id: 'cheese',
    name: '农家奶酪',
    category: 'artisan',
    sellPrice: 265,
    energy: 65,
    color: '#f2c14e',
    desc: '金黄柔滑的牧场奶酪，既能卖高价又能大幅恢复体力。',
  },
  mayo: {
    id: 'mayo',
    name: '蛋黄酱',
    category: 'artisan',
    sellPrice: 145,
    energy: 36,
    color: '#f5e8b0',
    desc: '细腻香浓的农场蛋黄酱，用鸡蛋加工而成。',
  },
  flour: {
    id: 'flour',
    name: '石磨面粉',
    category: 'artisan',
    sellPrice: 92,
    energy: 15,
    color: '#f2eadc',
    desc: '风车石磨细细研磨的面粉，是窑烤面包的灵魂原料。',
  },
  artisan_bread: {
    id: 'artisan_bread',
    name: '窑烤面包',
    category: 'artisan',
    sellPrice: 235,
    energy: 88,
    color: '#cf8942',
    desc: '外酥里软的暖香乡村面包，吃一口就能元气满满！',
  },
};

// ============================================================================
// Placeable Artisan Machines & Farm Utilities (1x1 placeables)
// ============================================================================

export const MACHINES = {
  sprinkler: {
    id: 'sprinkler',
    name: '基础洒水器',
    goldCost: 180,
    woodCost: 4,
    stoneCost: 8,
    fiberCost: 0,
    sellPrice: 90,
    kind: 'sprinkler',
    waterOffsets: [[0, -1], [0, 1], [-1, 0], [1, 0]],
    desc: '每日清晨自动浇灌上下左右4格耕地。',
  },
  quality_sprinkler: {
    id: 'quality_sprinkler',
    name: '优质洒水器',
    goldCost: 420,
    woodCost: 6,
    stoneCost: 16,
    fiberCost: 0,
    sellPrice: 210,
    kind: 'sprinkler',
    waterOffsets: [
      [-1, -1], [0, -1], [1, -1],
      [-1,  0],          [1,  0],
      [-1,  1], [0,  1], [1,  1],
    ],
    desc: '每日清晨自动浇灌周围3×3共8格耕地，解放双手！',
  },
  scarecrow: {
    id: 'scarecrow',
    name: '稻草人',
    goldCost: 120,
    woodCost: 10,
    stoneCost: 0,
    fiberCost: 6,
    sellPrice: 60,
    kind: 'utility',
    radius: 6,
    qualityBonus: 0.1,
    desc: '守护周围6格作物免受飞鸟叨扰，并提升10%高品质概率。',
  },
  lantern: {
    id: 'lantern',
    name: '暖光路灯',
    goldCost: 90,
    woodCost: 6,
    stoneCost: 4,
    fiberCost: 0,
    sellPrice: 45,
    kind: 'light',
    lightRadius: 4.5,
    desc: '入夜后自动亮起暖黄光晕，点缀温馨庄园小径。',
  },
  keg: {
    id: 'keg',
    name: '橡木酿酒桶',
    goldCost: 280,
    woodCost: 18,
    stoneCost: 4,
    fiberCost: 0,
    sellPrice: 140,
    kind: 'processor',
    processMinutes: 480,
    accepts: ['strawberry', 'blueberry', 'melon', 'starfruit', 'cranberry', 'grape', 'crystal_fruit', 'wild_berry'],
    outputMap: { default: 'wine' },
    desc: '放入任意水果或野莓，8小时后酿成醇香果酒。',
  },
  preserves_jar: {
    id: 'preserves_jar',
    name: '果酱腌制罐',
    goldCost: 200,
    woodCost: 12,
    stoneCost: 10,
    fiberCost: 0,
    sellPrice: 100,
    kind: 'processor',
    processMinutes: 360,
    accepts: 'any_crop_or_forage',
    outputMap: { default: 'jam' },
    desc: '放入任意蔬果或野生果实，6小时后制成手工果酱。',
  },
  cheese_press: {
    id: 'cheese_press',
    name: '奶酪压榨机',
    goldCost: 260,
    woodCost: 14,
    stoneCost: 12,
    fiberCost: 0,
    sellPrice: 130,
    kind: 'processor',
    processMinutes: 300,
    accepts: ['milk', 'egg'],
    outputMap: { milk: 'cheese', egg: 'mayo' },
    desc: '放入鲜牛奶制成农家奶酪，放入鸡蛋制成蛋黄酱。',
  },
};

// ============================================================================
// Farm & Manor Buildings + Adjacency Combos
// ============================================================================

export const BUILDINGS = {
  coop: {
    id: 'coop',
    name: '木制鸡舍',
    w: 3,
    h: 2,
    goldCost: 600,
    woodCost: 28,
    stoneCost: 12,
    maxCount: 2,
    housingType: 'coop',
    capacity: 4,
    station: 'ranch',
    desc: '温暖的木质鸡舍，可饲养最多4只小鸡，每日产出鸡蛋。',
  },
  barn: {
    id: 'barn',
    name: '暖红畜棚',
    w: 4,
    h: 3,
    goldCost: 1200,
    woodCost: 42,
    stoneCost: 22,
    maxCount: 2,
    housingType: 'barn',
    capacity: 4,
    station: 'ranch',
    desc: '宽敞的经典红顶畜棚，可饲养最多4头奶牛或绵羊。',
  },
  windmill: {
    id: 'windmill',
    name: '风车磨坊',
    w: 3,
    h: 3,
    goldCost: 850,
    woodCost: 32,
    stoneCost: 24,
    maxCount: 2,
    processMinutes: 240,
    accepts: ['corn', 'parsnip', 'sweet_yam', 'cauliflower', 'pumpkin'],
    outputId: 'flour',
    outputQty: 2,
    station: 'workshop',
    desc: '风帆徐徐转动，将农作物研磨为2份石磨面粉，也可派打工人驻守。',
  },
  bakery: {
    id: 'bakery',
    name: '砖窑烘焙屋',
    w: 3,
    h: 3,
    goldCost: 1350,
    woodCost: 28,
    stoneCost: 34,
    maxCount: 1,
    processMinutes: 240,
    accepts: ['flour', 'milk', 'egg'],
    outputId: 'artisan_bread',
    outputQty: 1,
    station: 'workshop',
    desc: '投入面粉、鲜奶或鸡蛋烤出窑烤面包，驻守工坊名士可持续增收。',
  },
  well: {
    id: 'well',
    name: '石砌水井',
    w: 2,
    h: 2,
    goldCost: 320,
    woodCost: 8,
    stoneCost: 18,
    maxCount: 3,
    refillWater: true,
    desc: '就近为水壶装满清凉井水，灌溉田地更轻松。',
  },
  silo: {
    id: 'silo',
    name: '谷仓筒仓',
    w: 2,
    h: 3,
    goldCost: 380,
    woodCost: 15,
    stoneCost: 20,
    maxCount: 2,
    qualityBonus: 0.08,
    desc: '整齐储存牧草与谷物，全场作物高品质概率永久+8%。',
  },
  dormitory: {
    id: 'dormitory',
    name: '田园宿舍',
    w: 3,
    h: 2,
    goldCost: 520,
    woodCost: 22,
    stoneCost: 12,
    maxCount: 3,
    workerCapBonus: 3,
    restStation: true,
    desc: '温馨的打工人木屋宿舍，每座+3名在岗编制，夜间大幅回复心情。',
  },
  coffee_house: {
    id: 'coffee_house',
    name: '星谷咖啡馆',
    w: 3,
    h: 2,
    goldCost: 780,
    woodCost: 24,
    stoneCost: 18,
    maxCount: 2,
    restStation: true,
    station: 'tavern',
    staminaAura: 1.5,
    desc: '打工人累了会来喝杯热咖啡快速恢复体力与干劲，还可派名士营业赚钱！',
  },
  manor_hall: {
    id: 'manor_hall',
    name: '庄园议事厅',
    w: 4,
    h: 3,
    goldCost: 1600,
    woodCost: 40,
    stoneCost: 32,
    maxCount: 1,
    workerCapBonus: 4,
    station: 'hall',
    efficiencyBonus: 0.15,
    desc: '气派的庄园指挥中枢，+4在岗编制并令全体打工人效率提升15%！',
  },
};

export const BUILDING_COMBOS = [
  {
    id: 'bakery_chain',
    name: '麦香一条龙',
    types: ['windmill', 'bakery'],
    range: 7,
    effect: { workshopSpeed: 0.30, artisanPrice: 0.12 },
    desc: '风车磨坊与砖窑烘焙屋相邻：工坊加工提速30%，加工品售价+12%！',
  },
  {
    id: 'pasture_harmony',
    name: '牧场交响曲',
    types: ['coop', 'barn'],
    range: 7,
    effect: { animalQuality: 0.15, animalFriendship: 1.0 },
    desc: '鸡舍与畜棚相邻：牧场亲密度翻倍，畜产高品质率+15%！',
  },
  {
    id: 'caffeinated_craft',
    name: '咖啡工坊圈',
    types: ['coffee_house', 'bakery'],
    range: 7,
    effect: { workerEfficiency: 0.20, restSpeed: 0.35 },
    desc: '咖啡馆与烘焙屋相邻：全体打工人效率+20%，休息回血加快35%！',
  },
  {
    id: 'irrigation_hub',
    name: '沃土灌溉网',
    types: ['well', 'silo'],
    range: 8,
    effect: { cropQuality: 0.10, farmWorkerSpeed: 0.20 },
    desc: '石砌水井与谷仓相邻：作物金星率+10%，农田打工人效率+20%！',
  },
  {
    id: 'grand_estate',
    name: '名门庄园气派',
    types: ['manor_hall', 'dormitory'],
    range: 9,
    effect: { workerRevenue: 0.15, staminaSave: 0.25 },
    desc: '议事厅与宿舍相邻：打工人产出收益+15%，体力消耗降低25%！',
  },
];

// ============================================================================
// Ranch Animals
// ============================================================================

export const ANIMALS = {
  chicken: {
    id: 'chicken',
    name: '田园小鸡',
    cost: 220,
    housingType: 'coop',
    produceId: 'egg',
    produceDays: 1,
    speed: 1.15,
    defaultNames: ['小黄', '咕咕', '蛋卷', '绒球', '米粒', '金豆'],
    desc: '圆滚滚的散养母鸡，每天清晨为你产下新鲜鸡蛋。',
  },
  cow: {
    id: 'cow',
    name: '黑白奶牛',
    cost: 520,
    housingType: 'barn',
    produceId: 'milk',
    produceDays: 1,
    speed: 0.85,
    defaultNames: ['斑斑', '奶昔', '哞哞', '花花', '可可'],
    desc: '性情温顺的牧场奶牛，每天清晨产下醇香鲜牛奶。',
  },
  sheep: {
    id: 'sheep',
    name: '卷毛绵羊',
    cost: 700,
    housingType: 'barn',
    produceId: 'wool',
    produceDays: 2,
    speed: 0.9,
    defaultNames: ['云朵', '绵绵', '雪球', '绒绒', '白团'],
    desc: '温柔蓬松的绵羊，每2天收获一束高价软羊毛。',
  },
};

// ============================================================================
// Worker Gacha System — Rarities, Pity, Packs, Stations, 28 Cross-Era Workers
// ============================================================================

export const RARITY_ORDER = ['N', 'R', 'SR', 'SSR', 'UR'];

export const RARITIES = {
  N: {
    id: 'N',
    label: '普通',
    color: '#7c858e',
    bg: '#f2ece0',
    border: '#a69d8c',
    glow: 'rgba(140, 148, 158, 0.28)',
    aura: false,
    baseOutputMult: 1.0,
    retireGold: 25,
    maxDupGold: 35,
  },
  R: {
    id: 'R',
    label: '精良',
    color: '#388e52',
    bg: '#e3f4e6',
    border: '#4ea867',
    glow: 'rgba(78, 168, 103, 0.35)',
    aura: false,
    baseOutputMult: 1.32,
    retireGold: 45,
    maxDupGold: 55,
  },
  SR: {
    id: 'SR',
    label: '稀有',
    color: '#356ec9',
    bg: '#e0ecfc',
    border: '#4c86e8',
    glow: 'rgba(76, 134, 232, 0.42)',
    aura: false,
    baseOutputMult: 1.72,
    retireGold: 75,
    maxDupGold: 85,
  },
  SSR: {
    id: 'SSR',
    label: '史诗',
    color: '#8e3ec9',
    bg: '#f2e3fc',
    border: '#a85ce0',
    glow: 'rgba(168, 92, 224, 0.55)',
    aura: true,
    baseOutputMult: 2.30,
    retireGold: 120,
    maxDupGold: 130,
  },
  UR: {
    id: 'UR',
    label: '传说',
    color: '#c97b0c',
    bg: '#fdf0cf',
    border: '#f5b82e',
    glow: 'rgba(245, 184, 46, 0.72)',
    aura: true,
    baseOutputMult: 3.10,
    retireGold: 170,
    maxDupGold: 170,
  },
};

export const GACHA_PITY = {
  SR_THRESHOLD: 8,     // Guaranteed SR+ if 7 pulls in a row had no SR+
  SSR_THRESHOLD: 25,   // Guaranteed SSR/UR if 24 pulls in a row had no SSR/UR
  MAX_STARS: 5,
  STAR_EFF_MULT: [1.0, 1.22, 1.46, 1.72, 2.0], // index = stars - 1
  STAR_QUALITY_BONUS: 0.04, // +4% gold quality rate per extra star
  LEGACY_STEP_BONUS: 0.02,  // +2% permanent manor yield per retired/max-dup legacy point
};

export const WORK_STATIONS = {
  farm: {
    id: 'farm',
    name: '农田种植区',
    icon: '🌾',
    primaryStat: 'frm',
    desc: '自动巡田浇水、收获成熟作物并清理杂草，作物直接入袋或入出货箱！',
  },
  fishing: {
    id: 'fishing',
    name: '晶莹钓鱼码头',
    icon: '🎣',
    primaryStat: 'fsh',
    desc: '在池塘木栈道与小溪边垂钓当季鲜鱼，稳步赚取渔获与金币。',
  },
  ranch: {
    id: 'ranch',
    name: '牧场畜舍区',
    icon: '🐄',
    primaryStat: 'frm',
    desc: '自动抚摸小鸡、奶牛与绵羊并收取每日鸡蛋、鲜奶与羊毛。',
  },
  workshop: {
    id: 'workshop',
    name: '匠人工坊区',
    icon: '⚙️',
    primaryStat: 'crf',
    desc: '照料酿酒桶、果酱罐、风车磨坊与烘焙屋，大幅提速并创造工坊收益！',
  },
  tavern: {
    id: 'tavern',
    name: '酒馆与咖啡馆',
    icon: '☕',
    primaryStat: 'biz',
    desc: '接待山谷来客赚取茶酒营收，并令全场打工人心情与体力恢复更快。',
  },
  hall: {
    id: 'hall',
    name: '庄园议事厅',
    icon: '🏛️',
    primaryStat: 'biz',
    desc: '统筹全谷物资调度，按商业属性提升全体打工人效率与出货溢价。',
  },
};

export const PACKS = [
  {
    id: 'meadow_pack',
    name: '田园草帽招募函',
    shortName: '单抽招募',
    cost: 180,
    count: 1,
    guaranteeMinRarity: null,
    sealColor: '#c95b3c',
    ribbonColor: '#78b84b',
    weights: { N: 55, R: 29, SR: 11.5, SSR: 3.8, UR: 0.7 },
    desc: '开启1封田园招募函，结识勤劳农夫与跨界名士，计入保底进度。',
  },
  {
    id: 'harvest_five_pack',
    name: '丰收五连招募包',
    shortName: '五连招募',
    cost: 820,
    count: 5,
    guaranteeMinRarity: 'R',
    sealColor: '#d98a26',
    ribbonColor: '#e8b838',
    weights: { N: 52, R: 30, SR: 12.5, SSR: 4.5, UR: 1.0 },
    desc: '一次拆开5封招募函（享9折），至少必得1名 R 精良及以上打工人！',
  },
  {
    id: 'artisan_seal_pack',
    name: '匠师火漆精选函',
    shortName: '匠师精选',
    cost: 440,
    count: 1,
    guaranteeMinRarity: 'R',
    sealColor: '#4278d4',
    ribbonColor: '#69a6f0',
    weights: { N: 0, R: 56, SR: 30, SSR: 11.5, UR: 2.5 },
    desc: '绝不空军！必得 R 及以上名士，SR / SSR 概率大幅提升。',
  },
  {
    id: 'legend_crest_pack',
    name: '星谷传说金印礼盒',
    shortName: '传说三连',
    cost: 1450,
    count: 3,
    guaranteeMinRarity: 'SR',
    sealColor: '#9c4ed4',
    ribbonColor: '#f5c542',
    weights: { N: 0, R: 36, SR: 41, SSR: 18.5, UR: 4.5 },
    desc: '连开3封金印名士帖，至少必得1名 SR 稀有以上，传说 UR 概率翻倍！',
  },
];

export const PACK_MAP = Object.fromEntries(PACKS.map(p => [p.id, p]));

// 28 Distinct Original & Public-Domain Cross-Era Workers
export const WORKERS = [
  // ===================== N (8) =====================
  {
    id: 'w_aming',
    name: '阿明',
    title: '实习农夫',
    rarity: 'N',
    station: 'farm',
    stats: { frm: 42, crf: 24, fsh: 22, biz: 20, lck: 26 },
    trait: { name: '早起勤快', desc: '农田浇水速度+15%', effectKey: 'farm_speed', value: 0.15 },
    palette: { skin: '#f0c5a0', hair: '#4a3525', outfit: '#5a8f49', pants: '#4a5f7a', accent: '#e8c45a', hat: 'straw', accessory: 'none' },
    quips: ['水壶装满啦，今天也要把菜地浇透！', '庄园主早安，田里的防风草冒芽啦！', '泥土的味道闻起来真踏实。'],
  },
  {
    id: 'w_xiaomei',
    name: '小梅',
    title: '采果姑娘',
    rarity: 'N',
    station: 'farm',
    stats: { frm: 40, crf: 28, fsh: 18, biz: 26, lck: 32 },
    trait: { name: '轻手采摘', desc: '收获时+5%银星概率', effectKey: 'crop_quality', value: 0.05 },
    palette: { skin: '#f5cfb0', hair: '#5e3829', outfit: '#d96c85', pants: '#785046', accent: '#f7df7c', hat: 'ribbon', accessory: 'none' },
    quips: ['熟透的草莓要轻轻摘才不会碰伤哦！', '篮子快装满啦，真有成就感！', '今天山谷的风带着花香呢。'],
  },
  {
    id: 'w_tiezhu',
    name: '铁柱',
    title: '工坊学徒',
    rarity: 'N',
    station: 'workshop',
    stats: { frm: 28, crf: 44, fsh: 20, biz: 18, lck: 22 },
    trait: { name: '力气十足', desc: '工坊体力消耗-15%', effectKey: 'stamina_save', value: 0.15 },
    palette: { skin: '#dfb18c', hair: '#2e2a28', outfit: '#8c5a38', pants: '#45484f', accent: '#c98842', hat: 'bandana', accessory: 'none' },
    quips: ['这袋面粉我单手就能扛进烘焙屋！', '木桶箍紧了，酿酒绝对不漏气！', '有重活尽管交给我铁柱！'],
  },
  {
    id: 'w_ahong',
    name: '阿红',
    title: '牧场丫头',
    rarity: 'N',
    station: 'ranch',
    stats: { frm: 38, crf: 25, fsh: 18, biz: 24, lck: 30 },
    trait: { name: '温柔顺毛', desc: '动物亲密度获取+20%', effectKey: 'ranch_bond', value: 0.20 },
    palette: { skin: '#f2c7a4', hair: '#6b3e2e', outfit: '#c95342', pants: '#5c4b42', accent: '#f5e8cc', hat: 'kerchief', accessory: 'none' },
    quips: ['咕咕们今天都乖乖下蛋啦！', '小奶牛最喜欢被挠下巴了。', '牧场干干净净的，看着就开心！'],
  },
  {
    id: 'w_xiaoyu',
    name: '小鱼',
    title: '垂钓学徒',
    rarity: 'N',
    station: 'fishing',
    stats: { frm: 20, crf: 22, fsh: 45, biz: 20, lck: 30 },
    trait: { name: '静水观漂', desc: '自动垂钓速度+15%', effectKey: 'fish_speed', value: 0.15 },
    palette: { skin: '#e8bc96', hair: '#384659', outfit: '#46829e', pants: '#3b4a54', accent: '#e6c35c', hat: 'cap', accessory: 'none' },
    quips: ['嘘，浮标抖了一下，肯定有大鱼！', '湖边吹风钓鱼真是神仙日子！', '今天的目标是满篓而归！'],
  },
  {
    id: 'w_doubao',
    name: '豆包',
    title: '学徒面点师',
    rarity: 'N',
    station: 'workshop',
    stats: { frm: 24, crf: 42, fsh: 16, biz: 30, lck: 26 },
    trait: { name: '暖炉火候', desc: '工坊加工收益+10%', effectKey: 'workshop_gold', value: 0.10 },
    palette: { skin: '#f5ceb0', hair: '#4f3b2e', outfit: '#f0e6d2', pants: '#755c4a', accent: '#d97a41', hat: 'chef', accessory: 'none' },
    quips: ['刚出炉的面包香气飘出三条街啦！', '揉面团的时候最解压了～', '庄园主，趁热尝一块刚烤好的小圆包吗？'],
  },
  {
    id: 'w_afu',
    name: '阿福',
    title: '巡田护卫',
    rarity: 'N',
    station: 'farm',
    stats: { frm: 41, crf: 26, fsh: 26, biz: 22, lck: 28 },
    trait: { name: '脚步稳健', desc: '移动速度+15%', effectKey: 'move_speed', value: 0.15 },
    palette: { skin: '#e0b08a', hair: '#3a302a', outfit: '#63784d', pants: '#454038', accent: '#c9a04b', hat: 'straw', accessory: 'none' },
    quips: ['田埂巡查完毕，一只偷菜的乌鸦都没有！', '杂草交给我清理，包您满意！', '跑两步热热身，干活更有劲！'],
  },
  {
    id: 'w_qingcha',
    name: '清茶',
    title: '酒馆跑堂',
    rarity: 'N',
    station: 'tavern',
    stats: { frm: 20, crf: 26, fsh: 20, biz: 44, lck: 28 },
    trait: { name: '热茶待客', desc: '酒馆营收+12%', effectKey: 'tavern_gold', value: 0.12 },
    palette: { skin: '#f0c9a8', hair: '#38302c', outfit: '#588c7e', pants: '#3e474a', accent: '#f2d98d', hat: 'none', accessory: 'apron' },
    quips: ['客官里面请，新泡的春茶暖胃解乏！', '伙计们干累了尽管来喝一杯！', '今天的咖啡豆磨得特别香！'],
  },

  // ===================== R (8) =====================
  {
    id: 'w_yugong',
    name: '愚公',
    title: '移山老伯',
    rarity: 'R',
    station: 'workshop',
    stats: { frm: 46, crf: 62, fsh: 28, biz: 30, lck: 38 },
    trait: { name: '持之以恒', desc: '体力上限+35%，工坊效率+18%', effectKey: 'workshop_speed', value: 0.18 },
    palette: { skin: '#deb08a', hair: '#d2d7de', outfit: '#7d634a', pants: '#4d463e', accent: '#c99b52', hat: 'bandana', accessory: 'beard' },
    quips: ['山都能移平，这点石料算得了什么！', '子子孙孙无穷匮也，咱庄园也必越建越旺！', '一步一个脚印，最踏实！'],
  },
  {
    id: 'w_niulang',
    name: '阿牛',
    title: '牧星放牛郎',
    rarity: 'R',
    station: 'ranch',
    stats: { frm: 64, crf: 36, fsh: 34, biz: 32, lck: 44 },
    trait: { name: '牧笛安抚', desc: '牧场每日额外有25%几率双倍畜产', effectKey: 'ranch_double', value: 0.25 },
    palette: { skin: '#e6b892', hair: '#302b28', outfit: '#4b7899', pants: '#4a433b', accent: '#e8c45a', hat: 'straw', accessory: 'flute' },
    quips: ['吹一曲竹笛，牛羊都跟着摇头晃脑呢。', '今晚星河真亮，适合听风数羊。', '好奶牛得吃鲜草、听好曲儿！'],
  },
  {
    id: 'w_zhinv',
    name: '织女',
    title: '织云巧娘',
    rarity: 'R',
    station: 'ranch',
    stats: { frm: 52, crf: 65, fsh: 26, biz: 44, lck: 50 },
    trait: { name: '云锦织纺', desc: '羊毛与畜产售价+25%', effectKey: 'ranch_value', value: 0.25 },
    palette: { skin: '#f7d6bc', hair: '#2e2b38', outfit: '#8c69ba', pants: '#61488a', accent: '#f5d77f', hat: 'ribbon', accessory: 'none' },
    quips: ['这软羊毛纺成云锦，定能卖个好价钱！', '晨曦映在丝线上，比晚霞还柔和。', '牧场的小家伙们毛色真亮！'],
  },
  {
    id: 'w_dukang',
    name: '杜康',
    title: '古法酿酒匠',
    rarity: 'R',
    station: 'workshop',
    stats: { frm: 38, crf: 68, fsh: 26, biz: 46, lck: 42 },
    trait: { name: '曲酿生香', desc: '酿酒桶加工提速25%，果酒溢价+15%', effectKey: 'wine_master', value: 0.25 },
    palette: { skin: '#e6b894', hair: '#473d38', outfit: '#8f3a4a', pants: '#453838', accent: '#e0b04b', hat: 'cap', accessory: 'beard' },
    quips: ['何以解忧？唯我橡木桶里这坛新酿果酒！', '好水果配好山泉，酿出来的酒能香透整个山谷！', '火候和时间，是酿酒最诚实的秘密。'],
  },
  {
    id: 'w_luyu',
    name: '陆羽',
    title: '山谷茶圣',
    rarity: 'R',
    station: 'tavern',
    stats: { frm: 44, crf: 48, fsh: 30, biz: 66, lck: 48 },
    trait: { name: '清茗回神', desc: '全场打工人休息恢复速度+30%', effectKey: 'rest_aura', value: 0.30 },
    palette: { skin: '#edd0b6', hair: '#38383d', outfit: '#548269', pants: '#3b4a42', accent: '#e8d8a8', hat: 'scholar', accessory: 'none' },
    quips: ['山泉活火煮新茶，劳作间隙不妨小坐片刻。', '茶经有云：水为茶之母，星谷溪水甚佳！', '一盏清茶下肚，浑身疲惫全消。'],
  },
  {
    id: 'w_xuxiake',
    name: '徐霞客',
    title: '寻珍游侠',
    rarity: 'R',
    station: 'farm',
    stats: { frm: 60, crf: 38, fsh: 44, biz: 42, lck: 62 },
    trait: { name: '林野寻珍', desc: '劳作时有几率额外发现野山莓与松林菇', effectKey: 'forage_bonus', value: 0.22 },
    palette: { skin: '#e3b690', hair: '#363230', outfit: '#6e7f52', pants: '#4d4638', accent: '#d99a42', hat: 'straw', accessory: 'scarf' },
    quips: ['这山谷风水绝佳，林间处处藏着珍稀野果！', '我刚在北边松林又记下几处好采点。', '行万里路，不如先走遍自家好庄园！'],
  },
  {
    id: 'w_bisheng',
    name: '毕昇',
    title: '活字巧匠',
    rarity: 'R',
    station: 'hall',
    stats: { frm: 32, crf: 62, fsh: 24, biz: 62, lck: 44 },
    trait: { name: '账册排印', desc: '出货箱每日总结算额外+8%', effectKey: 'ship_bonus', value: 0.08 },
    palette: { skin: '#ebd0b7', hair: '#3d3c40', outfit: '#4e5d78', pants: '#353c4a', accent: '#d9c28c', hat: 'scholar', accessory: 'none' },
    quips: ['把庄园排班表印成活字册子，效率立刻翻倍！', '每一笔收支都清清楚楚，绝不漏算一文钱。', '工欲善其事，必先理其序。'],
  },
  {
    id: 'w_aesop',
    name: '伊索',
    title: '星谷寓言翁',
    rarity: 'R',
    station: 'tavern',
    stats: { frm: 34, crf: 36, fsh: 30, biz: 64, lck: 54 },
    trait: { name: '暖心寓言', desc: '酒馆营收+20%，打工人心情不易下降', effectKey: 'mood_guard', value: 0.20 },
    palette: { skin: '#e3ba98', hair: '#c9cfd6', outfit: '#8c6b4f', pants: '#54463a', accent: '#e6be6a', hat: 'none', accessory: 'beard' },
    quips: ['勤劳的蚂蚁早就把冬天的粮食存进筒仓啦！', '来听一则关于金鹅与稻草人的新故事吧？', '好心情是庄园里最珍贵的肥料。'],
  },

  // ===================== SR (6) =====================
  {
    id: 'w_taoyuanming',
    name: '陶渊明',
    title: '采菊隐士',
    rarity: 'SR',
    station: 'farm',
    stats: { frm: 82, crf: 48, fsh: 52, biz: 50, lck: 72 },
    trait: { name: '南山悠然', desc: '农田浇水与收获效率+30%，作物金星率+10%', effectKey: 'farm_master', value: 0.30 },
    palette: { skin: '#efd0b6', hair: '#474a52', outfit: '#64876e', pants: '#3f4f46', accent: '#f2cf5b', hat: 'scholar', accessory: 'flower' },
    quips: ['采菊东篱下，悠然见南山——这片菜地甚合我意！', '晨兴理荒秽，带月荷锄归，真乃人生乐事。', '若有新酿果酒，记得留我一壶！'],
  },
  {
    id: 'w_jiangtaigong',
    name: '姜太公',
    title: '愿者上钩',
    rarity: 'SR',
    station: 'fishing',
    stats: { frm: 42, crf: 44, fsh: 88, biz: 56, lck: 78 },
    trait: { name: '直钩钓金鲤', desc: '自动钓鱼产速+35%，稀有鱼与玩家钓条+15%', effectKey: 'fish_master', value: 0.35 },
    palette: { skin: '#e3b892', hair: '#e8ecf0', outfit: '#3b6d85', pants: '#36444f', accent: '#f0c659', hat: 'straw', accessory: 'beard' },
    quips: ['宁在直中取，不向曲中求——嘿，又一条大鱼愿者上钩！', '星谷金鲤有灵性，傍晚最爱游到我这儿来。', '心静如水，满塘鱼儿皆为友。'],
  },
  {
    id: 'w_sudongpo',
    name: '苏东坡',
    title: '美食文豪',
    rarity: 'SR',
    station: 'workshop',
    stats: { frm: 58, crf: 84, fsh: 48, biz: 74, lck: 68 },
    trait: { name: '东坡食谱', desc: '烘焙与果酱产出售价+28%，且自带美味干劲', effectKey: 'artisan_value', value: 0.28 },
    palette: { skin: '#edd0b6', hair: '#38363a', outfit: '#a65442', pants: '#453a38', accent: '#f0c456', hat: 'scholar', accessory: 'beard' },
    quips: ['日啖草莓三百颗，不辞长作星谷人！', '这窑烤面包配自制果酱，堪称人间至味！', '人间有味是清欢，再来一炉面点！'],
  },
  {
    id: 'w_vangogh',
    name: '梵高',
    title: '星空画师',
    rarity: 'SR',
    station: 'farm',
    stats: { frm: 78, crf: 64, fsh: 40, biz: 58, lck: 80 },
    trait: { name: '金色麦浪', desc: '所照料作物收获银/金星概率+16%，售价+10%', effectKey: 'golden_field', value: 0.16 },
    palette: { skin: '#f5cfb2', hair: '#cf642b', outfit: '#3d6399', pants: '#3c4559', accent: '#f7ca3e', hat: 'straw', accessory: 'beard' },
    quips: ['夕阳下的金色田野太耀眼了，我想把它画进星空里！', '每一朵盛开的郁金香都在燃烧着温暖的光。', '星谷的夜晚，连路灯都像旋转的星辰！'],
  },
  {
    id: 'w_mozart',
    name: '莫扎特',
    title: '星夜乐师',
    rarity: 'SR',
    station: 'tavern',
    stats: { frm: 40, crf: 58, fsh: 38, biz: 85, lck: 74 },
    trait: { name: '田园协奏曲', desc: '全体打工人工作效率+15%，酒馆营收+30%', effectKey: 'global_morale', value: 0.15 },
    palette: { skin: '#f7d8c0', hair: '#ebe7de', outfit: '#9c3d54', pants: '#3b3742', accent: '#f5cf5b', hat: 'wig', accessory: 'none' },
    quips: ['听！风车转动和溪水叮咚，正好写成一首G大调小夜曲！', '伴着轻快的节拍干活，效率自然水涨船高！', '庄园主，今晚咖啡馆的演奏会请务必捧场！'],
  },
  {
    id: 'w_archimedes',
    name: '阿基米德',
    title: '杠杆学者',
    rarity: 'SR',
    station: 'workshop',
    stats: { frm: 56, crf: 86, fsh: 46, biz: 62, lck: 66 },
    trait: { name: '螺旋提水机', desc: '全庄园工坊与洒水效率+30%', effectKey: 'workshop_speed', value: 0.30 },
    palette: { skin: '#e8c19e', hair: '#cfd4db', outfit: '#ded5c3', pants: '#857865', accent: '#c98838', hat: 'none', accessory: 'beard' },
    quips: ['给我一个支点，我能让风车磨坊转得比流星还快！', '尤里卡！我刚算出了最优灌溉水压！', '机械之美，在于让每一份力气都物尽其用。'],
  },

  // ===================== SSR (4) =====================
  {
    id: 'w_luban',
    name: '鲁班',
    title: '巧夺天工',
    rarity: 'SSR',
    station: 'workshop',
    stats: { frm: 68, crf: 96, fsh: 52, biz: 76, lck: 80 },
    trait: { name: '天工神匠', desc: '工坊速度+45%，且所有庄园建筑费用再降12%', effectKey: 'master_builder', value: 0.45 },
    palette: { skin: '#e6ba94', hair: '#4a4542', outfit: '#8c5230', pants: '#3d3936', accent: '#f5c242', hat: 'bandana', accessory: 'beard' },
    quips: ['这榫卯结构严丝合缝，风吹雨打百年不倒！', '工坊里每一台机器经我手调校，产能立刻翻番！', '想扩建大庄园？图纸我都给你画好啦！'],
  },
  {
    id: 'w_zhugeliang',
    name: '诸葛亮',
    title: '木牛流马',
    rarity: 'SSR',
    station: 'hall',
    stats: { frm: 74, crf: 84, fsh: 62, biz: 96, lck: 86 },
    trait: { name: '运筹帷幄', desc: '全体在岗打工人效率+24%，每日出货总收入+12%', effectKey: 'grand_strategy', value: 0.24 },
    palette: { skin: '#f0d3ba', hair: '#2e3038', outfit: '#e3dfd3', pants: '#465266', accent: '#62a3d9', hat: 'crown', accessory: 'fan' },
    quips: ['羽扇轻摇，全谷农耕工坊调度井然有序！', '木牛流马已备妥，收获的作物顷刻直达出货箱。', '观今夜天象，明日必是丰收大吉之日！'],
  },
  {
    id: 'w_davinci',
    name: '达·芬奇',
    title: '全能巨匠',
    rarity: 'SSR',
    station: 'workshop',
    stats: { frm: 84, crf: 95, fsh: 76, biz: 86, lck: 88 },
    trait: { name: '文艺复兴全才', desc: '胜任任意岗位且效率+35%，工坊有25%几率双倍产出', effectKey: 'polymath', value: 0.35 },
    palette: { skin: '#ecd0b6', hair: '#d9ccb8', outfit: '#6e3f5c', pants: '#3c313b', accent: '#f0be4d', hat: 'beret', accessory: 'beard' },
    quips: ['艺术、农学与水力机械，本质上都是大自然的韵律！', '我在手稿里画了台全自动酿酒压榨机，效果惊人！', '好奇心是创造黄金奇迹的起点。'],
  },
  {
    id: 'w_newton',
    name: '牛顿',
    title: '苹果树下',
    rarity: 'SSR',
    station: 'farm',
    stats: { frm: 92, crf: 78, fsh: 58, biz: 76, lck: 92 },
    trait: { name: '丰收引力', desc: '农田效率+40%，全体作物金星品质概率+20%', effectKey: 'gravity_harvest', value: 0.20 },
    palette: { skin: '#f5d4b8', hair: '#d9d4c7', outfit: '#3b4f73', pants: '#2f384a', accent: '#e05347', hat: 'wig', accessory: 'none' },
    quips: ['当金星甜瓜恰到好处地成熟落入手中，那是自然的法则！', '通过精确计算日照与水分，每粒种子都能发挥极致潜力。', '我只是站在丰收巨人的肩膀上种地罢了！'],
  },

  // ===================== UR (2) =====================
  {
    id: 'w_shennong',
    name: '神农氏',
    title: '百草农祖',
    rarity: 'UR',
    station: 'farm',
    stats: { frm: 100, crf: 88, fsh: 78, biz: 86, lck: 98 },
    trait: { name: '五谷丰登神佑', desc: '农田自动浇水收获速度+60%，每日清晨赐福令作物金星率+28%且额外加速成长！', effectKey: 'divine_harvest', value: 0.60 },
    palette: { skin: '#e8bd94', hair: '#3b322c', outfit: '#4b8f48', pants: '#634d34', accent: '#ffd24c', hat: 'leaf_crown', accessory: 'aura' },
    quips: ['春种一粒粟，秋收万颗子——星谷沃土已得丰年之佑！', '百草皆灵，让我为你的每一块农田倾注生机吧。', '看这满园金星硕果，正是田园最美的画卷！'],
  },
  {
    id: 'w_libai',
    name: '李白',
    title: '诗酒剑仙',
    rarity: 'UR',
    station: 'tavern',
    stats: { frm: 78, crf: 94, fsh: 86, biz: 98, lck: 100 },
    trait: { name: '将进酒·千金散尽还复来', desc: '全体打工人干劲爆棚(+30%效率)，果酒与酒馆收益直接+50%！', effectKey: 'poet_wine', value: 0.50 },
    palette: { skin: '#f5d6bc', hair: '#2a2e38', outfit: '#f2f0e6', pants: '#3e5478', accent: '#f5c23b', hat: 'crown', accessory: 'aura' },
    quips: ['天生我材必有用，千金散尽还复来——今日庄园必赚个盆满钵满！', '花间一壶星谷酒，吟诗作对，岂不快哉！', '长风破浪会有时，直挂云帆济沧海！'],
  },
];

export const WORKER_MAP = Object.fromEntries(WORKERS.map(w => [w.id, w]));

// ============================================================================
// Unified Item Dictionary (Tools, Seeds, Crops, Fish, Resources, Forage,
// Animal Products, Artisan Goods, Placeable Machines)
// ============================================================================

export const ITEMS = {};

for (const tool of Object.values(TOOLS)) {
  ITEMS[tool.id] = {
    id: tool.id,
    name: tool.name,
    category: 'tool',
    stackable: false,
    sellPrice: 0,
    energy: 0,
    desc: tool.desc,
  };
}

for (const crop of Object.values(CROPS)) {
  const seedId = `seed_${crop.id}`;
  ITEMS[seedId] = {
    id: seedId,
    name: `${crop.name}种子`,
    category: 'seed',
    cropId: crop.id,
    seasons: crop.seasons,
    stackable: true,
    buyPrice: crop.seedCost,
    sellPrice: Math.floor(crop.seedCost * 0.5),
    energy: 0,
    color: crop.color,
    desc: `${crop.seasons.map(s => SEASON_META[s].fullName).join('/')}种植，${crop.days}天成熟${crop.regrowDays ? `，每${crop.regrowDays}天可再收` : ''}。`,
  };
  ITEMS[crop.id] = {
    id: crop.id,
    name: crop.name,
    category: 'crop',
    cropId: crop.id,
    seasons: crop.seasons,
    isFruit: !!crop.isFruit,
    stackable: true,
    sellPrice: crop.sellPrice,
    energy: crop.energy,
    color: crop.color,
    desc: crop.desc,
  };
}

for (const fish of Object.values(FISH)) {
  ITEMS[fish.id] = {
    id: fish.id,
    name: fish.name,
    category: 'fish',
    fishId: fish.id,
    stackable: true,
    sellPrice: fish.sellPrice,
    energy: fish.energy,
    color: fish.color,
    desc: fish.desc,
  };
}

for (const group of [RESOURCES, FORAGEABLES, ANIMAL_PRODUCTS, ARTISAN_GOODS]) {
  for (const item of Object.values(group)) {
    ITEMS[item.id] = {
      ...item,
      stackable: true,
    };
  }
}

for (const m of Object.values(MACHINES)) {
  ITEMS[m.id] = {
    id: m.id,
    name: m.name,
    category: 'machine',
    machineId: m.id,
    stackable: true,
    buyPrice: m.goldCost,
    sellPrice: m.sellPrice,
    energy: 0,
    desc: m.desc,
  };
}

// ============================================================================
// 6 Charming Original Valley Villagers (Village Merchants & Friends)
// ============================================================================

export const VILLAGERS = [
  {
    id: 'lu_carpenter',
    name: '老木匠鲁叔',
    role: '山谷木匠',
    bio: '一辈子与橡木和刨花打交道的热心老匠人，庄园里每一根梁柱都出自他的巧手。',
    palette: {
      skin: '#e8b994',
      hair: '#a9b0b8',
      outfit: '#a64432',
      pants: '#455d7a',
      accent: '#d9a441',
      hat: 'none',
      accessory: 'beard',
    },
    loves: ['wood', 'wine', 'artisan_bread'],
    likes: ['cheese', 'parsnip', 'mushroom', 'stone'],
    perk: {
      id: 'carpenter_help',
      name: '木工互助',
      minHearts: 3,
      desc: '每日清晨赠送8份木材，且所有建筑建造费享9折优惠。',
    },
    schedule: [
      { hour: 6,  tx: 31, ty: 7,  facing: 'down' },
      { hour: 12, tx: 31, ty: 10, facing: 'left' },
      { hour: 17, tx: 31, ty: 7,  facing: 'down' },
      { hour: 21, tx: 31, ty: 7,  facing: 'down' },
    ],
    dialogues: {
      low: [
        '早安，年轻的庄园主！多建几座田园宿舍和工坊，就能招更多能人干活啦！',
        '想养小鸡或建风车随时来我摊位看看，带够木材和石料就行！',
        '把风车磨坊建在烘焙屋旁边还能触发「麦香一条龙」相性加成哦！',
      ],
      mid: [
        '你把这片荒地打理得越来越有模样了，老头子我看着真舒心！',
        '要是有空，带杯果酒来广场坐坐，我给你讲讲星谷以前的故事。',
      ],
      high: [
        '哈哈，你现在简直像我亲侄子一样！每天早上我都会多备点木料送去你家。',
        '看到庄园重新热闹起来，这把老骨头干起木工活儿都更有劲了！',
      ],
      season: {
        spring: '春天的松木香气最足，趁着晴天多清清田里的树枝吧。',
        summer: '夏日午后太阳毒，记得在田边砌口石井，浇水能省不少力气！',
        autumn: '秋高气爽，正是盖畜棚、囤粮过冬的好时节。',
        winter: '冬天虽然冷，但木屋里生起炉火，听雪落的声音最惬意。',
      },
      giftLove: '哎呀！这正是我最喜欢的宝贝，你太懂老头子我的心思了！',
      giftLike: '真贴心，谢谢你的礼物，我会好好收着的！',
      giftNeutral: '哦，谢谢你呀，心意我领了。',
    },
  },
  {
    id: 'aqing_seeds',
    name: '种子铺阿青',
    role: '杂货店主',
    bio: '打理村口种子杂货铺的温柔姑娘，对每种时令作物的脾气都了如指掌。',
    palette: {
      skin: '#f2c9a8',
      hair: '#5e3c28',
      outfit: '#4c8c53',
      pants: '#7d5a3b',
      accent: '#f0cf65',
      hat: 'ribbon',
      accessory: 'none',
    },
    loves: ['tulip', 'strawberry', 'daffodil', 'jam'],
    likes: ['parsnip', 'blueberry', 'wild_berry', 'grape'],
    perk: {
      id: 'seed_help',
      name: '晨露照料',
      minHearts: 3,
      desc: '每日清晨顺路帮你浇灌最多6格农田，种子铺购种享9折优惠。',
    },
    schedule: [
      { hour: 6,  tx: 25, ty: 7,  facing: 'down' },
      { hour: 13, tx: 24, ty: 11, facing: 'right' },
      { hour: 18, tx: 25, ty: 7,  facing: 'down' },
      { hour: 21, tx: 25, ty: 7,  facing: 'down' },
    ],
    dialogues: {
      low: [
        '欢迎来到星谷种子铺！种下当季种子，再派个农田打工人帮你浇水收获吧！',
        '小贴士：像草莓、蓝莓和蔓越莓成熟后还能反复采摘，越早种越划算呢！',
        '收获的作物放进家门口的出货箱，第二天早上就会结清货款啦。',
      ],
      mid: [
        '你种出来的蔬果水灵灵的，连村里的客人都夸个不停呢！',
        '如果遇到细雨天气，就给自己放个假，去招募酒馆看看新名士吧。',
      ],
      high: [
        '每天清晨路过你家田埂时，我都会顺手帮小苗浇浇水，它们长得真快呀！',
        '和你做邻居，感觉整个星谷都明亮了起来。',
      ],
      season: {
        spring: '春季推荐先种防风草回笼资金，再种上几垄草莓！',
        summer: '夏天到了！蓝莓和杨桃可是让农场一飞冲天的秘密武器哦。',
        autumn: '秋天的金南瓜和蔓越莓颜色真好看，丰收的味道扑面而来。',
        winter: '别以为冬天只能闲着，冬雪根和冰晶果照样能在雪地里扎根！',
      },
      giftLove: '哇，太美了！这是我收到过最让人心动的礼物，谢谢你！',
      giftLike: '真新鲜呀，我很喜欢，谢谢你特意拿给我！',
      giftNeutral: '谢谢你的小礼物，真客气。',
    },
  },
  {
    id: 'jiang_fisher',
    name: '渔夫姜伯',
    role: '湖畔老钓客',
    bio: '总戴着藏青渔夫帽的豁达老翁，在晶莹池塘木栈道上钓了三十年鱼。',
    palette: {
      skin: '#dfb08c',
      hair: '#d9dfe6',
      outfit: '#346978',
      pants: '#424b54',
      accent: '#e8b954',
      hat: 'cap',
      accessory: 'beard',
    },
    loves: ['catfish', 'golden_koi', 'salmon', 'wine'],
    likes: ['trout', 'bass', 'sunfish', 'carp'],
    perk: {
      id: 'fisher_help',
      name: '老钓客指点',
      minHearts: 3,
      desc: '钓鱼控竿绿条加宽20%，且每日有几率赠送一条新鲜渔获。',
    },
    schedule: [
      { hour: 6,  tx: 10, ty: 18, facing: 'left' },
      { hour: 13, tx: 12, ty: 16, facing: 'left' },
      { hour: 17, tx: 13, ty: 17, facing: 'right' },
      { hour: 20, tx: 10, ty: 18, facing: 'left' },
    ],
    dialogues: {
      low: [
        '嘘——浮标动啦！钓鱼讲究稳住心气，按住蓄力让绿条稳稳托住鱼儿。',
        '你也可以招募垂钓高手派驻池塘码头，让他替你天天稳收鲜鱼！',
        '晴天多太阳鱼，下雨天大鲶鱼就会浮上来觅食！',
      ],
      mid: [
        '哟，你现在抛竿的架势越来越像样了！改天咱俩比比谁先钓到星谷金鲤？',
        '河风吹着真舒服，忙完农活来栈道发会儿呆也是种享受。',
      ],
      high: [
        '我把压箱底的控竿诀窍全教给你了！有你陪着钓鱼，这池塘热闹多了。',
        '听说傍晚六点以后，金鲤最喜欢在静谧的水面下巡游，记得试试手气！',
      ],
      season: {
        spring: '春水初暖，太阳鱼和溪红鳟最先活跃起来。',
        summer: '夏夜蝉鸣伴着水声，翡翠鲈咬钩可猛了。',
        autumn: '秋鲑鱼回来了，那滋味烤着吃一绝！',
        winter: '冰湖鲈藏在深水里，冬钓虽然手凉，上钩那一下最过瘾！',
      },
      giftLove: '好家伙！这可是难得一见的极品，老姜我今天乐开花啦！',
      giftLike: '哈哈，正合我意！多谢你小子惦记着我。',
      giftNeutral: '谢啦，有心了。',
    },
  },
  {
    id: 'tao_scholar',
    name: '农学家陶先生',
    role: '田园农艺师',
    bio: '潜心研究星谷风土与古农书的儒雅学者，常在村中神社前记录四时物候。',
    palette: {
      skin: '#ebd0b7',
      hair: '#3e424b',
      outfit: '#5a7865',
      pants: '#3a4042',
      accent: '#d9c698',
      hat: 'none',
      accessory: 'glasses',
    },
    loves: ['starfruit', 'pumpkin', 'crystal_fruit', 'wine'],
    likes: ['cauliflower', 'melon', 'sweet_yam', 'grape'],
    perk: {
      id: 'scholar_help',
      name: '农艺指导',
      minHearts: 3,
      desc: '作物收获银星/金星高品质概率+12%，每日清晨分享心得获得农耕经验。',
    },
    schedule: [
      { hour: 6,  tx: 29, ty: 11, facing: 'down' },
      { hour: 12, tx: 19, ty: 8,  facing: 'left' },
      { hour: 16, tx: 29, ty: 11, facing: 'down' },
      { hour: 20, tx: 29, ty: 11, facing: 'down' },
    ],
    dialogues: {
      low: [
        '广场中央的星谷收集龛记录着四个古老的丰收祝福，集齐献礼可唤醒山谷奇迹。',
        '若抽到重复的打工人，会自动升星（最高5★），不仅提速还大幅提升金星作物率！',
        '顺应天时、善用贤才，庄园自然日进斗金。',
      ],
      mid: [
        '观你庄园人丁兴旺、田垄齐整，已有几分桃源大庄园的气象了。',
        '若想提升金星作物的比例，不妨多积累农耕经验并建一座谷仓筒仓。',
      ],
      high: [
        '我已将星谷历年的土壤笔记整理赠予你，愿你的每一粒种子都结出金星硕果！',
        '名士云集，良田千顷——如今见你，方知田园理想可期。',
      ],
      season: {
        spring: '一年之计在于春，草木萌发，万象更新。',
        summer: '盛夏光热充足，正是培育杨桃与甜瓜的黄金窗口。',
        autumn: '霜降前后的金南瓜最为甘甜，酿酒亦佳。',
        winter: '瑞雪兆丰年，冬日静修工坊、招募名士再好不过。',
      },
      giftLove: '妙哉！此物色香俱佳，实乃难得之珍品，多谢厚赠！',
      giftLike: '清雅可喜，正合我意，谢谢你。',
      giftNeutral: '承蒙相赠，多谢。',
    },
  },
  {
    id: 'su_baker',
    name: '烘焙师苏姨',
    role: '酒馆掌柜与面点师',
    bio: '笑容比刚出炉的面包还温暖的苏姨，照看着招募酒馆的炉火，迎接四方来客。',
    palette: {
      skin: '#f0c4a3',
      hair: '#6e4a3a',
      outfit: '#d46b5e',
      pants: '#8c4b42',
      accent: '#f7f1e3',
      hat: 'kerchief',
      accessory: 'none',
    },
    loves: ['artisan_bread', 'milk', 'egg', 'melon'],
    likes: ['flour', 'strawberry', 'cranberry', 'cheese'],
    perk: {
      id: 'baker_help',
      name: '暖心早餐',
      minHearts: 3,
      desc: '每日清晨为你准备一份暖心点心（+20体力上限加成并偶赠食材）。',
    },
    schedule: [
      { hour: 6,  tx: 25, ty: 18, facing: 'down' },
      { hour: 12, tx: 25, ty: 19, facing: 'down' },
      { hour: 17, tx: 25, ty: 18, facing: 'down' },
      { hour: 21, tx: 25, ty: 18, facing: 'down' },
    ],
    dialogues: {
      low: [
        '孩子，招募酒馆每天都有各地巧匠与奇人投递火漆函，快拆几包招贤纳士吧！',
        '干活别累坏了！体力见底时记得吃口野果或窑烤面包垫垫肚子。',
        '建座星谷咖啡馆，你招来的打工人们累了就能过去喝杯热咖啡回血哦！',
      ],
      mid: [
        '快尝尝这阵刚散出来的麦香，你农场产的原料品质真是越来越棒了！',
        '天黑了就早点回屋休息，熬到半夜可是会犯困晕倒的哦。',
      ],
      high: [
        '每天清晨我都多烤了一份小圆包留给你，吃饱了才有力气把庄园越办越红火！',
        '村里大家都说，自从你来了以后，酒馆里每天笑声不断！',
      ],
      season: {
        spring: '春天的草莓果酱抹在热面包上，咬一口幸福得不得了！',
        summer: '大热天多吃甜瓜补水，别中暑啦。',
        autumn: '秋天我最爱做南瓜派和蔓越莓司康。',
        winter: '雪天来一口刚出炉的窑烤面包，浑身都暖洋洋的。',
      },
      giftLove: '哎哟我的好孩子，这正是我梦寐以求的好食材，苏姨太开心啦！',
      giftLike: '真水灵，苏姨收下啦，改天给你烤大面包吃！',
      giftNeutral: '谢谢你呀孩子，真懂事。',
    },
  },
  {
    id: 'mo_smith',
    name: '铁匠莫师傅',
    role: '山谷铁匠',
    bio: '话不多却极其靠谱的锻造匠人，炉火长明，能将普通农具锤炼成黄金神器。',
    palette: {
      skin: '#d9a47e',
      hair: '#2f3238',
      outfit: '#4f4640',
      pants: '#30343b',
      accent: '#d97a38',
      hat: 'bandana',
      accessory: 'none',
    },
    loves: ['stone', 'cheese', 'pumpkin', 'artisan_bread'],
    likes: ['wood', 'egg', 'winter_root', 'jam'],
    perk: {
      id: 'smith_help',
      name: '精工保养',
      minHearts: 3,
      desc: '每日清晨赠送6份石料，且使用工具时体力消耗降低1点（最低1点）。',
    },
    schedule: [
      { hour: 6,  tx: 31, ty: 17, facing: 'down' },
      { hour: 13, tx: 31, ty: 18, facing: 'left' },
      { hour: 17, tx: 31, ty: 17, facing: 'down' },
      { hour: 21, tx: 31, ty: 17, facing: 'down' },
    ],
    dialogues: {
      low: [
        '农具顺手，干活才能事半功倍。带够金币、木头和石头，来我这儿升级工具。',
        '赤铜水壶一次能浇3格，黄金水壶一次能浇满3×3九宫格！',
        '农田里的石块别浪费，用十字镐敲碎留着建工坊和升工具。',
      ],
      mid: [
        '你这把工具保养得不错，说明你是真心爱惜这片土地的人。',
        '炉火旺的时候打铁最顺手，就像农忙时节的劲头。',
      ],
      high: [
        '你的农具我都免费帮你校过刃口了，用着更省力气！每天也给你留几块好石料。',
        '如果将来凑齐了黄金丰收包，山谷的古老锻炉祝福会彻底觉醒。',
      ],
      season: {
        spring: '开春活多，先把水壶或锄头升到赤铜会轻松很多。',
        summer: '炉子旁本来就热，夏天打铁全靠一口气顶着。',
        autumn: '秋收忙完记得把工具带来打磨打磨。',
        winter: '冬天最适合待在暖烘烘的铁匠铺里升级全套农具！',
      },
      giftLove: '好东西！分量足、成色好，我非常喜欢，谢了！',
      giftLike: '嗯，很实用，多谢你。',
      giftNeutral: '收下了，谢谢。',
    },
  },
];

export const VILLAGER_MAP = Object.fromEntries(VILLAGERS.map(v => [v.id, v]));

// ============================================================================
// 4 Valley Restoration Community Bundles
// ============================================================================

export const BUNDLES = [
  {
    id: 'spring_farming',
    name: '春日农耕包',
    icon: '🌱',
    color: '#6dc24b',
    desc: '献上春日的清甜收获，唤醒农田的古老生机。',
    requirements: [
      { itemId: 'parsnip', count: 3 },
      { itemId: 'tulip', count: 1 },
      { itemId: 'cauliflower', count: 1 },
      { itemId: 'strawberry', count: 2 },
    ],
    reward: {
      gold: 350,
      items: [{ itemId: 'quality_sprinkler', count: 2 }],
      unlock: 'spring_blessing',
      label: '350G + 优质洒水器×2 +【春日生机：每日清晨随机农田加速成长】',
    },
  },
  {
    id: 'fishing_forage',
    name: '渔获采集包',
    icon: '🐟',
    color: '#4ea3d9',
    desc: '汇聚山谷溪湖的鱼获与林间野珍，唤回湖水灵韵。',
    requirements: [
      { itemId: 'carp', count: 2 },
      { itemId: 'sunfish', count: 1 },
      { itemId: 'trout', count: 1 },
      { itemId: 'wild_berry', count: 3 },
      { itemId: 'mushroom', count: 2 },
    ],
    reward: {
      gold: 500,
      items: [{ itemId: 'keg', count: 1 }],
      unlock: 'water_blessing',
      label: '500G + 橡木酿酒桶×1 +【湖灵眷顾：钓鱼上钩更快且珍稀鱼率提升】',
    },
  },
  {
    id: 'ranch_artisan',
    name: '牧场工坊包',
    icon: '🧀',
    color: '#e8a838',
    desc: '献上牧场鲜产与匠心加工品，令山谷工坊蒸蒸日上。',
    requirements: [
      { itemId: 'egg', count: 3 },
      { itemId: 'milk', count: 2 },
      { itemId: 'jam', count: 2 },
      { itemId: 'cheese', count: 1 },
    ],
    reward: {
      gold: 800,
      items: [
        { itemId: 'cheese_press', count: 1 },
        { itemId: 'artisan_bread', count: 3 },
      ],
      unlock: 'artisan_blessing',
      label: '800G + 奶酪压榨机×1 + 窑烤面包×3 +【匠心祝福：加工成品售价+15%】',
    },
  },
  {
    id: 'golden_harvest',
    name: '黄金丰收包',
    icon: '✨',
    color: '#f5c542',
    desc: '集齐四季珍品与醇香果酒，迎来星谷盛大的丰收庆典！',
    requirements: [
      { itemId: 'melon', count: 2 },
      { itemId: 'pumpkin', count: 2 },
      { itemId: 'starfruit', count: 1 },
      { itemId: 'wine', count: 2 },
      { itemId: 'crystal_fruit', count: 1 },
    ],
    reward: {
      gold: 2000,
      items: [{ itemId: 'quality_sprinkler', count: 3 }],
      unlock: 'valley_festival',
      label: '2000G + 优质洒水器×3 + 解锁【星谷丰收庆典：全体打工人效率+20%与黄金祝福】',
    },
  },
];

// ============================================================================
// Helper Lookups
// ============================================================================

export function getSeasonalSeeds(season) {
  return Object.values(CROPS)
    .filter(c => c.seasons.includes(season))
    .map(c => ITEMS[`seed_${c.id}`]);
}

export function getItemSellPrice(itemId, quality = 0, unlocks = null) {
  const item = ITEMS[itemId];
  if (!item || !item.sellPrice) return 0;
  const qMult = (QUALITY[quality] || QUALITY[0]).mult;
  let price = Math.round(item.sellPrice * qMult);
  if (unlocks && unlocks.artisan_blessing && item.category === 'artisan') {
    price = Math.round(price * 1.15);
  }
  return price;
}

export function formatGameTime(minutes) {
  const m = Math.max(0, Math.floor(minutes));
  const h24 = Math.floor(m / 60) % 24;
  const min = Math.floor((m % 60) / 10) * 10;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
}
