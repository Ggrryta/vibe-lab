// ============================================================================
// 星谷庄园物语 — Game State Factory & Save/Load Serialization
// Strictly follows core/contracts.md
// ============================================================================

import {
  SEASONS,
  SEASON_META,
  TILE_TYPE,
  DAY_START_MIN,
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  BASE_MAX_ENERGY,
  STARTER_GOLD,
  TOOL_TIERS,
  WORKERS,
  WORKER_MAP,
  STATION_WISHES,
  VILLAGERS,
  BUNDLES,
  ITEMS,
} from '../core/config.js';
import { createInitialMap, tileKey, parseTileKey, inBounds } from '../core/mapGen.js';

export const MAP_LAYOUT_VERSION = 3;

const MIGRATION_SOLID_TYPES = new Set([
  'tree',
  'rock',
  'stump',
  'fence',
  'lantern',
  'sprinkler',
  'quality_sprinkler',
  'scarecrow',
  'keg',
  'preserves_jar',
  'cheese_press',
]);

export function rollWeatherForSeason(season) {
  const meta = SEASON_META[season] || SEASON_META.spring;
  const weights = meta.weatherWeights || { sunny: 100 };
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [weather, weight] of entries) {
    r -= weight;
    if (r <= 0) return weather;
  }
  return 'sunny';
}

export function createStarterInventory() {
  const inv = new Array(INVENTORY_SIZE).fill(null);
  inv[0] = { itemId: 'hoe', count: 1, quality: 0 };
  inv[1] = { itemId: 'watering_can', count: 1, quality: 0 };
  inv[2] = { itemId: 'scythe', count: 1, quality: 0 };
  inv[3] = { itemId: 'axe', count: 1, quality: 0 };
  inv[4] = { itemId: 'pickaxe', count: 1, quality: 0 };
  inv[5] = { itemId: 'fishing_rod', count: 1, quality: 0 };
  inv[6] = { itemId: 'seed_parsnip', count: 10, quality: 0 };
  inv[7] = { itemId: 'wild_berry', count: 3, quality: 0 };
  return inv;
}

export function createIdleFishingState() {
  return {
    phase: 'idle',
    bobberX: 0,
    bobberY: 0,
    waitTimer: 0,
    biteTimer: 0,
    fishId: null,
    fishPos: 0.5,
    fishVel: 0,
    fishTarget: 0.5,
    fishTimer: 0,
    barPos: 0.35,
    barVel: 0,
    barSize: 0.26,
    progress: 0.25,
    reelingInput: false,
  };
}

export function createEmptyFx() {
  return {
    particles: [],
    floatingTexts: [],
    flyingItems: [],
    shakes: {},
  };
}

export function createEmptyDayEarnings() {
  return {
    farming: 0,
    fishing: 0,
    foraging: 0,
    ranch: 0,
    artisan: 0,
    worker: 0,
    other: 0,
  };
}

export function createInitialVillagers() {
  return VILLAGERS.map((v) => {
    const start = v.schedule[0] || { tx: 26, ty: 10, facing: 'down' };
    return {
      id: v.id,
      x: start.tx + 0.5,
      y: start.ty + 0.5,
      facing: start.facing || 'down',
      walkFrame: 0,
      hearts: 0,
      heartPoints: 0,
      talkedToday: false,
      giftedToday: false,
    };
  });
}

export function createInitialBundles() {
  const bundles = {};
  for (const b of BUNDLES) {
    bundles[b.id] = {
      submitted: {},
      completed: false,
    };
  }
  return bundles;
}

export function createStarterWorker() {
  const def = WORKER_MAP.w_aming || WORKERS[0];
  return {
    uid: 'wk_1',
    workerId: def.id,
    stars: 1,
    level: 1,
    xp: 0,
    station: 'farm',
    stamina: 100,
    maxStamina: 100,
    mood: 100,
    x: 7.5,
    y: 10.5,
    targetX: 7.5,
    targetY: 9.5,
    facing: 'down',
    walkFrame: 0,
    aiState: 'idle',
    workTimer: 1.2,
    bubbleText: '庄园主早安，田里的活儿包在我身上！',
    bubbleTimer: 4.5,
    totalEarned: 0,
    todayEarned: 0,
  };
}

