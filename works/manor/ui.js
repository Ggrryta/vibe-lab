// UI 交互控制器：HUD、建造抽屉、建筑派工面板、撕包抽卡、3D全息闪卡、图鉴分享码、成就辞典
import {
  ACHIEVEMENTS,
  BUILDABLE_IDS,
  BUILDINGS,
  BUILDING_COMBOS,
  MANOR_RANKS,
  PACKS,
  STAT_KEYS,
} from './data.js';
import {
  decodeShareCode,
  evaluateWorkerPrice,
  formatPersonId,
  generateWorkerById,
  getRarityInfo,
  getTotalCelebrityCount,
  getTraitById,
  getWorkerMonthlyFood,
  openPack,
} from './gacha.js';
import {
  ADVANCED_JOB_IDS,
  BASIC_JOB_IDS,
  JOBS,
  JOB_EXP_PER_LEVEL,
  MAX_JOB_LEVEL,
  canUnlockJob,
  getJobAffinity,
  getJobInfo,
} from './jobs.js';
import { renderWorkerPortraitDataURL } from './pixelSprites.js';
import { sfx } from './audio.js';

const SEASONS = ['春', '夏', '秋', '冬'];

export class ManorUI {
  constructor(engine, renderer) {
    this.engine = engine;
    this.renderer = renderer;
    this.portraitCache = new Map();
    this.codexFilter = 'ALL';
    this.pendingPull = null;
    this.activePack = null;
    this.selectedBuildingUid = null;

    this.bindDOM();
    this.renderBuildDrawer();
    this.renderPackShop();
    this.updateHUD();
  }

  getPortrait(worker) {
    // 已到货的 22 位 UR/SSR 专属高清像素肖像（celeb_001 ~ celeb_022）直接接入！
    if (worker.personId >= 1 && worker.personId <= 22) {
      return `../../assets/manor/v2/portraits/celeb_${String(worker.personId).padStart(3, '0')}.png`;
    }
    const key = `${worker.personId}_${worker.rarity}`;
    if (!this.portraitCache.has(key)) {
      this.portraitCache.set(key, renderWorkerPortraitDataURL(worker));
    }
    return this.portraitCache.get(key);
  }

