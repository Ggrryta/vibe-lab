// 庄园职业系统：6大基础职业 + 4大高阶转职 + 满级精通永久被动 + 名人专属职业增益/减益（Buff & Debuff）

export const MAX_JOB_LEVEL = 5;
export const JOB_EXP_PER_LEVEL = [0, 4, 9, 16, 25]; // Lv.1->2 需4次结算，Lv.4->5 累计25次

export const JOBS = {
  apprentice: {
    id: 'apprentice',
    name: '见习打工人',
    icon: '🧢',
    tier: 'starter',
    cost: 0,
    desc: '刚入园的新手身份，快转职成正式职业解锁强力加成与精通被动！',
    effects: {},
    masteryDesc: '无精通被动（建议尽快转职）',
    priceMult: 1.0,
  },

  // === 6 大基础职业 ===
  farmer: {
    id: 'farmer',
    name: '田园农夫',
    icon: '🌾',
    tier: 'basic',
    cost: 80,
    desc: '麦田/果园产出 +25%，干农活如鱼得水。',
    effects: { favCategories: ['farm'], favGoldMult: 1.25 },
    mastery: { statKey: 'frm', statBonus: 8, foodMult: 0.90 },
    masteryDesc: '永久农耕 +8、月伙食 -10%',
    priceMult: 1.12,
  },
  artisan: {
    id: 'artisan',
    name: '匠心工匠',
    icon: '⚒️',
    tier: 'basic',
    cost: 80,
    desc: '磨坊/烘焙坊/铁匠铺产出 +25%，手艺活专精。',
    effects: { favCategories: ['craft', 'industry'], favGoldMult: 1.25 },
    mastery: { statKey: 'crf', statBonus: 8, critChance: 0.08 },
    masteryDesc: '永久手艺 +8、暴击率 +8%',
    priceMult: 1.12,
  },
  miner: {
    id: 'miner',
    name: '矿脉矿工',
    icon: '⛏️',
    tier: 'basic',
    cost: 90,
    desc: 'KPI矿坑产出 +35%，体力消耗 -20%。',
    effects: { favCategories: ['industry'], favGoldMult: 1.35, staminaMult: 0.80 },
    mastery: { statKey: 'sta', statBonus: 10, maxAgeBonus: 3 },
    masteryDesc: '永久体力 +10、寿命上限 +3 年',
    priceMult: 1.14,
  },
  innkeeper: {
    id: 'innkeeper',
    name: '酒馆掌柜',
    icon: '☕',
    tier: 'basic',
    cost: 90,
    desc: '咖啡馆/酒馆产出 +30%，每次干活额外 +4 声望。',
    effects: { favCategories: ['rest'], favGoldMult: 1.30, repBonus: 4 },
    mastery: { statKey: 'biz', statBonus: 6, repBonus: 3 },
    masteryDesc: '永久商才 +6、结算声望 +3',
    priceMult: 1.14,
  },
  steward: {
    id: 'steward',
    name: '庄园大管家',
    icon: '💼',
    tier: 'basic',
    cost: 100,
    desc: '全设施稳健产出 +22%，统筹全局的好手。',
    effects: { goldMult: 1.22 },
    mastery: { statKey: 'biz', statBonus: 8, foodMult: 0.82 },
    masteryDesc: '永久商才 +8、月伙食 -18%',
    priceMult: 1.16,
  },
  slacker: {
    id: 'slacker',
    name: '摸鱼玄学家',
    icon: '🍀',
    tier: 'basic',
    cost: 80,
    desc: '摸鱼捡私房钱概率 +15%，暴击率 +10%。',
    effects: { slackChance: 0.15, slackBonus: 2.0, critChance: 0.10 },
    mastery: { statKey: 'lck', statBonus: 10, critMultBonus: 0.35 },
    masteryDesc: '永久运气 +10、暴击倍率 +0.35x',
    priceMult: 1.12,
  },

  // === 4 大高阶王牌职业 ===
  agro_tycoon: {
    id: 'agro_tycoon',
    name: '农业大亨',
    icon: '👑',
    tier: 'advanced',
    cost: 320,
    requires: ['farmer', 'steward'],
    desc: '麦田/果园产出 +60%、全暴击 +15%，身价暴涨！',
    effects: { favCategories: ['farm'], favGoldMult: 1.60, goldMult: 1.15, critChance: 0.15 },
    mastery: { statKey: 'frm', statBonus: 12, maxAgeBonus: 3 },
    masteryDesc: '永久农耕 +12、寿命上限 +3 年',
    priceMult: 1.48,
  },
  industry_titan: {
    id: 'industry_titan',
    name: '工业巨擘',
    icon: '🔥',
    tier: 'advanced',
    cost: 340,
    requires: ['artisan', 'miner'],
    desc: '矿坑/铁匠铺/磨坊产出 +65%，体力消耗 -25%！',
    effects: { favCategories: ['craft', 'industry'], favGoldMult: 1.65, staminaMult: 0.75 },
    mastery: { statKey: 'crf', statBonus: 12, maxAgeBonus: 3 },
    masteryDesc: '永久手艺 +12、寿命上限 +3 年',
    priceMult: 1.52,
  },
  culture_godfather: {
    id: 'culture_godfather',
    name: '文艺教父',
    icon: '🎭',
    tier: 'advanced',
    cost: 320,
    requires: ['innkeeper', 'slacker'],
    desc: '每次结算声望 +12，摸鱼捡钱 3 倍暴击！',
    effects: { repBonus: 12, slackChance: 0.22, slackBonus: 3.0, goldMult: 1.20 },
    mastery: { statKey: 'lck', statBonus: 12, repBonus: 6 },
    masteryDesc: '永久运气 +12、结算声望 +6',
    priceMult: 1.46,
  },
  manor_deity: {
    id: 'manor_deity',
    name: '庄园之神',
    icon: '✨',
    tier: 'hidden',
    cost: 600,
    requiresAnyBasic: 3,
    desc: '全设施产出 +75%、速度 +25%、身价 ×1.85！',
    effects: { goldMult: 1.75, speedMult: 1.25, repBonus: 8 },
    mastery: { statKey: 'biz', statBonus: 15, maxAgeBonus: 6 },
    masteryDesc: '永久商才 +15、寿命上限 +6 年',
    priceMult: 1.85,
  },
};

