// 庄园经营核心引擎：网格状态、建筑相性检测、像素小人AI、飘字气泡、季节与年度评选
import {
  ACHIEVEMENTS,
  BUILDINGS,
  BUILDING_COMBOS,
  GRID_SIZE,
  MANOR_RANKS,
  ONBOARDING_QUESTS,
  RARITIES,
  WORKER_QUIPS,
  WORLD_EVENTS,
} from './data.js';
import {
  evaluateWorkerPrice,
  generateWorkerById,
  getTraitById,
  getWorkerMonthlyFood,
  getWorkerMonthlyWage,
} from './gacha.js';
import {
  JOBS,
  JOB_EXP_PER_LEVEL,
  MAX_JOB_LEVEL,
  canUnlockJob,
  getJobAffinity,
  getJobInfo,
} from './jobs.js';
import { sfx } from './audio.js';

const SAVE_KEY = 'vibe_manor_100b_v1';

export class ManorEngine {
  constructor() {
    this.gold = 360;
    this.reputation = 20;
    this.year = 1;
    this.month = 1;
    this.monthTimer = 0;
    this.monthDuration = 20; // 每 20 秒过 1 个月（1 分钟 1 个季节），节奏从容不频闪
    this.speed = 1; // 0, 1, 2, 3
    this.pendingOfflineReport = null;

    this.buildings = []; // { uid, type, gx, gy, level }
    this.workers = [];   // 现存打工人卡片列表
    this.unlockedCelebrityIds = new Set(); // 永久图鉴解锁记录（人去世了图鉴依然点亮）
    this.agents = new Map(); // uid -> { x, y, tx, ty, state, workTimer, quip, quipTimer, animTime }

    this.activeCombos = []; // [{ comboId, name, buildingUids, bonusGold, bonusRep }]
    this.claimedAchievements = new Set();
    this.manorRank = 1; // 1~5 星庄园等级
    this.claimedQuests = new Set(); // 新手 5 步任务已领取记录
    this.activeEvent = null; // { id, title, monthsLeft, farmMult, foodMult }
    this.monthsUntilEvent = 4; // 每 4~6 个月触发一次世界历史事件
    this.monthGrossIncome = 0; // 本月毛收入（用于计算王国累进领主税）
    this.stats = {
      packsOpened: 0,
      totalGoldEarned: 0,
      wishesFulfilled: 0,
      awardsWon: 0,
      workersSold: 0,
      workersPassed: 0,
    };

    // 视觉反馈队列
    this.floats = [];    // { gx, gy, text, color, life, maxLife, big }
    this.particles = []; // { gx, gy, vx, vy, color, life }

    // 回调钩子（给 UI 更新用）
    this.onChange = null;
    this.onToast = null;
    this.onAnnualAward = null;
    this.onWorldEvent = null;

    this.initOrLoad();
  }

  initOrLoad() {
    if (this.load()) return;
    // 首次进入：布置一个生机勃勃的开局庄园，立刻就能看到小人干活！
    const hall = this.addBuildingRaw('manor_hall', 4, 4);
    const wheat = this.addBuildingRaw('wheat_field', 5, 4);
    const coffee = this.addBuildingRaw('coffee_house', 4, 5);

    // 赠送 2 名开局世界名人（陶渊明种麦田 + 堂吉诃德守大宅！）
    const w1 = generateWorkerById(27, 'SR'); // 陶渊明
    const w2 = generateWorkerById(45, 'N');  // 堂吉诃德
    this.workers.push(w1, w2);
    this.unlockedCelebrityIds.add(w1.personId);
    this.unlockedCelebrityIds.add(w2.personId);
    this.assignWorker(w1.uid, wheat.uid, true);
    this.assignWorker(w2.uid, hall.uid, true);
    this.recomputeCombos(true);
    this.syncAgents();
  }

