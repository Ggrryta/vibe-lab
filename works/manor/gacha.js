// 世界名人确定性抽卡引擎（100% 抽取 50 位跨时代世界名人 + 专属词条 + 分享码编码/解码）
import { PACKS, RARITIES, TRAITS, WISH_TEMPLATES } from './data.js';
import { CELEBRITIES, CELEBRITY_TRAITS } from './celebrities.js';
import { JOBS, getJobAffinity, getJobInfo } from './jobs.js';

export const POPULATION_POOL = 50;
const RARITY_ORDER = ['N', 'R', 'SR', 'SSR', 'UR'];

function hashSeed(id, salt = 0) {
  let h = (id % 2147483647) ^ (salt * 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function encodeShareCode(personId, age, forcedRarity = null) {
  const rIdx = forcedRarity ? Math.max(0, RARITY_ORDER.indexOf(forcedRarity)) : 0;
  const idStr = Math.max(1, Math.floor(personId)).toString(36).toUpperCase();
  const ageStr = Math.max(16, Math.min(80, Math.floor(age))).toString(36).toUpperCase().padStart(2, '0');
  return `MW-${rIdx}${idStr}-${ageStr}`;
}

export function decodeShareCode(raw) {
  const clean = (raw || '').trim().toUpperCase();
  const match = clean.match(/^MW-([0-4])([0-9A-Z]+)-([0-9A-Z]{2})$/);
  if (!match) return null;
  const rIdx = parseInt(match[1], 10);
  const personId = parseInt(match[2], 36);
  const age = parseInt(match[3], 36);
  if (!Number.isFinite(personId) || personId < 1 || personId > POPULATION_POOL) return null;
  return {
    personId,
    age: Math.max(18, Math.min(75, age)),
    forcedRarity: RARITY_ORDER[rIdx] || 'N',
  };
}

export function formatPersonId(id) {
  return `NO.${String(Math.floor(id)).padStart(3, '0')}`;
}

function computePercentile(stats, rarity) {
  const tierLabels = { N: '民间奇才', R: '历史名士', SR: '文化名家', SSR: '时代巨擘', UR: '传奇群星' };
  const vals = Object.values(stats);
  const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 60;
  return `${tierLabels[rarity] || '名士'} · 综评 ${avg}`;
}

// 根据名人 ID 生成完整打工人角色对象（若传入任意旧编号，则确定性映射到 50 位世界名人之一）
export function generateWorkerById(personId, forcedRarity = null, forcedAge = null) {
  let celeb = CELEBRITIES.find((c) => c.id === personId);
  if (!celeb) {
    const pool = forcedRarity
      ? CELEBRITIES.filter((c) => c.rarity === forcedRarity)
      : CELEBRITIES;
    const list = pool.length > 0 ? pool : CELEBRITIES;
    celeb = list[Math.abs(Math.floor(personId)) % list.length];
  }

  const rng = createRng(hashSeed(celeb.id, 77));
  const age = forcedAge || celeb.age;
  const wish = WISH_TEMPLATES[Math.floor(rng() * WISH_TEMPLATES.length)];

  // 任期/退休年龄上限：基础可干 24~38 年（配合 20s/月，从容培养，不轻易离开）
  const staBonus = Math.floor((celeb.stats.sta || 60) / 10);
  const longevityTraitBonus =
    celeb.traitIds.includes('medical_care') || celeb.traitIds.includes('tao_wuwei') ? 10 : 0;
  const maxAge = age + 24 + staBonus + longevityTraitBonus + Math.floor(Math.random() * 6);

  return {
    uid: `celeb_${celeb.id}_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`,
    personId: celeb.id,
    isCelebrity: true,
    isLegendary: celeb.rarity === 'UR' || celeb.rarity === 'SSR',
    name: celeb.name,
    era: celeb.era,
    origin: celeb.origin,
    startAge: age,
    age,
    maxAge,
    rarity: celeb.rarity,
    stats: { ...celeb.stats },
    traitIds: [...celeb.traitIds],
    quips: [...(celeb.quips || [])],
    wish: { ...wish, progress: 0, fulfilled: false },
    palette: { ...celeb.palette },
    percentile: computePercentile(celeb.stats, celeb.rarity),
    shareCode: encodeShareCode(celeb.id, age, celeb.rarity),
    // 经营状态
    assignedBuildingId: null,
    stamina: 100,
    mood: 100,
    totalEarned: 0,
    cyclesWorked: 0,
    level: 1,
    exp: 0,
    // 职业系统状态
    jobId: 'apprentice',
    jobLevels: { apprentice: 1 },
    jobExp: { apprentice: 0 },
    masteredJobs: [],
  };
}

// 计算单名打工人每月吃的饭钱（受工作量、词条、职业精通被动、以及职业不适应减益影响！）
export function getWorkerMonthlyFood(worker, buildingDef = null) {
  const baseByRarity = { N: 6, R: 10, SR: 16, SSR: 25, UR: 36 };
  let food = baseByRarity[worker.rarity] || 8;
  // 在岗干活按工作量（设施体力消耗）增加饭量
  if (buildingDef) {
    const workloadMult = 1.3 + (buildingDef.staminaDrain || 8) / 28;
    food *= workloadMult;
  }
  // 卷王/急行军饭量更大，养生/无为吃得清淡
  if (worker.traitIds?.includes('involution') || worker.traitIds?.includes('waterloo_charge')) {
    food *= 1.25;
  }
  if (worker.traitIds?.includes('tao_wuwei') || worker.traitIds?.includes('medical_care')) {
    food *= 0.8;
  }
  // 已精通职业的省粮被动（如农夫/大管家满级）
  for (const mId of worker.masteredJobs || []) {
    const mFood = JOBS[mId]?.mastery?.foodMult;
    if (mFood) food *= mFood;
  }
  // 名人当前职业减益（如秦始皇干粗活多吃 30%）
  const aff = getJobAffinity(worker, worker.jobId);
  if (aff.foodMult) food *= aff.foodMult;

  return Math.max(4, Math.round(food));
}

// 计算大牌名人的月薪（N/R 只管饭不要薪水；SR/SSR/UR 大佬每月领薪，高阶职业再涨薪！）
export function getWorkerMonthlyWage(worker) {
  const wageByRarity = { N: 0, R: 0, SR: 16, SSR: 45, UR: 105 };
  let wage = wageByRarity[worker.rarity] || 0;
  if (wage > 0) {
    const job = getJobInfo(worker.jobId);
    if (job.tier === 'advanced' || job.tier === 'hidden') {
      wage *= 1.25;
    }
  }
  return Math.round(wage);
}

// 动态身价估值：刚抽出的裸卡卖价低于卡包成本（杜绝买包卖卡刷钱），但经过转职/精通/创收培养后可溢价转会！
export function evaluateWorkerPrice(worker) {
  const baseByRarity = { N: 8, R: 18, SR: 45, SSR: 120, UR: 280 };
  const base = baseByRarity[worker.rarity] || 15;

  // 1. 六维平均能力加成
  const vals = Object.values(worker.stats || {});
  const avgStat = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 60;
  const statMult = 0.7 + (avgStat / 100) * 0.65;

  // 2. 词条数量与愿望加成
  const traitMult = 1 + Math.max(0, (worker.traitIds?.length || 1) - 1) * 0.14;
  const wishMult = worker.wish?.fulfilled ? 1.25 : 1.0;

  // 3. 职业品阶 + 精通职业数量身价倍增（支持“青训培养卖人流”！）
  const curJob = getJobInfo(worker.jobId);
  const jobMult = (curJob.priceMult || 1.0) * (1 + (worker.masteredJobs?.length || 0) * 0.25);

  // 4. 剩余任期系数（壮年溢价，临近退休折价）
  const startAge = worker.startAge ?? Math.max(18, (worker.age || 30) - 5);
  const maxAge = worker.maxAge ?? (startAge + 28);
  const totalSpan = Math.max(1, maxAge - startAge);
  const leftYears = Math.max(0, maxAge - (worker.age || startAge));
  const lifeRatio = Math.max(0, Math.min(1, leftYears / totalSpan));
  const lifeMult = 0.35 + lifeRatio * 0.65;

  // 5. 历史创收履历加成（最高 +60%，真正奖励“养熟再转会”）
  const trackBonus = 1 + Math.min(0.6, (worker.totalEarned || 0) / 3000);

  return Math.max(10, Math.round(base * statMult * traitMult * wishMult * jobMult * lifeMult * trackBonus));
}

function rollRarity(weights) {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const key of RARITY_ORDER) {
    r -= weights[key] || 0;
    if (r <= 0) return key;
  }
  return 'N';
}

// 开一包世界名人卡（100% 出名人，带保底机制）
export function openPack(packId) {
  const pack = PACKS.find((p) => p.id === packId) || PACKS[0];
  const results = [];
  let bestIdx = 0;

  for (let i = 0; i < pack.count; i++) {
    let tier = rollRarity(pack.weights);
    if (i === pack.count - 1 && pack.guarantee) {
      const gIdx = RARITY_ORDER.indexOf(pack.guarantee);
      if (bestIdx < gIdx && RARITY_ORDER.indexOf(tier) < gIdx) {
        tier = pack.guarantee;
      }
    }
    bestIdx = Math.max(bestIdx, RARITY_ORDER.indexOf(tier));

    const pool = CELEBRITIES.filter((c) => c.rarity === tier);
    const pick = pool[Math.floor(Math.random() * pool.length)] || CELEBRITIES[0];
    results.push(generateWorkerById(pick.id, pick.rarity));
  }

  return results;
}

export function getTraitById(id) {
  return CELEBRITY_TRAITS[id] || TRAITS.find((t) => t.id === id) || null;
}

export function getRarityInfo(key) {
  return RARITIES[key] || RARITIES.N;
}

export function getTotalCelebrityCount() {
  return CELEBRITIES.length;
}