  bindDOM() {
    // 速度切换
    document.querySelectorAll('[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.engine.speed = Number(btn.dataset.speed);
        document.querySelectorAll('[data-speed]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // BGM、静音 & 回中
    const btnBgm = document.getElementById('btn-bgm');
    btnBgm.addEventListener('click', () => {
      const on = sfx.toggleBGM();
      btnBgm.style.opacity = on ? '1' : '0.45';
      sfx.click();
    });
    const btnMute = document.getElementById('btn-mute');
    btnMute.addEventListener('click', () => {
      sfx.setMuted(!sfx.muted);
      btnMute.textContent = sfx.muted ? '🔇' : '🔊';
      if (!sfx.muted) sfx.click();
    });
    document.getElementById('btn-center').addEventListener('click', () => {
      sfx.click();
      this.renderer.zoom = 1.08;
      this.renderer.centerCamera();
    });
    document.getElementById('btn-open-rank').addEventListener('click', () => {
      sfx.click();
      this.openRankModal();
    });
    document.getElementById('btn-rescue-work').addEventListener('click', () => {
      this.engine.manualWorkBoost();
    });
    document.getElementById('btn-claim-quest').addEventListener('click', () => {
      const q = this.engine.getCurrentOnboardingQuest();
      if (q && q.done) this.engine.claimOnboardingQuest(q.id);
    });

    // 底部主按钮
    document.getElementById('btn-open-gacha').addEventListener('click', () => {
      sfx.click();
      this.exitBuildMode();
      this.openGachaShop();
    });
    document.getElementById('btn-toggle-build').addEventListener('click', () => {
      sfx.click();
      this.renderBuildDrawer();
      document.getElementById('build-drawer').classList.toggle('hidden');
      this.closeInspector();
    });
    document.getElementById('btn-close-build-drawer').addEventListener('click', () => {
      sfx.click();
      document.getElementById('build-drawer').classList.add('hidden');
    });
    document.getElementById('btn-cancel-build').addEventListener('click', () => {
      sfx.cancel();
      this.exitBuildMode();
    });
    document.getElementById('btn-auto-assign').addEventListener('click', () => {
      this.engine.autoAssignIdleWorkers();
      this.refreshInspectorIfOpen();
    });
    document.getElementById('btn-open-codex').addEventListener('click', () => {
      sfx.click();
      this.openCodex();
    });
    document.getElementById('btn-open-achievements').addEventListener('click', () => {
      sfx.click();
      this.openAchievements('ach');
    });
    document.getElementById('btn-show-combos').addEventListener('click', () => {
      sfx.click();
      this.openAchievements('combos');
    });

    // 通用弹窗关闭
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.cancel();
        document.getElementById(btn.dataset.closeModal).classList.add('hidden');
      });
    });

    // ESC 取消建造或关闭弹窗
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.renderer.buildModeType) {
          this.exitBuildMode();
        } else {
          document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
          this.closeInspector();
        }
      }
    });

    // 建筑检查器操作
    document.getElementById('btn-close-inspector').addEventListener('click', () => {
      sfx.cancel();
      this.closeInspector();
    });
    document.getElementById('btn-upgrade-building').addEventListener('click', () => {
      if (!this.selectedBuildingUid) return;
      const res = this.engine.upgradeBuilding(this.selectedBuildingUid);
      if (!res.ok && res.reason) this.showToast(res.reason, 'info');
      this.refreshInspectorIfOpen();
    });
    document.getElementById('btn-demolish-building').addEventListener('click', () => {
      if (!this.selectedBuildingUid) return;
      const res = this.engine.demolishBuilding(this.selectedBuildingUid);
      if (!res.ok && res.reason) {
        this.showToast(res.reason, 'info');
      } else {
        this.closeInspector();
      }
    });

    // 地图点击
    this.renderer.onTileClick = (gx, gy) => {
      if (this.renderer.buildModeType) {
        const res = this.engine.placeBuilding(this.renderer.buildModeType, gx, gy);
        if (!res.ok && res.reason) {
          sfx.cancel();
          this.showToast(res.reason, 'info');
        }
        return;
      }
      const b = this.engine.getBuildingAt(gx, gy);
      if (b) {
        sfx.click();
        this.openInspector(b.uid);
      } else {
        this.closeInspector();
      }
    };

    // 撕包互动手势
    this.bindPackRipInteraction();

    // 抽卡结果区按钮
    document.getElementById('btn-flip-all').addEventListener('click', () => {
      const slots = document.querySelectorAll('#reveal-cards .card-slot:not(.flipped)');
      slots.forEach((slot, idx) => {
        setTimeout(() => this.flipCardSlot(slot), idx * 110);
      });
    });
    document.getElementById('btn-reveal-assign').addEventListener('click', () => {
      this.engine.autoAssignIdleWorkers();
      document.getElementById('gacha-modal').classList.add('hidden');
    });
    document.getElementById('btn-pull-again').addEventListener('click', () => {
      sfx.click();
      this.showGachaStage('shop');
    });

    // 图鉴筛选 & 分享码召唤
    document.querySelectorAll('#codex-filters button').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.codexFilter = btn.dataset.rarity;
        document.querySelectorAll('#codex-filters button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.renderCodexGrid();
      });
    });
    document.getElementById('btn-import-code').addEventListener('click', () => {
      const input = document.getElementById('share-code-input');
      const parsed = decodeShareCode(input.value);
      if (!parsed) {
        sfx.cancel();
        this.showToast('档案码格式无效（示例：MW-41-16）', 'info');
        return;
      }
      const preview = generateWorkerById(parsed.personId, parsed.forcedRarity, parsed.age);
      sfx.click();
      this.showToast(
        `📜 档案查询：【${preview.rarity} · ${preview.name}】（${preview.era}）— ${preview.origin}（请通过卡包招募入园）`,
        'info'
      );
      input.value = '';
    });

    // 成就/相性 Tab 切换 & 重置存档
    document.querySelectorAll('.ach-tabs [data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.openAchievements(btn.dataset.tab);
      });
    });
    document.getElementById('btn-export-poster').addEventListener('click', () => {
      sfx.fanfare();
      this.downloadManorPoster();
    });
    document.getElementById('btn-export-save').addEventListener('click', () => {
      const str = this.engine.exportSaveString();
      navigator.clipboard?.writeText(str).catch(() => {});
      sfx.click();
      this.showToast('📤 存档码已复制到剪贴板！可妥善保存防丢档', 'combo');
    });
    document.getElementById('btn-import-save').addEventListener('click', () => {
      const code = prompt('请粘贴之前导出的存档码（Base64 字符串）：');
      if (!code) return;
      if (!this.engine.importSaveString(code)) {
        sfx.cancel();
        this.showToast('❌ 存档码无效或已损坏，导入失败', 'info');
      }
    });
    document.getElementById('btn-reset-save').addEventListener('click', () => {
      this.showConfirm(
        '🗑️ 重置本地存档',
        '确定要清空所有庄园进度、金币、建筑和名人名册并重新开局吗？此操作无法撤销。',
        () => this.engine.resetSave()
      );
    });

    // 监听引擎回调（对检查面板做节流，避免 3 倍速频繁重建 DOM 导致按钮点不中）
    this._lastInspectorRefresh = 0;
    this.engine.onChange = () => {
      this.updateHUD();
      const now = performance.now();
      if (now - this._lastInspectorRefresh >= 650) {
        this._lastInspectorRefresh = now;
        this.refreshInspectorIfOpen();
      }
    };
    this.engine.onToast = (msg, type) => this.showToast(msg, type);
    this.engine.onAnnualAward = (data) => this.showAnnualAward(data);
    this.engine.onWorldEvent = (data) => this.showWorldEventModal(data);
  }

  // 统一橡木羊皮纸确认弹窗（彻底替换浏览器原生 confirm）
  showConfirm(title, msg, onOk) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-msg').textContent = msg;
    const btnOk = document.getElementById('btn-confirm-ok');
    const btnCancel = document.getElementById('btn-confirm-cancel');
    const close = () => modal.classList.add('hidden');
    btnOk.onclick = () => {
      close();
      onOk();
    };
    btnCancel.onclick = () => {
      sfx.cancel();
      close();
    };
    modal.classList.remove('hidden');
  }

  updateHUD() {
    document.getElementById('hud-gold').textContent = Math.floor(this.engine.gold).toLocaleString();
    document.getElementById('gacha-gold').textContent = Math.floor(this.engine.gold).toLocaleString();
    const foodEl = document.getElementById('hud-food');
    if (foodEl) {
      const ledger = this.engine.getMonthlyLedger();
      foodEl.textContent = `-${ledger.total}/月`;
      foodEl.parentElement.title = `本月预计运营支出 ${ledger.total}G：口粮 ${ledger.food}G + 名人月薪 ${ledger.wages}G + 建筑维护 ${ledger.upkeep}G + 领主税 ${ledger.tax}G`;
    }
    document.getElementById('hud-rep').textContent = Math.floor(this.engine.reputation).toLocaleString();
    document.getElementById('hud-pop').textContent = `${this.engine.getDeployedCount()}/${this.engine.getMaxDeployedWorkers()}`;
    document.getElementById('hud-combos').textContent = `${this.engine.activeCombos.length} 相性`;

    // 庄园星级胶囊（可晋升时金色闪烁提醒！）
    const rankInfo = this.engine.getManorRankInfo();
    const canPromo = this.engine.canPromoteRank().ok;
    const rankEl = document.getElementById('hud-rank');
    const rankPill = document.getElementById('btn-open-rank');
    if (rankEl && rankPill) {
      rankEl.textContent = `${'★'.repeat(rankInfo.star)} ${rankInfo.name}${canPromo ? ' ⬆️' : ''}`;
      rankPill.classList.toggle('rank-ready', canPromo);
    }

    // 新手 5 步目标条
    const q = this.engine.getCurrentOnboardingQuest();
    const qBar = document.getElementById('quest-bar');
    if (qBar) {
      if (q) {
        qBar.classList.remove('hidden');
        document.getElementById('quest-title').textContent = q.title;
        document.getElementById('quest-hint').textContent = q.hint;
        const btnClaim = document.getElementById('btn-claim-quest');
        btnClaim.textContent = `🎁 领取 +${q.rewardGold}G`;
        btnClaim.classList.toggle('hidden', !q.done);
      } else {
        qBar.classList.add('hidden');
      }
    }

    // 破产急救按钮（金币 < 100 时浮现）
    const rescueBtn = document.getElementById('btn-rescue-work');
    if (rescueBtn) {
      rescueBtn.classList.toggle('hidden', this.engine.gold >= 100);
    }

    // 当前进行中的世界历史事件提示条
    const evPill = document.getElementById('event-pill');
    if (evPill) {
      if (this.engine.activeEvent) {
        evPill.textContent = `${this.engine.activeEvent.title}（剩余 ${this.engine.activeEvent.monthsLeft} 月）`;
        evPill.classList.remove('hidden');
      } else {
        evPill.classList.add('hidden');
      }
    }

    const season = SEASONS[Math.floor((this.engine.month - 1) / 3) % 4];
    document.getElementById('hud-date').textContent = `第${this.engine.year}年 ${this.engine.month}月 · ${season}`;

    const claimable = this.engine.getClaimableAchievements().length;
    const badge = document.getElementById('ach-badge');
    if (claimable > 0) {
      badge.textContent = claimable;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  // 建造抽屉
  renderBuildDrawer() {
    const list = document.getElementById('build-list');
    list.innerHTML = '';
    for (const id of BUILDABLE_IDS) {
      const def = BUILDINGS[id];
      const cost = this.engine.getBuildingCost(id);
      const item = document.createElement('div');
      item.className = 'build-item';
      item.dataset.buildId = id;
      item.innerHTML = `
        <div class="build-item-top">
          <span>${def.name}</span>
          <span class="build-cost">${cost.toLocaleString()}G</span>
        </div>
        <div class="build-desc">${def.desc}</div>
      `;
      item.addEventListener('click', () => {
        sfx.click();
        this.enterBuildMode(id);
      });
      list.appendChild(item);
    }
  }

  enterBuildMode(type) {
    this.renderer.buildModeType = type;
    this.closeInspector();
    const def = BUILDINGS[type];
    const cost = this.engine.getBuildingCost(type);
    document.getElementById('build-banner-text').textContent = `正在建造【${def.name}】(${cost.toLocaleString()}G) — 点击空草地放置，相邻相性会亮金线！`;
    document.getElementById('build-banner').classList.remove('hidden');
    document.getElementById('build-drawer').classList.add('hidden');
  }

  exitBuildMode() {
    this.renderer.buildModeType = null;
    document.getElementById('build-banner').classList.add('hidden');
  }

  // 右侧建筑检查器与派工
  openInspector(buildingUid) {
    this.selectedBuildingUid = buildingUid;
    this.renderer.selectedBuildingUid = buildingUid;
    document.getElementById('inspector-panel').classList.remove('hidden');
    this.refreshInspectorIfOpen();
  }

  closeInspector() {
    this.selectedBuildingUid = null;
    this.renderer.selectedBuildingUid = null;
    document.getElementById('inspector-panel').classList.add('hidden');
  }

  refreshInspectorIfOpen() {
    if (!this.selectedBuildingUid) return;
    const b = this.engine.getBuildingByUid(this.selectedBuildingUid);
    if (!b) {
      this.closeInspector();
      return;
    }
    const def = BUILDINGS[b.type];
    const statLabel = STAT_KEYS.find((s) => s.key === def.mainStat)?.label || '体力';
    document.getElementById('insp-title').textContent = `${def.name} Lv.${b.level}`;
    document.getElementById('insp-sub').textContent =
      def.maxWorkers > 0
        ? `主属性：${statLabel} · 基础产出 ${def.baseGold}G`
        : def.desc;

    // 相性展示
    const combo = this.engine.getBuildingComboBonus(b.uid);
    const comboBox = document.getElementById('insp-combos');
    comboBox.innerHTML = combo.names.length
      ? combo.names.map((n) => `<span class="combo-chip">✨ ${n} (+${Math.round(combo.goldBonus * 100)}%)</span>`).join('')
      : '<span class="insp-sub">暂未触发相性（挨着搭配建筑可获得巨额加成）</span>';

    // 升级按钮
    const upgBtn = document.getElementById('btn-upgrade-building');
    if (b.level >= 4) {
      upgBtn.textContent = '★ 已满级';
      upgBtn.disabled = true;
    } else {
      const upgCost = Math.round((def.cost || 200) * (0.9 + b.level * 0.65));
      upgBtn.textContent = `⬆️ 升级 (${upgCost}G)`;
      upgBtn.disabled = false;
    }
    document.getElementById('btn-demolish-building').style.display = b.type === 'manor_hall' ? 'none' : '';

    // 在岗员工
    const assigned = this.engine.getWorkersAtBuilding(b.uid);
    document.getElementById('insp-slot-count').textContent = `${assigned.length}/${def.maxWorkers}`;
    const assignedList = document.getElementById('insp-assigned-list');
    assignedList.innerHTML = '';

    if (def.maxWorkers === 0) {
      assignedList.innerHTML = '<div class="insp-sub">本设施为休息/扩容设施，无需派驻人员。</div>';
    } else if (assigned.length === 0) {
      assignedList.innerHTML = '<div class="insp-sub">空岗中！快从下方点选打工人上岗干活。</div>';
    } else {
      for (const w of assigned) {
        const r = getRarityInfo(w.rarity);
        const leftY = Math.max(0, (w.maxAge || w.age + 15) - w.age);
        const food = getWorkerMonthlyFood(w, def);
        const job = getJobInfo(w.jobId);
        const jobLv = w.jobLevels?.[w.jobId] || 1;
        const aff = getJobAffinity(w, w.jobId);
        const affIcon = aff.kind === 'buff' ? '🔥' : aff.kind === 'debuff' ? '⚠️' : '';
        const el = document.createElement('div');
        el.className = 'worker-mini';
        el.innerHTML = `
          <img src="${this.getPortrait(w)}" alt="" />
          <div class="worker-mini-info">
            <div class="worker-mini-name">
              <span class="rarity-tag" style="background:${r.color}">${w.rarity}</span>
              <span>${w.name}</span>
              <span style="font-size:10px;color:${leftY <= 4 ? '#c0392b' : '#754624'}">${w.age}/${w.maxAge || w.age + 15}岁</span>
            </div>
            <div class="worker-mini-meta">${job.icon}${job.name}Lv.${jobLv}${affIcon} · 🍚${food}/月</div>
            <div class="stamina-bar"><div class="stamina-fill" style="width:${Math.round(w.stamina)}%"></div></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px">
            <button class="px-btn px-btn-sm px-btn-gold btn-open-job" data-job-uid="${w.uid}">🎓转职</button>
            <button class="px-btn px-btn-sm btn-unassign-worker">下岗</button>
          </div>
        `;
        el.querySelector('.btn-open-job').addEventListener('click', (e) => {
          e.stopPropagation();
          sfx.click();
          this.openJobModal(w.uid);
        });
        el.querySelector('.btn-unassign-worker').addEventListener('click', (e) => {
          e.stopPropagation();
          sfx.cancel();
          this.engine.assignWorker(w.uid, null);
        });
        assignedList.appendChild(el);
      }
    }

    // 空闲员工列表（按匹配度降序）
    const idleList = document.getElementById('insp-idle-list');
    idleList.innerHTML = '';
    if (def.maxWorkers > 0) {
      const idle = this.engine.workers
        .filter((w) => !w.assignedBuildingId)
        .sort((a, b2) => (b2.stats[def.mainStat] || 0) - (a.stats[def.mainStat] || 0));
      if (idle.length === 0) {
        idleList.innerHTML = '<div class="insp-sub">暂无空闲打工人，快去抽卡招募吧！</div>';
      } else {
        for (const w of idle.slice(0, 12)) {
          const r = getRarityInfo(w.rarity);
          const el = document.createElement('div');
          el.className = 'worker-mini';
          el.innerHTML = `
            <img src="${this.getPortrait(w)}" alt="" />
            <div class="worker-mini-info">
              <div class="worker-mini-name">
                <span class="rarity-tag" style="background:${r.color}">${w.rarity}</span>
                <span>${w.name}</span>
              </div>
              <div class="worker-mini-meta">${statLabel}:${w.stats[def.mainStat]} · ${w.traitIds.map((id) => getTraitById(id)?.name).join(' / ')}</div>
            </div>
            <span class="px-btn px-btn-sm px-btn-green">上岗</span>
          `;
          el.addEventListener('click', () => {
            const res = this.engine.assignWorker(w.uid, b.uid);
            if (!res.ok && res.reason) {
              sfx.cancel();
              this.showToast(res.reason, 'info');
            }
          });
          idleList.appendChild(el);
        }
      }
    }
  }

  // ===== 抽卡室（选包 -> 互动撕包 -> 3D 全息翻牌） =====
  openGachaShop() {
    this.updateHUD();
    this.showGachaStage('shop');
    document.getElementById('gacha-modal').classList.remove('hidden');
  }

  showGachaStage(stage) {
    document.getElementById('gacha-shop-stage').classList.toggle('hidden', stage !== 'shop');
    document.getElementById('gacha-rip-stage').classList.toggle('hidden', stage !== 'rip');
    document.getElementById('gacha-reveal-stage').classList.toggle('hidden', stage !== 'reveal');
  }

  renderPackShop() {
    const grid = document.getElementById('pack-grid');
    grid.innerHTML = '';
    for (const pack of PACKS) {
      const packImgUrl = `../../assets/manor/v2/packs/pack_${pack.id}.png`;
      const card = document.createElement('div');
      card.className = 'pack-card';
      card.style.background = `linear-gradient(155deg, ${pack.colorA}, ${pack.colorB})`;
      card.innerHTML = `
        <div>
          <span class="pack-card-badge">${pack.badge}</span>
          <div class="pack-card-art">
            <img src="${packImgUrl}" alt="${pack.name}" onerror="this.style.display='none'" />
          </div>
          <div class="pack-card-title">${pack.name}</div>
          <div class="pack-card-sub">${pack.subtitle}</div>
        </div>
        <div>
          <div class="pack-card-odds">
            SSR:${pack.weights.SSR}% · UR:${pack.weights.UR}% · 共${pack.count}张
          </div>
          <button class="px-btn px-btn-gold" style="width:100%">💰 ${pack.cost.toLocaleString()}G 购买开包</button>
        </div>
      `;
      card.querySelector('button').addEventListener('click', () => this.buyPack(pack));
      grid.appendChild(card);
    }
  }

  buyPack(pack) {
    if (this.engine.gold < pack.cost) {
      sfx.cancel();
      this.showToast(`金币不足！需要 ${pack.cost}G，等庄园小人再干一会儿~`, 'info');
      return;
    }
    this.engine.gold -= pack.cost;
    this.activePack = pack;
    this.pendingPull = openPack(pack.id);
    this.engine.addPulledWorkers(this.pendingPull);
    sfx.click();

    const flap = document.getElementById('pack-top-flap');
    const body = document.getElementById('pack-body');
    const packImgUrl = `../../assets/manor/v2/packs/pack_${pack.id}.png`;
    flap.classList.remove('torn');
    flap.style.background = pack.colorB;
    body.style.backgroundImage = `url('${packImgUrl}'), linear-gradient(155deg, ${pack.colorA}, ${pack.colorB})`;
    body.style.backgroundSize = 'contain, cover';
    body.style.backgroundRepeat = 'no-repeat, no-repeat';
    body.style.backgroundPosition = 'center, center';
    document.getElementById('rip-pack-name').textContent = pack.name;
    document.getElementById('rip-pack-badge').textContent = pack.badge;
    document.getElementById('tear-progress-fill').style.width = '0%';
    document.getElementById('booster-pack').classList.remove('ripping');

    this.showGachaStage('rip');
  }

  bindPackRipInteraction() {
    const packEl = document.getElementById('booster-pack');
    const fillEl = document.getElementById('tear-progress-fill');
    let tearing = false;
    let startX = 0;
    let torn = false;

    const completeTear = () => {
      if (torn || !this.pendingPull) return;
      torn = true;
      tearing = false;
      fillEl.style.width = '100%';
      packEl.classList.add('ripping');
      document.getElementById('pack-top-flap').classList.add('torn');
      sfx.tear();
      setTimeout(() => {
        torn = false;
        this.renderRevealCards(this.pendingPull);
        this.showGachaStage('reveal');
      }, 420);
    };

    packEl.addEventListener('pointerdown', (e) => {
      tearing = true;
      startX = e.clientX;
      packEl.classList.add('ripping');
    });

    window.addEventListener('pointermove', (e) => {
      if (!tearing) return;
      const pct = Math.max(0, Math.min(100, ((e.clientX - startX) / 145) * 100));
      fillEl.style.width = `${pct}%`;
      if (pct >= 88) completeTear();
    });

    window.addEventListener('pointerup', () => {
      if (!tearing) return;
      tearing = false;
      packEl.classList.remove('ripping');
      if (!torn) fillEl.style.width = '0%';
    });

    document.getElementById('btn-quick-rip').addEventListener('click', completeTear);
  }

  buildWorkerCardInnerHTML(w, allowSell = false) {
    const r = getRarityInfo(w.rarity);
    const statsHtml = STAT_KEYS.map(
      (s) => `<div class="stat-mini"><span>${s.short}</span><span>${w.stats[s.key]}</span></div>`
    ).join('');
    const traitsHtml = w.traitIds
      .map((id) => {
        const t = getTraitById(id);
        return t ? `<span class="trait-pill" style="background:${t.color}" title="${t.desc}">${t.name}</span>` : '';
      })
      .join('');

    const maxAge = w.maxAge || (w.age + 18);
    const leftYears = Math.max(0, maxAge - w.age);
    const startAge = w.startAge || Math.max(18, w.age - 4);
    const lifePct = Math.max(4, Math.min(100, Math.round((leftYears / Math.max(1, maxAge - startAge)) * 100)));
    const assignedB = w.assignedBuildingId ? this.engine.getBuildingByUid(w.assignedBuildingId) : null;
    const food = getWorkerMonthlyFood(w, assignedB ? BUILDINGS[assignedB.type] : null);
    const price = evaluateWorkerPrice(w);
    const job = getJobInfo(w.jobId);
    const jobLv = w.jobLevels?.[w.jobId] || 1;
    const aff = getJobAffinity(w, w.jobId);
    const affBadge =
      aff.kind === 'buff'
        ? `<span class="aff-pill aff-buff" title="${aff.desc}">🔥 ${aff.label}</span>`
        : aff.kind === 'debuff'
        ? `<span class="aff-pill aff-debuff" title="${aff.desc}">⚠️ ${aff.label}</span>`
        : '';

    return `
      <div class="card-holo"></div>
      <div class="card-top-row">
        <span class="rarity-tag" style="background:${r.color}">${w.rarity} · ${r.name}</span>
        <span class="card-pct">${w.percentile}</span>
      </div>
      <div class="card-portrait-box">
        <img src="${this.getPortrait(w)}" alt="${w.name}" />
        <span class="card-id-stamp">${formatPersonId(w.personId)}</span>
      </div>
      <div class="card-name" title="${w.name}">${w.name} <span style="font-weight:600;font-size:10px;color:#7a6248">${w.era || `${w.age}岁`}</span></div>
      <div class="card-job-row">
        <span class="job-chip">${job.icon} ${job.name}${job.id !== 'apprentice' ? ` Lv.${jobLv}` : ''}</span>
        ${affBadge}
      </div>
      <div class="card-life-row">
        <span style="color:${leftYears <= 4 ? '#c0392b' : '#5c3317'}">⏳ ${w.age}/${maxAge}岁 (余${leftYears}年)</span>
        <span>🍚 ${food}G/月</span>
      </div>
      <div class="life-bar"><div class="life-fill" style="width:${lifePct}%;background:${leftYears <= 4 ? '#e74c3c' : lifePct < 45 ? '#f39c12' : '#4caf50'}"></div></div>
      <div class="card-origin">${w.origin}</div>
      <div class="card-stats-grid">${statsHtml}</div>
      <div class="card-traits">${traitsHtml}</div>
      <div class="card-wish">💭 ${w.wish?.fulfilled ? '✅ ' : ''}${w.wish?.text || ''}</div>
      <div class="card-footer-btns">
        ${
          allowSell
            ? `<button class="px-btn px-btn-sm px-btn-gold card-job-btn" data-job-uid="${w.uid}">🎓 转职</button>
               <button class="px-btn px-btn-sm px-btn-danger card-sell-btn" data-sell-uid="${w.uid}" title="按能力、词条、职业与剩余寿命实时估价出售">💰 +${price}G</button>`
            : `<button class="px-btn px-btn-sm card-code-btn" data-copy-code="${w.shareCode}" title="复制分享码">📋 ${w.shareCode}</button>`
        }
      </div>
    `;
  }

  attachHoloTilt(el) {
    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      const rx = ((y - 50) / 50) * -9;
      const ry = ((x - 50) / 50) * 9;
      el.style.setProperty('--mx', `${x}%`);
      el.style.setProperty('--my', `${y}%`);
      el.style.transform = `perspective(700px) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.03)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transform = '';
    });
  }

  renderRevealCards(workers) {
    const box = document.getElementById('reveal-cards');
    box.innerHTML = '';
    for (const w of workers) {
      const slot = document.createElement('div');
      slot.className = 'card-slot';
      slot.dataset.rarity = w.rarity;
      slot.innerHTML = `
        <div class="card-inner">
          <div class="card-face card-back glow-${w.rarity}">
            <img class="card-back-art" src="../../assets/manor/v2/packs/card_back.png" alt="卡背" />
            <div class="card-back-hint">点击翻开</div>
          </div>
          <div class="card-face card-front tier-${w.rarity}">
            ${this.buildWorkerCardInnerHTML(w)}
          </div>
        </div>
      `;

      slot.addEventListener('click', (e) => {
        if (e.target.closest('[data-copy-code]')) {
          this.copyShareCode(w.shareCode);
          return;
        }
        if (!slot.classList.contains('flipped')) {
          this.flipCardSlot(slot);
        }
      });

      this.attachHoloTilt(slot);
      box.appendChild(slot);
    }
  }

  flipCardSlot(slot) {
    if (slot.classList.contains('flipped')) return;
    slot.classList.add('flipped');
    sfx.rarity(slot.dataset.rarity || 'N');
  }

  copyShareCode(code) {
    navigator.clipboard?.writeText(code).catch(() => {});
    sfx.click();
    this.showToast(`📋 已复制分享码：${code}`, 'info');
  }

  // ===== 图鉴弹窗 =====
  openCodex() {
    this.renderCodexGrid();
    document.getElementById('codex-modal').classList.remove('hidden');
  }

  renderCodexGrid() {
    const grid = document.getElementById('codex-grid');
    const list =
      this.codexFilter === 'ALL'
        ? this.engine.workers
        : this.engine.workers.filter((w) => w.rarity === this.codexFilter);
    const uniqueCount = this.engine.unlockedCelebrityIds.size;
    document.getElementById('codex-count').textContent = `已解锁 ${uniqueCount}/${getTotalCelebrityCount()} 位世界名人 · 现存 ${this.engine.workers.length} 人`;
    grid.innerHTML = '';

    if (list.length === 0) {
      grid.innerHTML = '<div class="insp-sub">该稀有度下目前没有在世打工人，快去抽卡招募吧！</div>';
      return;
    }

    for (const w of list) {
      const card = document.createElement('div');
      card.className = `codex-card tier-${w.rarity}`;
      card.innerHTML = this.buildWorkerCardInnerHTML(w, true);
      const copyBtn = card.querySelector('[data-copy-code]');
      if (copyBtn) {
        copyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.copyShareCode(w.shareCode);
        });
      }
      const jobBtn = card.querySelector('[data-job-uid]');
      if (jobBtn) {
        jobBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          sfx.click();
          this.openJobModal(w.uid);
        });
      }
      const sellBtn = card.querySelector('[data-sell-uid]');
      if (sellBtn) {
        sellBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const price = evaluateWorkerPrice(w);
          this.showConfirm(
            '💰 名人转会出售',
            `确定要将【${w.rarity} · ${w.name}】(${w.age}/${w.maxAge}岁) 转会出售给其他庄园，换取 +${price}G 吗？`,
            () => {
              this.engine.sellWorker(w.uid);
              this.renderCodexGrid();
            }
          );
        });
      }
      this.attachHoloTilt(card);
      grid.appendChild(card);
    }
  }

  // ===== 名人转职中心弹窗（展示每个职业对该名人的专属 Buff / Debuff！） =====
  openJobModal(workerUid) {
    const w = this.engine.workers.find((x) => x.uid === workerUid);
    if (!w) return;
    const curJob = getJobInfo(w.jobId);
    const curLv = w.jobLevels?.[w.jobId] || 1;
    const curExp = w.jobExp?.[w.jobId] || 0;
    const nextReq = JOB_EXP_PER_LEVEL[curLv] || 25;
    const mastered = w.masteredJobs || [];
    const price = evaluateWorkerPrice(w);

    const teaCost = this.engine.getLongevityTeaCost(w);
    document.getElementById('job-modal-title').textContent = `🎓 【${w.name}】转职与延寿培养`;
    document.getElementById('job-worker-summary').innerHTML = `
      <img src="${this.getPortrait(w)}" alt="${w.name}" />
      <div style="flex:1">
        <div style="font-weight:900;font-size:15px">
          ${w.name} <span style="font-size:12px;color:#754624">(${w.era || ''})</span>
          · ⏳ ${w.age}/${w.maxAge || w.age + 16}岁 · 身价 <span style="color:#b45309">💰 ${price}G</span>
        </div>
        <div style="font-size:12px;margin-top:3px">
          当前职业：<b>${curJob.icon} ${curJob.name}</b> ${curJob.id !== 'apprentice' ? `(Lv.${curLv}/${MAX_JOB_LEVEL}${curLv < MAX_JOB_LEVEL ? ` · EXP ${Math.floor(curExp)}/${nextReq}` : ' · 已精通！'})` : ''}
        </div>
        <div style="font-size:11px;color:#6e4b2e;margin-top:4px">
          已精通被动（永久继承）：${mastered.length ? mastered.map((id) => `<span class="combo-chip">${JOBS[id]?.icon}${JOBS[id]?.name}</span>`).join(' ') : '暂无（任意职业练满 Lv.5 即可永久解锁！）'}
        </div>
      </div>
      <button id="btn-longevity-tea" class="px-btn px-btn-sm px-btn-green" title="延寿长生茶：永久增加 +8 年寿限并回满体力"><img class="px-ico" src="../../assets/manor/v2/ui/icon_tea.png" alt="" /> 延寿+8年<br/>(${teaCost}G)</button>
    `;
    document.getElementById('btn-longevity-tea').addEventListener('click', () => {
      const res = this.engine.extendWorkerLifespan(w.uid);
      if (!res.ok && res.reason) {
        sfx.cancel();
        this.showToast(res.reason, 'info');
      } else {
        this.openJobModal(w.uid);
        if (!document.getElementById('codex-modal').classList.contains('hidden')) {
          this.renderCodexGrid();
        }
      }
    });

    const renderJobGrid = (containerId, jobIds) => {
      const box = document.getElementById(containerId);
      box.innerHTML = '';
      for (const jid of jobIds) {
        const j = JOBS[jid];
        const lv = w.jobLevels?.[jid] || 0;
        const isCurrent = w.jobId === jid;
        const isMastered = mastered.includes(jid);
        const unlock = canUnlockJob(w, jid);
        const aff = getJobAffinity(w, jid);

        const affHtml =
          aff.kind === 'buff'
            ? `<div class="job-aff job-aff-buff">🔥 ${aff.tag} · ${aff.label}：${aff.desc}</div>`
            : aff.kind === 'debuff'
            ? `<div class="job-aff job-aff-debuff">⚠️ ${aff.tag} · ${aff.label}：${aff.desc}</div>`
            : `<div class="job-aff job-aff-neutral">✅ ${aff.tag}</div>`;

        const card = document.createElement('div');
        card.className = `job-card ${isCurrent ? 'current' : ''} ${!unlock.ok ? 'locked' : ''} aff-${aff.kind}`;
        card.innerHTML = `
          <div class="job-card-top">
            <span class="job-card-name">${j.icon} ${j.name}</span>
            <span class="job-card-lv">${isMastered ? '👑 精通' : lv > 0 ? `Lv.${lv}` : '未修'}</span>
          </div>
          <div class="job-card-desc">${j.desc}</div>
          <div class="job-card-mastery">满级永久：${j.masteryDesc}</div>
          ${affHtml}
          <div style="margin-top:auto;padding-top:6px">
            ${
              isCurrent
                ? `<button class="px-btn px-btn-sm" style="width:100%" disabled>当前职业</button>`
                : !unlock.ok
                ? `<button class="px-btn px-btn-sm" style="width:100%;opacity:0.65" disabled>🔒 ${unlock.reason}</button>`
                : `<button class="px-btn px-btn-sm ${aff.kind === 'debuff' ? 'px-btn-danger' : 'px-btn-gold'}" style="width:100%">🎓 转职 (${j.cost}G)</button>`
            }
          </div>
        `;
        if (!isCurrent && unlock.ok) {
          card.querySelector('button').addEventListener('click', () => {
            const res = this.engine.changeWorkerJob(w.uid, jid);
            if (!res.ok && res.reason) {
              sfx.cancel();
              this.showToast(res.reason, 'info');
            } else {
              this.openJobModal(w.uid);
              if (!document.getElementById('codex-modal').classList.contains('hidden')) {
                this.renderCodexGrid();
              }
            }
          });
        }
        box.appendChild(card);
      }
    };

    renderJobGrid('job-basic-grid', BASIC_JOB_IDS);
    renderJobGrid('job-adv-grid', ADVANCED_JOB_IDS);
    document.getElementById('job-modal').classList.remove('hidden');
  }

  // ===== 成就 & 相性辞典 =====
  openAchievements(tab = 'ach') {
    document.querySelectorAll('.ach-tabs [data-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    const achBox = document.getElementById('ach-list');
    const comboBox = document.getElementById('combo-list');
    achBox.classList.toggle('hidden', tab !== 'ach');
    comboBox.classList.toggle('hidden', tab !== 'combos');

    achBox.innerHTML = '';
    for (const a of ACHIEVEMENTS) {
      const claimed = this.engine.claimedAchievements.has(a.id);
      const ready = !claimed && a.check(this.engine);
      const row = document.createElement('div');
      row.className = `ach-row ${claimed ? 'done' : ''}`;
      row.innerHTML = `
        <div>
          <div class="ach-title">${claimed ? '✅ ' : ''}${a.name}</div>
          <div class="ach-desc">${a.desc}</div>
        </div>
        <div>
          ${
            claimed
              ? '<span class="insp-sub">已领取</span>'
              : ready
              ? `<button class="px-btn px-btn-gold px-btn-sm">领取 +${a.rewardGold}G</button>`
              : `<span class="insp-sub">奖励 ${a.rewardGold}G</span>`
          }
        </div>
      `;
      if (ready) {
        row.querySelector('button').addEventListener('click', () => {
          this.engine.claimAchievement(a.id);
          this.openAchievements('ach');
        });
      }
      achBox.appendChild(row);
    }

    comboBox.innerHTML = '';
    for (const c of BUILDING_COMBOS) {
      const active = this.engine.activeCombos.some((x) => x.comboId === c.id);
      const names = c.requires.map((id) => BUILDINGS[id]?.name || id).join(' + ');
      const row = document.createElement('div');
      row.className = `ach-row ${active ? 'done' : ''}`;
      row.innerHTML = `
        <div>
          <div class="ach-title">${active ? '✨ 已激活 · ' : ''}${c.name}</div>
          <div class="ach-desc">组合：${names} — ${c.desc}</div>
        </div>
        <span class="combo-chip">+${Math.round(c.bonusGold * 100)}% 金币</span>
      `;
      comboBox.appendChild(row);
    }

    document.getElementById('ach-modal').classList.remove('hidden');
  }

  // ===== 庄园 5 星晋升弹窗 =====
  openRankModal() {
    const list = document.getElementById('rank-list');
    list.innerHTML = '';
    const check = this.engine.canPromoteRank();

    for (const r of MANOR_RANKS) {
      const reached = this.engine.manorRank >= r.star;
      const isNext = this.engine.manorRank + 1 === r.star;
      const row = document.createElement('div');
      row.className = `ach-row ${reached ? 'done' : ''}`;
      row.innerHTML = `
        <div>
          <div class="ach-title">${'★'.repeat(r.star)} ${r.name} ${reached ? '✅' : ''}</div>
          <div class="ach-desc">
            条件：声望 ≥ ${r.reqRep} · 建筑 ≥ ${r.reqBuildings} · 相性 ≥ ${r.reqCombos} · 经费 ${r.reqGold.toLocaleString()}G<br/>
            永久光环：全园收益 +${Math.round(r.goldBonus * 100)}%，在岗容量 +${r.capBonus}
          </div>
        </div>
        <div>
          ${
            reached
              ? '<span class="insp-sub">已达成</span>'
              : isNext && check.ok
              ? `<button class="px-btn px-btn-gold px-btn-sm">⬆️ 立即晋升</button>`
              : isNext
              ? `<span class="insp-sub">${check.reason}</span>`
              : '<span class="insp-sub">未解锁</span>'
          }
        </div>
      `;
      if (isNext && check.ok) {
        row.querySelector('button').addEventListener('click', () => {
          this.engine.promoteManorRank();
          this.openRankModal();
        });
      }
      list.appendChild(row);
    }
    document.getElementById('rank-modal').classList.remove('hidden');
  }

  // ===== 世界历史大事件抉择弹窗（国王高价挖角） =====
  showWorldEventModal({ event, worker, offer }) {
    const modal = document.getElementById('event-modal');
    document.getElementById('event-modal-title').textContent = event.title;
    document.getElementById('event-modal-desc').textContent =
      `邻国国王点名想挖走你的【${worker.rarity} · ${worker.name}】(${worker.age}/${worker.maxAge}岁)，愿出 1.6 倍天价 +${offer.toLocaleString()}G！卖还是留？`;

    const btnAccept = document.getElementById('btn-event-accept');
    const btnDecline = document.getElementById('btn-event-decline');
    btnAccept.textContent = `💰 高价卖掉 (+${offer.toLocaleString()}G)`;
    btnAccept.onclick = () => {
      modal.classList.add('hidden');
      const idx = this.engine.workers.findIndex((x) => x.uid === worker.uid);
      if (idx !== -1) {
        this.engine.workers.splice(idx, 1);
        this.engine.gold += offer;
        this.engine.stats.workersSold = (this.engine.stats.workersSold || 0) + 1;
        this.engine.syncAgents();
        sfx.fanfare();
        this.showToast(`👑 成交！邻国国王以天价 +${offer.toLocaleString()}G 挖走了【${worker.name}】！`, 'combo');
        this.engine.notifyChange();
        this.engine.save();
      }
    };
    btnDecline.onclick = () => {
      modal.classList.add('hidden');
      worker.stamina = 100;
      worker.mood = 100;
      sfx.click();
      this.showToast(`❤️ 你婉拒了国王的挖角，【${worker.name}】感动得满血复活！`, 'wish');
      this.engine.notifyChange();
    };
    modal.classList.remove('hidden');
  }

  // ===== 📸 一键生成星露谷羊皮纸风 PNG 庄园战报分享图 =====
  downloadManorPoster() {
    const c = document.createElement('canvas');
    c.width = 720;
    c.height = 420;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // 橡木双层边框 + 暖羊皮纸背景
    ctx.fillStyle = '#4a250d';
    ctx.fillRect(0, 0, 720, 420);
    ctx.fillStyle = '#9c5a25';
    ctx.fillRect(6, 6, 708, 408);
    ctx.fillStyle = '#f8e7c4';
    ctx.fillRect(14, 14, 692, 392);
    ctx.strokeStyle = '#d69852';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, 680, 380);

    const rankInfo = this.engine.getManorRankInfo();
    const season = SEASONS[Math.floor((this.engine.month - 1) / 3) % 4];

    // 标题与星级
    ctx.fillStyle = '#4a250d';
    ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
    ctx.fillText('《群星打工人庄园》· 庄园主战报', 38, 66);

    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText(`${'★'.repeat(rankInfo.star)} ${rankInfo.name}  |  第 ${this.engine.year} 年 ${this.engine.month} 月 · ${season}`, 38, 100);

    // 统计数据卡片
    const metrics = [
      ['庄园资产', `${Math.floor(this.engine.gold).toLocaleString()} G`],
      ['累计声望', `${Math.floor(this.engine.reputation).toLocaleString()} ★`],
      ['已解锁名人', `${this.engine.unlockedCelebrityIds.size} / ${getTotalCelebrityCount()} 位`],
      ['建筑 / 相性', `${this.engine.buildings.length} 栋 / ${this.engine.activeCombos.length} 相性`],
    ];
    metrics.forEach(([label, val], i) => {
      const mx = 38 + (i % 2) * 205;
      const my = 128 + Math.floor(i / 2) * 86;
      ctx.fillStyle = '#fff9ec';
      ctx.strokeStyle = '#4a250d';
      ctx.lineWidth = 2.5;
      ctx.fillRect(mx, my, 190, 70);
      ctx.strokeRect(mx, my, 190, 70);
      ctx.fillStyle = '#754624';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText(label, mx + 12, my + 24);
      ctx.fillStyle = '#3b200c';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(val, mx + 12, my + 52);
    });

    // 右侧：头牌 MVP 名人展示卡
    const sorted = [...this.engine.workers].sort((a, b) => evaluateWorkerPrice(b) - evaluateWorkerPrice(a));
    const mvp = sorted[0];
    ctx.fillStyle = '#fff4d4';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 3;
    ctx.fillRect(462, 128, 220, 240);
    ctx.strokeRect(462, 128, 220, 240);

    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
    ctx.fillText('👑 镇园头牌 MVP', 506, 154);

    const finalize = () => {
      ctx.fillStyle = '#754624';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText('—— 把全世界名人招进庄园打工 · Manor 100B v1.0', 38, 372);
      const a = document.createElement('a');
      a.download = `manor-report-Y${this.engine.year}.png`;
      a.href = c.toDataURL('image/png');
      a.click();
      this.showToast('📸 庄园战报 PNG 已生成并开始下载！', 'combo');
    };

    if (mvp) {
      const mvpPrice = evaluateWorkerPrice(mvp);
      const mvpJob = getJobInfo(mvp.jobId);
      ctx.fillStyle = '#4a250d';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${mvp.rarity} · ${mvp.name}`, 482, 294);
      ctx.fillStyle = '#754624';
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${mvpJob.icon} ${mvpJob.name} · ${mvp.age}/${mvp.maxAge}岁`, 482, 318);
      ctx.fillStyle = '#c0392b';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(`身价 ${mvpPrice.toLocaleString()}G`, 482, 346);

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.drawImage(img, 522, 166, 100, 100);
        finalize();
      };
      img.onerror = finalize;
      img.src = this.getPortrait(mvp);
    } else {
      ctx.fillStyle = '#754624';
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.fillText('虚位以待，快去抽卡！', 494, 240);
      finalize();
    }
  }

  showAnnualAward({ year, score, rank, prize }) {
    document.getElementById('award-title').textContent = `第 ${year} 年度庄园评选结果`;
    document.getElementById('award-rank').textContent = rank;
    document.getElementById('award-detail').textContent = `综合评分 ${score} 分 · 荣获奖金 +${prize}G！`;
    document.getElementById('award-modal').classList.remove('hidden');
  }

  showToast(msg, type = 'info') {
    const box = document.getElementById('toast-container');
    const item = document.createElement('div');
    item.className = `toast-item ${type}`;
    item.textContent = msg;
    box.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.3s';
      setTimeout(() => item.remove(), 320);
    }, 3000);
  }
}
