// ============================================================================
// 星谷庄园物语 — ManorHUD (Stardew Valley Oak & Parchment UI + Gacha & Dispatch)
// ============================================================================

import {
  WEEKDAYS,
  SEASON_META,
  WEATHERS,
  QUALITY,
  TOOL_TIERS,
  TOOLS,
  CROPS,
  MACHINES,
  BUILDINGS,
  BUILDING_COMBOS,
  ANIMALS,
  RARITIES,
  GACHA_PITY,
  WORK_STATIONS,
  PACKS,
  PACK_MAP,
  WORKERS,
  WORKER_MAP,
  VILLAGERS,
  VILLAGER_MAP,
  BUNDLES,
  ITEMS,
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  getSeasonalSeeds,
  getItemSellPrice,
  formatGameTime,
} from '../core/config.js';
import { GachaStage } from './gachaStage.js';

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderStars(stars, max = 5) {
  const s = Math.max(0, Math.min(max, stars || 0));
  return '★'.repeat(s) + '☆'.repeat(max - s);
}

function renderHearts(hearts, max = 5) {
  const h = Math.max(0, Math.min(max, Math.floor(hearts || 0)));
  return '♥'.repeat(h) + '♡'.repeat(max - h);
}

export class ManorHUD {
  constructor(engine, renderer, atlas, sound) {
    this.engine = engine;
    this.renderer = renderer;
    this.atlas = atlas;
    this.sound = sound;

    this.activeModal = null;
    this.activeTab = null;
    this.modalData = null;

    // Gacha reveal sub-state
    this.gachaStage = null; // null | { packId, phase: 'tearing'|'reveal', results: [], revealed: boolean[] }
    this.backpackSelectedIdx = -1;

    // Villager dialogue typewriter state
    this.dialogueState = null; // null | { villagerId, fullText, shownLen, timer, hearts, perk }

    // Input state
    this.keys = new Set();
    this.touchDir = { x: 0, y: 0 };
    this.fishingHeldByPointer = false;
    this.welcomeDismissed = false;
    this.hudSyncAccum = 0;
    this.lastHotbarSig = '';

    this._cacheElements();
    this.gachaStageUI = new GachaStage(engine, atlas, sound, {
      onClose: () => {
        if (this.activeModal === 'gacha_tavern') {
          this.activeModal = null;
          this.modalData = null;
        }
        this._syncHUD(true);
      },
      onOpenRoster: () => {
        this.openModal('roster');
      },
      onToast: (msg, tone) => this.showToast(msg, tone || 'info'),
      onStateSync: () => this._syncHUD(true),
    });
    this._buildHotbarSlots();
    this._bindHudEvents();
    this._bindWorldInput();
    this._bindTouchControls();
    this._syncHUD(true);
  }

  _cacheElements() {
    this.el = {
      canvas: document.getElementById('manor-canvas'),
      // Top-left
      btnCenter: document.getElementById('btn-center-player'),
      objectivePill: document.getElementById('objective-pill'),
      objectiveToggle: document.getElementById('objective-toggle'),
      objectiveText: document.getElementById('objective-text'),
      objectiveDetail: document.getElementById('objective-detail'),
      objectiveSub: document.getElementById('objective-sub'),
      btnObjGacha: document.getElementById('btn-obj-gacha'),
      btnObjBundles: document.getElementById('btn-obj-bundles'),
      placementBanner: document.getElementById('placement-banner'),
      placementTitle: document.getElementById('placement-title'),
      placementHint: document.getElementById('placement-hint'),
      btnCancelPlacement: document.getElementById('btn-cancel-placement'),
      // Top-right clock
      date: document.getElementById('hud-date'),
      weather: document.getElementById('hud-weather'),
      time: document.getElementById('hud-time'),
      year: document.getElementById('hud-year'),
      btnSpeed: document.getElementById('btn-speed-toggle'),
      gold: document.getElementById('hud-gold'),
      wood: document.getElementById('hud-wood'),
      stone: document.getElementById('hud-stone'),
      workerCount: document.getElementById('hud-worker-count'),
      rosterBadge: document.getElementById('roster-badge'),
      // Top-right dock
      btnGacha: document.getElementById('btn-open-gacha'),
      btnRoster: document.getElementById('btn-open-roster'),
      btnBackpack: document.getElementById('btn-open-backpack'),
      btnBundles: document.getElementById('btn-open-bundles'),
      btnMail: document.getElementById('btn-open-mail'),
      mailUnreadDot: document.getElementById('mail-unread-dot'),
      btnPause: document.getElementById('btn-toggle-pause'),
      btnMute: document.getElementById('btn-toggle-mute'),
      btnBgm: document.getElementById('btn-toggle-bgm'),
      btnHelp: document.getElementById('btn-open-help'),
      // Bottom center
      welcomeHint: document.getElementById('welcome-hint'),
      btnDismissWelcome: document.getElementById('btn-dismiss-welcome'),
      contextHint: document.getElementById('context-hint'),
      hotbar: document.getElementById('hotbar'),
      tooltip: document.getElementById('item-tooltip'),
      // Bottom right energy
      energyFill: document.getElementById('energy-fill'),
      energyLabel: document.getElementById('energy-label'),
      // Dialogue
      dialogueOverlay: document.getElementById('dialogue-overlay'),
      dlgPortrait: document.getElementById('dlg-portrait'),
      dlgName: document.getElementById('dlg-name'),
      dlgRole: document.getElementById('dlg-role'),
      dlgHearts: document.getElementById('dlg-hearts'),
      dlgText: document.getElementById('dlg-text'),
      dlgPerk: document.getElementById('dlg-perk'),
      btnDlgGift: document.getElementById('btn-dlg-gift'),
      btnDlgShop: document.getElementById('btn-dlg-shop'),
      btnDlgClose: document.getElementById('btn-dlg-close'),
      // Modal shell
      modalBackdrop: document.getElementById('modal-backdrop'),
      modalShell: document.getElementById('modal-shell'),
      modalTitle: document.getElementById('modal-title'),
      modalSubtitle: document.getElementById('modal-subtitle'),
      modalHeaderExtra: document.getElementById('modal-header-extra'),
      modalTabs: document.getElementById('modal-tabs'),
      modalBody: document.getElementById('modal-body'),
      btnModalClose: document.getElementById('btn-modal-close'),
      // Overnight
      overnightOverlay: document.getElementById('overnight-overlay'),
      overnightTitle: document.getElementById('overnight-title'),
      overnightSub: document.getElementById('overnight-sub'),
      overnightBreakdown: document.getElementById('overnight-breakdown'),
      overnightNotes: document.getElementById('overnight-notes'),
      overnightForecast: document.getElementById('overnight-forecast'),
      btnConfirmNewDay: document.getElementById('btn-confirm-new-day'),
      // Toast
      toastContainer: document.getElementById('toast-container'),
    };
  }

  _iconUrl(itemId, toolTier = 0) {
    try {
      return this.atlas && typeof this.atlas.getItemIconUrl === 'function'
        ? this.atlas.getItemIconUrl(itemId, toolTier)
        : '';
    } catch {
      return '';
    }
  }

  _portraitUrl(entityId, kind = 'worker') {
    try {
      return this.atlas && typeof this.atlas.getPortraitUrl === 'function'
        ? this.atlas.getPortraitUrl(entityId, kind)
        : '';
    } catch {
      return '';
    }
  }

  _effectiveSellPrice(itemId, quality = 0) {
    if (this.engine && typeof this.engine.getEffectiveSellPrice === 'function') {
      return this.engine.getEffectiveSellPrice(itemId, quality);
    }
    return getItemSellPrice(itemId, quality, this.engine.state.unlocks);
  }

  _packArtUrl(packId) {
    try {
      const fromAtlas = this.atlas && typeof this.atlas.getPackArtUrl === 'function'
        ? this.atlas.getPackArtUrl(packId)
        : '';
      if (fromAtlas) return fromAtlas;
    } catch {
      // fall through to verified v2 pack PNGs
    }
    const fallback = {
      meadow_pack: '../../assets/manor/v4/pack_meadow.png',
      harvest_five_pack: '../../assets/manor/v4/pack_starlight.png',
      artisan_seal_pack: '../../assets/manor/v4/pack_artisan.png',
      legend_crest_pack: '../../assets/manor/v4/pack_legend.png',
    };
    return fallback[packId] || fallback.meadow_pack;
  }

  _cardBackUrl() {
    try {
      if (this.atlas && typeof this.atlas.getCardBackUrl === 'function') {
        const u = this.atlas.getCardBackUrl();
        if (u) return u;
      }
    } catch {
      // fallback below
    }
    return '../../assets/manor/v2/packs/card_back.png';
  }

  _buildingThumbUrl(buildingId) {
    if (!this.atlas || typeof this.atlas.drawBuilding !== 'function') return '';
    const rev = this.atlas.assetVersion ?? this.atlas.readyRevision ?? 0;
    const key = `${buildingId}@${rev}`;
    if (!this._buildingThumbCache) this._buildingThumbCache = new Map();
    if (this._buildingThumbCache.has(key)) return this._buildingThumbCache.get(key);
    try {
      const def = BUILDINGS[buildingId];
      if (!def) return '';
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const scale = Math.min(72 / (def.w * 32), 52 / (def.h * 32));
      ctx.save();
      ctx.translate(48 - (def.w * 32 * scale) / 2, 86 - def.h * 32 * scale);
      ctx.scale(scale, scale);
      this.atlas.drawBuilding(ctx, buildingId, 0, 0, def.w, def.h, this.engine.state.season, 0, { isNight: false });
      ctx.restore();
      const url = c.toDataURL('image/png');
      this._buildingThumbCache.set(key, url);
      return url;
    } catch {
      return '';
    }
  }

  // ==========================================================================
  // Hotbar & Tooltip
  // ==========================================================================