export function createInitialMail() {
  return [
    {
      id: 'welcome_manor',
      from: '烘焙师苏姨 & 种子铺阿青',
      title: '欢迎接手星谷庄园！',
      body: '亲爱的庄园主，欢迎来到星谷！门前已为你翻好6格肥沃耕地，实习农夫阿明也已到岗帮着照料农田。先种下防风草并浇水，再去东边村广场的【星谷招募酒馆】拆开火漆招募函，招揽跨时代名士替你打理大庄园吧！随信附上一点开荒木石与启动心意。',
      rewardGold: 80,
      rewardItems: [
        { itemId: 'wood', count: 12 },
        { itemId: 'stone', count: 8 },
      ],
      read: false,
    },
  ];
}

export function createInitialState() {
  const map = createInitialMap();
  const starterWorker = createStarterWorker();
  const spawn = map.playerSpawn || { tx: 6, ty: 6, facing: 'down' };

  return {
    version: 2,
    mapLayoutVersion: MAP_LAYOUT_VERSION,
    day: 1,
    seasonIndex: 0,
    season: SEASONS[0],
    year: 1,
    timeMinutes: DAY_START_MIN,
    weather: 'sunny',
    tomorrowWeather: rollWeatherForSeason('spring'),
    paused: false,
    timeScale: 1,

    gold: STARTER_GOLD,
    totalEarned: 0,
    dayEarnings: createEmptyDayEarnings(),
    stats: {
      cropsHarvested: 0,
      fishCaught: 0,
      packsOpened: 0,
      buildingsBuilt: 0,
      daysPlayed: 1,
      giftsGiven: 0,
    },

    player: {
      x: spawn.tx + 0.5,
      y: spawn.ty + 0.5,
      vx: 0,
      vy: 0,
      facing: spawn.facing || 'down',
      walkFrame: 0,
      energy: BASE_MAX_ENERGY,
      maxEnergy: BASE_MAX_ENERGY,
      selectedSlot: 0,
      toolTiers: {
        hoe: 0,
        watering_can: 0,
        scythe: 0,
        axe: 0,
        pickaxe: 0,
        fishing_rod: 0,
      },
      waterLevel: TOOL_TIERS[0].waterCap,
      waterMax: TOOL_TIERS[0].waterCap,
      actionTimer: 0,
      actionDuration: 0.28,
      actionTool: null,
      actionTarget: null,
      moveTarget: null,
      skills: {
        farmingXp: 0,
        farmingLevel: 1,
        fishingXp: 0,
        fishingLevel: 1,
      },
    },

    inventory: createStarterInventory(),
    map,
    buildings: [],
    animals: [],
    shippingBin: [],
    pendingOvernightSummary: null,
    villagers: createInitialVillagers(),

    gacha: {
      pitySR: 0,
      pitySSR: 0,
      totalPulls: 0,
      totalOpened: 0,
      level: 1,
      exp: 0,
      legacyPoints: 0,
      favorites: [],
      packsInventory: {
        meadow_pack: 2,
        harvest_five_pack: 0,
        artisan_seal_pack: 0,
        legend_crest_pack: 0,
      },
      trophies: {},
      pendingExpToasts: [],
      bestSpecimens: {
        [starterWorker.workerId]: {
          stats: { ...(WORKER_MAP[starterWorker.workerId]?.stats || { frm: 42, crf: 24, fsh: 22, biz: 20, lck: 26 }) },
          score: 68,
          isFoil: false,
          serialNo: 'NO. 001-0001',
          wish: STATION_WISHES.farm[0],
          caughtLabel: '第1年 春季·第1日',
        },
      },
      codex: {
        [starterWorker.workerId]: {
          obtained: true,
          count: 1,
          maxStars: 1,
        },
      },
    },
    workers: [starterWorker],
    activeCombos: [],

    fishing: createIdleFishingState(),
    placement: null,

    bundles: createInitialBundles(),
    unlocks: {},
    mail: createInitialMail(),
    fx: createEmptyFx(),

    _nextUid: 2,
  };
}

function deepCloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function serializeState(state) {
  if (!state) return null;
  const plain = {
    version: 2,
    mapLayoutVersion: state.mapLayoutVersion || MAP_LAYOUT_VERSION,
    day: state.day,
    seasonIndex: state.seasonIndex,
    season: state.season,
    year: state.year,
    timeMinutes: state.timeMinutes,
    weather: state.weather,
    tomorrowWeather: state.tomorrowWeather,
    paused: false,
    timeScale: state.timeScale || 1,

    gold: state.gold,
    totalEarned: state.totalEarned,
    dayEarnings: { ...state.dayEarnings },
    stats: { ...state.stats },

    player: {
      x: state.player.x,
      y: state.player.y,
      vx: 0,
      vy: 0,
      facing: state.player.facing,
      walkFrame: 0,
      energy: state.player.energy,
      maxEnergy: state.player.maxEnergy,
      selectedSlot: state.player.selectedSlot,
      toolTiers: { ...state.player.toolTiers },
      waterLevel: state.player.waterLevel,
      waterMax: state.player.waterMax,
      actionTimer: 0,
      actionDuration: state.player.actionDuration || 0.28,
      actionTool: null,
      actionTarget: null,
      moveTarget: null,
      skills: { ...state.player.skills },
    },

    inventory: state.inventory.map((slot) =>
      slot ? { itemId: slot.itemId, count: slot.count, quality: slot.quality || 0 } : null
    ),

    map: {
      width: state.map.width,
      height: state.map.height,
      ground: deepCloneJson(state.map.ground),
      variant: deepCloneJson(state.map.variant),
      soil: deepCloneJson(state.map.soil),
      objects: deepCloneJson(state.map.objects),
    },

    buildings: deepCloneJson(state.buildings || []),
    animals: deepCloneJson(state.animals || []),
    shippingBin: deepCloneJson(state.shippingBin || []),
    pendingOvernightSummary: state.pendingOvernightSummary
      ? deepCloneJson(state.pendingOvernightSummary)
      : null,
    villagers: deepCloneJson(state.villagers || []),

    gacha: deepCloneJson(state.gacha),
    workers: (state.workers || []).map((w) => ({
      uid: w.uid,
      workerId: w.workerId,
      stars: w.stars,
      level: w.level,
      xp: w.xp,
      station: w.station,
      stamina: w.stamina,
      maxStamina: w.maxStamina,
      mood: w.mood,
      x: w.x,
      y: w.y,
      targetX: w.targetX,
      targetY: w.targetY,
      facing: w.facing,
      walkFrame: 0,
      aiState: w.aiState === 'resting' ? 'resting' : 'idle',
      workTimer: 1.0,
      bubbleText: '',
      bubbleTimer: 0,
      totalEarned: w.totalEarned || 0,
      todayEarned: w.todayEarned || 0,
    })),
    activeCombos: [...(state.activeCombos || [])],

    bundles: deepCloneJson(state.bundles || {}),
    unlocks: { ...(state.unlocks || {}) },
    mail: deepCloneJson(state.mail || []),
    _nextUid: state._nextUid || 2,
  };
  return plain;
}