export const BASIC_JOB_IDS = ['farmer', 'artisan', 'miner', 'innkeeper', 'steward', 'slacker'];
export const ADVANCED_JOB_IDS = ['agro_tycoon', 'industry_titan', 'culture_godfather', 'manor_deity'];

// 精选名人专属职业相性（精确到 ID：天命绝配 Buff + 水土不服 Debuff！）
const CELEBRITY_AFFINITY_OVERRIDES = {
  // 爱因斯坦
  1: {
    buff: { jobs: ['artisan', 'industry_titan', 'slacker'], label: '相对论灵感', desc: '产出 +35%、职业升级 ×1.5', goldMult: 1.35, expMult: 1.5 },
    debuff: { jobs: ['miner'], label: '脑力派下矿', desc: '产出 -25%、体力消耗 +30%', goldMult: 0.75, staminaMult: 1.30 },
  },
  // 牛顿
  2: {
    buff: { jobs: ['farmer', 'agro_tycoon', 'artisan'], label: '苹果与力学', desc: '产出 +35%、暴击率 +12%', goldMult: 1.35, critChance: 0.12, expMult: 1.4 },
    debuff: { jobs: ['innkeeper'], label: '社恐科学家', desc: '不爱应酬：产出 -25%、声望 -2', goldMult: 0.75, repBonus: -2 },
  },
  // 袁隆平
  3: {
    buff: { jobs: ['farmer', 'agro_tycoon'], label: '天命农神', desc: '产出 +45%、职业升级 ×1.6', goldMult: 1.45, expMult: 1.6 },
    debuff: { jobs: ['slacker'], label: '根本闲不住', desc: '强行摸鱼反而不自在：产出 -25%', goldMult: 0.75 },
  },
  // 诸葛亮
  4: {
    buff: { jobs: ['steward', 'artisan', 'manor_deity'], label: '卧龙统筹', desc: '产出 +35%、声望 +5、升级 ×1.4', goldMult: 1.35, repBonus: 5, expMult: 1.4 },
    debuff: { jobs: ['miner'], label: '羽扇抡镐', desc: '体力消耗 +35%、产出 -20%', goldMult: 0.80, staminaMult: 1.35 },
  },
  // 达·芬奇
  5: {
    buff: { jobs: ['artisan', 'industry_titan', 'culture_godfather'], label: '全能巨匠', desc: '产出 +35%、升级 ×1.5', goldMult: 1.35, expMult: 1.5 },
    debuff: { jobs: ['steward'], label: '拖延症晚期', desc: '管账经常烂尾：速度 -20%', speedMult: 0.80, goldMult: 0.85 },
  },
  // 秦始皇
  6: {
    buff: { jobs: ['steward', 'manor_deity'], label: '千古一帝', desc: '统筹全园产出 +40%、声望 +6', goldMult: 1.40, repBonus: 6, expMult: 1.5 },
    debuff: { jobs: ['farmer', 'miner'], label: '天子干粗活', desc: '龙颜不悦：产出 -25%、饭量 +30%', goldMult: 0.75, foodMult: 1.30 },
  },
  // 武则天
  10: {
    buff: { jobs: ['steward', 'manor_deity'], label: '女皇御政', desc: '产出 +40%、声望 +6', goldMult: 1.40, repBonus: 6, expMult: 1.5 },
    debuff: { jobs: ['miner', 'farmer'], label: '凤驾下田', desc: '水土不服：产出 -25%、饭量 +25%', goldMult: 0.75, foodMult: 1.25 },
  },
  // 李白
  11: {
    buff: { jobs: ['innkeeper', 'culture_godfather', 'slacker'], label: '诗仙坐镇', desc: '酒馆/文艺产出 +40%、声望 +6', goldMult: 1.40, repBonus: 6, expMult: 1.5 },
    debuff: { jobs: ['miner', 'steward'], label: '文人算账头疼', desc: '产出 -25%、体力消耗 +30%', goldMult: 0.75, staminaMult: 1.30 },
  },
  // 马斯克
  13: {
    buff: { jobs: ['steward', 'industry_titan'], label: '硬核狂人', desc: '产出 +35%、速度 +20%', goldMult: 1.35, speedMult: 1.20, expMult: 1.4 },
    debuff: { jobs: ['farmer'], label: '火箭种地', desc: '过度设计：产出 -20%、饭量 +25%', goldMult: 0.80, foodMult: 1.25 },
  },
  // 巴菲特
  15: {
    buff: { jobs: ['steward', 'agro_tycoon'], label: '复利大师', desc: '产出 +35%、暴击率 +15%', goldMult: 1.35, critChance: 0.15, expMult: 1.4 },
    debuff: { jobs: ['miner', 'artisan'], label: '股神搬砖', desc: '体力消耗 +35%、产出 -25%', goldMult: 0.75, staminaMult: 1.35 },
  },
  // 鲁班
  18: {
    buff: { jobs: ['artisan', 'industry_titan'], label: '祖师显灵', desc: '产出 +45%、升级 ×1.6', goldMult: 1.45, expMult: 1.6 },
    debuff: { jobs: ['slacker'], label: '手痒想造东西', desc: '闲着难受：产出 -20%', goldMult: 0.80 },
  },
  // 老子
  26: {
    buff: { jobs: ['slacker', 'culture_godfather'], label: '无为天成', desc: '摸鱼暴击 +20%、产出 +30%', goldMult: 1.30, slackChance: 0.20, expMult: 1.5 },
    debuff: { jobs: ['miner'], label: '违背道法自然', desc: '速度 -25%、产出 -25%', speedMult: 0.75, goldMult: 0.75 },
  },
  // 陶渊明
  27: {
    buff: { jobs: ['farmer', 'agro_tycoon', 'slacker'], label: '归园田居', desc: '产出 +38%、省体力 20%', goldMult: 1.38, staminaMult: 0.80, expMult: 1.5 },
    debuff: { jobs: ['steward'], label: '不为五斗米折腰', desc: '讨厌管人：产出 -28%', goldMult: 0.72 },
  },
  // 包拯
  41: {
    buff: { jobs: ['steward', 'miner'], label: '铁面无私', desc: '产出 +35%、速度 +15%', goldMult: 1.35, speedMult: 1.15, expMult: 1.4 },
    debuff: { jobs: ['slacker'], label: '青天岂能摸鱼', desc: '极度抗拒：产出 -32%！', goldMult: 0.68 },
  },
  // 堂吉诃德
  45: {
    buff: { jobs: ['artisan', 'miner'], label: '骑士冲锋', desc: '磨坊/工坊斗志昂扬：产出 +35%', goldMult: 1.35, expMult: 1.4 },
    debuff: { jobs: ['steward'], label: '账本看成魔兽', desc: '管理混乱：产出 -25%', goldMult: 0.75 },
  },
};