  _buildHotbarSlots() {
    this.hotbarEls = [];
    this.el.hotbar.innerHTML = '';
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'hotbar-slot';
      slot.dataset.slot = String(i);
      slot.innerHTML = `<span class="slot-key">${i + 1}</span>`;
      slot.addEventListener('click', () => {
        this.sound?.play('uiClick');
        this.engine.selectHotbar(i);
        this._syncHotbar(true);
      });
      slot.addEventListener('pointerenter', (e) => this._showSlotTooltip(i, e));
      slot.addEventListener('pointermove', (e) => this._moveTooltip(e));
      slot.addEventListener('pointerleave', () => this._hideTooltip());
      this.el.hotbar.appendChild(slot);
      this.hotbarEls.push(slot);
    }
  }

  _showSlotTooltip(slotIndex, e) {
    const entry = this.engine.state.inventory[slotIndex];
    if (!entry) {
      this._hideTooltip();
      return;
    }
    const item = ITEMS[entry.itemId];
    if (!item) {
      this._hideTooltip();
      return;
    }
    const qInfo = QUALITY[entry.quality || 0] || QUALITY[0];
    const isTool = item.category === 'tool';
    const tier = isTool ? (this.engine.state.player.toolTiers[entry.itemId] || 0) : 0;
    const tierMeta = TOOL_TIERS[tier] || TOOL_TIERS[0];
    const title = isTool && tierMeta.prefix ? `${tierMeta.prefix}${item.name}` : item.name;
    const sellPrice = this._effectiveSellPrice(entry.itemId, entry.quality || 0);

    let hint = '';
    if (isTool) {
      hint = entry.itemId === 'watering_can'
        ? `水量：${this.engine.state.player.waterLevel}/${this.engine.state.player.waterMax}（近水按左键补满）`
        : '左键 / 空格 使用工具';
    } else if (item.category === 'seed') {
      hint = '左键 / 空格 播撒在已翻耕的土地上';
    } else if (item.category === 'machine') {
      hint = '左键 / 空格 进入放置模式';
    } else if (item.energy > 0) {
      hint = `按 Q 或右键可食用 (+${item.energy} 体力)，也可送礼或出货`;
    } else {
      hint = '可用于建造、工坊加工或投入出货箱';
    }

    this.el.tooltip.innerHTML = `
      <div class="tooltip-title">
        <span>${escHtml(title)}</span>
        ${entry.quality > 0 ? `<span style="color:${qInfo.color}">${qInfo.badge} ${qInfo.name}</span>` : ''}
      </div>
      <div class="tooltip-desc">${escHtml(item.desc || '')}</div>
      <div class="tooltip-meta">
        ${sellPrice > 0 ? `<span>💰 售价 ${sellPrice}G</span>` : ''}
        ${item.energy > 0 ? `<span>⚡ 体力 +${item.energy}</span>` : ''}
      </div>
      <div class="tooltip-hint">${escHtml(hint)}</div>
    `;
    this.el.tooltip.classList.remove('hidden');
    this._moveTooltip(e);
  }

  _moveTooltip(e) {
    if (this.el.tooltip.classList.contains('hidden')) return;
    const pad = 14;
    const rect = this.el.tooltip.getBoundingClientRect();
    let x = e.clientX - rect.width / 2;
    let y = e.clientY - rect.height - 16;
    x = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, x));
    y = Math.max(pad, y);
    this.el.tooltip.style.left = `${x}px`;
    this.el.tooltip.style.top = `${y}px`;
  }

  _hideTooltip() {
    this.el.tooltip.classList.add('hidden');
  }

  // ==========================================================================
  // Event Binding (HUD Buttons, Keyboard, Canvas Pointer, Touch D-pad)
  // ==========================================================================

  _bindHudEvents() {
    const click = (el, fn) => {
      if (!el) return;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.sound?.unlock();
        this.sound?.play('uiClick');
        fn(e);
      });
    };

    click(this.el.btnCenter, () => this.renderer?.centerOnPlayer(false));
    click(this.el.objectiveToggle, () => {
      this.el.objectivePill.classList.toggle('is-open');
      this.el.objectiveDetail.classList.toggle('hidden');
    });
    click(this.el.btnObjGacha, () => this.openModal('gacha_tavern'));
    click(this.el.btnObjBundles, () => this.openModal('bundles'));
    click(this.el.btnCancelPlacement, () => this.engine.cancelPlacement());

    click(this.el.btnSpeed, () => {
      const next = this.engine.state.timeScale === 1 ? 2 : 1;
      this.engine.setTimeScale(next);
      this._syncHUD(true);
    });

    click(this.el.btnGacha, () => this.openModal('gacha_tavern'));
    click(this.el.btnRoster, () => this.openModal('roster'));
    click(this.el.btnBackpack, () => this.openModal('backpack'));
    click(this.el.btnBundles, () => this.openModal('bundles'));
    click(this.el.btnMail, () => this.openModal('mailbox'));
    click(this.el.btnHelp, () => this.openModal('help'));

    click(this.el.btnPause, () => {
      this.engine.togglePause();
      this._syncHUD(true);
    });

    click(this.el.btnMute, () => {
      this.sound?.toggleMute();
      this._syncHUD(true);
    });

    click(this.el.btnBgm, () => {
      this.sound?.toggleBGM();
      this._syncHUD(true);
    });

    click(this.el.btnDismissWelcome, () => this._dismissWelcome());

    // Modal close
    click(this.el.btnModalClose, () => this.closeModal());
    this.el.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.el.modalBackdrop) {
        this.sound?.play('uiClick');
        this.closeModal();
      }
    });

    // Dialogue actions
    click(this.el.btnDlgClose, () => this.closeModal());
    click(this.el.btnDlgGift, () => this._handleDialogueGift());
    click(this.el.btnDlgShop, () => this._handleDialogueShopShortcut());
    this.el.dialogueOverlay.addEventListener('click', (e) => {
      if (e.target === this.el.dialogueOverlay) {
        this.closeModal();
      }
    });

    // Overnight summary confirm
    click(this.el.btnConfirmNewDay, () => {
      this.engine.confirmNewDay();
      this.closeModal();
      this._syncHUD(true);
    });
  }

  _dismissWelcome() {
    if (this.welcomeDismissed) return;
    this.welcomeDismissed = true;
    this.el.welcomeHint.classList.add('is-fading');
    setTimeout(() => this.el.welcomeHint.classList.add('hidden'), 460);
  }

  _updateMoveVector() {
    if (this.activeModal || this.gachaStageUI?.isOpen()) {
      this.engine.setMoveInput(0, 0);
      return;
    }
    let dx = this.touchDir.x;
    let dy = this.touchDir.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    this.engine.setMoveInput(dx, dy);
  }

  _bindWorldInput() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
        return;
      }
      this.sound?.unlock();

      // Delegate keyboard shortcuts to tactile Gacha Altar / 3D Card Inspector when active
      if (this.gachaStageUI && this.gachaStageUI.isOpen()) {
        if (this.gachaStageUI.handleKeydown(e)) return;
      }

      if (e.code === 'Escape') {
        if (this.activeModal && this.activeModal !== 'shipping_summary') {
          this.closeModal();
          return;
        }
        if (this.engine.state.placement) {
          this.engine.cancelPlacement();
          this._syncHUD(true);
        }
        return;
      }

      // Overnight summary: Enter/Space advances day
      if (this.activeModal === 'shipping_summary') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.engine.confirmNewDay();
          this.closeModal();
        }
        return;
      }

      // Dialogue: Space/E/Enter finishes typewriter or closes
      if (this.activeModal === 'villager') {
        if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') {
          e.preventDefault();
          if (this.dialogueState && this.dialogueState.shownLen < this.dialogueState.fullText.length) {
            this.dialogueState.shownLen = this.dialogueState.fullText.length;
            this.el.dlgText.textContent = this.dialogueState.fullText;
          } else {
            this.closeModal();
          }
        }
        return;
      }

      // Modal shortcut toggles
      if (e.code === 'KeyG' && !e.repeat) {
        this.activeModal === 'gacha_tavern' ? this.closeModal() : this.openModal('gacha_tavern');
        return;
      }
      if (e.code === 'KeyR' && !e.repeat) {
        this.activeModal === 'roster' ? this.closeModal() : this.openModal('roster');
        return;
      }
      if ((e.code === 'KeyB' || e.code === 'KeyI') && !e.repeat) {
        this.activeModal === 'backpack' ? this.closeModal() : this.openModal('backpack');
        return;
      }
      if (e.code === 'KeyJ' && !e.repeat) {
        this.activeModal === 'bundles' ? this.closeModal() : this.openModal('bundles');
        return;
      }
      if (e.code === 'KeyM' && !e.repeat) {
        this.activeModal === 'mailbox' ? this.closeModal() : this.openModal('mailbox');
        return;
      }
      if (e.code === 'KeyH' && !e.repeat) {
        this.activeModal === 'help' ? this.closeModal() : this.openModal('help');
        return;
      }

      if (this.activeModal) return;

      // Movement keys
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        this.keys.add(e.code);
        this._updateMoveVector();
        return;
      }

      // Hotbar 1-9
      if (e.code.startsWith('Digit')) {
        const n = parseInt(e.code.slice(5), 10);
        if (n >= 1 && n <= HOTBAR_SIZE) {
          this.engine.selectHotbar(n - 1);
          this._syncHotbar(true);
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        const phase = this.engine.state.fishing.phase;
        if (phase === 'bite' || phase === 'reeling') {
          this.engine.setFishingInput(true);
        } else if (!e.repeat) {
          this.engine.useSelectedTool();
          this._dismissWelcome();
        }
        return;
      }

      if (e.code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        this.engine.interactAt();
        this._dismissWelcome();
        return;
      }

      if (e.code === 'KeyQ' && !e.repeat) {
        e.preventDefault();
        this.engine.eatSelectedItem();
        return;
      }

      if (e.code === 'KeyP' && !e.repeat) {
        this.engine.togglePause();
        this._syncHUD(true);
        return;
      }

      if (e.code === 'Home') {
        this.renderer?.centerOnPlayer(false);
        return;
      }

      if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        this.renderer?.adjustZoom(0.2);
      } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        this.renderer?.adjustZoom(-0.2);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.keys.delete(e.code)) {
        this._updateMoveVector();
      }
      if (e.code === 'Space') {
        this.engine.setFishingInput(false);
      }
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchDir = { x: 0, y: 0 };
      this.engine.setMoveInput(0, 0);
      this.engine.setFishingInput(false);
    });

    // Canvas mouse/pointer
    const canvas = this.el.canvas;
    canvas.addEventListener('pointermove', (e) => {
      if (!this.renderer || this.activeModal) return;
      const hit = this.renderer.screenToTile(e.clientX, e.clientY);
      if (hit) this.renderer.setHoveredTile(hit.tx, hit.ty);
    });

    canvas.addEventListener('pointerdown', (e) => {
      this.sound?.unlock();
      if (this.activeModal) return;
      const phase = this.engine.state.fishing.phase;
      if (e.button === 0 && (phase === 'bite' || phase === 'reeling')) {
        this.fishingHeldByPointer = true;
        this.engine.setFishingInput(true);
        return;
      }
      const hit = this.renderer?.screenToTile(e.clientX, e.clientY);
      if (!hit) return;

      if (this.engine.state.placement) {
        if (e.button === 2) {
          this.engine.cancelPlacement();
        } else if (e.button === 0) {
          this.engine.confirmPlacement(hit.tx, hit.ty);
        }
        this._syncHUD(true);
        return;
      }

      this.engine.handleWorldClick(hit.tx, hit.ty, e.button);
      this._dismissWelcome();
    });

    window.addEventListener('pointerup', () => {
      if (this.fishingHeldByPointer) {
        this.fishingHeldByPointer = false;
        this.engine.setFishingInput(false);
      }
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('wheel', (e) => {
      if (this.activeModal) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        this.renderer?.adjustZoom(e.deltaY < 0 ? 0.2 : -0.2);
      } else {
        this.engine.cycleHotbar(e.deltaY > 0 ? 1 : -1);
        this._syncHotbar(true);
      }
    }, { passive: false });
  }

  _bindTouchControls() {
    const dirMap = {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 },
    };
    document.querySelectorAll('.dpad-btn').forEach((btn) => {
      const dir = dirMap[btn.dataset.dir];
      if (!dir) return;
      const start = (e) => {
        e.preventDefault();
        this.sound?.unlock();
        this.touchDir = { ...dir };
        this._updateMoveVector();
      };
      const end = (e) => {
        e.preventDefault();
        this.touchDir = { x: 0, y: 0 };
        this._updateMoveVector();
      };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
      btn.addEventListener('pointerleave', end);
    });

    const btnUse = document.getElementById('touch-btn-use');
    const btnInteract = document.getElementById('touch-btn-interact');
    if (btnUse) {
      btnUse.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.sound?.unlock();
        const phase = this.engine.state.fishing.phase;
        if (phase === 'bite' || phase === 'reeling') {
          this.engine.setFishingInput(true);
        } else {
          this.engine.useSelectedTool();
          this._dismissWelcome();
        }
      });
      const release = () => this.engine.setFishingInput(false);
      btnUse.addEventListener('pointerup', release);
      btnUse.addEventListener('pointercancel', release);
    }
    if (btnInteract) {
      btnInteract.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.sound?.unlock();
        this.engine.interactAt();
        this._dismissWelcome();
      });
    }
  }

  // ==========================================================================
  // Lightweight Throttled Update Loop
  // ==========================================================================

  update(dt) {
    // Typewriter update for Villager Dialogue
    if (this.activeModal === 'villager' && this.dialogueState) {
      const ds = this.dialogueState;
      if (ds.shownLen < ds.fullText.length) {
        ds.timer += dt;
        const charsPerSec = 36;
        const step = Math.floor(ds.timer * charsPerSec);
        if (step > 0) {
          ds.timer -= step / charsPerSec;
          const prev = ds.shownLen;
          ds.shownLen = Math.min(ds.fullText.length, ds.shownLen + step);
          this.el.dlgText.textContent = ds.fullText.slice(0, ds.shownLen);
          if (ds.shownLen > prev && ds.shownLen % 3 === 0) {
            this.sound?.play('dialogueBlip');
          }
        }
      }
    }

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.14) {
      this.hudSyncAccum = 0;
      this._syncHUD(false);
    }
  }

  _syncHUD(force = false) {
    const s = this.engine.state;
    const seasonMeta = SEASON_META[s.season] || SEASON_META.spring;
    const weatherMeta = WEATHERS[s.weather] || WEATHERS.sunny;
    const weekday = WEEKDAYS[(s.day - 1) % WEEKDAYS.length];

    this.el.date.textContent = `${seasonMeta.icon} ${seasonMeta.name} 第${s.day}日 ${weekday}`;
    this.el.weather.textContent = `${weatherMeta.icon} ${weatherMeta.name}`;
    this.el.weather.title = weatherMeta.desc;
    this.el.time.textContent = formatGameTime(s.timeMinutes);
    this.el.year.textContent = `第${s.year}年`;

    this.el.btnSpeed.textContent = `${s.timeScale}x`;
    this.el.btnSpeed.classList.toggle('is-fast', s.timeScale > 1);

    this.el.gold.textContent = Math.floor(s.gold).toLocaleString();
    this.el.wood.textContent = String(this.engine.countItem('wood'));
    this.el.stone.textContent = String(this.engine.countItem('stone'));

    const activeWorkers = this.engine.getActiveWorkerCount();
    const workerCap = this.engine.getWorkerCap();
    const wText = `${activeWorkers}/${workerCap}`;
    this.el.workerCount.textContent = wText;
    this.el.rosterBadge.textContent = wText;

    // Free pack stockpile badge on main HUD 「抽打工人」 button
    if (this.el.btnGacha && typeof this.engine.getTotalPackStock === 'function') {
      const totalStock = this.engine.getTotalPackStock();
      let badge = this.el.gachaStockBadge;
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'gs-hud-stock-badge hidden';
        badge.id = 'gacha-stock-badge';
        this.el.btnGacha.appendChild(badge);
        this.el.gachaStockBadge = badge;
      }
      if (totalStock > 0) {
        badge.textContent = `×${totalStock}`;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }

    // Unread mail badge
    const hasUnread = (s.mail || []).some((m) => !m.read);
    this.el.mailUnreadDot.classList.toggle('hidden', !hasUnread);

    // Pause / Mute / BGM icon state
    this.el.btnPause.textContent = s.paused ? '▶' : '⏸';
    this.el.btnPause.classList.toggle('is-off', s.paused);
    const muted = this.sound ? this.sound.isMuted() : false;
    this.el.btnMute.textContent = muted ? '🔇' : '🔊';
    this.el.btnMute.classList.toggle('is-off', muted);
    this.el.btnBgm.classList.toggle('is-off', this.sound ? !this.sound.bgmEnabled : false);

    // Energy Bar
    const maxE = Math.max(1, s.player.maxEnergy || 120);
    const curE = Math.max(0, Math.round(s.player.energy));
    const pct = Math.max(0, Math.min(100, (curE / maxE) * 100));
    this.el.energyFill.style.height = `${pct}%`;
    this.el.energyFill.classList.toggle('is-mid', pct <= 50 && pct > 22);
    this.el.energyFill.classList.toggle('is-low', pct <= 22);
    this.el.energyLabel.textContent = `${curE}/${maxE}`;

    // Placement Banner
    if (s.placement) {
      const def = s.placement.kind === 'building'
        ? BUILDINGS[s.placement.id]
        : MACHINES[s.placement.id];
      this.el.placementTitle.textContent = `放置：${def ? def.name : s.placement.id}`;
      this.el.placementHint.textContent = s.placement.kind === 'building'
        ? '点击绿色草地空位建造（靠近相性建筑将亮起金色连线）· 右键或 ESC 取消'
        : '点击空地放置工坊设施 · 右键或 ESC 取消';
      this.el.placementBanner.classList.remove('hidden');
    } else {
      this.el.placementBanner.classList.add('hidden');
    }

    // Objective Pill
    this._syncObjective();

    // Context Hint (Fishing / Low Energy / Drowsy)
    this._syncContextHint();

    // Hotbar
    this._syncHotbar(force);

    // Auto-fade welcome hint once player gets going
    if (!this.welcomeDismissed && (s.stats.cropsHarvested > 0 || s.stats.packsOpened > 0 || s.timeMinutes > 460)) {
      this._dismissWelcome();
    }
  }

  _syncObjective() {
    const s = this.engine.state;
    let headline = '';
    let sub = '';
    const doneBundles = BUNDLES.filter((b) => s.bundles[b.id]?.completed).length;

    if (s.stats.packsOpened === 0) {
      headline = '拆开第 1 封招募函，壮大你的打工人团队！';
      sub = '点击右上角「🎴 抽打工人」或前往广场招募酒馆，花 180G 即可招募跨界名士帮你种田、钓鱼、酿酒！';
    } else if (s.stats.cropsHarvested === 0) {
      headline = '种下防风草并浇水，迎接首次丰收';
      sub = '选中快捷栏「7 防风草种子」播撒在已翻耕土地上，再用「2 水壶」浇水；晚上回农舍门口按 E 睡觉推进日期！';
    } else if (s.buildings.length === 0) {
      headline = '前往鲁叔木工铺，建造首座庄园建筑';
      sub = '建造田园宿舍(+3打工人编制)、木制鸡舍或风车磨坊，相邻摆放还可触发建筑相性连携！';
    } else if (doneBundles < BUNDLES.length) {
      const nextB = BUNDLES.find((b) => !s.bundles[b.id]?.completed);
      headline = `星谷收集龛 (${doneBundles}/${BUNDLES.length})：${nextB.name}`;
      sub = `${nextB.desc} 奖励：${nextB.reward.label}`;
    } else {
      headline = '✨ 星谷丰收庆典达成！继续打造传奇大庄园';
      sub = `已收集图鉴 ${Object.keys(s.gacha.codex || {}).length}/${WORKERS.length} 位名士，累计赚取 ${s.totalEarned.toLocaleString()}G！`;
    }
    this.el.objectiveText.textContent = headline;
    this.el.objectiveSub.textContent = sub;
  }

  _syncContextHint() {
    const s = this.engine.state;
    const f = s.fishing;
    let text = '';
    if (f.phase === 'waiting') {
      text = '🎣 浮标已入水，静候鱼儿咬钩…（按空格/左键可收竿）';
    } else if (f.phase === 'bite') {
      text = '❗ 鱼儿咬钩啦！快按 空格 / 左键 提竿！';
    } else if (f.phase === 'reeling') {
      text = '🐟 长按 空格 / 左键 让绿条稳稳托住鱼儿！';
    } else if (s.timeMinutes >= 1320) {
      text = '🌙 夜深了（即将午夜），快回农舍门口按 E 休息结算吧！';
    } else if (s.player.energy <= 18) {
      text = '⚡ 体力偏低！选中野山莓/食物按 Q 食用，或回农舍睡觉恢复满体力';
    }

    if (text) {
      this.el.contextHint.textContent = text;
      this.el.contextHint.classList.remove('hidden');
    } else {
      this.el.contextHint.classList.add('hidden');
    }
  }

  _syncHotbar(force = false) {
    const s = this.engine.state;
    const sel = s.player.selectedSlot;
    const atlasRev = this.atlas?.assetVersion ?? this.atlas?.readyRevision ?? (this.atlas?.isReady ? 1 : 0);
    const sig = `${atlasRev}|${sel}|${s.player.waterLevel}/${s.player.waterMax}|` +
      s.inventory.slice(0, HOTBAR_SIZE).map((it) => {
        if (!it) return '-';
        const tier = ITEMS[it.itemId]?.category === 'tool' ? (s.player.toolTiers[it.itemId] || 0) : 0;
        return `${it.itemId}:${it.count}:${it.quality || 0}:${tier}`;
      }).join(',');

    if (!force && sig === this.lastHotbarSig) return;
    this.lastHotbarSig = sig;

    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const slotEl = this.hotbarEls[i];
      const entry = s.inventory[i];
      slotEl.classList.toggle('is-selected', i === sel);

      let html = `<span class="slot-key">${i + 1}</span>`;
      if (entry) {
        const item = ITEMS[entry.itemId];
        const isTool = item?.category === 'tool';
        const tier = isTool ? (s.player.toolTiers[entry.itemId] || 0) : 0;
        const url = this._iconUrl(entry.itemId, tier);
        if (url) {
          html += `<img class="pixel-img" src="${url}" alt="${escHtml(item?.name || entry.itemId)}" />`;
        } else {
          html += `<span style="font-size:11px;font-weight:700">${escHtml((item?.name || entry.itemId).slice(0, 2))}</span>`;
        }
        if (entry.count > 1) {
          html += `<span class="slot-count">${entry.count}</span>`;
        }
        if (entry.quality > 0) {
          html += `<span class="slot-star slot-star-${entry.quality}">★</span>`;
        }
        if (isTool && tier > 0) {
          const tColor = (TOOL_TIERS[tier] || TOOL_TIERS[0]).color;
          html += `<span class="slot-tier-dot" style="background:${tColor}"></span>`;
        }
        if (entry.itemId === 'watering_can') {
          const wPct = Math.round((s.player.waterLevel / Math.max(1, s.player.waterMax)) * 100);
          html += `<div class="slot-water-bar"><div class="slot-water-fill" style="width:${wPct}%"></div></div>`;
        }
      }
      slotEl.innerHTML = html;
    }
  }

  // ==========================================================================
  // Public Modal Router & Toast
  // ==========================================================================

  showToast(text, tone = 'info') {
    if (!this.el.toastContainer) return;
    const node = document.createElement('div');
    node.className = `toast-item toast-${tone}`;
    node.textContent = text;
    this.el.toastContainer.appendChild(node);

    // Keep max 3 toasts
    while (this.el.toastContainer.children.length > 3) {
      this.el.toastContainer.firstChild.remove();
    }

    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transform = 'translateY(-8px)';
      node.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      setTimeout(() => node.remove(), 260);
    }, 2800);
  }

  openModal(modalName, data = null) {
    this._hideTooltip();
    this.keys.clear();
    this.touchDir = { x: 0, y: 0 };
    this.engine.setMoveInput(0, 0);

    // Hide all overlays first
    this.el.modalBackdrop.classList.add('hidden');
    this.el.dialogueOverlay.classList.add('hidden');
    this.el.overnightOverlay.classList.add('hidden');

    this.activeModal = modalName;
    this.modalData = data;
    this.gachaStage = null;

    if (modalName === 'gacha_tavern') {
      this.gachaStageUI.open((data && data.tab) || 'altar');
      return;
    }

    if (this.gachaStageUI?.opened) {
      this.gachaStageUI.close();
    }

    if (modalName === 'villager') {
      this._openVillagerDialogue(data);
      return;
    }

    if (modalName === 'shipping_summary') {
      this._openOvernightSummary(data || this.engine.state.pendingOvernightSummary);
      return;
    }

    this.el.modalBackdrop.classList.remove('hidden');
    this.el.modalHeaderExtra.innerHTML = '';
    this.el.modalTabs.classList.add('hidden');
    this.el.modalTabs.innerHTML = '';

    switch (modalName) {
      case 'gacha_tavern':
        this._renderGachaTavern();
        break;
      case 'roster':
        this.activeTab = (data && data.tab) || 'dispatch';
        this._renderRosterModal();
        break;
      case 'seed_shop':
        this.activeTab = (data && data.tab) || 'buy';
        this._renderSeedShop();
        break;
      case 'carpenter_shop':
        this.activeTab = (data && data.tab) || 'buildings';
        this._renderCarpenterShop();
        break;
      case 'blacksmith':
        this._renderBlacksmith();
        break;
      case 'bundles':
        this.activeTab = (data && data.tab) || 'bundles';
        this._renderBundlesJournal();
        break;
      case 'mailbox':
        this._renderMailbox();
        break;
      case 'backpack':
        this.backpackSelectedIdx = -1;
        this._renderBackpackModal();
        break;
      case 'help':
        this._renderHelpModal();
        break;
      default:
        this.closeModal();
        break;
    }
  }

  closeModal() {
    if (this._closingModal) return;
    this._closingModal = true;
    this._hideTooltip();
    this.activeModal = null;
    this.modalData = null;
    this.gachaStage = null;
    this.dialogueState = null;
    this.backpackSelectedIdx = -1;
    this.el.modalBackdrop.classList.add('hidden');
    this.el.dialogueOverlay.classList.add('hidden');
    this.el.overnightOverlay.classList.add('hidden');
    if (this.gachaStageUI?.opened) {
      this.gachaStageUI.close();
    }
    this._closingModal = false;
    this._syncHUD(true);
  }

  inspectWorker(workerId) {
    this.gachaStageUI?.inspectWorker(workerId);
  }

  _setModalChrome(title, subtitle, tabs = null) {
    this.el.modalTitle.textContent = title;
    this.el.modalSubtitle.textContent = subtitle || '';
    this.el.modalHeaderExtra.innerHTML = `
      <span class="shop-tag" style="background:rgba(255,245,215,0.22);color:#ffe79e;font-size:12.5px">
        💰 ${Math.floor(this.engine.state.gold).toLocaleString()}G
      </span>
    `;
    if (tabs && tabs.length) {
      this.el.modalTabs.classList.remove('hidden');
      this.el.modalTabs.innerHTML = tabs.map((t) => `
        <button type="button" class="modal-tab ${this.activeTab === t.id ? 'is-active' : ''}" data-tab="${t.id}">
          ${escHtml(t.label)}
        </button>
      `).join('');
      this.el.modalTabs.querySelectorAll('.modal-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sound?.play('uiClick');
          this.activeTab = btn.dataset.tab;
          this._rerenderCurrentModal();
        });
      });
    } else {
      this.el.modalTabs.classList.add('hidden');
      this.el.modalTabs.innerHTML = '';
    }
  }

  _rerenderCurrentModal() {
    if (!this.activeModal) return;
    const m = this.activeModal;
    if (m === 'gacha_tavern') this._renderGachaTavern();
    else if (m === 'roster') this._renderRosterModal();
    else if (m === 'seed_shop') this._renderSeedShop();
    else if (m === 'carpenter_shop') this._renderCarpenterShop();
    else if (m === 'blacksmith') this._renderBlacksmith();
    else if (m === 'bundles') this._renderBundlesJournal();
    else if (m === 'mailbox') this._renderMailbox();
    else if (m === 'backpack') this._renderBackpackModal();
  }

  // ==========================================================================
  // 1. 🎴 招募酒馆 (Gacha Pack Opening Centerpiece)
  // ==========================================================================

  _renderGachaTavern() {
    const s = this.engine.state;
    const g = s.gacha;
    this._setModalChrome(
      '🎴 星谷招募酒馆 · 火漆名士函',
      '撕开火漆招募函结识 28 位跨界奇才与农耕名士，重复招募自动升星（最高 5★）！'
    );

    const srLeft = Math.max(1, GACHA_PITY.SR_THRESHOLD - (g.pitySR || 0));
    const ssrLeft = Math.max(1, GACHA_PITY.SSR_THRESHOLD - (g.pitySSR || 0));
    const srPct = Math.min(100, ((g.pitySR || 0) / GACHA_PITY.SR_THRESHOLD) * 100);
    const ssrPct = Math.min(100, ((g.pitySSR || 0) / GACHA_PITY.SSR_THRESHOLD) * 100);
    const codexCount = Object.keys(g.codex || {}).length;

    const pityHtml = `
      <div class="pity-banner">
        <div class="pity-meters">
          <div class="pity-item">
            <span>SR+ 保底：<b>${srLeft}</b> 抽内必出</span>
            <div class="pity-bar"><div class="pity-fill-sr" style="width:${srPct}%"></div></div>
          </div>
          <div class="pity-item">
            <span>SSR/UR 保底：<b>${ssrLeft}</b> 抽内必出</span>
            <div class="pity-bar"><div class="pity-fill-ssr" style="width:${ssrPct}%"></div></div>
          </div>
        </div>
        <div style="display:flex;gap:10px;align-items:center">
          <span>图鉴 <b>${codexCount}/${WORKERS.length}</b></span>
          <button type="button" id="btn-gacha-to-roster" class="parch-btn parch-btn-sm">👥 派工与图鉴</button>
        </div>
      </div>
    `;

    // If we are inside pack-tearing or card-reveal stage
    if (this.gachaStage) {
      this._renderGachaRevealStage(pityHtml);
      return;
    }

    const packsHtml = PACKS.map((p) => {
      const canAfford = s.gold >= p.cost;
      const art = this._packArtUrl(p.id);
      const guarantee = p.guaranteeMinRarity
        ? `必得 ${p.guaranteeMinRarity}+ 名士`
        : '轻快试手气 · 计入双保底';
      return `
        <div class="pack-card">
          <div class="pack-art-wrap">
            ${art
              ? `<img class="pixel-img" src="${art}" alt="${escHtml(p.name)}" />`
              : `<div style="font-size:42px">✉️</div>`
            }
          </div>
          <div class="pack-name">${escHtml(p.name)}</div>
          <div class="pack-tag">${escHtml(guarantee)}</div>
          <p class="pack-desc">${escHtml(p.desc)}</p>
          <div class="pack-rates">
            <div>UR ${p.weights.UR}% · SSR ${p.weights.SSR}%</div>
            <div>SR ${p.weights.SR}% · R ${p.weights.R}%</div>
          </div>
          <button type="button" class="parch-btn ${canAfford ? 'parch-btn-wax' : ''} pack-pull-btn" data-pull-pack="${p.id}" ${canAfford ? '' : 'disabled'}>
            🎴 ${p.cost}G · 拆开${p.count > 1 ? ` ${p.count} 封` : '招募函'}
          </button>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `
      ${pityHtml}
      <div class="pack-grid">${packsHtml}</div>
      <div class="combo-strip" style="margin-top:14px;margin-bottom:0">
        💡 <b>升星机制：</b>抽到已拥有的名士将自动升星（1★→5★），大幅提高工作效率与作物金星率！满 5★ 后重复将转化为传承点（每点永久 +2% 庄园收益）与少量返还金币。
      </div>
    `;

    document.getElementById('btn-gacha-to-roster')?.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.openModal('roster');
    });

    this.el.modalBody.querySelectorAll('[data-pull-pack]').forEach((btn) => {
      btn.addEventListener('click', () => this._triggerPackPull(btn.dataset.pullPack));
    });
  }

  _triggerPackPull(packId) {
    // 抑制 engine.openPack 瞬间提前触发的 rarity 音效，交由翻牌揭晓动画精准播放
    if (this.sound) this.sound._suppressRarityUntil = performance.now() + 120;
    const res = this.engine.openPack(packId);
    if (this.sound) this.sound._suppressRarityUntil = 0;
    if (!res || !res.ok) {
      return;
    }
    this.sound?.play('packTear');
    this.gachaStage = {
      packId,
      phase: 'tearing',
      results: res.results || [],
      revealed: (res.results || []).map(() => false),
    };
    this._syncHUD(true);
    this._renderGachaTavern();

    // Brief tactile tear suspense before cards appear
    setTimeout(() => {
      if (!this.gachaStage || this.gachaStage.phase !== 'tearing') return;
      this.gachaStage.phase = 'reveal';
      // Single pull flips open automatically for instant joy!
      if (this.gachaStage.results.length === 1) {
        this._flipGachaCard(0);
      } else {
        this._renderGachaTavern();
      }
    }, 360);
  }

  _flipGachaCard(index) {
    if (!this.gachaStage || this.gachaStage.revealed[index]) return;
    this.gachaStage.revealed[index] = true;
    const item = this.gachaStage.results[index];
    this.sound?.play('cardFlip');
    if (item) {
      this.sound?.play('rarity', { rarity: item.rarity });
      if (item.isStarUp) {
        setTimeout(() => this.sound?.play('starUp'), 160);
      }
    }
    this._renderGachaTavern();
  }

  _revealAllGachaCards() {
    if (!this.gachaStage) return;
    let bestRank = -1;
    let anyStarUp = false;
    const order = ['N', 'R', 'SR', 'SSR', 'UR'];
    this.gachaStage.results.forEach((item, i) => {
      if (!this.gachaStage.revealed[i]) {
        this.gachaStage.revealed[i] = true;
        const rIdx = order.indexOf(item.rarity);
        if (rIdx > bestRank) bestRank = rIdx;
        if (item.isStarUp) anyStarUp = true;
      }
    });
    if (bestRank >= 0) {
      this.sound?.play('rarity', { rarity: order[bestRank] });
    }
    if (anyStarUp) {
      setTimeout(() => this.sound?.play('starUp'), 180);
    }
    this._renderGachaTavern();
  }

  _renderGachaRevealStage(pityHtml) {
    const st = this.gachaStage;
    const pack = PACK_MAP[st.packId];

    if (st.phase === 'tearing') {
      const art = this._packArtUrl(st.packId);
      this.el.modalBody.innerHTML = `
        ${pityHtml}
        <div class="gacha-stage">
          <div class="gacha-stage-title">✉️ 正在拆开「${escHtml(pack?.name || '招募函')}」火漆印…</div>
          <div class="gacha-tear-box">
            ${art ? `<img class="pixel-img gacha-tear-envelope" src="${art}" alt="拆包中" />` : `<div style="font-size:64px">✉️</div>`}
          </div>
        </div>
      `;
      return;
    }

    const allOpen = st.revealed.every(Boolean);
    const cardsHtml = st.results.map((r, idx) => {
      const opened = st.revealed[idx];
      const def = WORKER_MAP[r.workerId];
      const rar = RARITIES[r.rarity] || RARITIES.N;
      if (!opened) {
        const backUrl = this._cardBackUrl();
        return `
          <div class="reveal-card is-facedown" data-flip-idx="${idx}" style="border-color:${rar.border};box-shadow:0 0 14px ${rar.glow}">
            <div class="reveal-card-back-wrap">
              <img class="pixel-img reveal-card-back-img" src="${backUrl}" alt="名士卡背" />
            </div>
            <div style="display:flex;align-items:center;gap:6px">
              <span class="rarity-pill" style="background:${rar.color}">${r.rarity}</span>
              <span style="font-size:11.5px;font-weight:700">点击翻开</span>
            </div>
          </div>
        `;
      }
      const pUrl = this._portraitUrl(r.workerId, 'worker');
      const station = WORK_STATIONS[def?.station];
      let badgeHtml = '';
      if (r.isNew) {
        badgeHtml = `<span class="reveal-badge reveal-badge-new">NEW 新入伙</span>`;
      } else if (r.isStarUp) {
        badgeHtml = `<span class="reveal-badge reveal-badge-starup">⭐ 升至 ${r.newStars}★!</span>`;
      } else if (r.isMaxDup) {
        badgeHtml = `<span class="reveal-badge reveal-badge-refund">满星传承 +${r.refundGold || 0}G</span>`;
      }
      return `
        <div class="reveal-card rarity-${r.rarity}" style="border-color:${rar.border};background:${rar.bg}">
          ${badgeHtml}
          <span class="rarity-pill" style="background:${rar.color}">${r.rarity} · ${rar.label}</span>
          <div class="reveal-portrait">
            ${pUrl ? `<img class="pixel-img" src="${pUrl}" alt="${escHtml(def?.name)}" />` : '👤'}
          </div>
          <div class="reveal-name">${escHtml(def?.name || r.workerId)}</div>
          <div class="reveal-title">${escHtml(def?.title || '')} · ${station ? station.icon + station.name.slice(0, 2) : ''}</div>
          <div class="reveal-stars">${renderStars(r.newStars || 1)}</div>
          <div class="reveal-trait"><b>${escHtml(def?.trait?.name || '')}</b>：${escHtml(def?.trait?.desc || '')}</div>
        </div>
      `;
    }).join('');

    const canPullAgain = pack && this.engine.state.gold >= pack.cost;

    this.el.modalBody.innerHTML = `
      ${pityHtml}
      <div class="gacha-stage">
        <div class="gacha-stage-title">
          ${allOpen ? '✨ 招募揭晓完毕！快派他们到山谷上岗吧' : '点击卡片逐张翻开，或点击下方「全部翻开」'}
        </div>
        <div class="reveal-cards-row">${cardsHtml}</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px">
          ${!allOpen ? `<button type="button" id="btn-flip-all" class="parch-btn parch-btn-gold">✨ 全部翻开</button>` : ''}
          <button type="button" id="btn-pull-again" class="parch-btn parch-btn-wax" ${canPullAgain ? '' : 'disabled'}>
            🎴 再拆一包 (${pack ? pack.cost : 0}G)
          </button>
          <button type="button" id="btn-back-packs" class="parch-btn">返回选包</button>
          <button type="button" id="btn-reveal-to-roster" class="parch-btn parch-btn-green">👥 前往派工</button>
        </div>
      </div>
    `;

    this.el.modalBody.querySelectorAll('[data-flip-idx]').forEach((card) => {
      card.addEventListener('click', () => this._flipGachaCard(Number(card.dataset.flipIdx)));
    });
    document.getElementById('btn-flip-all')?.addEventListener('click', () => this._revealAllGachaCards());
    document.getElementById('btn-pull-again')?.addEventListener('click', () => this._triggerPackPull(st.packId));
    document.getElementById('btn-back-packs')?.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.gachaStage = null;
      this._renderGachaTavern();
    });
    document.getElementById('btn-reveal-to-roster')?.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.openModal('roster');
    });
  }

  // ==========================================================================
  // 2. 👥 名士派工与全图鉴 (Roster, Dispatch & 28-Worker Codex)
  // ==========================================================================

  _renderRosterModal() {
    const s = this.engine.state;
    const codexCount = Object.keys(s.gacha.codex || {}).length;
    this._setModalChrome(
      '👥 名士派工与图鉴',
      '安排招募来的打工人到农田、池塘、牧场、工坊、酒馆与议事厅，自动巡游劳作赚取收益！',
      [
        { id: 'dispatch', label: `🧑‍🌾 在册名士 (${s.workers.length})` },
        { id: 'codex', label: `📖 名士图鉴 (${codexCount}/${WORKERS.length})` },
      ]
    );

    if (this.activeTab === 'codex') {
      this._renderCodexTab();
      return;
    }

    const activeCount = this.engine.getActiveWorkerCount();
    const cap = this.engine.getWorkerCap();
    const legacyPct = Math.round((s.gacha.legacyPoints || 0) * GACHA_PITY.LEGACY_STEP_BONUS * 100);

    const rarityRank = { UR: 5, SSR: 4, SR: 3, R: 2, N: 1 };
    const sorted = [...s.workers].sort((a, b) => {
      const da = WORKER_MAP[a.workerId];
      const db = WORKER_MAP[b.workerId];
      const rDiff = (rarityRank[db?.rarity] || 0) - (rarityRank[da?.rarity] || 0);
      if (rDiff !== 0) return rDiff;
      return (b.stars || 1) - (a.stars || 1);
    });

    const cardsHtml = sorted.map((w) => {
      const def = WORKER_MAP[w.workerId];
      if (!def) return '';
      const rar = RARITIES[def.rarity] || RARITIES.N;
      const pUrl = this._portraitUrl(w.workerId, 'worker');
      const eff = Math.round((this.engine.getWorkerEfficiency(w) || 1) * 100);
      const stamPct = Math.round((w.stamina / Math.max(1, w.maxStamina || 100)) * 100);
      const moodPct = Math.round(Math.max(0, Math.min(100, w.mood || 0)));
      const prefStation = WORK_STATIONS[def.station];

      const stationOptions = [
        `<option value="idle" ${w.station === 'idle' ? 'selected' : ''}>💤 暂歇待命</option>`,
        ...Object.values(WORK_STATIONS).map((st) => {
          const best = st.id === def.station ? ' ★擅长' : '';
          return `<option value="${st.id}" ${w.station === st.id ? 'selected' : ''}>${st.icon} ${st.name}${best}</option>`;
        }),
      ].join('');

      return `
        <div class="worker-card" style="border-color:${rar.border}">
          <div class="worker-card-top">
            <div class="worker-avatar" style="background:${rar.bg};cursor:pointer" data-inspect-card="${escHtml(w.workerId)}" title="点击 3D 检视名士典藏卡">
              ${pUrl ? `<img class="pixel-img" src="${pUrl}" alt="${escHtml(def.name)}" />` : '👤'}
            </div>
            <div class="worker-head">
              <div class="worker-name-row">
                <span class="rarity-pill" style="background:${rar.color}">${def.rarity}</span>
                <strong>${escHtml(def.name)}</strong>
                <span class="worker-stars">${renderStars(w.stars)}</span>
              </div>
              <div class="worker-trait-line">
                ${escHtml(def.title)} · 擅长 ${prefStation ? prefStation.icon + prefStation.name.slice(0, 2) : ''} · 效率 <b>${eff}%</b>
              </div>
              <div class="worker-trait-line">
                ✦ <b>${escHtml(def.trait.name)}</b>：${escHtml(def.trait.desc)}
              </div>
            </div>
          </div>
          <div class="worker-bars">
            <div>
              体力 ${Math.round(w.stamina)}/${w.maxStamina || 100}
              <div class="mini-meter"><div class="mini-meter-stamina" style="width:${stamPct}%"></div></div>
            </div>
            <div>
              心情 ${moodPct}% · 今日 +${Math.round(w.todayEarned || 0)}G
              <div class="mini-meter"><div class="mini-meter-mood" style="width:${moodPct}%"></div></div>
            </div>
          </div>
          <div class="worker-controls">
            <select class="station-select" data-worker-uid="${w.uid}">${stationOptions}</select>
            <button type="button" class="parch-btn parch-btn-sm" data-inspect-card="${escHtml(w.workerId)}" title="3D 检视典藏卡面与五维战力">🔍</button>
            ${s.workers.length > 1 ? `<button type="button" class="parch-btn parch-btn-sm" data-retire-uid="${w.uid}" title="荣休可获 ${rar.retireGold}G 抚恤金与 +2% 永久传承收益">荣休</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `
      <div class="roster-toolbar">
        <div class="roster-stats">
          <span>在岗编制：<b>${activeCount} / ${cap}</b></span>
          <span>名士传承加成：<b>+${legacyPct}%</b></span>
          <span>提示：建「田园宿舍」或「议事厅」可扩容编制</span>
        </div>
        <div style="display:flex;gap:7px">
          <button type="button" id="btn-auto-assign" class="parch-btn parch-btn-green">⚡ 一键智能派工</button>
          <button type="button" id="btn-roster-gacha" class="parch-btn parch-btn-wax">🎴 去招募</button>
        </div>
      </div>
      <div class="worker-list">${cardsHtml}</div>
    `;

    document.getElementById('btn-auto-assign')?.addEventListener('click', () => {
      this.engine.autoAssignWorkers();
      this._syncHUD(true);
      this._renderRosterModal();
    });

    document.getElementById('btn-roster-gacha')?.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.openModal('gacha_tavern');
    });

    this.el.modalBody.querySelectorAll('.station-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        this.engine.assignWorker(sel.dataset.workerUid, sel.value);
        this._syncHUD(true);
        this._renderRosterModal();
      });
    });

    this.el.modalBody.querySelectorAll('[data-inspect-card]').forEach((el) => {
      el.addEventListener('click', () => {
        this.sound?.play('uiClick');
        this.inspectWorker(el.dataset.inspectCard);
      });
    });

    this.el.modalBody.querySelectorAll('[data-retire-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.retireUid;
        const w = this.engine.state.workers.find((x) => x.uid === uid);
        const def = w && WORKER_MAP[w.workerId];
        if (!def) return;
        const rar = RARITIES[def.rarity] || RARITIES.N;
        if (btn.dataset.armed !== '1') {
          btn.dataset.armed = '1';
          btn.textContent = `确认(+${rar.retireGold}G)`;
          btn.classList.add('parch-btn-danger');
          return;
        }
        this.engine.retireWorker(uid);
        this._syncHUD(true);
        this._renderRosterModal();
      });
    });
  }

  _renderCodexTab() {
    const codex = this.engine.state.gacha.codex || {};
    const ordered = [...WORKERS].sort((a, b) => {
      const rank = { UR: 5, SSR: 4, SR: 3, R: 2, N: 1 };
      return (rank[b.rarity] || 0) - (rank[a.rarity] || 0);
    });

    const cards = ordered.map((def) => {
      const rec = codex[def.id];
      const unlocked = !!(rec && rec.obtained);
      const rar = RARITIES[def.rarity] || RARITIES.N;
      const pUrl = this._portraitUrl(def.id, 'worker');
      const st = WORK_STATIONS[def.station];
      return `
        <div class="codex-card ${unlocked ? '' : 'is-locked'}" style="border-color:${unlocked ? rar.border : ''};${unlocked ? 'cursor:pointer' : ''}" ${unlocked ? `data-inspect-codex="${escHtml(def.id)}" title="点击 3D 检视典藏卡面"` : ''}>
          <span class="rarity-pill" style="background:${rar.color}">${def.rarity} · ${rar.label}</span>
          <div class="worker-avatar" style="margin-top:4px;background:${unlocked ? rar.bg : '#d8c5a0'}">
            ${pUrl ? `<img class="pixel-img" src="${pUrl}" alt="${escHtml(def.name)}" />` : '👤'}
          </div>
          <strong style="font-size:13.5px">${unlocked ? escHtml(def.name) : '???'}</strong>
          <div style="font-size:11px;color:var(--ink-soft)">${unlocked ? `${escHtml(def.title)} · ${st ? st.icon : ''}` : '未招募'}</div>
          ${unlocked
            ? `<div class="worker-stars">${renderStars(rec.maxStars || 1)}</div>
               <div style="font-size:11px;color:var(--ink-mid);line-height:1.35">${escHtml(def.trait.name)}：${escHtml(def.trait.desc)}</div>`
            : `<div style="font-size:11px;color:var(--ink-soft)">在招募酒馆结识</div>`
          }
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `<div class="codex-grid">${cards}</div>`;
    this.el.modalBody.querySelectorAll('[data-inspect-codex]').forEach((el) => {
      el.addEventListener('click', () => {
        this.sound?.play('uiClick');
        this.inspectWorker(el.dataset.inspectCodex);
      });
    });
  }

  // ==========================================================================
  // 3. 🌱 种子杂货铺 (Buy Seasonal Seeds & Sell Backpack Items)
  // ==========================================================================

  _renderSeedShop() {
    const s = this.engine.state;
    const seasonMeta = SEASON_META[s.season] || SEASON_META.spring;
    const aqing = s.villagers.find((v) => v.id === 'aqing_seeds');
    const hasDiscount = aqing && aqing.hearts >= 3;

    this._setModalChrome(
      `🌱 阿青种子杂货铺 · ${seasonMeta.icon}${seasonMeta.fullName}时令`,
      hasDiscount
        ? '阿青对你格外亲切（≥3♥），全场种子享 9 折优惠！'
        : '选购当季作物种子，也可直接出售背包里的农产、鱼获与加工品。',
      [
        { id: 'buy', label: `🌱 购买${seasonMeta.fullName}种子` },
        { id: 'sell', label: '💰 出售背包物品' },
      ]
    );

    if (this.activeTab === 'sell') {
      this._renderSellTab();
      return;
    }

    const seeds = getSeasonalSeeds(s.season);
    const cards = seeds.map((seedItem) => {
      const crop = CROPS[seedItem.cropId];
      const unitCost = hasDiscount ? Math.max(1, Math.round(crop.seedCost * 0.9)) : crop.seedCost;
      const ico = this._iconUrl(seedItem.id);
      const owned = this.engine.countItem(seedItem.id);
      return `
        <div class="shop-card">
          <div class="shop-card-top">
            <div class="shop-ico-box">
              ${ico ? `<img class="pixel-img" src="${ico}" alt="${escHtml(seedItem.name)}" />` : '🌱'}
            </div>
            <div class="shop-meta">
              <strong>${escHtml(seedItem.name)}</strong>
              <div class="shop-tags">
                <span class="shop-tag">⏱ ${crop.days}天熟</span>
                <span class="shop-tag shop-tag-good">售价 ${crop.sellPrice}G${crop.harvestYield > 1 ? `×${crop.harvestYield}` : ''}</span>
                ${crop.regrowDays ? `<span class="shop-tag shop-tag-good">♻ 每${crop.regrowDays}天再收</span>` : ''}
                ${owned > 0 ? `<span class="shop-tag">已有 ${owned}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="shop-desc">${escHtml(crop.desc)}</div>
          <div class="shop-actions">
            <button type="button" class="parch-btn parch-btn-sm parch-btn-gold" data-buy-seed="${crop.id}" data-qty="1" ${s.gold < unitCost ? 'disabled' : ''}>
              买 1 袋 (${unitCost}G)
            </button>
            <button type="button" class="parch-btn parch-btn-sm parch-btn-green" data-buy-seed="${crop.id}" data-qty="5" ${s.gold < unitCost * 5 ? 'disabled' : ''}>
              买 5 袋 (${unitCost * 5}G)
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `<div class="shop-grid">${cards}</div>`;
    this.el.modalBody.querySelectorAll('[data-buy-seed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.buySeed(btn.dataset.buySeed, Number(btn.dataset.qty));
        this._syncHUD(true);
        this._renderSeedShop();
      });
    });
  }

  _renderSellTab() {
    const s = this.engine.state;
    const sellables = [];
    s.inventory.forEach((slot, idx) => {
      if (!slot) return;
      const item = ITEMS[slot.itemId];
      if (!item || item.category === 'tool' || !item.sellPrice) return;
      sellables.push({ slot, idx, item });
    });

    if (sellables.length === 0) {
      this.el.modalBody.innerHTML = `
        <div style="text-align:center;padding:34px;color:var(--ink-soft)">
          背包里暂时没有可出售的作物、渔获或加工品。<br/>去收获农田或垂钓一番再来吧！
        </div>
      `;
      return;
    }

    const cards = sellables.map(({ slot, idx, item }) => {
      const unit = this._effectiveSellPrice(slot.itemId, slot.quality || 0);
      const q = QUALITY[slot.quality || 0];
      const ico = this._iconUrl(slot.itemId);
      return `
        <div class="shop-card">
          <div class="shop-card-top">
            <div class="shop-ico-box">
              ${ico ? `<img class="pixel-img" src="${ico}" alt="${escHtml(item.name)}" />` : '📦'}
            </div>
            <div class="shop-meta">
              <strong>${escHtml(item.name)} ${slot.quality > 0 ? `<span style="color:${q.color}">${q.badge}${q.name}</span>` : ''}</strong>
              <div class="shop-tags">
                <span class="shop-tag">库存 ×${slot.count}</span>
                <span class="shop-tag shop-tag-good">单价 ${unit}G</span>
              </div>
            </div>
          </div>
          <div class="shop-actions">
            <button type="button" class="parch-btn parch-btn-sm" data-sell-idx="${idx}" data-qty="1">卖 1 个 (+${unit}G)</button>
            ${slot.count > 1 ? `<button type="button" class="parch-btn parch-btn-sm parch-btn-gold" data-sell-idx="${idx}" data-qty="${slot.count}">全卖 (+${unit * slot.count}G)</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `<div class="shop-grid">${cards}</div>`;
    this.el.modalBody.querySelectorAll('[data-sell-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.sellItem(Number(btn.dataset.sellIdx), Number(btn.dataset.qty));
        this._syncHUD(true);
        this._renderSeedShop();
      });
    });
  }

  // ==========================================================================
  // 4. 🔨 鲁叔木工与牧场铺 (Buildings, Machines, Ranch Animals)
  // ==========================================================================

  _renderCarpenterShop() {
    const s = this.engine.state;
    const wood = this.engine.countItem('wood');
    const stone = this.engine.countItem('stone');
    const fiber = this.engine.countItem('fiber');

    this._setModalChrome(
      '🔨 鲁叔木工与牧场铺',
      `当前建材：🪵 木材 ${wood} · 🪨 石料 ${stone} · 🌿 纤维 ${fiber}`,
      [
        { id: 'buildings', label: '🏡 庄园建筑 (9)' },
        { id: 'machines', label: '⚙️ 工坊设施 (7)' },
        { id: 'animals', label: '🐄 购买畜禽 (3)' },
      ]
    );

    if (this.activeTab === 'machines') {
      this._renderMachinesTab(wood, stone, fiber);
      return;
    }
    if (this.activeTab === 'animals') {
      this._renderAnimalsTab();
      return;
    }

    const activeCombos = this.engine.getActiveCombos ? this.engine.getActiveCombos() : [];
    const comboNames = activeCombos.map((c) => c.name).join('、');
    const lu = s.villagers.find((v) => v.id === 'lu_carpenter');
    const hasLuBan = (s.workers || []).some(
      (w) => w.station !== 'idle' && WORKER_MAP[w.workerId]?.trait?.effectKey === 'master_builder'
    );
    let discount = 1.0;
    if (lu && lu.hearts >= 3) discount -= 0.10;
    if (hasLuBan) discount -= 0.12;
    discount = Math.max(0.7, discount);

    const cards = Object.values(BUILDINGS).map((b) => {
      const built = s.buildings.filter((x) => x.type === b.id).length;
      const maxed = built >= b.maxCount;
      const gCost = Math.round(b.goldCost * discount);
      const okGold = s.gold >= gCost;
      const okWood = wood >= b.woodCost;
      const okStone = stone >= b.stoneCost;
      const canBuy = !maxed && okGold && okWood && okStone;

      const combos = BUILDING_COMBOS.filter((c) => c.types.includes(b.id));
      const comboText = combos.map((c) => `✨ 相性「${c.name}」`).join(' · ');
      const bThumb = this._buildingThumbUrl(b.id);

      return `
        <div class="shop-card">
          <div class="shop-card-top">
            <div class="shop-ico-box" style="width:56px;height:56px">
              ${bThumb ? `<img class="pixel-img" src="${bThumb}" alt="${escHtml(b.name)}" style="width:52px;height:52px;object-fit:contain" />` : '🏡'}
            </div>
            <div class="shop-meta">
              <strong>${escHtml(b.name)} <span style="font-size:11.5px;color:var(--ink-soft)">(${b.w}×${b.h})</span></strong>
              <div class="shop-tags">
                <span class="shop-tag">已建 ${built}/${b.maxCount}</span>
                ${b.workerCapBonus ? `<span class="shop-tag shop-tag-good">+${b.workerCapBonus} 打工人编制</span>` : ''}
                ${b.capacity ? `<span class="shop-tag shop-tag-good">可养 ${b.capacity} 只畜禽</span>` : ''}
              </div>
            </div>
          </div>
          <div class="shop-desc">
            ${escHtml(b.desc)}
            ${comboText ? `<div style="margin-top:4px;color:#8f520a;font-weight:700">${escHtml(comboText)}</div>` : ''}
          </div>
          <div class="shop-costs">
            <span class="${okGold ? '' : 'cost-miss'}">💰 ${gCost}G</span>
            <span class="${okWood ? '' : 'cost-miss'}">🪵 ${b.woodCost}</span>
            <span class="${okStone ? '' : 'cost-miss'}">🪨 ${b.stoneCost}</span>
          </div>
          <div class="shop-actions">
            <button type="button" class="parch-btn parch-btn-sm ${canBuy ? 'parch-btn-green' : ''}" data-build-id="${b.id}" ${canBuy ? '' : 'disabled'}>
              ${maxed ? '已达建造上限' : '🏗️ 选址建造'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `
      <div class="combo-strip">
        ✨ <b>建筑相性连携：</b>${comboNames ? `已激活【${escHtml(comboNames)}】！` : '相邻建造配对设施（如风车+烘焙屋、水井+谷仓、议事厅+宿舍）可触发强力光环！'}
      </div>
      <div class="shop-grid">${cards}</div>
    `;

    this.el.modalBody.querySelectorAll('[data-build-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const started = this.engine.startBuildPlacement(btn.dataset.buildId);
        if (started && started.ok !== false) {
          this.closeModal();
        }
      });
    });
  }

  _renderMachinesTab(wood, stone, fiber) {
    const s = this.engine.state;
    const cards = Object.values(MACHINES).map((m) => {
      const okGold = s.gold >= m.goldCost;
      const okWood = wood >= (m.woodCost || 0);
      const okStone = stone >= (m.stoneCost || 0);
      const okFiber = fiber >= (m.fiberCost || 0);
      const canBuy = okGold && okWood && okStone && okFiber;
      const ico = this._iconUrl(m.id);

      return `
        <div class="shop-card">
          <div class="shop-card-top">
            <div class="shop-ico-box">
              ${ico ? `<img class="pixel-img" src="${ico}" alt="${escHtml(m.name)}" />` : '⚙️'}
            </div>
            <div class="shop-meta">
              <strong>${escHtml(m.name)}</strong>
              <div class="shop-tags"><span class="shop-tag">1×1 放置</span></div>
            </div>
          </div>
          <div class="shop-desc">${escHtml(m.desc)}</div>
          <div class="shop-costs">
            <span class="${okGold ? '' : 'cost-miss'}">💰 ${m.goldCost}G</span>
            ${m.woodCost ? `<span class="${okWood ? '' : 'cost-miss'}">🪵 ${m.woodCost}</span>` : ''}
            ${m.stoneCost ? `<span class="${okStone ? '' : 'cost-miss'}">🪨 ${m.stoneCost}</span>` : ''}
            ${m.fiberCost ? `<span class="${okFiber ? '' : 'cost-miss'}">🌿 ${m.fiberCost}</span>` : ''}
          </div>
          <div class="shop-actions">
            <button type="button" class="parch-btn parch-btn-sm ${canBuy ? 'parch-btn-gold' : ''}" data-buy-machine="${m.id}" ${canBuy ? '' : 'disabled'}>
              🛠️ 打造并放置
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `<div class="shop-grid">${cards}</div>`;
    this.el.modalBody.querySelectorAll('[data-buy-machine]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ok = this.engine.buyMachine(btn.dataset.buyMachine);
        if (ok && ok.ok !== false) {
          if (this.engine.state.placement) this.closeModal();
          else this._renderCarpenterShop();
        }
        this._syncHUD(true);
      });
    });
  }

  _renderAnimalsTab() {
    const s = this.engine.state;
    const countCap = (housingType) => {
      const cap = s.buildings
        .filter((b) => BUILDINGS[b.type]?.housingType === housingType)
        .reduce((acc, b) => acc + (BUILDINGS[b.type]?.capacity || 0), 0);
      const cur = s.animals.filter((a) => ANIMALS[a.type]?.housingType === housingType).length;
      return { cur, cap };
    };

    const cards = Object.values(ANIMALS).map((a) => {
      const { cur, cap } = countCap(a.housingType);
      const hasRoom = cur < cap;
      const canBuy = hasRoom && s.gold >= a.cost;
      const prod = ITEMS[a.produceId];
      const houseName = a.housingType === 'coop' ? '木制鸡舍' : '暖红畜棚';

      return `
        <div class="shop-card">
          <div class="shop-card-top">
            <div class="shop-ico-box" style="font-size:24px">
              ${a.id === 'chicken' ? '🐔' : a.id === 'cow' ? '🐄' : '🐑'}
            </div>
            <div class="shop-meta">
              <strong>${escHtml(a.name)}</strong>
              <div class="shop-tags">
                <span class="shop-tag">需 ${houseName} (${cur}/${cap})</span>
                <span class="shop-tag shop-tag-good">每${a.produceDays}天产 ${escHtml(prod?.name || '')}</span>
              </div>
            </div>
          </div>
          <div class="shop-desc">${escHtml(a.desc)}</div>
          <div class="shop-costs">
            <span class="${s.gold >= a.cost ? '' : 'cost-miss'}">💰 ${a.cost}G</span>
          </div>
          <div class="shop-actions">
            <button type="button" class="parch-btn parch-btn-sm ${canBuy ? 'parch-btn-green' : ''}" data-buy-animal="${a.id}" ${canBuy ? '' : 'disabled'}>
              ${!hasRoom ? `需先建${houseName}` : `🐾 领养 (${a.cost}G)`}
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `<div class="shop-grid">${cards}</div>`;
    this.el.modalBody.querySelectorAll('[data-buy-animal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.buyAnimal(btn.dataset.buyAnimal);
        this._syncHUD(true);
        this._renderCarpenterShop();
      });
    });
  }

  // ==========================================================================
  // 5. ⚒️ 莫师傅铁匠铺 (Tool Upgrades)
  // ==========================================================================

  _renderBlacksmith() {
    const s = this.engine.state;
    const wood = this.engine.countItem('wood');
    const stone = this.engine.countItem('stone');
    this._setModalChrome(
      '⚒️ 莫师傅铁匠铺 · 农具锻造升阶',
      `赤铜 → 精钢 → 黄金！升级后扩大耕作/浇水范围、加快砍伐采石与加宽钓鱼绿条。（木材 ${wood} · 石料 ${stone}）`
    );

    const cards = Object.values(TOOLS).filter((t) => t.upgradable).map((t) => {
      const curTier = s.player.toolTiers[t.id] || 0;
      const curMeta = TOOL_TIERS[curTier] || TOOL_TIERS[0];
      const nextMeta = TOOL_TIERS[curTier + 1];
      const ico = this._iconUrl(t.id, nextMeta ? nextMeta.tier : curTier);

      if (!nextMeta) {
        return `
          <div class="shop-card">
            <div class="shop-card-top">
              <div class="shop-ico-box">${ico ? `<img class="pixel-img" src="${ico}" alt="${escHtml(t.name)}" />` : '⚒️'}</div>
              <div class="shop-meta">
                <strong>黄金${escHtml(t.name)}</strong>
                <div class="shop-tags"><span class="shop-tag shop-tag-good">✨ 已达最高阶</span></div>
              </div>
            </div>
            <div class="shop-desc">${escHtml(t.desc)}</div>
          </div>
        `;
      }

      const okG = s.gold >= nextMeta.upgradeCost;
      const okW = wood >= nextMeta.woodCost;
      const okS = stone >= nextMeta.stoneCost;
      const canUp = okG && okW && okS;
      const areaLabel = { single: '1格', line3: '前方3格', line5: '前方5格', box3x3: '3×3九宫格' }[nextMeta.areaPattern] || '';

      return `
        <div class="shop-card">
          <div class="shop-card-top">
            <div class="shop-ico-box">${ico ? `<img class="pixel-img" src="${ico}" alt="${escHtml(t.name)}" />` : '⚒️'}</div>
            <div class="shop-meta">
              <strong>${curMeta.name}${escHtml(t.name)} → <span style="color:${nextMeta.color}">${nextMeta.name}${escHtml(t.name)}</span></strong>
              <div class="shop-tags">
                ${(t.id === 'hoe' || t.id === 'watering_can') ? `<span class="shop-tag shop-tag-good">范围：${areaLabel}</span>` : ''}
                ${t.id === 'watering_can' ? `<span class="shop-tag">水容 ${nextMeta.waterCap}</span>` : ''}
                <span class="shop-tag">威力 Lv.${nextMeta.power}</span>
              </div>
            </div>
          </div>
          <div class="shop-desc">${escHtml(t.desc)}</div>
          <div class="shop-costs">
            <span class="${okG ? '' : 'cost-miss'}">💰 ${nextMeta.upgradeCost}G</span>
            <span class="${okW ? '' : 'cost-miss'}">🪵 ${nextMeta.woodCost}</span>
            <span class="${okS ? '' : 'cost-miss'}">🪨 ${nextMeta.stoneCost}</span>
          </div>
          <div class="shop-actions">
            <button type="button" class="parch-btn parch-btn-sm ${canUp ? 'parch-btn-gold' : ''}" data-upgrade-tool="${t.id}" ${canUp ? '' : 'disabled'}>
              ⚒️ 立即锻造升级
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `<div class="shop-grid">${cards}</div>`;
    this.el.modalBody.querySelectorAll('[data-upgrade-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.upgradeTool(btn.dataset.upgradeTool);
        this._syncHUD(true);
        this._renderBlacksmith();
      });
    });
  }

  // ==========================================================================
  // 6. 💬 村民对话盒 (Classic Stardew Bottom Portrait Box)
  // ==========================================================================

  _openVillagerDialogue(data) {
    const villagerId = typeof data === 'string' ? data : (data?.villagerId || data?.villager?.id);
    const vDef = VILLAGER_MAP[villagerId];
    if (!vDef) {
      this.closeModal();
      return;
    }

    // Call engine.talkToVillager if caller only passed villagerId
    const res = data && data.text ? data : this.engine.talkToVillager(villagerId);
    const rt = res?.runtime || this.engine.state.villagers.find((x) => x.id === villagerId);
    const hearts = rt ? rt.hearts : 0;

    this.dialogueState = {
      villagerId,
      fullText: res?.text || vDef.dialogues.low[0],
      shownLen: 0,
      timer: 0,
      hearts,
    };

    const pUrl = this._portraitUrl(villagerId, 'villager');
    if (pUrl) this.el.dlgPortrait.src = pUrl;
    this.el.dlgName.textContent = vDef.name;
    this.el.dlgRole.textContent = vDef.role;
    this.el.dlgHearts.textContent = renderHearts(hearts);
    this.el.dlgText.textContent = '';

    const perkUnlocked = hearts >= (vDef.perk?.minHearts || 3);
    this.el.dlgPerk.textContent = vDef.perk
      ? `${perkUnlocked ? '✅ 已激活' : `🔒 ${vDef.perk.minHearts}♥ 解锁`} ·【${vDef.perk.name}】${vDef.perk.desc}`
      : '';

    // Show direct shop shortcut for shopkeeper villagers
    const shopMap = {
      aqing_seeds: { modal: 'seed_shop', label: '🌱 打开种子铺' },
      lu_carpenter: { modal: 'carpenter_shop', label: '🔨 打开木工铺' },
      mo_smith: { modal: 'blacksmith', label: '⚒️ 打开铁匠铺' },
      su_baker: { modal: 'gacha_tavern', label: '🎴 打开招募酒馆' },
    };
    const shopInfo = shopMap[villagerId];
    if (shopInfo) {
      this.el.btnDlgShop.textContent = shopInfo.label;
      this.el.btnDlgShop.dataset.shopModal = shopInfo.modal;
      this.el.btnDlgShop.classList.remove('hidden');
    } else {
      this.el.btnDlgShop.classList.add('hidden');
    }

    this.el.dialogueOverlay.classList.remove('hidden');
  }

  _handleDialogueGift() {
    if (!this.dialogueState) return;
    const sel = this.engine.state.player.selectedSlot;
    const held = this.engine.state.inventory[sel];
    if (!held || ITEMS[held.itemId]?.category === 'tool') {
      this.sound?.play('error');
      this.showToast('请先在快捷栏选中一件作物、花卉、鱼获或料理作为礼物！', 'warn');
      return;
    }
    const res = this.engine.giftVillager(this.dialogueState.villagerId, sel);
    if (!res || !res.ok) {
      this.sound?.play('error');
      this.showToast(res?.text || res?.error || '今天已经送过礼物啦！', 'warn');
      return;
    }
    this.dialogueState.fullText = res.text;
    this.dialogueState.shownLen = 0;
    this.dialogueState.hearts = res.hearts;
    this.el.dlgHearts.textContent = renderHearts(res.hearts);
    this.el.dlgText.textContent = '';
    const vDef = VILLAGER_MAP[this.dialogueState.villagerId];
    if (vDef?.perk) {
      const perkUnlocked = (res.hearts || 0) >= (vDef.perk.minHearts || 3);
      this.el.dlgPerk.textContent = `${perkUnlocked ? '✅ 已激活' : `🔒 ${vDef.perk.minHearts}♥ 解锁`} ·【${vDef.perk.name}】${vDef.perk.desc}`;
    }
    this._syncHUD(true);
  }

  _handleDialogueShopShortcut() {
    const target = this.el.btnDlgShop.dataset.shopModal;
    if (target) this.openModal(target);
  }

  // ==========================================================================
  // 7. ✨ 星谷收集龛 / 庄园日志 (Bundles, Villagers, Stats & Save)
  // ==========================================================================

  _renderBundlesJournal() {
    this._setModalChrome(
      '✨ 星谷收集龛与庄园日志',
      '献上四季山谷产物唤醒古老祝福，查看村民情谊与庄园经营记录。',
      [
        { id: 'bundles', label: '✨ 星谷收集包 (4)' },
        { id: 'villagers', label: '❤️ 村民情谊 (6)' },
        { id: 'stats', label: '📊 统计与存档' },
      ]
    );

    if (this.activeTab === 'villagers') {
      this._renderVillagersTab();
      return;
    }
    if (this.activeTab === 'stats') {
      this._renderStatsTab();
      return;
    }

    const s = this.engine.state;
    const cards = BUNDLES.map((b) => {
      const bState = s.bundles[b.id] || { submitted: {}, completed: false };
      const reqHtml = b.requirements.map((req) => {
        const doneQty = (bState.submitted && bState.submitted[req.itemId]) || 0;
        const met = doneQty >= req.count;
        const have = this.engine.countItem(req.itemId);
        const item = ITEMS[req.itemId];
        const ico = this._iconUrl(req.itemId);
        return `
          <div class="bundle-req ${met ? 'is-met' : ''}">
            ${ico ? `<img class="pixel-img" src="${ico}" alt="${escHtml(item?.name)}" />` : ''}
            <span>${escHtml(item?.name || req.itemId)} <b>${doneQty}/${req.count}</b></span>
            ${!met && !bState.completed && have > 0
              ? `<button type="button" class="parch-btn parch-btn-sm parch-btn-gold" data-donate-bundle="${b.id}" data-donate-item="${req.itemId}">献上</button>`
              : (met ? '<span>✅</span>' : '')
            }
          </div>
        `;
      }).join('');

      return `
        <div class="bundle-card ${bState.completed ? 'is-done' : ''}">
          <div class="bundle-head">
            <strong style="font-size:15px">${b.icon} ${escHtml(b.name)}</strong>
            <span class="shop-tag ${bState.completed ? 'shop-tag-good' : ''}">
              ${bState.completed ? '✅ 已完成' : '收集进行中'}
            </span>
          </div>
          <div style="font-size:12px;color:var(--ink-mid)">${escHtml(b.desc)}</div>
          <div class="bundle-req-list">${reqHtml}</div>
          <div class="bundle-reward">🎁 奖励：${escHtml(b.reward.label)}</div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `<div class="bundle-grid">${cards}</div>`;
    this.el.modalBody.querySelectorAll('[data-donate-bundle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.donateToBundle(btn.dataset.donateBundle, btn.dataset.donateItem);
        this._syncHUD(true);
        this._renderBundlesJournal();
      });
    });
  }

  _renderVillagersTab() {
    const s = this.engine.state;
    const cards = VILLAGERS.map((v) => {
      const rt = s.villagers.find((x) => x.id === v.id) || { hearts: 0 };
      const pUrl = this._portraitUrl(v.id, 'villager');
      const loves = v.loves.map((id) => ITEMS[id]?.name || id).join('、');
      const unlocked = rt.hearts >= (v.perk?.minHearts || 3);
      return `
        <div class="worker-card">
          <div class="worker-card-top">
            <div class="worker-avatar">
              ${pUrl ? `<img class="pixel-img" src="${pUrl}" alt="${escHtml(v.name)}" />` : '🧑'}
            </div>
            <div class="worker-head">
              <strong>${escHtml(v.name)}</strong> <span style="font-size:11.5px;color:var(--ink-soft)">${escHtml(v.role)}</span>
              <div class="dlg-hearts" style="font-size:13px;margin-top:2px">${renderHearts(rt.hearts)}</div>
              <div style="font-size:11px;color:var(--ink-mid);margin-top:2px">❤️ 最爱：${escHtml(loves)}</div>
            </div>
          </div>
          <div style="font-size:11.5px;color:${unlocked ? '#2e6b22' : 'var(--ink-soft)'}">
            ${unlocked ? '✅' : `🔒 ${v.perk.minHearts}♥`} ${escHtml(v.perk.name)}：${escHtml(v.perk.desc)}
          </div>
        </div>
      `;
    }).join('');

    this.el.modalBody.innerHTML = `<div class="villager-grid">${cards}</div>`;
  }

  _renderStatsTab() {
    const s = this.engine.state;
    const combos = this.engine.getActiveCombos ? this.engine.getActiveCombos() : [];
    this.el.modalBody.innerHTML = `
      <div class="stat-grid">
        <div class="stat-tile"><div class="val">${s.stats.daysPlayed}</div><div class="lbl">经营天数</div></div>
        <div class="stat-tile"><div class="val">${Math.floor(s.totalEarned).toLocaleString()}G</div><div class="lbl">累计赚取金币</div></div>
        <div class="stat-tile"><div class="val">${s.stats.cropsHarvested}</div><div class="lbl">收获作物数</div></div>
        <div class="stat-tile"><div class="val">${s.stats.fishCaught}</div><div class="lbl">钓获鲜鱼数</div></div>
        <div class="stat-tile"><div class="val">${s.stats.packsOpened}</div><div class="lbl">拆开招募包数</div></div>
        <div class="stat-tile"><div class="val">${Object.keys(s.gacha.codex || {}).length}/${WORKERS.length}</div><div class="lbl">名士图鉴进度</div></div>
        <div class="stat-tile"><div class="val">Lv.${s.player.skills.farmingLevel}</div><div class="lbl">农耕等级</div></div>
        <div class="stat-tile"><div class="val">Lv.${s.player.skills.fishingLevel}</div><div class="lbl">垂钓等级</div></div>
      </div>
      <div class="combo-strip">
        ✨ <b>当前激活建筑相性 (${combos.length})：</b>
        ${combos.length ? combos.map((c) => `【${escHtml(c.name)}】`).join(' ') : '暂无（在木工铺相邻建造配对设施即可激活）'}
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;align-items:center;margin-top:12px">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" id="btn-manual-save" class="parch-btn parch-btn-green">💾 立即保存进度</button>
          <button type="button" id="btn-sleep-now" class="parch-btn parch-btn-gold">🌙 提前回屋入睡结算</button>
        </div>
        <button type="button" id="btn-reset-save" class="parch-btn parch-btn-danger">🗑️ 重置庄园存档</button>
      </div>
    `;

    document.getElementById('btn-manual-save')?.addEventListener('click', () => {
      this.engine.save();
      this.sound?.play('coin');
      this.showToast('💾 庄园进度已安全保存！', 'success');
    });

    document.getElementById('btn-sleep-now')?.addEventListener('click', () => {
      this.sound?.play('sleep');
      this.closeModal();
      this.engine.sleepAndAdvanceDay();
    });

    const resetBtn = document.getElementById('btn-reset-save');
    resetBtn?.addEventListener('click', () => {
      if (resetBtn.dataset.armed !== '1') {
        resetBtn.dataset.armed = '1';
        resetBtn.textContent = '⚠️ 再次点击确认重置';
        return;
      }
      this.engine.resetSave();
      this.closeModal();
      this._syncHUD(true);
    });
  }

  // ==========================================================================
  // 8. 📬 庄园邮箱 (Mailbox)
  // ==========================================================================

  _renderMailbox() {
    this._setModalChrome('📬 庄园邮箱', '查看山谷老友来信、欢迎赠礼与节庆通知。');
    const mail = this.engine.state.mail || [];
    if (mail.length === 0) {
      this.el.modalBody.innerHTML = `<div style="text-align:center;padding:34px;color:var(--ink-soft)">邮箱目前空空如也。</div>`;
      return;
    }

    const listHtml = mail.map((m) => `
      <div class="shop-card" style="margin-bottom:10px;opacity:${m.read ? 0.8 : 1}">
        <div class="shop-card-top" style="justify-content:space-between">
          <div>
            <strong>${m.read ? '✉️' : '📩'} ${escHtml(m.title)}</strong>
            <div style="font-size:11.5px;color:var(--ink-soft)">寄件人：${escHtml(m.from)}</div>
          </div>
          ${!m.read
            ? `<button type="button" class="parch-btn parch-btn-sm parch-btn-gold" data-claim-mail="${m.id}">🎁 收取信件</button>`
            : `<span class="shop-tag">已读</span>`
          }
        </div>
        <div class="shop-desc" style="margin-top:4px">${escHtml(m.body)}</div>
        ${(m.rewardGold || (m.rewardItems && m.rewardItems.length))
          ? `<div class="shop-tags">
              ${m.rewardGold ? `<span class="shop-tag shop-tag-good">💰 +${m.rewardGold}G</span>` : ''}
              ${(m.rewardItems || []).map((ri) => `<span class="shop-tag shop-tag-good">🎁 ${escHtml(ITEMS[ri.itemId]?.name || ri.itemId)} ×${ri.count}</span>`).join('')}
            </div>`
          : ''
        }
      </div>
    `).join('');

    this.el.modalBody.innerHTML = listHtml;
    this.el.modalBody.querySelectorAll('[data-claim-mail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.claimMail(btn.dataset.claimMail);
        this._syncHUD(true);
        this._renderMailbox();
      });
    });
  }

  // ==========================================================================
  // 9. 🌙 夜间出货结算 (Overnight Shipping Summary)
  // ==========================================================================

  _openOvernightSummary(summary) {
    if (!summary) {
      this.closeModal();
      return;
    }
    const seasonMeta = SEASON_META[summary.season] || SEASON_META.spring;
    const nextWeather = WEATHERS[summary.tomorrowWeather] || WEATHERS.sunny;

    this.el.overnightTitle.textContent = `第 ${summary.year} 年 · ${seasonMeta.fullName}第 ${summary.day} 日结算`;
    this.el.overnightSub.textContent = '微风拂过星谷田野，今日收获与名士打工人的产出已全部入账';

    const cats = summary.categories || {};
    const rows = [
      { icon: '🌾', label: '农田种植出货', val: cats.farming || 0 },
      { icon: '🐟', label: '溪湖渔获收入', val: cats.fishing || 0 },
      { icon: '🍄', label: '林野采集收益', val: cats.foraging || 0 },
      { icon: '🥛', label: '牧场畜产收入', val: cats.ranch || 0 },
      { icon: '🍷', label: '工坊加工精品', val: cats.artisan || 0 },
      { icon: '👷', label: '名士打工人创收', val: cats.worker || 0 },
    ];

    this.el.overnightBreakdown.innerHTML = `
      ${rows.map((r) => `
        <div class="ledger-row">
          <span>${r.icon} ${r.label}</span>
          <span class="amt">+${Math.round(r.val).toLocaleString()} G</span>
        </div>
      `).join('')}
      <div class="ledger-total">
        <span>✨ 今日总计入账</span>
        <span class="amt">+${Math.round(summary.totalGold || 0).toLocaleString()} G</span>
      </div>
    `;

    const notes = summary.helperNotes || [];
    this.el.overnightNotes.innerHTML = notes.map((n) => `
      <div class="overnight-note-pill">✦ ${escHtml(n)}</div>
    `).join('');

    this.el.overnightForecast.textContent = `明日天气预报：${nextWeather.icon} ${nextWeather.name}${nextWeather.autoWater ? '（明日自动浇水！）' : ''}`;
    this.el.overnightOverlay.classList.remove('hidden');
  }

  // ==========================================================================
  // 10. 🎒 庄园完整背包 27格 (Backpack & Hotbar Swap)
  // ==========================================================================

  _renderBackpackModal() {
    const s = this.engine.state;
    const totalUsed = s.inventory.filter(Boolean).length;
    this._setModalChrome(
      '🎒 庄园背包与快捷栏整理',
      `已使用 ${totalUsed} / ${INVENTORY_SIZE} 格 · 依次点击任意两格即可交换位置，把种子、收获或器械调入上方 1–9 快捷栏！`
    );

    const renderSlotBtn = (idx) => {
      const entry = s.inventory[idx];
      const isSel = idx === this.backpackSelectedIdx;
      const isHotbarCur = idx === s.player.selectedSlot;
      let inner = idx < HOTBAR_SIZE ? `<span class="slot-key">${idx + 1}</span>` : '';
      let titleAttr = `格位 ${idx + 1}（空）`;

      if (entry) {
        const item = ITEMS[entry.itemId];
        const isTool = item?.category === 'tool';
        const tier = isTool ? (s.player.toolTiers[entry.itemId] || 0) : 0;
        const url = this._iconUrl(entry.itemId, tier);
        titleAttr = `${item?.name || entry.itemId}${entry.count > 1 ? ` ×${entry.count}` : ''}`;
        if (url) {
          inner += `<img class="pixel-img" src="${url}" alt="${escHtml(item?.name || entry.itemId)}" />`;
        } else {
          inner += `<span style="font-size:11px;font-weight:700">${escHtml((item?.name || entry.itemId).slice(0, 2))}</span>`;
        }
        if (entry.count > 1) inner += `<span class="slot-count">${entry.count}</span>`;
        if (entry.quality > 0) inner += `<span class="slot-star slot-star-${entry.quality}">★</span>`;
        if (isTool && tier > 0) {
          const tColor = (TOOL_TIERS[tier] || TOOL_TIERS[0]).color;
          inner += `<span class="slot-tier-dot" style="background:${tColor}"></span>`;
        }
        if (entry.itemId === 'watering_can') {
          const wPct = Math.round((s.player.waterLevel / Math.max(1, s.player.waterMax)) * 100);
          inner += `<div class="slot-water-bar"><div class="slot-water-fill" style="width:${wPct}%"></div></div>`;
        }
      }

      const cls = [
        'backpack-slot',
        isSel ? 'bp-selected' : '',
        isHotbarCur ? 'bp-active-hotbar' : '',
      ].filter(Boolean).join(' ');

      return `<button type="button" class="${cls}" data-bp-idx="${idx}" title="${escHtml(titleAttr)}">${inner}</button>`;
    };

    const hotbarHtml = Array.from({ length: HOTBAR_SIZE }, (_, i) => renderSlotBtn(i)).join('');
    const bagHtml = Array.from({ length: INVENTORY_SIZE - HOTBAR_SIZE }, (_, i) => renderSlotBtn(i + HOTBAR_SIZE)).join('');

    // Selected slot detail bar
    let detailHtml = '';
    const selIdx = this.backpackSelectedIdx;
    const selEntry = selIdx >= 0 ? s.inventory[selIdx] : null;
    if (selEntry && ITEMS[selEntry.itemId]) {
      const item = ITEMS[selEntry.itemId];
      const isTool = item.category === 'tool';
      const tier = isTool ? (s.player.toolTiers[selEntry.itemId] || 0) : 0;
      const tierMeta = TOOL_TIERS[tier] || TOOL_TIERS[0];
      const title = isTool && tierMeta.prefix ? `${tierMeta.prefix}${item.name}` : item.name;
      const qInfo = QUALITY[selEntry.quality || 0] || QUALITY[0];
      const sell = this._effectiveSellPrice(selEntry.itemId, selEntry.quality || 0);
      const ico = this._iconUrl(selEntry.itemId, tier);

      detailHtml = `
        <div class="backpack-detail-bar">
          <div class="backpack-detail-left">
            <div class="shop-ico-box">
              ${ico ? `<img class="pixel-img" src="${ico}" alt="${escHtml(title)}" />` : '📦'}
            </div>
            <div class="shop-meta">
              <strong>${escHtml(title)} ${selEntry.quality > 0 ? `<span style="color:${qInfo.color}">${qInfo.badge}${qInfo.name}</span>` : ''} ${selEntry.count > 1 ? `×${selEntry.count}` : ''}</strong>
              <div class="shop-desc">${escHtml(item.desc || '')}${sell > 0 ? ` · 单价 ${sell}G` : ''}${item.energy > 0 ? ` · 食用 +${item.energy} 体力` : ''}</div>
            </div>
          </div>
          <div class="backpack-detail-actions">
            ${selIdx >= HOTBAR_SIZE ? `<button type="button" class="parch-btn parch-btn-sm parch-btn-gold" id="btn-bp-to-hotbar">⬆ 换入当前快捷栏 (${s.player.selectedSlot + 1})</button>` : ''}
            ${item.energy > 0 ? `<button type="button" class="parch-btn parch-btn-sm parch-btn-green" id="btn-bp-eat">🍎 食用 (+${item.energy}体力)</button>` : ''}
            ${item.category === 'machine' ? `<button type="button" class="parch-btn parch-btn-sm parch-btn-green" id="btn-bp-place">📦 放置设施</button>` : ''}
            <button type="button" class="parch-btn parch-btn-sm" id="btn-bp-clear">取消选中</button>
          </div>
        </div>
      `;
    } else if (selIdx >= 0) {
      detailHtml = `
        <div class="backpack-detail-bar">
          <div class="shop-desc">已选中空位 #${selIdx + 1} — 再点击任意已有物品的格位即可把它移动过来。</div>
          <button type="button" class="parch-btn parch-btn-sm" id="btn-bp-clear">取消选中</button>
        </div>
      `;
    } else {
      detailHtml = `
        <div class="backpack-hint">
          💡 <b>整理小贴士</b>：点击第 1 格选中物品，再点击第 2 格立即交换位置；也可以把种子、渔获或洒水器换进上方 <b>1–9 快捷栏</b> 方便使用！
        </div>
      `;
    }

    this.el.modalBody.innerHTML = `
      <div class="backpack-section-label">
        <span>🛠️ 快捷工具栏（快捷键 1–9，金色边框为当前手持槽位）</span>
      </div>
      <div class="backpack-grid">${hotbarHtml}</div>
      <div class="backpack-section-label">
        <span>🎒 扩展背包区（10–27 格）</span>
      </div>
      <div class="backpack-grid">${bagHtml}</div>
      ${detailHtml}
    `;

    this.el.modalBody.querySelectorAll('[data-bp-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.bpIdx);
      btn.addEventListener('click', () => {
        if (this.backpackSelectedIdx < 0) {
          this.backpackSelectedIdx = idx;
          this.sound?.play('uiClick');
          this._renderBackpackModal();
        } else if (this.backpackSelectedIdx === idx) {
          this.backpackSelectedIdx = -1;
          this.sound?.play('uiClick');
          this._renderBackpackModal();
        } else {
          const from = this.backpackSelectedIdx;
          this.backpackSelectedIdx = -1;
          if (typeof this.engine.swapInventorySlots === 'function') {
            this.engine.swapInventorySlots(from, idx);
          } else {
            const tmp = this.engine.state.inventory[from];
            this.engine.state.inventory[from] = this.engine.state.inventory[idx];
            this.engine.state.inventory[idx] = tmp;
            this.sound?.play('uiClick');
          }
          this._syncHotbar(true);
          this._renderBackpackModal();
        }
      });
      btn.addEventListener('mouseenter', (e) => this._showSlotTooltip(idx, e));
      btn.addEventListener('mousemove', (e) => this._moveTooltip(e));
      btn.addEventListener('mouseleave', () => this._hideTooltip());
    });

    document.getElementById('btn-bp-to-hotbar')?.addEventListener('click', () => {
      const cur = this.engine.state.player.selectedSlot;
      if (this.backpackSelectedIdx >= 0 && this.backpackSelectedIdx !== cur) {
        if (typeof this.engine.swapInventorySlots === 'function') {
          this.engine.swapInventorySlots(this.backpackSelectedIdx, cur);
        } else {
          const tmp = this.engine.state.inventory[this.backpackSelectedIdx];
          this.engine.state.inventory[this.backpackSelectedIdx] = this.engine.state.inventory[cur];
          this.engine.state.inventory[cur] = tmp;
        }
        this.backpackSelectedIdx = -1;
        this._syncHotbar(true);
        this._renderBackpackModal();
      }
    });

    document.getElementById('btn-bp-eat')?.addEventListener('click', () => {
      const idx = this.backpackSelectedIdx;
      const entry = idx >= 0 ? this.engine.state.inventory[idx] : null;
      if (!entry) return;
      if (idx < HOTBAR_SIZE) {
        this.engine.selectHotbar(idx);
        this.engine.eatSelectedItem();
      } else {
        const cur = this.engine.state.player.selectedSlot;
        this.engine.swapInventorySlots(idx, cur);
        this.engine.eatSelectedItem();
        this.engine.swapInventorySlots(idx, cur);
      }
      if (!this.engine.state.inventory[idx]) this.backpackSelectedIdx = -1;
      this._syncHUD(true);
      this._renderBackpackModal();
    });

    document.getElementById('btn-bp-place')?.addEventListener('click', () => {
      const idx = this.backpackSelectedIdx;
      const entry = idx >= 0 ? this.engine.state.inventory[idx] : null;
      const item = entry ? ITEMS[entry.itemId] : null;
      if (!item || item.category !== 'machine') return;
      this.closeModal();
      this.engine.startMachinePlacement(item.machineId, idx);
      this._syncHUD(true);
    });

    document.getElementById('btn-bp-clear')?.addEventListener('click', () => {
      this.backpackSelectedIdx = -1;
      this.sound?.play('uiClick');
      this._renderBackpackModal();
    });
  }

  // ==========================================================================
  // 11. ❓ 操作指南 (Help Modal)
  // ==========================================================================

  _renderHelpModal() {
    this._setModalChrome('❓ 星谷庄园游玩指南', '星露谷式田园生活 × 庄园主抽打工人派工');
    this.el.modalBody.innerHTML = `
      <div class="shop-grid">
        <div class="shop-card">
          <strong>🎮 基础操作</strong>
          <div class="shop-desc">
            • <b>WASD / 方向键</b>：自由漫步山谷<br/>
            • <b>左键 / 空格</b>：使用当前工具、播种或抛竿钓鱼<br/>
            • <b>E / 右键</b>：收获作物、抚摸动物、与村民对话、投入出货箱、回农舍睡觉<br/>
            • <b>1–9 / 鼠标滚轮</b>：切换快捷栏物品（Ctrl+滚轮缩放镜头）<br/>
            • <b>B / I</b>：打开 27 格完整背包整理与交换快捷栏；<b>Q</b>：食用选中食物回体力
          </div>
        </div>
        <div class="shop-card">
          <strong>🎴 抽打工人与派工 (G / R)</strong>
          <div class="shop-desc">
            • 点击右上角「🎴 抽打工人」或前往村庄招募酒馆拆火漆招募函！<br/>
            • 抽到重复名士会自动<b>升星（1★→5★）</b>，大幅提升工作效率与金星作物率。<br/>
            • 在「👥 派工图鉴」点击<b>一键智能派工</b>，名士们就会在山谷中自动浇水、收获、垂钓、照料牧场与工坊！
          </div>
        </div>
        <div class="shop-card">
          <strong>🎣 溪湖钓鱼小游戏</strong>
          <div class="shop-desc">
            • 选中「6 鱼竿」，站到左下角晶莹池塘木栈道或小溪边，按左键/空格抛竿。<br/>
            • 浮标出现 <b>!</b> 时立刻按下提竿进入控竿条。<br/>
            • <b>长按空格/左键</b>让绿色托条上升、松开下落，稳稳托住鱼儿即可钓起！
          </div>
        </div>
        <div class="shop-card">
          <strong>🏡 建筑相性与收集龛</strong>
          <div class="shop-desc">
            • 前往东侧村庄广场拜访<b>种子铺阿青</b>、<b>木工鲁叔</b>、<b>铁匠莫师傅</b>。<br/>
            • 相邻建造配对设施（如风车+烘焙屋、议事厅+宿舍）触发强力相性加成。<br/>
            • 献上四季特产完成<b>星谷收集龛</b>，解锁永久山谷祝福与丰收庆典！
          </div>
        </div>
      </div>
    `;
  }
}