  addBuildingRaw(type, gx, gy) {
    const b = {
      uid: `b_${type}_${gx}_${gy}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      gx,
      gy,
      level: 1,
    };
    this.buildings.push(b);
    return b;
  }

  getBuildingAt(gx, gy) {
    return this.buildings.find((b) => b.gx === gx && b.gy === gy) || null;
  }

  getBuildingByUid(uid) {
    return this.buildings.find((b) => b.uid === uid) || null;
  }

  getWorkersAtBuilding(bUid) {
    return this.workers.filter((w) => w.assignedBuildingId === bUid);
  }

  getMaxDeployedWorkers() {
    const dorms = this.buildings.filter((b) => b.type === 'dorm').length;
    const rankInfo = MANOR_RANKS.find((r) => r.star === this.manorRank) || MANOR_RANKS[0];
    return 6 + dorms * (BUILDINGS.dorm.capacityBonus || 4) + (rankInfo.capBonus || 0);
  }

  getManorRankInfo() {
    return MANOR_RANKS.find((r) => r.star === this.manorRank) || MANOR_RANKS[0];
  }

  getNextManorRank() {
    return MANOR_RANKS.find((r) => r.star === this.manorRank + 1) || null;
  }

  canPromoteRank() {
    const next = this.getNextManorRank();
    if (!next) return { ok: false, reason: '已达最高五星圣地！' };
    if (this.reputation < next.reqRep) return { ok: false, reason: `声望需 ${next.reqRep}（当前 ${Math.floor(this.reputation)}）` };
    if (this.buildings.length < next.reqBuildings) return { ok: false, reason: `建筑数需 ${next.reqBuildings}（当前 ${this.buildings.length}）` };
    if (this.activeCombos.length < next.reqCombos) return { ok: false, reason: `激活相性需 ${next.reqCombos}（当前 ${this.activeCombos.length}）` };
    if (this.gold < next.reqGold) return { ok: false, reason: `晋升经费需 ${next.reqGold}G` };
    return { ok: true, next };
  }

  promoteManorRank() {
    const check = this.canPromoteRank();
    if (!check.ok) return check;
    const next = check.next;
    this.gold -= next.reqGold;
    this.manorRank = next.star;
    sfx.fanfare();
    const hall = this.buildings.find((b) => b.type === 'manor_hall') || this.buildings[0];
    if (hall) {
      this.spawnParticles(hall.gx, hall.gy, '#ffd700', 18);
      this.spawnFloat(hall.gx, hall.gy, `⭐ 晋升 ${'★'.repeat(next.star)} ${next.name}!`, '#ffd700', true);
    }
    this.emitToast(`🎉 恭喜晋升【${'★'.repeat(next.star)} ${next.name}】！全园产出 +${Math.round(next.goldBonus * 100)}%，容量 +${next.capBonus}！`, 'combo');
    this.notifyChange();
    this.save();
    return { ok: true, rank: next };
  }

  // 新手 5 步任务：返回当前进行中的第一步（全部完成后返回 null）
  getCurrentOnboardingQuest() {
    for (const q of ONBOARDING_QUESTS) {
      if (!this.claimedQuests.has(q.id)) {
        return { ...q, done: q.check(this) };
      }
    }
    return null;
  }

  claimOnboardingQuest(qId) {
    const q = ONBOARDING_QUESTS.find((x) => x.id === qId);
    if (!q || this.claimedQuests.has(qId) || !q.check(this)) return false;
    this.claimedQuests.add(qId);
    this.gold += q.rewardGold;
    sfx.fanfare();
    this.emitToast(`🎯 完成新手目标【${q.title}】，获得奖金 +${q.rewardGold}G！`, 'combo');
    this.notifyChange();
    this.save();
    return true;
  }

  // 🍵 延寿长生茶（中后期核心消费口，拯救心爱 UR/SSR 老死！）
  getLongevityTeaCost(worker) {
    const times = worker.teaCount || 0;
    return Math.round(800 * Math.pow(1.85, times));
  }

  extendWorkerLifespan(workerUid) {
    const w = this.workers.find((x) => x.uid === workerUid);
    if (!w) return { ok: false, reason: '未找到该名人' };
    const cost = this.getLongevityTeaCost(w);
    if (this.gold < cost) return { ok: false, reason: `金币不足（延寿长生茶需 ${cost}G）` };
    this.gold -= cost;
    w.teaCount = (w.teaCount || 0) + 1;
    w.maxAge = (w.maxAge || w.age + 16) + 8;
    w.stamina = 100;
    sfx.fanfare();
    const b = w.assignedBuildingId ? this.getBuildingByUid(w.assignedBuildingId) : this.buildings[0];
    if (b) {
      this.spawnParticles(b.gx, b.gy, '#81c784', 12);
      this.spawnFloat(b.gx, b.gy, `🍵 ${w.name} 延寿 +8年!`, '#a5f3ac', true);
    }
    this.emitToast(`🍵 为【${w.name}】奉上延寿长生茶！寿限 +8 年（现 ${w.maxAge} 岁）且体力回满！`, 'wish');
    this.notifyChange();
    this.save();
    return { ok: true };
  }

  // 破产保底：庄园主亲自下地搬砖 +20G
  manualWorkBoost() {
    this.gold += 20;
    this.stats.totalGoldEarned += 20;
    sfx.coin();
    const hall = this.buildings.find((b) => b.type === 'manor_hall') || this.buildings[0];
    if (hall) {
      this.spawnFloat(hall.gx, hall.gy, '💪 庄园主亲手搬砖 +20G', '#ffe066', false);
    }
    this.notifyChange();
  }

  getDeployedCount() {
    return this.workers.filter((w) => w.assignedBuildingId).length;
  }

  // 计算某个位置如果建某建筑，会新触发哪些相性（用于放置预览！）
  previewCombosAt(type, gx, gy) {
    const virtual = [...this.buildings, { uid: '__preview__', type, gx, gy, level: 1 }];
    const found = this.computeCombosForList(virtual);
    return found.filter((c) => c.buildingUids.includes('__preview__'));
  }

  computeCombosForList(list) {
    const results = [];
    const seenKeys = new Set();

    const isAdjacent = (a, b) => Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy) === 1;

    for (const combo of BUILDING_COMBOS) {
      const req = combo.requires;
      if (req.length === 2) {
        const [t1, t2] = req;
        const list1 = list.filter((b) => b.type === t1);
        const list2 = list.filter((b) => b.type === t2);
        for (const b1 of list1) {
          for (const b2 of list2) {
            if (isAdjacent(b1, b2)) {
              const key = `${combo.id}:${[b1.uid, b2.uid].sort().join(',')}`;
              if (!seenKeys.has(key)) {
                seenKeys.add(key);
                results.push({
                  comboId: combo.id,
                  name: combo.name,
                  desc: combo.desc,
                  bonusGold: combo.bonusGold,
                  bonusRep: combo.bonusRep,
                  buildingUids: [b1.uid, b2.uid],
                });
              }
            }
          }
        }
      } else if (req.length === 3) {
        // 3 建筑连通相性：中间建筑或任意两两相连形成连通分量
        const [t1, t2, t3] = req;
        const l1 = list.filter((b) => b.type === t1);
        const l2 = list.filter((b) => b.type === t2);
        const l3 = list.filter((b) => b.type === t3);
        for (const b1 of l1) {
          for (const b2 of l2) {
            for (const b3 of l3) {
              const adj12 = isAdjacent(b1, b2);
              const adj23 = isAdjacent(b2, b3);
              const adj13 = isAdjacent(b1, b3);
              if ((adj12 && adj23) || (adj12 && adj13) || (adj23 && adj13)) {
                const key = `${combo.id}:${[b1.uid, b2.uid, b3.uid].sort().join(',')}`;
                if (!seenKeys.has(key)) {
                  seenKeys.add(key);
                  results.push({
                    comboId: combo.id,
                    name: combo.name,
                    desc: combo.desc,
                    bonusGold: combo.bonusGold,
                    bonusRep: combo.bonusRep,
                    buildingUids: [b1.uid, b2.uid, b3.uid],
                  });
                }
              }
            }
          }
        }
      }
    }
    return results;
  }

  recomputeCombos(silent = false) {
    const prevCount = this.activeCombos.length;
    this.activeCombos = this.computeCombosForList(this.buildings);
    if (!silent && this.activeCombos.length > prevCount) {
      const newest = this.activeCombos[this.activeCombos.length - 1];
      sfx.combo();
      this.emitToast(`✨ 触发建筑相性【${newest.name}】！${newest.desc}`, 'combo');
    }
  }

  getBuildingComboBonus(bUid) {
    let goldBonus = 0;
    let repBonus = 0;
    const names = [];
    for (const c of this.activeCombos) {
      if (c.buildingUids.includes(bUid)) {
        goldBonus += c.bonusGold;
        repBonus += c.bonusRep;
        if (!names.includes(c.name)) names.push(c.name);
      }
    }
    return { goldBonus, repBonus, names };
  }

  // 同类建筑阶梯涨价（每多建 1 座同类设施，造价 ×1.35，抑制单一暴利建筑无脑铺满）
  getBuildingCost(type) {
    const def = BUILDINGS[type];
    if (!def) return 0;
    const sameCount = this.buildings.filter((b) => b.type === type).length;
    return Math.round(def.cost * Math.pow(1.35, sameCount));
  }

  placeBuilding(type, gx, gy) {
    const def = BUILDINGS[type];
    if (!def || !def.buildable) return { ok: false, reason: '该建筑不可建造' };
    if (gx < 0 || gy < 0 || gx >= GRID_SIZE || gy >= GRID_SIZE) return { ok: false, reason: '超出庄园边界' };
    if (this.getBuildingAt(gx, gy)) return { ok: false, reason: '该地块已有建筑' };
    const actualCost = this.getBuildingCost(type);
    if (this.gold < actualCost) return { ok: false, reason: `金币不足（需要 ${actualCost}G）` };

    this.gold -= actualCost;
    const b = this.addBuildingRaw(type, gx, gy);
    sfx.build();
    this.spawnParticles(gx, gy, '#ffe082', 10);
    this.spawnFloat(gx, gy, `建成 ${def.name}!`, '#fff59d', true);
    this.recomputeCombos(false);
    this.checkAllWishes();
    this.notifyChange();
    this.save();
    return { ok: true, building: b };
  }

  upgradeBuilding(bUid) {
    const b = this.getBuildingByUid(bUid);
    if (!b) return { ok: false };
    if (b.level >= 4) return { ok: false, reason: '已达最高等级 Lv.4' };
    const def = BUILDINGS[b.type];
    const cost = Math.round((def.cost || 200) * (0.9 + b.level * 0.65));
    if (this.gold < cost) return { ok: false, reason: `金币不足（需要 ${cost}G）` };
    this.gold -= cost;
    b.level += 1;
    sfx.combo();
    this.spawnParticles(b.gx, b.gy, '#ffd700', 12);
    this.spawnFloat(b.gx, b.gy, `升级 Lv.${b.level}!`, '#ffd700', true);
    this.notifyChange();
    this.save();
    return { ok: true };
  }

  demolishBuilding(bUid) {
    const b = this.getBuildingByUid(bUid);
    if (!b || b.type === 'manor_hall') return { ok: false, reason: '庄园主大宅不能拆！' };
    // 解雇该建筑内所有小人回候补
    for (const w of this.workers) {
      if (w.assignedBuildingId === bUid) w.assignedBuildingId = null;
    }
    const def = BUILDINGS[b.type];
    const refund = Math.floor(def.cost * 0.5);
    this.gold += refund;
    this.buildings = this.buildings.filter((x) => x.uid !== bUid);
    sfx.cancel();
    this.spawnFloat(b.gx, b.gy, `+${refund}G 拆除返还`, '#ffcc80', false);
    this.recomputeCombos(true);
    this.syncAgents();
    this.notifyChange();
    this.save();
    return { ok: true };
  }

  assignWorker(workerUid, buildingUid, silent = false) {
    const w = this.workers.find((x) => x.uid === workerUid);
    if (!w) return { ok: false };

    if (!buildingUid) {
      w.assignedBuildingId = null;
      this.syncAgents();
      if (!silent) this.notifyChange();
      return { ok: true };
    }

    const b = this.getBuildingByUid(buildingUid);
    if (!b) return { ok: false };
    const def = BUILDINGS[b.type];
    const currentHere = this.getWorkersAtBuilding(buildingUid);
    if (currentHere.length >= def.maxWorkers) {
      return { ok: false, reason: '该设施岗位已满' };
    }
    if (!w.assignedBuildingId && this.getDeployedCount() >= this.getMaxDeployedWorkers()) {
      return { ok: false, reason: '庄园在岗人数已达上限，请建「蜗居员工宿舍」扩容！' };
    }

    w.assignedBuildingId = buildingUid;
    this.syncAgents();
    if (!silent) {
      sfx.click();
      this.spawnFloat(b.gx, b.gy, `${w.name} 上岗!`, '#80deea', false);
      this.notifyChange();
      this.save();
    }
    return { ok: true };
  }

  // 一键把空闲打工人派到有空位的设施
  autoAssignIdleWorkers() {
    let assigned = 0;
    const idle = this.workers
      .filter((w) => !w.assignedBuildingId)
      .sort((a, b) => (RARITIES[b.rarity]?.mult || 1) - (RARITIES[a.rarity]?.mult || 1));

    for (const w of idle) {
      if (this.getDeployedCount() >= this.getMaxDeployedWorkers()) break;
      // 找最匹配且有空位的设施
      let bestB = null;
      let bestScore = -1;
      for (const b of this.buildings) {
        const def = BUILDINGS[b.type];
        if (def.maxWorkers <= 0) continue;
        if (this.getWorkersAtBuilding(b.uid).length >= def.maxWorkers) continue;
        const score = (w.stats[def.mainStat] || 50) + def.baseGold;
        if (score > bestScore) {
          bestScore = score;
          bestB = b;
        }
      }
      if (bestB) {
        this.assignWorker(w.uid, bestB.uid, true);
        assigned++;
      }
    }
    if (assigned > 0) {
      sfx.combo();
      this.emitToast(`🚀 已一键安排 ${assigned} 名打工人火速上岗！`, 'info');
      this.notifyChange();
      this.save();
    } else {
      this.emitToast('当前没有可分配的空闲打工人或空岗位啦（试试建新建筑或宿舍）', 'info');
    }
    return assigned;
  }

  addPulledWorkers(newWorkers) {
    this.workers.unshift(...newWorkers);
    for (const w of newWorkers) {
      if (w.personId) this.unlockedCelebrityIds.add(w.personId);
    }
    this.stats.packsOpened += 1;
    this.syncAgents();
    this.notifyChange();
    this.save();
  }

  // 完整月度账单明细：全员口粮 + 大牌月薪 + 建筑维护费 + 王国累进领主税
  getMonthlyLedger() {
    let food = 0;
    let wages = 0;
    for (const w of this.workers) {
      const b = w.assignedBuildingId ? this.getBuildingByUid(w.assignedBuildingId) : null;
      const bDef = b ? BUILDINGS[b.type] : null;
      food += getWorkerMonthlyFood(w, bDef);
      wages += getWorkerMonthlyWage(w);
    }
    if (this.activeEvent?.foodMult) {
      food = Math.round(food * this.activeEvent.foodMult);
    }

    // 建筑月度维护费（大宅免维护，越贵/越高级维护费越高）
    let upkeep = 0;
    for (const b of this.buildings) {
      if (b.type === 'manor_hall') continue;
      const def = BUILDINGS[b.type];
      const baseUpkeep = Math.max(4, Math.round((def.cost || 80) * 0.045));
      upkeep += Math.round(baseUpkeep * (1 + (b.level - 1) * 0.35));
    }

    // 王国累进领主税（月毛收入 <= 300G 免税；300~1200G 税率 18%；>1200G 税率 35%）
    const gross = this.monthGrossIncome || 0;
    let tax = 0;
    if (gross > 1200) {
      tax = Math.round((1200 - 300) * 0.18 + (gross - 1200) * 0.35);
    } else if (gross > 300) {
      tax = Math.round((gross - 300) * 0.18);
    }

    return { food, wages, upkeep, tax, total: food + wages + upkeep + tax };
  }

  getTotalMonthlyFood() {
    return this.getMonthlyLedger().total;
  }

  // 触发随机世界历史事件
  triggerRandomWorldEvent() {
    const pool = WORLD_EVENTS.filter((e) => e.interactive !== 'poach' || this.workers.length >= 2);
    const ev = pool[Math.floor(Math.random() * pool.length)];
    if (!ev) return;

    if (ev.instant === 'meteor') {
      for (const w of this.workers) {
        w.stamina = 100;
        if (w.jobId && w.jobId !== 'apprentice') {
          this.gainJobExp(w, this.buildings[0], { expMult: 3 });
        }
      }
      sfx.fanfare();
      this.emitToast(`☄️ ${ev.title}：${ev.desc}`, 'combo');
    } else if (ev.interactive === 'poach' && this.workers.length > 0) {
      const target = this.workers[Math.floor(Math.random() * this.workers.length)];
      const offer = Math.round(evaluateWorkerPrice(target) * 1.6);
      sfx.combo();
      if (this.onWorldEvent) {
        this.onWorldEvent({ type: 'poach', event: ev, worker: target, offer });
      }
    } else if (ev.durationMonths) {
      this.activeEvent = {
        id: ev.id,
        title: ev.title,
        monthsLeft: ev.durationMonths,
        farmMult: ev.farmMult || 1,
        foodMult: ev.foodMult || 1,
      };
      sfx.combo();
      this.emitToast(`${ev.title}：${ev.desc}`, 'combo');
    }
  }

  // 每月结算总运营开支（口粮 + 月薪 + 建筑维护费 + 领主税）
  settleMonthlyFood() {
    const ledger = this.getMonthlyLedger();
    this.monthGrossIncome = 0;
    if (ledger.total <= 0) return;
    const hall = this.buildings.find((b) => b.type === 'manor_hall') || this.buildings[0];

    if (this.gold >= ledger.total) {
      this.gold -= ledger.total;
      if (hall) {
        this.spawnFloat(hall.gx, hall.gy, `📊 月结 -${ledger.total}G`, '#ffcc80', false);
      }
    } else {
      // 断粮欠薪警报！扣光剩余金币，全员饿肚子掉体力 & 加速衰老
      this.gold = 0;
      for (const w of this.workers) {
        w.stamina = Math.max(0, w.stamina - 28);
        w.mood = Math.max(0, w.mood - 25);
        if (Math.random() < 0.35) w.age += 1;
      }
      sfx.cancel();
      this.emitToast(`🍚 资金链断裂！本月需 ${ledger.total}G 运营开支但金币不足，快卖闲人或精简建筑！`, 'info');
    }
  }

  // 每年全员增长 1 岁，临近退休提前提醒，到达任期上限后光荣退休（留下传承加成 + 退休礼金，图鉴永久保留）
  getLegacyBonus() {
    return Math.min(0.4, (this.stats.workersPassed || 0) * 0.02);
  }

  processAnnualAging() {
    const retired = [];
    for (let i = this.workers.length - 1; i >= 0; i--) {
      const w = this.workers[i];
      w.age = (w.age || 30) + 1;
      const maxAge = w.maxAge ?? ((w.startAge || w.age) + 28);
      const yearsLeft = maxAge - w.age;
      if (yearsLeft === 2 && (w.rarity === 'SSR' || w.rarity === 'UR')) {
        this.emitToast(`⏳ 【${w.rarity} · ${w.name}】还有 2 年光荣退休，可在图鉴/详情中赠饮延寿茶续期！`, 'info');
      }
      if (w.age >= maxAge) {
        retired.push(w);
        this.workers.splice(i, 1);
      }
    }

    if (retired.length > 0) {
      const hall = this.buildings.find((b) => b.type === 'manor_hall') || this.buildings[0];
      for (const w of retired) {
        this.stats.workersPassed = (this.stats.workersPassed || 0) + 1;
        const pension = Math.max(40, Math.round(evaluateWorkerPrice(w) * 0.65));
        this.gold += pension;
        this.reputation += 15;
        if (hall) {
          this.spawnFloat(hall.gx, hall.gy, `🎓 ${w.name} 光荣退休 +${pension}G`, '#ffe082', true);
        }
        this.emitToast(
          `🎓 【${w.name}】在 ${w.age} 岁光荣退休！留下退休礼金 +${pension}G，并永久提升全园传承收益 +2%（当前 +${Math.round(this.getLegacyBonus() * 100)}%）`,
          'combo'
        );
      }
      this.syncAgents();
      this.save();
    }
  }

  // 转会出售名人（按能力、词条、剩余寿命实时估价）
  sellWorker(workerUid) {
    const idx = this.workers.findIndex((w) => w.uid === workerUid);
    if (idx === -1) return { ok: false, reason: '未找到该角色' };
    const w = this.workers[idx];
    const price = evaluateWorkerPrice(w);
    this.workers.splice(idx, 1);
    this.gold += price;
    this.stats.workersSold = (this.stats.workersSold || 0) + 1;
    this.syncAgents();
    sfx.critCoin();
    const hall = this.buildings.find((b) => b.type === 'manor_hall') || this.buildings[0];
    if (hall) {
      this.spawnFloat(hall.gx, hall.gy, `💰 转会 ${w.name} +${price}G`, '#ffd700', true);
    }
    this.emitToast(`💰 已将【${w.rarity} · ${w.name}】转会出售，净赚 +${price}G！`, 'combo');
    this.notifyChange();
    this.save();
    return { ok: true, price };
  }

  // 名人转职（校验前置条件、扣除转职费、保留历史等级进度）
  changeWorkerJob(workerUid, targetJobId) {
    const w = this.workers.find((x) => x.uid === workerUid);
    if (!w) return { ok: false, reason: '未找到该名人' };
    if (w.jobId === targetJobId) return { ok: false, reason: '当前已是该职业' };

    const check = canUnlockJob(w, targetJobId);
    if (!check.ok) return check;

    const job = JOBS[targetJobId];
    if (this.gold < job.cost) {
      return { ok: false, reason: `金币不足（转职需要 ${job.cost}G）` };
    }

    this.gold -= job.cost;
    w.jobId = targetJobId;
    if (!w.jobLevels) w.jobLevels = {};
    if (!w.jobExp) w.jobExp = {};
    if (!w.jobLevels[targetJobId]) w.jobLevels[targetJobId] = 1;
    if (w.jobExp[targetJobId] == null) w.jobExp[targetJobId] = 0;

    const aff = getJobAffinity(w, targetJobId);
    sfx.combo();
    const b = w.assignedBuildingId ? this.getBuildingByUid(w.assignedBuildingId) : this.buildings[0];
    if (b) {
      this.spawnParticles(b.gx, b.gy, aff.kind === 'debuff' ? '#ef6351' : '#ffd700', 10);
      this.spawnFloat(b.gx, b.gy, `🎓 ${w.name}转职【${job.name}】!`, '#ffe066', true);
    }
    const affMsg =
      aff.kind === 'buff'
        ? `🔥 触发【${aff.label}】增益！`
        : aff.kind === 'debuff'
        ? `⚠️ 触发【${aff.label}】减益！`
        : '';
    this.emitToast(`🎓 【${w.name}】成功转职为 ${job.icon}${job.name}！${affMsg}`, 'combo');
    this.notifyChange();
    this.save();
    return { ok: true };
  }

  // 干活结算获得职业经验，满 Lv.5 永久继承精通被动
  gainJobExp(w, b, aff) {
    const jId = w.jobId || 'apprentice';
    if (jId === 'apprentice') return;
    if (!w.jobLevels) w.jobLevels = {};
    if (!w.jobExp) w.jobExp = {};
    if (!w.masteredJobs) w.masteredJobs = [];

    const curLv = w.jobLevels[jId] || 1;
    if (curLv >= MAX_JOB_LEVEL) return;

    const hasAcademy = this.buildings.some((x) => x.type === 'academy');
    const gain = (aff.expMult ? aff.expMult : 1) * (hasAcademy ? 1.4 : 1);
    w.jobExp[jId] = (w.jobExp[jId] || 0) + gain;
    const nextReq = JOB_EXP_PER_LEVEL[curLv] || 25;

    if (w.jobExp[jId] >= nextReq) {
      const nextLv = curLv + 1;
      w.jobLevels[jId] = nextLv;
      const job = getJobInfo(jId);
      if (nextLv >= MAX_JOB_LEVEL) {
        if (!w.masteredJobs.includes(jId)) {
          w.masteredJobs.push(jId);
          // 发放永久精通属性与寿限奖励！
          const m = job.mastery;
          if (m?.statKey && m?.statBonus && w.stats) {
            w.stats[m.statKey] = Math.min(99, (w.stats[m.statKey] || 50) + m.statBonus);
          }
          if (m?.maxAgeBonus) {
            w.maxAge = (w.maxAge || w.age + 15) + m.maxAgeBonus;
          }
          sfx.fanfare();
          if (b) {
            this.spawnParticles(b.gx, b.gy, '#ffd700', 14);
            this.spawnFloat(b.gx, b.gy, `👑 ${w.name}精通【${job.name}】!`, '#ffd700', true);
          }
          this.emitToast(`👑 【${w.name}】精通 ${job.icon}${job.name} Lv.5！永久获得：${job.masteryDesc}`, 'combo');
        }
      } else if (b) {
        this.spawnFloat(b.gx, b.gy, `🎓 ${job.name} Lv.${nextLv}`, '#80deea', false);
      }
    }
  }

  syncAgents() {
    const activeIds = new Set();
    for (const w of this.workers) {
      if (!w.assignedBuildingId) continue;
      const b = this.getBuildingByUid(w.assignedBuildingId);
      if (!b) {
        w.assignedBuildingId = null;
        continue;
      }
      activeIds.add(w.uid);
      if (!this.agents.has(w.uid)) {
        const hall = this.buildings.find((x) => x.type === 'manor_hall') || b;
        this.agents.set(w.uid, {
          x: hall.gx + (Math.random() - 0.5) * 0.4,
          y: hall.gy + (Math.random() - 0.5) * 0.4,
          tx: b.gx + (Math.random() - 0.5) * 0.35,
          ty: b.gy + (Math.random() - 0.5) * 0.35,
          state: 'walk_to_work',
          workTimer: 0,
          restBuildingUid: null,
          quip: '',
          quipTimer: 1 + Math.random() * 4,
          animTime: Math.random() * 10,
        });
      }
    }
    for (const key of this.agents.keys()) {
      if (!activeIds.has(key)) this.agents.delete(key);
    }
  }

  findRestBuilding(nearB) {
    const rests = this.buildings.filter((b) => BUILDINGS[b.type].isRest);
    if (rests.length === 0) return null;
    rests.sort((a, b) => {
      const da = Math.abs(a.gx - nearB.gx) + Math.abs(a.gy - nearB.gy);
      const db = Math.abs(b.gx - nearB.gx) + Math.abs(b.gy - nearB.gy);
      return da - db;
    });
    return rests[0];
  }

  // 每帧驱动模拟
  update(dtRaw) {
    const dt = Math.min(0.08, dtRaw) * this.speed;

    // 飘字和粒子始终更新（哪怕暂停也平滑淡出）
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life += dtRaw;
      if (f.life >= f.maxLife) this.floats.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dtRaw;
      p.gx += p.vx * dtRaw;
      p.gy += p.vy * dtRaw;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    if (dt <= 0) return;

    // 推进月度（扣伙食费 + 世界事件倒计时）与年度（衰老去世 + 年度评选）
    this.monthTimer += dt;
    if (this.monthTimer >= this.monthDuration) {
      this.monthTimer -= this.monthDuration;
      this.settleMonthlyFood();

      // 世界事件持续时间递减 & 触发新事件
      if (this.activeEvent) {
        this.activeEvent.monthsLeft -= 1;
        if (this.activeEvent.monthsLeft <= 0) {
          this.emitToast(`📜 世界事件【${this.activeEvent.title}】已结束。`, 'info');
          this.activeEvent = null;
        }
      } else {
        this.monthsUntilEvent -= 1;
        if (this.monthsUntilEvent <= 0) {
          this.monthsUntilEvent = 5 + Math.floor(Math.random() * 4);
          this.triggerRandomWorldEvent();
        }
      }

      this.month += 1;
      if (this.month > 12) {
        this.month = 1;
        this.year += 1;
        this.processAnnualAging();
        this.triggerAnnualAward();
      }
      this.notifyChange();
    }

    // 驱动每位上岗小人 AI
    const hasCoffee = this.buildings.some((b) => b.type === 'coffee_house');

    for (const w of this.workers) {
      if (!w.assignedBuildingId) continue;
      const b = this.getBuildingByUid(w.assignedBuildingId);
      const ag = this.agents.get(w.uid);
      if (!b || !ag) continue;

      const def = BUILDINGS[b.type];
      ag.animTime += dt * 4.5;

      // 气泡倒计时
      ag.quipTimer -= dt;
      if (ag.quipTimer <= 0) {
        ag.quip = '';
      }

      // 移动逻辑
      const dx = ag.tx - ag.x;
      const dy = ag.ty - ag.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) > 0.02) {
        ag.facing = dx < 0 ? -1 : 1;
      }

      if (ag.state === 'walk_to_work' || ag.state === 'walk_to_rest') {
        const moveSpeed = 1.65;
        if (dist < 0.08) {
          ag.x = ag.tx;
          ag.y = ag.ty;
          ag.state = ag.state === 'walk_to_work' ? 'work' : 'rest';
          if (ag.state === 'rest') {
            this.setQuip(ag, 'resting');
          }
        } else {
          ag.x += (dx / dist) * moveSpeed * dt;
          ag.y += (dy / dist) * moveSpeed * dt;
        }
        continue;
      }

      // 休息逻辑
      if (ag.state === 'rest') {
        const restB = this.getBuildingByUid(ag.restBuildingUid);
        const restRate = restB ? (BUILDINGS[restB.type].restRate || 18) : 14;
        const coffeeBoost = w.traitIds.includes('caffeine_soul') && restB?.type === 'coffee_house' ? 1.8 : 1;
        w.stamina = Math.min(100, w.stamina + restRate * coffeeBoost * dt * 0.7);
        w.mood = Math.min(100, w.mood + 15 * dt);
        if (w.stamina >= 95) {
          ag.state = 'walk_to_work';
          ag.tx = b.gx + (Math.random() - 0.5) * 0.4;
          ag.ty = b.gy + (Math.random() - 0.5) * 0.4;
        }
        continue;
      }

      // 干活逻辑
      if (ag.state === 'work') {
        let speedMult = 1 + (b.level - 1) * 0.14;
        for (const tid of w.traitIds) {
          const t = getTraitById(tid);
          if (t?.speedMult) speedMult *= t.speedMult;
        }
        const curJob = getJobInfo(w.jobId);
        if (curJob.effects?.speedMult) speedMult *= curJob.effects.speedMult;
        const jobAff = getJobAffinity(w, w.jobId);
        if (jobAff.speedMult) speedMult *= jobAff.speedMult;

        ag.workTimer += dt * speedMult;

        if (ag.workTimer >= (def.workTicks || 5)) {
          ag.workTimer = 0;
          this.settleWorkCycle(w, b, ag, hasCoffee);
        }
      }
    }
  }

  setQuip(ag, category, worker = null) {
    // 优先弹出该世界名人的专属历史梗台词！
    if (worker && Array.isArray(worker.quips) && worker.quips.length > 0 && Math.random() < 0.78) {
      ag.quip = worker.quips[Math.floor(Math.random() * worker.quips.length)];
      ag.quipTimer = 3.6;
      return;
    }
    const arr = WORKER_QUIPS[category] || WORKER_QUIPS.working;
    ag.quip = arr[Math.floor(Math.random() * arr.length)];
    ag.quipTimer = 3.2;
  }

  settleWorkCycle(w, b, ag, hasCoffee) {
    const def = BUILDINGS[b.type];
    const rarityMult = RARITIES[w.rarity]?.mult || 1;
    const statVal = w.stats[def.mainStat] || 50;
    const statMult = 0.7 + (statVal / 100) * 0.85; // 0.70 ~ 1.55
    const combo = this.getBuildingComboBonus(b.uid);
    const rankBonus = this.getManorRankInfo().goldBonus || 0;
    const wonderBonus = this.buildings.some((x) => x.type === 'wonder_tower') ? 0.35 : 0;
    const eventFarmMult =
      def.category === 'farm' && this.activeEvent?.farmMult ? this.activeEvent.farmMult : 1;

    // 加法加成池：建筑等级、相性、星级、奇观、传承、愿望、词条、职业、契合度
    let bonusPool =
      1.0 +
      (b.level - 1) * 0.25 +
      combo.goldBonus +
      rankBonus +
      wonderBonus +
      this.getLegacyBonus() +
      (w.wish?.fulfilled ? 0.25 : 0);

    let staminaMult = 1;
    let repGain = Math.round(def.baseRep * (1 + combo.repBonus));
    let critChance = 0.05 + (w.stats.lck / 100) * 0.08;
    let critMult = 1.85;
    let slacked = false;
    let slackBonusMult = 1.8;

    for (const tid of w.traitIds) {
      const t = getTraitById(tid);
      if (!t) continue;
      if (t.goldMult) bonusPool += t.goldMult - 1;
      if (t.staminaMult) staminaMult *= t.staminaMult;
      if (t.repBonus) repGain += t.repBonus;
      if (t.critChance) {
        critChance += t.critChance;
        critMult = Math.max(critMult, Math.min(3.0, t.critMult || 2.2));
      }
      if (t.needsBuilding === 'coffee_house' && hasCoffee) {
        bonusPool += (t.condGoldMult || 1.3) - 1;
      }
      if (t.favCategories && t.favCategories.includes(def.category)) {
        bonusPool += (t.favGoldMult || 1.35) - 1;
      }
      if (t.lowStaminaBoost && w.stamina < 40) {
        bonusPool += t.lowStaminaBoost - 1;
      }
      if (t.slackChance && Math.random() < t.slackChance) {
        slacked = true;
        if (t.slackBonus) slackBonusMult = Math.max(slackBonusMult, t.slackBonus);
      }
    }

    // 叠加当前职业效果 + 职业等级成长（加法池）
    const curJob = getJobInfo(w.jobId);
    const curJobLv = w.jobLevels?.[w.jobId] || 1;
    if (curJob.id !== 'apprentice') {
      bonusPool += (curJobLv - 1) * 0.06;
    }
    const je = curJob.effects || {};
    if (je.goldMult) bonusPool += je.goldMult - 1;
    if (je.staminaMult) staminaMult *= je.staminaMult;
    if (je.repBonus) repGain += je.repBonus;
    if (je.critChance) critChance += je.critChance;
    if (je.favCategories && je.favCategories.includes(def.category)) {
      bonusPool += (je.favGoldMult || 1.25) - 1;
    }
    if (!slacked && je.slackChance && Math.random() < je.slackChance) {
      slacked = true;
    }

    // 叠加所有已精通职业的永久继承被动
    for (const mId of w.masteredJobs || []) {
      const m = JOBS[mId]?.mastery;
      if (!m) continue;
      if (m.critChance) critChance += m.critChance;
      if (m.critMultBonus) critMult = Math.min(3.0, critMult + m.critMultBonus);
      if (m.repBonus) repGain += m.repBonus;
    }

    // 叠加名人 × 当前职业专属契合度（🔥 Buff 增益 / ⚠️ Debuff 减益！）
    const jobAff = getJobAffinity(w, w.jobId);
    if (jobAff.goldMult) bonusPool += jobAff.goldMult - 1;
    if (jobAff.staminaMult) staminaMult *= jobAff.staminaMult;
    if (jobAff.repBonus) repGain = Math.max(0, repGain + jobAff.repBonus);
    if (jobAff.critChance) critChance += jobAff.critChance;
    if (!slacked && jobAff.slackChance && Math.random() < jobAff.slackChance) {
      slacked = true;
    }

    // 保证 Debuff 不会把加成池扣成负数
    bonusPool = Math.max(0.4, bonusPool);

    // 心情真实影响效率（0 心情 0.72x，65 心情 1.0x，100 心情 1.15x）
    const moodVal = w.mood ?? 100;
    const moodMult = 0.72 + (Math.max(0, Math.min(100, moodVal)) / 100) * 0.43;

    // 摸鱼真实二元权衡：48% 捡到私房钱暴击，52% 带薪发呆（产出 0.45x，但免扣体力并回心情 +18）
    const slackWindfall = slacked && Math.random() < 0.48;
    const isCrit = !slacked && Math.random() < Math.min(0.5, critChance);
    const finalEventMult = slacked
      ? slackWindfall
        ? slackBonusMult
        : 0.45
      : isCrit
        ? critMult
        : 1.0;

    // 0.78 基准收益系数：让正常经营从开局就有健康正向现金流，经营与布局才是核心收入来源
    const goldEarned = Math.max(
      4,
      Math.round(def.baseGold * 0.78 * rarityMult * statMult * moodMult * bonusPool * eventFarmMult * finalEventMult)
    );
    this.gold += goldEarned;
    this.monthGrossIncome += goldEarned;
    this.reputation += repGain;
    this.stats.totalGoldEarned += goldEarned;
    w.totalEarned += goldEarned;
    w.cyclesWorked += 1;

    // 累积当前职业经验（满级解锁永久精通被动）
    this.gainJobExp(w, b, jobAff);

    // 消耗体力与心情微调
    if (slacked && !slackWindfall) {
      w.mood = Math.min(100, moodVal + 18);
    } else {
      const drain = Math.max(2, (def.staminaDrain || 8) * staminaMult);
      w.stamina = Math.max(0, w.stamina - drain);
      if (w.stamina < 25) {
        w.mood = Math.max(0, moodVal - 4);
      } else if (def.isRest) {
        w.mood = Math.min(100, moodVal + 6);
      }
    }

    // 飘字 & 音效 & 气泡
    if (slacked && slackWindfall) {
      this.spawnFloat(b.gx, b.gy, `摸鱼捡钱 +${goldEarned}G!`, '#e1bee7', true);
      this.spawnParticles(b.gx, b.gy, '#ce93d8', 6);
      this.setQuip(ag, 'slacking', w);
      sfx.critCoin();
    } else if (slacked) {
      this.spawnFloat(b.gx, b.gy, `带薪发呆 +${goldEarned}G 心情↑`, '#b39ddb', false);
      this.setQuip(ag, 'slacking', w);
    } else if (isCrit) {
      this.spawnFloat(b.gx, b.gy, `★暴击 +${goldEarned}G!`, '#ffd700', true);
      this.spawnParticles(b.gx, b.gy, '#ffd700', 8);
      this.setQuip(ag, 'crit', w);
      sfx.critCoin();
    } else {
      this.spawnFloat(b.gx, b.gy, `+${goldEarned}G`, '#fff176', false);
      if (Math.random() < 0.35) this.setQuip(ag, 'working', w);
      if (Math.random() < 0.45) sfx.coin();
    }

    // 检查个人愿望
    this.checkWorkerWish(w, b);

    // 低体力自动溜去休息（咖啡馆/酒馆/宿舍，若没有则原地歇一会儿）
    if (w.stamina <= 18) {
      const restB = this.findRestBuilding(b);
      if (restB) {
        ag.restBuildingUid = restB.uid;
        ag.state = 'walk_to_rest';
        ag.tx = restB.gx + (Math.random() - 0.5) * 0.35;
        ag.ty = restB.gy + (Math.random() - 0.5) * 0.35;
      } else {
        ag.restBuildingUid = null;
        ag.state = 'rest';
        this.setQuip(ag, 'resting');
      }
    }

    this.notifyChange();
  }

  checkAllWishes() {
    for (const w of this.workers) {
      const b = this.getBuildingByUid(w.assignedBuildingId) || this.buildings[0];
      this.checkWorkerWish(w, b);
    }
  }

  checkWorkerWish(w, b) {
    if (!w.wish || w.wish.fulfilled) return;
    let done = false;
    if (w.wish.type === 'earn' && w.totalEarned >= w.wish.target) done = true;
    if (w.wish.type === 'cycles' && w.cyclesWorked >= w.wish.target) done = true;
    if (w.wish.type === 'building' && this.buildings.some((x) => x.type === w.wish.buildingId)) done = true;

    if (done) {
      w.wish.fulfilled = true;
      this.gold += w.wish.rewardGold;
      this.reputation += w.wish.rewardRep;
      this.stats.wishesFulfilled += 1;
      sfx.fanfare();
      if (b) {
        this.spawnFloat(b.gx, b.gy, `💖 ${w.name}愿望达成! +${w.wish.rewardGold}G`, '#ff80ab', true);
        this.spawnParticles(b.gx, b.gy, '#ff80ab', 12);
      }
      this.emitToast(`💖 【${w.name}】实现个人愿望，永久效率 +25%，奖励 +${w.wish.rewardGold}G！`, 'wish');
    }
  }

  triggerAnnualAward() {
    const score = Math.round(
      this.reputation * 2 +
      this.activeCombos.length * 120 +
      this.buildings.length * 45 +
      this.workers.length * 30
    );
    let rank = '新锐草台庄园';
    let prize = 300;
    if (score >= 1600) {
      rank = '传说级·群星金奖庄园';
      prize = 1500;
    } else if (score >= 900) {
      rank = '年度十佳名流示范园';
      prize = 850;
    } else if (score >= 450) {
      rank = '区域明星摸鱼庄园';
      prize = 500;
    }
    this.gold += prize;
    this.stats.awardsWon += 1;
    sfx.fanfare();
    if (this.onAnnualAward) {
      this.onAnnualAward({ year: this.year - 1, score, rank, prize });
    }
    this.save();
  }

  getClaimableAchievements() {
    return ACHIEVEMENTS.filter((a) => !this.claimedAchievements.has(a.id) && a.check(this));
  }

  claimAchievement(achId) {
    const a = ACHIEVEMENTS.find((x) => x.id === achId);
    if (!a || this.claimedAchievements.has(achId) || !a.check(this)) return false;
    this.claimedAchievements.add(achId);
    this.gold += a.rewardGold;
    sfx.fanfare();
    this.emitToast(`🏆 领取成就【${a.name}】奖励 +${a.rewardGold}G！`, 'combo');
    this.notifyChange();
    this.save();
    return true;
  }

  spawnFloat(gx, gy, text, color = '#fff176', big = false) {
    this.floats.push({ gx, gy, text, color, life: 0, maxLife: big ? 2.1 : 1.4, big });
  }

  spawnParticles(gx, gy, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const spd = 0.8 + Math.random() * 1.4;
      this.particles.push({
        gx,
        gy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.5,
        color,
        life: 0.55 + Math.random() * 0.35,
      });
    }
  }

  emitToast(msg, type = 'info') {
    if (this.onToast) this.onToast(msg, type);
  }

  notifyChange() {
    if (this.onChange) this.onChange();
  }

  save() {
    try {
      const payload = {
        gold: this.gold,
        reputation: this.reputation,
        year: this.year,
        month: this.month,
        monthTimer: this.monthTimer,
        monthsUntilEvent: this.monthsUntilEvent,
        monthGrossIncome: this.monthGrossIncome,
        activeEvent: this.activeEvent,
        manorRank: this.manorRank,
        buildings: this.buildings,
        workers: this.workers,
        unlockedCelebrityIds: [...this.unlockedCelebrityIds],
        claimedAchievements: [...this.claimedAchievements],
        claimedQuests: [...this.claimedQuests],
        stats: this.stats,
        lastSavedAt: Date.now(),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // 忽略隐私模式存储限制
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.buildings) || data.buildings.length === 0) return false;
      this.gold = data.gold ?? 360;
      this.reputation = data.reputation ?? 20;
      this.year = data.year ?? 1;
      this.month = data.month ?? 1;
      this.monthTimer = data.monthTimer ?? 0;
      this.monthsUntilEvent = data.monthsUntilEvent ?? 4;
      this.monthGrossIncome = data.monthGrossIncome ?? 0;
      this.activeEvent = data.activeEvent ?? null;
      this.manorRank = data.manorRank ?? 1;
      this.buildings = data.buildings;
      // 自动把旧存档里的无名路人升级成世界名人，并补齐寿命字段！
      this.workers = (data.workers || []).map((w) => {
        if (w.isCelebrity && w.era) {
          if (!w.startAge) w.startAge = w.age || 30;
          if (!w.maxAge) w.maxAge = w.startAge + 16 + Math.floor((w.stats?.sta || 60) / 10);
          if (!w.jobId) w.jobId = 'apprentice';
          if (!w.jobLevels) w.jobLevels = { [w.jobId]: 1 };
          if (!w.jobExp) w.jobExp = { [w.jobId]: 0 };
          if (!w.masteredJobs) w.masteredJobs = [];
          return w;
        }
        const upgraded = generateWorkerById(w.personId || Math.floor(Math.random() * 50) + 1, w.rarity);
        upgraded.uid = w.uid || upgraded.uid;
        upgraded.assignedBuildingId = w.assignedBuildingId || null;
        upgraded.totalEarned = w.totalEarned || 0;
        upgraded.cyclesWorked = w.cyclesWorked || 0;
        upgraded.stamina = w.stamina ?? 100;
        return upgraded;
      });
      this.unlockedCelebrityIds = new Set(data.unlockedCelebrityIds || []);
      for (const w of this.workers) {
        if (w.personId) this.unlockedCelebrityIds.add(w.personId);
      }
      this.claimedAchievements = new Set(data.claimedAchievements || []);
      this.claimedQuests = new Set(data.claimedQuests || []);
      this.stats = { ...this.stats, ...(data.stats || {}) };
      this.recomputeCombos(true);
      this.syncAgents();

      // 计算离线挂机收益（离线超过 60 秒即生效，最高累计 8 小时，保底不亏钱）
      if (data.lastSavedAt && Number.isFinite(data.lastSavedAt)) {
        const offlineSec = Math.min(8 * 3600, Math.floor((Date.now() - data.lastSavedAt) / 1000));
        if (offlineSec >= 60) {
          let goldPerSec = 0;
          let repPerSec = 0;
          for (const w of this.workers) {
            if (!w.assignedBuildingId) continue;
            const b = this.getBuildingByUid(w.assignedBuildingId);
            if (!b) continue;
            const def = BUILDINGS[b.type];
            if (!def || !def.workTicks) continue;
            const rarityMult = RARITIES[w.rarity]?.mult || 1;
            const combo = this.getBuildingComboBonus(b.uid);
            const cycleGold = def.baseGold * 0.78 * rarityMult * (1 + (b.level - 1) * 0.25 + combo.goldBonus + this.getLegacyBonus());
            goldPerSec += (cycleGold / def.workTicks) * 0.65; // 65% 离线折算（考虑休息时间）
            repPerSec += (def.baseRep / def.workTicks) * 0.5;
          }
          const ledger = this.getMonthlyLedger();
          const upkeepPerSec = ledger.total / this.monthDuration;
          const netPerSec = Math.max(goldPerSec * 0.25, goldPerSec - upkeepPerSec);
          const offGold = Math.round(netPerSec * offlineSec);
          const offRep = Math.round(repPerSec * offlineSec);
          if (offGold > 0) {
            this.gold += offGold;
            this.reputation += offRep;
            this.stats.totalGoldEarned += offGold;
            this.pendingOfflineReport = {
              minutes: Math.floor(offlineSec / 60),
              gold: offGold,
              rep: offRep,
            };
          }
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  exportSaveString() {
    this.save();
    const raw = localStorage.getItem(SAVE_KEY) || '{}';
    return btoa(unescape(encodeURIComponent(raw)));
  }

  importSaveString(encoded) {
    try {
      const json = decodeURIComponent(escape(atob((encoded || '').trim())));
      const parsed = JSON.parse(json);
      if (!parsed || !Array.isArray(parsed.buildings)) return false;
      localStorage.setItem(SAVE_KEY, json);
      location.reload();
      return true;
    } catch {
      return false;
    }
  }

  resetSave() {
    localStorage.removeItem(SAVE_KEY);
    location.reload();
  }
}