export function deserializeState(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== 2) return null;
  if (!raw.player || !raw.map || !Array.isArray(raw.inventory)) return null;

  const fresh = createInitialState();

  try {
    const seasonIndex = Number.isInteger(raw.seasonIndex)
      ? ((raw.seasonIndex % SEASONS.length) + SEASONS.length) % SEASONS.length
      : 0;
    const season = SEASONS[seasonIndex];

    // Validate map dimensions
    if (
      !Array.isArray(raw.map.ground) ||
      raw.map.ground.length !== fresh.map.height ||
      !Array.isArray(raw.map.ground[0]) ||
      raw.map.ground[0].length !== fresh.map.width
    ) {
      return null;
    }

    // Reconstruct inventory cleanly
    const inventory = new Array(INVENTORY_SIZE).fill(null);
    for (let i = 0; i < Math.min(INVENTORY_SIZE, raw.inventory.length); i++) {
      const slot = raw.inventory[i];
      if (slot && typeof slot.itemId === 'string' && ITEMS[slot.itemId] && slot.count > 0) {
        inventory[i] = {
          itemId: slot.itemId,
          count: Math.floor(slot.count),
          quality: Math.min(2, Math.max(0, Math.floor(slot.quality || 0))),
        };
      }
    }

    // Merge villagers ensuring all 6 exist
    const rawVillagerMap = new Map((raw.villagers || []).map((v) => [v.id, v]));
    const villagers = fresh.villagers.map((fv) => {
      const rv = rawVillagerMap.get(fv.id);
      if (!rv) return fv;
      const hp = Math.max(0, Math.min(500, Number(rv.heartPoints) || 0));
      return {
        ...fv,
        x: Number.isFinite(rv.x) ? rv.x : fv.x,
        y: Number.isFinite(rv.y) ? rv.y : fv.y,
        facing: rv.facing || fv.facing,
        walkFrame: 0,
        heartPoints: hp,
        hearts: Math.min(5, Math.floor(hp / 100)),
        talkedToday: !!rv.talkedToday,
        giftedToday: !!rv.giftedToday,
      };
    });

    // Merge bundles ensuring all 4 exist
    const bundles = createInitialBundles();
    if (raw.bundles && typeof raw.bundles === 'object') {
      for (const b of BUNDLES) {
        if (raw.bundles[b.id]) {
          bundles[b.id] = {
            submitted: { ...(raw.bundles[b.id].submitted || {}) },
            completed: !!raw.bundles[b.id].completed,
          };
        }
      }
    }

    // Validate workers
    const workers = Array.isArray(raw.workers)
      ? raw.workers
          .filter((w) => w && WORKER_MAP[w.workerId])
          .map((w, idx) => ({
            uid: w.uid || `wk_${idx + 1}`,
            workerId: w.workerId,
            stars: Math.min(5, Math.max(1, Math.floor(w.stars || 1))),
            level: Math.max(1, Math.floor(w.level || 1)),
            xp: Math.max(0, Number(w.xp) || 0),
            station: w.station || 'idle',
            stamina: Math.max(0, Math.min(w.maxStamina || 100, Number(w.stamina ?? 100))),
            maxStamina: Math.max(100, Number(w.maxStamina) || 100),
            mood: Math.max(0, Math.min(100, Number(w.mood ?? 100))),
            x: Number.isFinite(w.x) ? w.x : 7.5,
            y: Number.isFinite(w.y) ? w.y : 10.5,
            targetX: Number.isFinite(w.targetX) ? w.targetX : 7.5,
            targetY: Number.isFinite(w.targetY) ? w.targetY : 10.5,
            facing: w.facing || 'down',
            walkFrame: 0,
            aiState: w.aiState === 'resting' ? 'resting' : 'idle',
            workTimer: 1.0,
            bubbleText: '',
            bubbleTimer: 0,
            totalEarned: Math.max(0, Number(w.totalEarned) || 0),
            todayEarned: Math.max(0, Number(w.todayEarned) || 0),
          }))
      : fresh.workers;

    const toolTiers = {
      ...fresh.player.toolTiers,
      ...(raw.player.toolTiers || {}),
    };
    const waterTier = Math.min(3, Math.max(0, toolTiers.watering_can || 0));
    const waterMax = TOOL_TIERS[waterTier].waterCap;

    const buildings = Array.isArray(raw.buildings) ? deepCloneJson(raw.buildings) : [];
    const animals = Array.isArray(raw.animals) ? deepCloneJson(raw.animals) : [];
    const needsMapMigration = raw.mapLayoutVersion !== MAP_LAYOUT_VERSION;

    let migratedGround = deepCloneJson(raw.map.ground);
    let migratedVariant = Array.isArray(raw.map.variant)
      ? deepCloneJson(raw.map.variant)
      : fresh.map.variant;
    let migratedSoil = raw.map.soil && typeof raw.map.soil === 'object'
      ? deepCloneJson(raw.map.soil)
      : {};
    let migratedObjects = raw.map.objects && typeof raw.map.objects === 'object'
      ? deepCloneJson(raw.map.objects)
      : {};

    let playerX = Number.isFinite(raw.player.x) ? raw.player.x : fresh.player.x;
    let playerY = Number.isFinite(raw.player.y) ? raw.player.y : fresh.player.y;
    let playerFacing = raw.player.facing || 'down';

    if (needsMapMigration) {
      migratedGround = fresh.map.ground;
      migratedVariant = fresh.map.variant;

      const blockedStructTiles = new Set();
      for (const s of fresh.map.staticStructures) {
        for (let dy = 0; dy < s.h; dy++) {
          for (let dx = 0; dx < s.w; dx++) {
            blockedStructTiles.add(tileKey(s.tx + dx, s.ty + dy));
          }
        }
      }
      const buildingTiles = new Set();
      for (const b of buildings) {
        const bw = b.w || 1;
        const bh = b.h || 1;
        for (let dy = 0; dy < bh; dy++) {
          for (let dx = 0; dx < bw; dx++) {
            buildingTiles.add(tileKey(b.tx + dx, b.ty + dy));
          }
        }
      }

      const isWaterOrSpan = (g) =>
        g === TILE_TYPE.WATER || g === TILE_TYPE.BRIDGE || g === TILE_TYPE.PIER;

      // Filter saved soil/crops against new organic ground & structures
      const cleanSoil = {};
      for (const [k, s] of Object.entries(migratedSoil)) {
        const { tx, ty } = parseTileKey(k);
        if (!inBounds(tx, ty)) continue;
        const g = migratedGround[ty][tx];
        if (isWaterOrSpan(g) || g === TILE_TYPE.COBBLESTONE) continue;
        if (blockedStructTiles.has(k) || buildingTiles.has(k)) continue;
        cleanSoil[k] = s;
      }
      migratedSoil = cleanSoil;

      // Keep player machines, player-crafted lanterns & valid non-tree debris; replace old trees & street lanterns
      const cleanObjects = {};
      for (const [k, obj] of Object.entries(migratedObjects)) {
        if (!obj || typeof obj !== 'object') continue;
        if (obj.type === 'tree') continue;
        if (obj.type === 'lantern' && obj.permanent) continue;
        const { tx, ty } = parseTileKey(k);
        if (!inBounds(tx, ty)) continue;
        const g = migratedGround[ty][tx];
        if (isWaterOrSpan(g)) continue;
        if (blockedStructTiles.has(k) || buildingTiles.has(k)) continue;
        cleanObjects[k] = obj;
      }

      // Inject fresh staggered 4-season Cherry/Pine/Oak groves & street lanterns on free tiles
      for (const [k, obj] of Object.entries(fresh.map.objects)) {
        if (obj.type !== 'tree' && obj.type !== 'lantern') continue;
        if (cleanObjects[k] || buildingTiles.has(k) || blockedStructTiles.has(k) || migratedSoil[k]) {
          continue;
        }
        cleanObjects[k] = deepCloneJson(obj);
      }
      migratedObjects = cleanObjects;

      // Ensure player spawn isn't trapped by new water/trees/lanterns
      const isPosBlocked = (x, y) => {
        const minTx = Math.floor(x - 0.27);
        const maxTx = Math.floor(x + 0.27);
        const minTy = Math.floor(y - 0.21);
        const maxTy = Math.floor(y + 0.21);
        for (let ty = minTy; ty <= maxTy; ty++) {
          for (let tx = minTx; tx <= maxTx; tx++) {
            if (!inBounds(tx, ty)) return true;
            if (migratedGround[ty][tx] === TILE_TYPE.WATER) return true;
            const k = tileKey(tx, ty);
            if (blockedStructTiles.has(k) || buildingTiles.has(k)) return true;
            const o = migratedObjects[k];
            if (o && MIGRATION_SOLID_TYPES.has(o.type)) return true;
          }
        }
        return false;
      };

      if (isPosBlocked(playerX, playerY)) {
        const sp = fresh.map.playerSpawn || { tx: 6, ty: 6, facing: 'down' };
        playerX = sp.tx + 0.5;
        playerY = sp.ty + 0.5;
        playerFacing = sp.facing || 'down';
      }

      // Nudge any worker/animal off water tiles if the curved creek/pond shifted under them
      for (const w of workers) {
        const wx = Math.floor(w.x);
        const wy = Math.floor(w.y);
        if (!inBounds(wx, wy) || migratedGround[wy][wx] === TILE_TYPE.WATER) {
          w.x = 7.5;
          w.y = 10.5;
          w.targetX = 7.5;
          w.targetY = 10.5;
        }
      }
      for (const a of animals) {
        const ax = Math.floor(a.x);
        const ay = Math.floor(a.y);
        if (!inBounds(ax, ay) || migratedGround[ay][ax] === TILE_TYPE.WATER) {
          a.x = 15.5;
          a.y = 11.5;
          a.targetX = 15.5;
          a.targetY = 11.5;
        }
      }
    }

    const state = {
      ...fresh,
      version: 2,
      mapLayoutVersion: MAP_LAYOUT_VERSION,
      day: Math.max(1, Math.min(14, Math.floor(raw.day || 1))),
      seasonIndex,
      season,
      year: Math.max(1, Math.floor(raw.year || 1)),
      timeMinutes: Math.max(DAY_START_MIN, Math.min(1440, Number(raw.timeMinutes) || DAY_START_MIN)),
      weather: raw.weather || 'sunny',
      tomorrowWeather: raw.tomorrowWeather || rollWeatherForSeason(season),
      paused: false,
      timeScale: raw.timeScale === 2 ? 2 : 1,

      gold: Math.max(0, Math.floor(Number(raw.gold) || 0)),
      totalEarned: Math.max(0, Math.floor(Number(raw.totalEarned) || 0)),
      dayEarnings: { ...createEmptyDayEarnings(), ...(raw.dayEarnings || {}) },
      stats: { ...fresh.stats, ...(raw.stats || {}) },

      player: {
        ...fresh.player,
        x: playerX,
        y: playerY,
        vx: 0,
        vy: 0,
        facing: playerFacing,
        walkFrame: 0,
        energy: Math.max(0, Number(raw.player.energy ?? BASE_MAX_ENERGY)),
        maxEnergy: Math.max(BASE_MAX_ENERGY, Number(raw.player.maxEnergy) || BASE_MAX_ENERGY),
        selectedSlot: Math.max(0, Math.min(HOTBAR_SIZE - 1, Math.floor(raw.player.selectedSlot || 0))),
        toolTiers,
        waterLevel: Math.max(0, Math.min(waterMax, Math.floor(raw.player.waterLevel ?? waterMax))),
        waterMax,
        actionTimer: 0,
        actionDuration: 0.28,
        actionTool: null,
        actionTarget: null,
        moveTarget: null,
        skills: { ...fresh.player.skills, ...(raw.player.skills || {}) },
      },

      inventory,
      map: {
        ...fresh.map,
        ground: migratedGround,
        variant: migratedVariant,
        soil: migratedSoil,
        objects: migratedObjects,
      },

      buildings,
      animals,
      shippingBin: Array.isArray(raw.shippingBin) ? deepCloneJson(raw.shippingBin) : [],
      pendingOvernightSummary: raw.pendingOvernightSummary
        ? deepCloneJson(raw.pendingOvernightSummary)
        : null,
      villagers,

      gacha: {
        pitySR: Math.max(0, Math.floor(raw.gacha?.pitySR || 0)),
        pitySSR: Math.max(0, Math.floor(raw.gacha?.pitySSR || 0)),
        totalPulls: Math.max(0, Math.floor(raw.gacha?.totalPulls || 0)),
        totalOpened: Math.max(0, Math.floor(raw.gacha?.totalOpened ?? raw.stats?.packsOpened ?? 0)),
        level: Math.max(1, Math.floor(raw.gacha?.level || 1)),
        exp: Math.max(0, Math.floor(raw.gacha?.exp || 0)),
        legacyPoints: Math.max(0, Math.floor(raw.gacha?.legacyPoints || 0)),
        favorites: Array.isArray(raw.gacha?.favorites)
          ? [...new Set(raw.gacha.favorites.filter((id) => typeof id === 'string' && WORKER_MAP[id]))]
          : [],
        packsInventory: raw.gacha?.packsInventory && typeof raw.gacha.packsInventory === 'object'
          ? {
              meadow_pack: Math.max(0, Math.floor(raw.gacha.packsInventory.meadow_pack || 0)),
              harvest_five_pack: Math.max(0, Math.floor(raw.gacha.packsInventory.harvest_five_pack || 0)),
              artisan_seal_pack: Math.max(0, Math.floor(raw.gacha.packsInventory.artisan_seal_pack || 0)),
              legend_crest_pack: Math.max(0, Math.floor(raw.gacha.packsInventory.legend_crest_pack || 0)),
            }
          : {
              meadow_pack: 2,
              harvest_five_pack: 0,
              artisan_seal_pack: 0,
              legend_crest_pack: 0,
            },
        trophies: raw.gacha?.trophies && typeof raw.gacha.trophies === 'object'
          ? deepCloneJson(raw.gacha.trophies)
          : {},
        pendingExpToasts: Array.isArray(raw.gacha?.pendingExpToasts)
          ? deepCloneJson(raw.gacha.pendingExpToasts.slice(0, 24))
          : [],
        bestSpecimens: raw.gacha?.bestSpecimens && typeof raw.gacha.bestSpecimens === 'object'
          ? deepCloneJson(raw.gacha.bestSpecimens)
          : fresh.gacha.bestSpecimens,
        codex: raw.gacha?.codex && typeof raw.gacha.codex === 'object'
          ? deepCloneJson(raw.gacha.codex)
          : fresh.gacha.codex,
      },
      workers: workers.length > 0 ? workers : fresh.workers,
      activeCombos: Array.isArray(raw.activeCombos) ? [...raw.activeCombos] : [],

      fishing: createIdleFishingState(),
      placement: null,

      bundles,
      unlocks: raw.unlocks && typeof raw.unlocks === 'object' ? { ...raw.unlocks } : {},
      mail: Array.isArray(raw.mail) ? deepCloneJson(raw.mail) : fresh.mail,
      fx: createEmptyFx(),

      _nextUid: Math.max(workers.length + 2, Math.floor(raw._nextUid || 2)),
    };

    return state;
  } catch {
    return null;
  }
}