// 获取某位名人对某个职业的契合度（返回 buff / debuff / neutral，确保 50 位名人人人都有明确增减益！）
export function getJobAffinity(worker, jobId) {
  if (!worker || !jobId || jobId === 'apprentice') {
    return { kind: 'neutral', tag: '', label: '见习阶段', desc: '' };
  }

  // 1. 优先命中名人专属定制彩蛋规则
  const custom = CELEBRITY_AFFINITY_OVERRIDES[worker.personId];
  if (custom) {
    if (custom.buff?.jobs.includes(jobId)) {
      return { kind: 'buff', tag: '🔥 天命绝配', ...custom.buff };
    }
    if (custom.debuff?.jobs.includes(jobId)) {
      return { kind: 'debuff', tag: '⚠️ 水土不服', ...custom.debuff };
    }
  }

  // 2. 其余名人按自身六维最高/最低属性智能派生专属职业相性！
  const s = worker.stats || { sta: 60, frm: 60, crf: 60, biz: 60, slk: 60, lck: 60 };
  const jobStatMap = {
    farmer: 'frm',
    agro_tycoon: 'frm',
    artisan: 'crf',
    industry_titan: 'crf',
    miner: 'sta',
    innkeeper: 'slk',
    culture_godfather: 'slk',
    steward: 'biz',
    slacker: 'lck',
    manor_deity: 'biz',
  };
  const key = jobStatMap[jobId] || 'biz';
  const entries = Object.entries(s).sort((a, b) => b[1] - a[1]);
  const topKey = entries[0]?.[0];
  const lowKey = entries[entries.length - 1]?.[0];

  if (key === topKey) {
    return {
      kind: 'buff',
      tag: '🔥 专业对口',
      label: '天赋异禀',
      desc: '最擅长领域：产出 +28%、升级 ×1.35',
      goldMult: 1.28,
      expMult: 1.35,
    };
  }
  if (key === lowKey && s[lowKey] <= 75) {
    return {
      kind: 'debuff',
      tag: '⚠️ 专业不对口',
      label: '短板吃力',
      desc: '短板职业：产出 -20%、体力消耗 +20%',
      goldMult: 0.80,
      staminaMult: 1.20,
    };
  }
  return { kind: 'neutral', tag: '✅ 正常胜任', label: '稳步成长', desc: '正常发挥职业效果' };
}

// 检查某位名人是否满足转职前置条件
export function canUnlockJob(worker, jobId) {
  const job = JOBS[jobId];
  if (!job || job.tier === 'starter') return { ok: false, reason: '不可转职' };
  const mastered = new Set(worker.masteredJobs || []);
  if (job.requires) {
    const missing = job.requires.filter((reqId) => !mastered.has(reqId));
    if (missing.length > 0) {
      const names = missing.map((id) => `${JOBS[id]?.name || id} Lv.5`).join(' + ');
      return { ok: false, reason: `需先精通：${names}` };
    }
  }
  if (job.requiresAnyBasic) {
    const count = BASIC_JOB_IDS.filter((id) => mastered.has(id)).length;
    if (count < job.requiresAnyBasic) {
      return { ok: false, reason: `需先精通任意 ${job.requiresAnyBasic} 个基础职业 (${count}/${job.requiresAnyBasic})` };
    }
  }
  return { ok: true, reason: '' };
}

export function getJobInfo(jobId) {
  return JOBS[jobId] || JOBS.apprentice;
}
