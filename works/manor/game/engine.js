// ============================================================================
// 星谷庄园物语 — ManorEngine (Stardew Valley × Worker Gacha & Dispatch Engine)
// Strictly implements core/contracts.md
// ============================================================================

import {
  MAP_W,
  MAP_H,
  DAYS_PER_SEASON,
  DAY_START_MIN,
  DAY_DROWSY_MIN,
  DAY_END_MIN,
  GAME_MIN_PER_REAL_SEC,
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  BASE_MAX_ENERGY,
  BASE_WORKER_CAP,
  SAVE_KEY,
  SEASONS,
  SEASON_META,
  WEATHERS,
  TILE_TYPE,
  TOOL_TIERS,
  TOOLS,
  CROPS,
  FISH,
  FORAGEABLES,
  MACHINES,
  BUILDINGS,
  BUILDING_COMBOS,
  ANIMALS,
  RARITY_ORDER,
  RARITIES,
  GACHA_PITY,
  GACHA_TROPHIES,
  STATION_WISHES,
  WORK_STATIONS,
  PACK_MAP,
  WORKERS,
  WORKER_MAP,
  ITEMS,
  VILLAGER_MAP,
  BUNDLES,
  getItemSellPrice,
} from '../core/config.js';
import { tileKey, parseTileKey, inBounds } from '../core/mapGen.js';
import {
  createInitialState,
  serializeState,
  deserializeState,
  rollWeatherForSeason,
  createIdleFishingState,
} from './state.js';

const SOLID_OBJECT_TYPES = new Set([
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

const PLACEABLE_MACHINE_TYPES = new Set(Object.keys(MACHINES));
const PROCESSOR_MACHINE_TYPES = new Set(['keg', 'preserves_jar', 'cheese_press']);

const DIR_OFFSETS = {
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function pickRandom(arr) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

export class ManorEngine {
  constructor() {
    this._listeners = new Map();
    this._moveInput = { dx: 0, dy: 0 };
    this._uidCounter = 1;
    this._drowsyWarnedToday = false;
    this._moveStuckTimer = 0;
    this._lastPlayerX = 0;
    this._lastPlayerY = 0;

    this.state = createInitialState();
    this.load();
    this._recomputeCombos();
    this._applyWeatherAutoWater();
    this._lastPlayerX = this.state.player.x;
    this._lastPlayerY = this.state.player.y;
  }

  // ==========================================================================
  // Event Bus
  // ==========================================================================

  on(event, listener) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event).add(listener);
  }

  off(event, listener) {
    const set = this._listeners.get(event);
    if (set) set.delete(listener);
  }

  _emit(event, ...args) {
    const set = this._listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(...args);
      } catch (err) {
        console.error(`[ManorEngine] listener error on "${event}":`, err);
      }
    }
  }

  _nextUid(prefix) {
    this._uidCounter += 1;
    return `${prefix}_${Date.now().toString(36)}_${this._uidCounter}`;
  }

  // ==========================================================================
  // Save / Load / Reset
  // ==========================================================================

  save() {
    if (typeof localStorage === 'undefined') return false;
    try {
      const payload = serializeState(this.state);
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  load() {
    if (typeof localStorage === 'undefined') return false;
    try {
      const rawStr = localStorage.getItem(SAVE_KEY);
      if (!rawStr) return false;
      const parsed = JSON.parse(rawStr);
      const loaded = deserializeState(parsed);
      if (!loaded) return false;
      this.state = loaded;
      this._recomputeCombos();
      this._drowsyWarnedToday = this.state.timeMinutes >= DAY_DROWSY_MIN;
      this._emit('dayStart', {
        day: this.state.day,
        season: this.state.season,
        year: this.state.year,
        weather: this.state.weather,
      });
      this._emit('stateChange', this.state);
      return true;
    } catch {
      return false;
    }
  }

  resetSave() {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(SAVE_KEY);
      } catch {
        // ignore storage restrictions
      }
    }
    this.state = createInitialState();
    this._moveInput = { dx: 0, dy: 0 };
    this._drowsyWarnedToday = false;
    this._recomputeCombos();
    this._emit('dayStart', {
      day: this.state.day,
      season: this.state.season,
      year: this.state.year,
      weather: this.state.weather,
    });
    this._emit('toast', '庄园已重置，开启全新的星谷旅程！', 'info');
    this._emit('stateChange', this.state);
    this.save();
  }

  // ==========================================================================
  // Simulation Loop
  // ==========================================================================

  update(rawDt) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    if (dt <= 0) return;

    this._updateFx(dt);

    if (this.state.paused || this.state.pendingOvernightSummary) {
      return;
    }

    const scale = this.state.timeScale === 2 ? 2 : 1;
    const gameDeltaMin = dt * GAME_MIN_PER_REAL_SEC * scale;

    // Advance day clock (slow down slightly while actively reeling a fish so it feels fair)
    const clockFactor = this.state.fishing.phase === 'reeling' ? 0.35 : 1.0;
    this.state.timeMinutes += gameDeltaMin * clockFactor;

    if (!this._drowsyWarnedToday && this.state.timeMinutes >= DAY_DROWSY_MIN) {
      this._drowsyWarnedToday = true;
      this._emit('toast', '夜深了（10:00 PM），记得在午夜 12:00 前回农舍休息哦！', 'warn');
    }

    if (this.state.timeMinutes >= DAY_END_MIN) {
      this.state.timeMinutes = DAY_END_MIN;
      this._resetFishing();
      this._emit('toast', '已经午夜 12:00 了，你困得睁不开眼，被热心村民送回了农舍……', 'warn');
      this.sleepAndAdvanceDay(true);
      return;
    }

    this._updatePlayer(dt);
    this._updateFishing(dt);
    this._updateWorkers(dt, gameDeltaMin);
    this._updateAnimals(dt);
    this._updateVillagers(dt);
    this._updateProcessors(gameDeltaMin);
  }

  togglePause() {
    this.state.paused = !this.state.paused;
    this._emit('sfx', 'uiClick');
    this._emit('stateChange', this.state);
    return this.state.paused;
  }

  setTimeScale(scale) {
    this.state.timeScale = scale === 2 ? 2 : 1;
    this._emit('sfx', 'uiClick');
    this._emit('stateChange', this.state);
    return this.state.timeScale;
  }

  // ==========================================================================
  // Visual FX Helpers (World Tile Coordinates!)
  // ==========================================================================

  _spawnParticles(x, y, color, count = 6, opts = {}) {
    const list = this.state.fx.particles;
    for (let i = 0; i < count; i++) {
      if (list.length > 160) list.shift();
      const angle = randRange(0, Math.PI * 2);
      const spd = randRange(opts.minSpeed ?? 0.6, opts.maxSpeed ?? 2.2);
      const maxLife = randRange(opts.minLife ?? 0.3, opts.maxLife ?? 0.65);
      list.push({
        x: x + randRange(-0.18, 0.18),
        y: y + randRange(-0.18, 0.18),
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - (opts.lift ?? 1.2),
        color,
        size: opts.size ?? randRange(2.5, 4.5),
        life: maxLife,
        maxLife,
        gravity: opts.gravity ?? 4.5,
      });
    }
  }

  _spawnFloatingText(x, y, text, color = '#fff7d6') {
    const list = this.state.fx.floatingTexts;
    if (list.length > 40) list.shift();
    list.push({
      x,
      y,
      text,
      color,
      life: 1.25,
      maxLife: 1.25,
    });
  }

  _spawnFlyingItem(itemId, startX, startY, targetX, targetY) {
    const list = this.state.fx.flyingItems;
    if (list.length > 30) list.shift();
    list.push({
      itemId,
      startX,
      startY,
      targetX,
      targetY,
      x: startX,
      y: startY,
      t: 0,
      duration: 0.45,
    });
  }

  _triggerShake(tx, ty, duration = 0.25) {
    this.state.fx.shakes[tileKey(tx, ty)] = duration;
  }

  _updateFx(dt) {
    const fx = this.state.fx;

    for (let i = fx.particles.length - 1; i >= 0; i--) {
      const p = fx.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        fx.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = fx.floatingTexts.length - 1; i >= 0; i--) {
      const ft = fx.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        fx.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 0.7 * dt;
    }

    for (let i = fx.flyingItems.length - 1; i >= 0; i--) {
      const fi = fx.flyingItems[i];
      fi.t += dt;
      if (fi.t >= fi.duration) {
        fx.flyingItems.splice(i, 1);
        continue;
      }
      const u = fi.t / fi.duration;
      const ease = 1 - Math.pow(1 - u, 2);
      const tx = fi.targetX ?? this.state.player.x;
      const ty = fi.targetY ?? (this.state.player.y - 0.5);
      fi.x = fi.startX + (tx - fi.startX) * ease;
      fi.y = fi.startY + (ty - fi.startY) * ease - Math.sin(u * Math.PI) * 0.75;
    }

    for (const key of Object.keys(fx.shakes)) {
      fx.shakes[key] -= dt;
      if (fx.shakes[key] <= 0) {
        delete fx.shakes[key];
      }
    }
  }

  // ==========================================================================
  // Collision & Spatial Queries
  // ==========================================================================

  _isTileSolid(tx, ty) {
    if (!inBounds(tx, ty)) return true;
    const g = this.state.map.ground[ty][tx];
    if (g === TILE_TYPE.WATER) return true;

    for (const s of this.state.map.staticStructures) {
      if (tx >= s.tx && tx < s.tx + s.w && ty >= s.ty && ty < s.ty + s.h) {
        return true;
      }
    }

    for (const b of this.state.buildings) {
      if (tx >= b.tx && tx < b.tx + b.w && ty >= b.ty && ty < b.ty + b.h) {
        return true;
      }
    }

    const obj = this.state.map.objects[tileKey(tx, ty)];
    if (obj && SOLID_OBJECT_TYPES.has(obj.type)) {
      return true;
    }

    return false;
  }

  _canEntityStandAt(x, y, hw = 0.27, hh = 0.21) {
    const minTx = Math.floor(x - hw);
    const maxTx = Math.floor(x + hw);
    const minTy = Math.floor(y - hh);
    const maxTy = Math.floor(y + hh);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (this._isTileSolid(tx, ty)) return false;
      }
    }
    return true;
  }

  _facingFromDelta(dx, dy, fallback = 'down') {
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return fallback;
    if (Math.abs(dx) > Math.abs(dy)) {
      return dx > 0 ? 'right' : 'left';
    }
    return dy > 0 ? 'down' : 'up';
  }

  _isWaterOrWellAt(tx, ty) {
    if (!inBounds(tx, ty)) return false;
    if (this.state.map.ground[ty][tx] === TILE_TYPE.WATER) return true;
    for (const s of this.state.map.staticStructures) {
      if (s.interactAction === 'refill_water' && tx >= s.tx && tx < s.tx + s.w && ty >= s.ty && ty < s.ty + s.h) {
        return true;
      }
    }
    for (const b of this.state.buildings) {
      if (BUILDINGS[b.type]?.refillWater && tx >= b.tx && tx < b.tx + b.w && ty >= b.ty && ty < b.ty + b.h) {
        return true;
      }
    }
    return false;
  }

  _findStaticStructureAt(tx, ty, includeInteractTiles = false) {
    for (const s of this.state.map.staticStructures) {
      if (tx >= s.tx && tx < s.tx + s.w && ty >= s.ty && ty < s.ty + s.h) {
        return s;
      }
      if (includeInteractTiles && Array.isArray(s.interactTiles)) {
        for (const [ix, iy] of s.interactTiles) {
          if (ix === tx && iy === ty) return s;
        }
      }
    }
    return null;
  }

  _findBuildingAt(tx, ty) {
    for (const b of this.state.buildings) {
      if (tx >= b.tx && tx < b.tx + b.w && ty >= b.ty && ty < b.ty + b.h) {
        return b;
      }
    }
    return null;
  }

  _findVillagerNear(wx, wy, maxDist = 1.15) {
    let best = null;
    let bestD = maxDist;
    for (const v of this.state.villagers) {
      const d = dist(wx, wy, v.x, v.y);
      if (d <= bestD) {
        best = v;
        bestD = d;
      }
    }
    return best;
  }

  _findAnimalNear(wx, wy, maxDist = 1.15) {
    let best = null;
    let bestD = maxDist;
    for (const a of this.state.animals) {
      const d = dist(wx, wy, a.x, a.y);
      if (d <= bestD) {
        best = a;
        bestD = d;
      }
    }
    return best;
  }

  // ==========================================================================
  // Player Movement, Input & Hotbar
  // ==========================================================================

  setMoveInput(dx, dy) {
    const nx = Number(dx) || 0;
    const ny = Number(dy) || 0;
    this._moveInput.dx = nx;
    this._moveInput.dy = ny;
    if (nx !== 0 || ny !== 0) {
      this.state.player.moveTarget = null;
      if (this.state.fishing.phase === 'waiting' || this.state.fishing.phase === 'casting') {
        this._resetFishing();
      }
    }
  }

  selectHotbar(index) {
    const idx = clamp(Math.floor(Number(index) || 0), 0, HOTBAR_SIZE - 1);
    if (this.state.player.selectedSlot !== idx) {
      this.state.player.selectedSlot = idx;
      if (this.state.fishing.phase === 'waiting' || this.state.fishing.phase === 'casting') {
        this._resetFishing();
      }
      this._emit('sfx', 'uiClick');
      this._emit('stateChange', this.state);
    }
  }

  cycleHotbar(delta) {
    const step = delta >= 0 ? 1 : -1;
    const next = (this.state.player.selectedSlot + step + HOTBAR_SIZE) % HOTBAR_SIZE;
    this.selectHotbar(next);
  }

  getSelectedItem() {
    return this.state.inventory[this.state.player.selectedSlot] || null;
  }

  getTargetTile() {
    const p = this.state.player;
    const [dx, dy] = DIR_OFFSETS[p.facing] || [0, 1];
    return {
      tx: clamp(Math.floor(p.x) + dx, 0, MAP_W - 1),
      ty: clamp(Math.floor(p.y) + dy, 0, MAP_H - 1),
    };
  }

  _updatePlayer(dt) {
    const p = this.state.player;

    if (p.actionTimer > 0) {
      p.actionTimer = Math.max(0, p.actionTimer - dt);
      if (p.actionTimer === 0) {
        p.actionTool = null;
        p.actionTarget = null;
      }
    }

    // Cannot walk while actively fishing
    if (this.state.fishing.phase !== 'idle') {
      p.vx = 0;
      p.vy = 0;
      p.walkFrame = 0;
      return;
    }

    let mx = this._moveInput.dx;
    let my = this._moveInput.dy;

    if (mx === 0 && my === 0 && p.moveTarget) {
      const t = p.moveTarget;
      const d = dist(p.x, p.y, t.x, t.y);
      const arriveRadius = t.arriveRadius ?? 0.3;
      if (d <= arriveRadius) {
        const cb = t.onArrive;
        p.moveTarget = null;
        this._moveStuckTimer = 0;
        p.vx = 0;
        p.vy = 0;
        p.walkFrame = 0;
        if (typeof cb === 'function') cb();
        return;
      }
      mx = (t.x - p.x) / d;
      my = (t.y - p.y) / d;
    }

    const mag = Math.hypot(mx, my);
    if (mag > 0.001) {
      const nx = mx / mag;
      const ny = my / mag;
      const speed = p.actionTimer > 0.12 ? 1.8 : 4.7;
      p.vx = nx * speed;
      p.vy = ny * speed;
      p.facing = this._facingFromDelta(nx, ny, p.facing);

      const stepX = p.vx * dt;
      const stepY = p.vy * dt;

      if (this._canEntityStandAt(p.x + stepX, p.y)) {
        p.x += stepX;
      } else if (Math.abs(stepY) < 0.001) {
        // Gentle corner slide when moving horizontally
        if (this._canEntityStandAt(p.x + stepX, p.y + 0.18)) {
          p.y += Math.min(0.18, speed * dt * 0.6);
        } else if (this._canEntityStandAt(p.x + stepX, p.y - 0.18)) {
          p.y -= Math.min(0.18, speed * dt * 0.6);
        }
      }

      if (this._canEntityStandAt(p.x, p.y + stepY)) {
        p.y += stepY;
      } else if (Math.abs(stepX) < 0.001) {
        // Gentle corner slide when moving vertically
        if (this._canEntityStandAt(p.x + 0.18, p.y + stepY)) {
          p.x += Math.min(0.18, speed * dt * 0.6);
        } else if (this._canEntityStandAt(p.x - 0.18, p.y + stepY)) {
          p.x -= Math.min(0.18, speed * dt * 0.6);
        }
      }

      p.x = clamp(p.x, 0.5, MAP_W - 0.5);
      p.y = clamp(p.y, 0.5, MAP_H - 0.5);
      p.walkFrame = (p.walkFrame + dt * 9.5) % 4;

      if (p.moveTarget) {
        const moved = dist(p.x, p.y, this._lastPlayerX, this._lastPlayerY);
        if (moved < 0.01) {
          this._moveStuckTimer += dt;
          if (this._moveStuckTimer > 0.45) {
            const cb = p.moveTarget.onArrive;
            const dNow = dist(p.x, p.y, p.moveTarget.x, p.moveTarget.y);
            p.moveTarget = null;
            this._moveStuckTimer = 0;
            if (typeof cb === 'function' && dNow <= 1.9) {
              cb();
            }
          }
        } else {
          this._moveStuckTimer = 0;
        }
      }
    } else {
      p.vx = 0;
      p.vy = 0;
      p.walkFrame = 0;
      this._moveStuckTimer = 0;
    }

    this._lastPlayerX = p.x;
    this._lastPlayerY = p.y;
  }

  // ==========================================================================
  // Click / Tool / Context Interaction
  // ==========================================================================

  handleWorldClick(tx, ty, button = 0) {
    if (this.state.pendingOvernightSummary) return false;

    if (this.state.placement) {
      if (button === 2) {
        this.cancelPlacement();
        return true;
      }
      return this.confirmPlacement(tx, ty);
    }

    // Active fishing responses
    if (this.state.fishing.phase === 'bite') {
      if (button === 0) return this._hookBiteFish();
      return false;
    }
    if (this.state.fishing.phase === 'waiting') {
      this._resetFishing();
      this._emit('toast', '提前收竿了，等浮标冒出感叹号再收哦！', 'info');
      return true;
    }
    if (this.state.fishing.phase === 'reeling') {
      return false;
    }

    if (!inBounds(tx, ty)) return false;

    const p = this.state.player;
    const ptx = Math.floor(p.x);
    const pty = Math.floor(p.y);
    const cheb = Math.max(Math.abs(tx - ptx), Math.abs(ty - pty));

    // Right-click: smart context interact (walk there if far)
    if (button === 2) {
      if (cheb <= 1 || dist(p.x, p.y, tx + 0.5, ty + 0.5) <= 1.85) {
        return this.interactAt(tx, ty);
      }
      const walkDest = this._findBestWalkPointForTile(tx, ty);
      p.moveTarget = {
        x: walkDest.x,
        y: walkDest.y,
        arriveRadius: 0.45,
        onArrive: () => this.interactAt(tx, ty),
      };
      return true;
    }

    // Left-click:
    // 1. Check if clicking a landmark, villager, animal, or player building
    const landmark = this._findStaticStructureAt(tx, ty, false);
    const villager = this._findVillagerNear(tx + 0.5, ty + 0.5, 0.85);
    const animal = this._findAnimalNear(tx + 0.5, ty + 0.5, 0.95);
    const building = this._findBuildingAt(tx, ty);

    if (landmark || villager || animal || building) {
      const targetX = villager ? villager.x : animal ? animal.x : tx + 0.5;
      const targetY = villager ? villager.y : animal ? animal.y : ty + 0.5;
      const closeEnough = cheb <= 1 || dist(p.x, p.y, targetX, targetY) <= 1.85 ||
        (landmark && landmark.interactTiles?.some(([ix, iy]) => Math.abs(ix - ptx) <= 1 && Math.abs(iy - pty) <= 1));

      if (closeEnough) {
        return this.interactAt(tx, ty);
      }
      const walkDest = landmark && landmark.interactTiles?.length
        ? this._closestTileCenter(landmark.interactTiles, p.x, p.y)
        : this._findBestWalkPointForTile(tx, ty);
      p.moveTarget = {
        x: walkDest.x,
        y: walkDest.y,
        arriveRadius: 0.45,
        onArrive: () => this.interactAt(tx, ty),
      };
      return true;
    }

    // 2. If adjacent (or standing on tile), check mature crop / forage / ready machine or use selected tool
    if (cheb <= 1) {
      const k = tileKey(tx, ty);
      const soil = this.state.map.soil[k];
      const obj = this.state.map.objects[k];
      const slot = this.getSelectedItem();

      // Convenience: clicking mature crop or forage or ready machine collects right away
      if (soil?.crop?.mature) {
        return this.interactAt(tx, ty);
      }
      if (obj?.type === 'forage' || obj?.readyItemId) {
        return this.interactAt(tx, ty);
      }
      if (obj && PROCESSOR_MACHINE_TYPES.has(obj.type) && slot && slot.itemId !== 'pickaxe') {
        return this.interactAt(tx, ty);
      }

      return this.useSelectedTool(tx, ty);
    }

    // 3. Distant tile: walk there (and interact if it's a mature crop, forage, or water when holding rod)
    const k = tileKey(tx, ty);
    const soil = this.state.map.soil[k];
    const obj = this.state.map.objects[k];
    const selected = this.getSelectedItem();
    const isWaterClick = this.state.map.ground[ty][tx] === TILE_TYPE.WATER;

    if (soil?.crop?.mature || obj?.type === 'forage' || obj?.readyItemId) {
      const walkDest = this._findBestWalkPointForTile(tx, ty);
      p.moveTarget = {
        x: walkDest.x,
        y: walkDest.y,
        arriveRadius: 0.5,
        onArrive: () => this.interactAt(tx, ty),
      };
      return true;
    }

    if (isWaterClick && selected && (selected.itemId === 'fishing_rod' || selected.itemId === 'watering_can')) {
      const walkDest = this._findBestWalkPointForTile(tx, ty);
      p.moveTarget = {
        x: walkDest.x,
        y: walkDest.y,
        arriveRadius: 0.45,
        onArrive: () => this.useSelectedTool(tx, ty),
      };
      return true;
    }

    const walkDest = this._isTileSolid(tx, ty)
      ? this._findBestWalkPointForTile(tx, ty)
      : { x: tx + 0.5, y: ty + 0.5 };
    p.moveTarget = {
      x: walkDest.x,
      y: walkDest.y,
      arriveRadius: 0.28,
      onArrive: null,
    };
    return true;
  }

  _closestTileCenter(tiles, px, py) {
    let best = { x: tiles[0][0] + 0.5, y: tiles[0][1] + 0.5 };
    let bestD = Infinity;
    for (const [tx, ty] of tiles) {
      const d = dist(px, py, tx + 0.5, ty + 0.5);
      if (d < bestD && !this._isTileSolid(tx, ty)) {
        bestD = d;
        best = { x: tx + 0.5, y: ty + 0.5 };
      }
    }
    return best;
  }

  _findBestWalkPointForTile(tx, ty) {
    if (!this._isTileSolid(tx, ty)) {
      return { x: tx + 0.5, y: ty + 0.5 };
    }
    const candidates = [
      [tx, ty + 1],
      [tx, ty - 1],
      [tx - 1, ty],
      [tx + 1, ty],
      [tx - 1, ty + 1],
      [tx + 1, ty + 1],
      [tx - 1, ty - 1],
      [tx + 1, ty - 1],
    ];
    let best = { x: tx + 0.5, y: ty + 1.5 };
    let bestD = Infinity;
    for (const [cx, cy] of candidates) {
      if (!inBounds(cx, cy) || this._isTileSolid(cx, cy)) continue;
      const d = dist(this.state.player.x, this.state.player.y, cx + 0.5, cy + 0.5);
      if (d < bestD) {
        bestD = d;
        best = { x: cx + 0.5, y: cy + 0.5 };
      }
    }
    return best;
  }

  _getToolEnergyCost(toolId) {
    const def = TOOLS[toolId];
    if (!def || def.energyCost <= 0) return 0;
    const tier = this.state.player.toolTiers[toolId] || 0;
    const save = TOOL_TIERS[tier]?.energySave || 0;
    const smithPerk = this._hasVillagerPerk('mo_smith') ? 1 : 0;
    return Math.max(1, def.energyCost - save - smithPerk);
  }

  _consumeEnergy(cost) {
    if (cost <= 0) return true;
    if (this.state.player.energy < cost) {
      this._emit('sfx', 'error');
      this._emit('toast', '体力不足！吃颗野山莓/作物，或回农舍睡觉恢复体力吧。', 'warn');
      return false;
    }
    this.state.player.energy = Math.max(0, this.state.player.energy - cost);
    return true;
  }

  _triggerSwing(toolId, tx, ty) {
    const p = this.state.player;
    p.actionTool = toolId;
    p.actionTarget = { tx, ty };
    p.actionDuration = 0.26;
    p.actionTimer = 0.26;
  }

  _getAreaTiles(tx, ty, facing, tier) {
    const pattern = TOOL_TIERS[tier]?.areaPattern || 'single';
    const [dx, dy] = DIR_OFFSETS[facing] || [0, 1];
    const tiles = [];

    if (pattern === 'single') {
      tiles.push([tx, ty]);
    } else if (pattern === 'line3') {
      for (let i = 0; i < 3; i++) tiles.push([tx + dx * i, ty + dy * i]);
    } else if (pattern === 'line5') {
      for (let i = 0; i < 5; i++) tiles.push([tx + dx * i, ty + dy * i]);
    } else if (pattern === 'box3x3') {
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          tiles.push([tx + ox, ty + oy]);
        }
      }
    }
    return tiles.filter(([x, y]) => inBounds(x, y));
  }

  useSelectedTool(optTx, optTy) {
    if (this.state.pendingOvernightSummary) return false;

    // Fishing hook or cancel
    if (this.state.fishing.phase === 'bite') {
      return this._hookBiteFish();
    }
    if (this.state.fishing.phase === 'waiting') {
      this._resetFishing();
      this._emit('toast', '已收起鱼竿。', 'info');
      return true;
    }
    if (this.state.fishing.phase === 'reeling') {
      return false;
    }

    const p = this.state.player;
    const defaultTarget = this.getTargetTile();
    const tx = Number.isInteger(optTx) ? optTx : defaultTarget.tx;
    const ty = Number.isInteger(optTy) ? optTy : defaultTarget.ty;

    if (!inBounds(tx, ty)) return false;

    const ptx = Math.floor(p.x);
    const pty = Math.floor(p.y);
    if (tx !== ptx || ty !== pty) {
      p.facing = this._facingFromDelta(tx - ptx, ty - pty, p.facing);
    }

    const slot = this.getSelectedItem();
    if (!slot) {
      return this.interactAt(tx, ty);
    }

    const item = ITEMS[slot.itemId];
    if (!item) return false;

    // 1. TOOLS
    if (item.category === 'tool') {
      return this._useToolItem(item.id, tx, ty);
    }

    // 2. SEEDS
    if (item.category === 'seed') {
      return this._plantSeedAt(item.cropId, tx, ty, p.selectedSlot);
    }

    // 3. PLACEABLE MACHINES
    if (item.category === 'machine') {
      if (this.canPlaceAt('machine', item.machineId, tx, ty).ok) {
        this.state.placement = {
          kind: 'machine',
          id: item.machineId,
          w: 1,
          h: 1,
          invSlot: p.selectedSlot,
        };
        return this.confirmPlacement(tx, ty);
      }
      this.startMachinePlacement(item.machineId, p.selectedSlot);
      return true;
    }

    // 4. Held crop/fish/artisan/resource -> try context interact (machine, shipping bin, villager) or eat
    const landmark = this._findStaticStructureAt(tx, ty, true);
    const obj = this.state.map.objects[tileKey(tx, ty)];
    const building = this._findBuildingAt(tx, ty);
    const villager = this._findVillagerNear(tx + 0.5, ty + 0.5, 1.15);

    if (landmark || (obj && (PROCESSOR_MACHINE_TYPES.has(obj.type) || obj.type === 'forage')) || building || villager) {
      return this.interactAt(tx, ty);
    }

    if (item.energy > 0) {
      return this.eatSelectedItem();
    }

    return this.interactAt(tx, ty);
  }

  _useToolItem(toolId, tx, ty) {
    const p = this.state.player;
    const tier = p.toolTiers[toolId] || 0;
    const power = TOOL_TIERS[tier]?.power || 1;
    const cost = this._getToolEnergyCost(toolId);

    if (toolId === 'hoe') {
      const tiles = this._getAreaTiles(tx, ty, p.facing, tier);
      const valid = [];
      for (const [cx, cy] of tiles) {
        if (this._canTillTile(cx, cy)) valid.push([cx, cy]);
      }
      if (valid.length === 0) {
        // Check if player hit a mature crop -> harvest nicely
        const soil = this.state.map.soil[tileKey(tx, ty)];
        if (soil?.crop?.mature) return this.interactAt(tx, ty);
        const bounds = this.state.map.zones.farmableBounds;
        if (tx > bounds.maxX) {
          this._emit('toast', '广场地砖无法翻耕，请回西侧庄园农田开垦！', 'info');
        }
        return false;
      }
      if (!this._consumeEnergy(cost)) return false;
      this._triggerSwing('hoe', tx, ty);
      const autoWater = !!WEATHERS[this.state.weather]?.autoWater;
      for (const [cx, cy] of valid) {
        this.state.map.soil[tileKey(cx, cy)] = {
          tilled: true,
          watered: autoWater,
          crop: null,
        };
        this._spawnParticles(cx + 0.5, cy + 0.5, '#8c5c34', 5);
      }
      this._emit('sfx', 'hoe');
      this._emit('stateChange', this.state);
      return true;
    }

    if (toolId === 'watering_can') {
      // Check refill at water/well
      const [fdx, fdy] = DIR_OFFSETS[p.facing] || [0, 1];
      if (
        this._isWaterOrWellAt(tx, ty) ||
        this._isWaterOrWellAt(tx + fdx, ty + fdy) ||
        this._isWaterOrWellAt(Math.floor(p.x), Math.floor(p.y))
      ) {
        p.waterLevel = p.waterMax;
        this._triggerSwing('watering_can', tx, ty);
        this._spawnParticles(tx + 0.5, ty + 0.5, '#69c2f5', 8);
        this._emit('sfx', 'water');
        this._emit('toast', `水壶已装满清泉（${p.waterLevel}/${p.waterMax}）！`, 'info');
        this._emit('stateChange', this.state);
        return true;
      }

      if (p.waterLevel <= 0) {
        this._emit('sfx', 'error');
        this._emit('toast', '水壶空了！请前往池塘、小溪或水井边按使用键装水。', 'warn');
        return false;
      }

      const tiles = this._getAreaTiles(tx, ty, p.facing, tier);
      let wateredCount = 0;
      const toWater = [];
      for (const [cx, cy] of tiles) {
        const s = this.state.map.soil[tileKey(cx, cy)];
        if (s && s.tilled) {
          toWater.push([cx, cy, s]);
        }
      }

      if (!this._consumeEnergy(cost)) return false;
      this._triggerSwing('watering_can', tx, ty);

      for (const [cx, cy, s] of toWater) {
        if (p.waterLevel <= 0) break;
        if (!s.watered) {
          s.watered = true;
          wateredCount += 1;
        }
        p.waterLevel = Math.max(0, p.waterLevel - 1);
        this._spawnParticles(cx + 0.5, cy + 0.5, '#5bb8f5', 6);
      }
      if (toWater.length === 0) {
        p.waterLevel = Math.max(0, p.waterLevel - 1);
        this._spawnParticles(tx + 0.5, ty + 0.5, '#5bb8f5', 4);
      }

      this._emit('sfx', 'water');
      this._emit('stateChange', this.state);
      return wateredCount > 0 || toWater.length > 0;
    }

    if (toolId === 'scythe') {
      this._triggerSwing('scythe', tx, ty);
      const [fdx, fdy] = DIR_OFFSETS[p.facing] || [0, 1];
      const perp = fdx !== 0 ? [[0, -1], [0, 0], [0, 1]] : [[-1, 0], [0, 0], [1, 0]];
      let acted = false;

      for (const [ox, oy] of perp) {
        const cx = tx + ox;
        const cy = ty + oy;
        if (!inBounds(cx, cy)) continue;
        const k = tileKey(cx, cy);
        const obj = this.state.map.objects[k];
        if (obj && obj.type === 'weed') {
          delete this.state.map.objects[k];
          const qty = Math.random() < 0.35 ? 2 : 1;
          this.addItem('fiber', qty, 0);
          this._spawnParticles(cx + 0.5, cy + 0.5, '#68b848', 7);
          this._spawnFloatingText(cx + 0.5, cy + 0.2, `+${qty} 植物纤维`, '#a8f07a');
          if (Math.random() < 0.1) {
            const seasonal = Object.values(CROPS).filter((c) => c.seasons.includes(this.state.season));
            const bonusCrop = pickRandom(seasonal);
            if (bonusCrop) {
              this.addItem(`seed_${bonusCrop.id}`, 1, 0);
              this._spawnFloatingText(cx + 0.5, cy - 0.2, `发现 ${bonusCrop.name}种子！`, '#ffe680');
            }
          }
          acted = true;
        }
        const soil = this.state.map.soil[k];
        if (soil?.crop?.mature) {
          this._harvestCropAt(cx, cy);
          acted = true;
        }
      }

      this._emit('sfx', acted ? 'harvest' : 'hoe');
      if (acted) this._emit('stateChange', this.state);
      return acted;
    }

    if (toolId === 'axe') {
      const k = tileKey(tx, ty);
      const obj = this.state.map.objects[k];
      if (!obj || !['twig', 'stump', 'tree', 'fence'].includes(obj.type)) {
        return false;
      }
      if (obj.type === 'tree' && !obj.choppable) {
        this._emit('toast', '这棵守护星谷边界的古树不能砍伐哦。', 'info');
        return false;
      }
      if (!this._consumeEnergy(cost)) return false;
      this._triggerSwing('axe', tx, ty);
      this._triggerShake(tx, ty);
      this._spawnParticles(tx + 0.5, ty + 0.5, '#a86e3b', 6);
      this._emit('sfx', 'chop');

      obj.hp = (obj.hp ?? 1) - power;
      if (obj.hp <= 0) {
        delete this.state.map.objects[k];
        const woodYield = obj.type === 'tree' ? 10 : obj.type === 'stump' ? 6 : obj.type === 'twig' ? 2 : 1;
        this.addItem('wood', woodYield, 0);
        if (obj.type === 'tree') this.addItem('fiber', 2, 0);
        this._spawnFloatingText(tx + 0.5, ty + 0.2, `+${woodYield} 木材`, '#f5d29c');
      }
      this._emit('stateChange', this.state);
      return true;
    }

    if (toolId === 'pickaxe') {
      const k = tileKey(tx, ty);
      const obj = this.state.map.objects[k];

      if (obj && obj.type === 'rock') {
        if (!this._consumeEnergy(cost)) return false;
        this._triggerSwing('pickaxe', tx, ty);
        this._triggerShake(tx, ty);
        this._spawnParticles(tx + 0.5, ty + 0.5, '#a6aeb5', 6);
        this._emit('sfx', 'mine');
        obj.hp = (obj.hp ?? 2) - power;
        if (obj.hp <= 0) {
          delete this.state.map.objects[k];
          this.addItem('stone', 3, 0);
          this._spawnFloatingText(tx + 0.5, ty + 0.2, '+3 石料', '#dce5ed');
        }
        this._emit('stateChange', this.state);
        return true;
      }

      // Pick up player-placed machine
      if (obj && PLACEABLE_MACHINE_TYPES.has(obj.type) && !obj.permanent) {
        if (obj.readyItemId) {
          this.addItem(obj.readyItemId, 1, obj.readyQuality || 0);
        }
        delete this.state.map.objects[k];
        this.addItem(obj.type, 1, 0);
        this._triggerSwing('pickaxe', tx, ty);
        this._emit('sfx', 'mine');
        this._emit('toast', `已收回 ${MACHINES[obj.type].name} 至背包。`, 'info');
        this._emit('stateChange', this.state);
        return true;
      }

      // Un-till empty soil
      const soil = this.state.map.soil[k];
      if (soil && !soil.crop) {
        if (!this._consumeEnergy(cost)) return false;
        delete this.state.map.soil[k];
        this._triggerSwing('pickaxe', tx, ty);
        this._spawnParticles(tx + 0.5, ty + 0.5, '#7a5432', 5);
        this._emit('sfx', 'mine');
        this._emit('stateChange', this.state);
        return true;
      }

      return false;
    }

    if (toolId === 'fishing_rod') {
      return this._tryCastFishingRod(tx, ty);
    }

    return false;
  }

  _canTillTile(tx, ty) {
    if (!inBounds(tx, ty)) return false;
    const bounds = this.state.map.zones.farmableBounds;
    if (tx < bounds.minX || tx > bounds.maxX || ty < bounds.minY || ty > bounds.maxY) {
      return false;
    }
    const g = this.state.map.ground[ty][tx];
    if (g !== TILE_TYPE.GRASS && g !== TILE_TYPE.DIRT && g !== TILE_TYPE.FLOWERS) {
      return false;
    }
    const k = tileKey(tx, ty);
    if (this.state.map.soil[k]) return false;
    if (this.state.map.objects[k]) return false;
    if (this._findStaticStructureAt(tx, ty, false)) return false;
    if (this._findBuildingAt(tx, ty)) return false;
    return true;
  }

  _plantSeedAt(cropId, tx, ty, slotIndex) {
    const crop = CROPS[cropId];
    if (!crop) return false;

    if (!crop.seasons.includes(this.state.season)) {
      const seasonNames = crop.seasons.map((s) => SEASON_META[s].fullName).join('/');
      this._emit('sfx', 'error');
      this._emit('toast', `${crop.name}只能在${seasonNames}种植哦！`, 'warn');
      return false;
    }

    const k = tileKey(tx, ty);
    const soil = this.state.map.soil[k];
    if (!soil || !soil.tilled) {
      this._emit('sfx', 'error');
      this._emit('toast', '请先使用锄头（1键）翻耕土地，再播撒种子！', 'info');
      return false;
    }
    if (soil.crop) {
      this._emit('toast', '这格土地已经种上作物啦。', 'info');
      return false;
    }
    if (this.state.map.objects[k]) {
      this._emit('toast', '请先清理这格土地上的杂物。', 'info');
      return false;
    }

    soil.crop = {
      cropId: crop.id,
      daysGrown: 0,
      stage: 0,
      regrowTimer: 0,
      mature: false,
    };
    if (WEATHERS[this.state.weather]?.autoWater) {
      soil.watered = true;
    }

    this._consumeFromSlot(slotIndex, 1);
    this._spawnParticles(tx + 0.5, ty + 0.5, '#d9b56c', 5);
    this._emit('sfx', 'seed');
    this._emit('stateChange', this.state);
    return true;
  }

  // ==========================================================================
  // Context Interaction (E / Right-Click)
  // ==========================================================================

  interactAt(optTx, optTy) {
    if (this.state.pendingOvernightSummary) return false;

    if (this.state.fishing.phase === 'bite') {
      return this._hookBiteFish();
    }
    if (this.state.fishing.phase !== 'idle') return false;

    const p = this.state.player;
    const defTarget = this.getTargetTile();
    const tx = Number.isInteger(optTx) ? optTx : defTarget.tx;
    const ty = Number.isInteger(optTy) ? optTy : defTarget.ty;
    const ptx = Math.floor(p.x);
    const pty = Math.floor(p.y);

    if (tx !== ptx || ty !== pty) {
      p.facing = this._facingFromDelta(tx - ptx, ty - pty, p.facing);
    }

    // 1. Direct Villager hit at target tile (checked BEFORE landmark interactTiles so villagers standing outside shops/tavern are always reachable!)
    const directVillager = this._findVillagerNear(tx + 0.5, ty + 0.5, 0.85);
    if (directVillager) {
      const res = this.talkToVillager(directVillager.id);
      if (res) {
        this._emit('openModal', 'villager', res);
        return true;
      }
    }

    // 2. Direct Static Structure footprint hit at target tile
    const directLandmark = this._findStaticStructureAt(tx, ty, false);
    if (directLandmark) {
      return this._interactLandmark(directLandmark);
    }

    // 3. Ranch animals
    const animal = this._findAnimalNear(tx + 0.5, ty + 0.5, 1.25);
    if (animal) {
      return this._interactAnimal(animal);
    }

    // 4. Mature crop (target tile first, then player's tile)
    for (const [cx, cy] of [[tx, ty], [ptx, pty]]) {
      if (!inBounds(cx, cy)) continue;
      const soil = this.state.map.soil[tileKey(cx, cy)];
      if (soil?.crop?.mature) {
        return this._harvestCropAt(cx, cy);
      }
    }

    // 5. Forageables
    for (const [cx, cy] of [[tx, ty], [ptx, pty]]) {
      if (!inBounds(cx, cy)) continue;
      const k = tileKey(cx, cy);
      const obj = this.state.map.objects[k];
      if (obj && obj.type === 'forage') {
        delete this.state.map.objects[k];
        const q = this._rollCropQuality(cx, cy);
        this.addItem(obj.itemId, 1, q);
        const itemDef = ITEMS[obj.itemId];
        this._spawnFlyingItem(obj.itemId, cx + 0.5, cy + 0.5);
        this._spawnFloatingText(cx + 0.5, cy + 0.2, `+1 ${itemDef?.name || '山珍'}`, '#b7f587');
        this._emit('sfx', 'harvest');
        this._emit('stateChange', this.state);
        return true;
      }
    }

    // 6. Placeable processor machines
    const obj = inBounds(tx, ty) ? this.state.map.objects[tileKey(tx, ty)] : null;
    if (obj && PROCESSOR_MACHINE_TYPES.has(obj.type)) {
      return this._interactProcessorMachine(tx, ty, obj);
    }

    // 7. Player-built buildings
    const building = this._findBuildingAt(tx, ty);
    if (building) {
      return this._interactBuilding(building);
    }

    // 8. Water refill if facing water
    if (inBounds(tx, ty) && this._isWaterOrWellAt(tx, ty)) {
      p.waterLevel = p.waterMax;
      this._spawnParticles(tx + 0.5, ty + 0.5, '#69c2f5', 8);
      this._emit('sfx', 'water');
      this._emit('toast', `水壶已装满清泉（${p.waterLevel}/${p.waterMax}）！`, 'info');
      this._emit('stateChange', this.state);
      return true;
    }

    // 9. Fallback: landmark interact tile under player (excluding accidental farmhouse sleep unless facing up)
    const fallbackLandmark = this._findStaticStructureAt(ptx, pty, true);
    if (fallbackLandmark && (fallbackLandmark.interactAction !== 'sleep' || p.facing === 'up')) {
      return this._interactLandmark(fallbackLandmark);
    }

    // 10. Eat selected food if energy < maxEnergy
    const sel = this.getSelectedItem();
    if (sel && ITEMS[sel.itemId]?.energy > 0 && p.energy < p.maxEnergy) {
      return this.eatSelectedItem();
    }

    return false;
  }

  _interactLandmark(landmark) {
    const action = landmark.interactAction;
    if (action === 'sleep') {
      this.sleepAndAdvanceDay(false);
      return true;
    }
    if (action === 'refill_water') {
      this.state.player.waterLevel = this.state.player.waterMax;
      this._spawnParticles(landmark.tx + 1, landmark.ty + 1, '#69c2f5', 8);
      this._emit('sfx', 'water');
      this._emit('toast', `在${landmark.name}装满了水壶！`, 'info');
      this._emit('stateChange', this.state);
      return true;
    }
    if (action === 'shipping_bin') {
      const slot = this.getSelectedItem();
      if (slot && ITEMS[slot.itemId]?.category !== 'tool' && ITEMS[slot.itemId]?.sellPrice > 0) {
        return this.shipItem(this.state.player.selectedSlot, 1);
      }
      const queuedCount = this.state.shippingBin.reduce((sum, e) => sum + e.count, 0);
      const queuedVal = this.state.shippingBin.reduce((sum, e) => sum + e.count * e.unitPrice, 0);
      this._emit(
        'toast',
        queuedCount > 0
          ? `出货箱中已有 ${queuedCount} 件商品（预计 ${queuedVal}G），手持作物/鱼获/加工品点击即可投入！`
          : '手持收获的作物、鱼获或加工品点击出货箱，夜间休息时会自动结算金币！',
        'info'
      );
      return true;
    }
    this._emit('sfx', 'uiClick');
    this._emit('openModal', action, { landmark });
    return true;
  }

  _interactAnimal(animal) {
    const def = ANIMALS[animal.type];
    let didSomething = false;

    if (!animal.pettedToday) {
      animal.pettedToday = true;
      const gain = this._hasCombo('pasture_harmony') ? 2 : 1;
      animal.hearts = Math.min(5, animal.hearts + gain * 0.5);
      this._spawnParticles(animal.x, animal.y - 0.5, '#ff6b8b', 6, { lift: 1.8 });
      this._spawnFloatingText(animal.x, animal.y - 0.6, `♥ ${animal.name}很开心`, '#ff9cb3');
      this._emit('sfx', 'heart');
      didSomething = true;
    }

    if (animal.hasProduce && def) {
      animal.hasProduce = false;
      const q = this._rollAnimalQuality(animal);
      this.addItem(def.produceId, 1, q);
      this._spawnFlyingItem(def.produceId, animal.x, animal.y - 0.3);
      this._spawnFloatingText(animal.x, animal.y - 0.9, `+1 ${ITEMS[def.produceId].name}`, '#ffe785');
      this._emit('sfx', 'harvest');
      didSomething = true;
    }

    if (!didSomething) {
      this._emit('toast', `${animal.name}（♥${Math.floor(animal.hearts)}）正在悠闲晒太阳。`, 'info');
    } else {
      this._emit('stateChange', this.state);
    }
    return true;
  }

  _interactProcessorMachine(tx, ty, obj) {
    const def = MACHINES[obj.type];
    if (!def) return false;

    if (obj.readyItemId) {
      const outId = obj.readyItemId;
      const q = obj.readyQuality || 0;
      obj.readyItemId = null;
      obj.readyQuality = 0;
      this.addItem(outId, 1, q);
      this._spawnFlyingItem(outId, tx + 0.5, ty + 0.3);
      this._spawnFloatingText(tx + 0.5, ty, `+1 ${ITEMS[outId].name}`, '#ffe073');
      this._emit('sfx', 'harvest');
      this._emit('stateChange', this.state);
      return true;
    }

    if (obj.processing) {
      const hrs = Math.max(0.5, Math.round((obj.processing.remainingMin / 60) * 10) / 10);
      this._emit('toast', `${def.name}正在加工 ${ITEMS[obj.processing.outputId].name}，还需约 ${hrs} 游戏小时。`, 'info');
      return true;
    }

    const slot = this.getSelectedItem();
    if (!slot || !this._machineAccepts(def, slot.itemId)) {
      this._emit('toast', `${def.name}：${def.desc}`, 'info');
      return false;
    }

    const outputId = def.outputMap[slot.itemId] || def.outputMap.default;
    const inId = slot.itemId;
    const inQuality = slot.quality || 0;
    this._consumeFromSlot(this.state.player.selectedSlot, 1);

    obj.processing = {
      inputId: inId,
      outputId,
      remainingMin: def.processMinutes,
      totalMin: def.processMinutes,
      inputQuality: inQuality,
    };
    this._spawnParticles(tx + 0.5, ty + 0.3, '#f5d27a', 6);
    this._emit('sfx', 'uiClick');
    this._emit('toast', `已放入 ${ITEMS[inId].name}，开始制作 ${ITEMS[outputId].name}！`, 'success');
    this._emit('stateChange', this.state);
    return true;
  }

  _machineAccepts(def, itemId) {
    if (def.accepts === 'any_crop_or_forage') {
      const item = ITEMS[itemId];
      return !!item && (item.category === 'crop' || item.category === 'forage');
    }
    return Array.isArray(def.accepts) && def.accepts.includes(itemId);
  }

  _interactBuilding(b) {
    const def = BUILDINGS[b.type];
    if (!def) return false;

    if (def.refillWater) {
      this.state.player.waterLevel = this.state.player.waterMax;
      this._spawnParticles(b.tx + b.w * 0.5, b.ty + b.h * 0.5, '#69c2f5', 8);
      this._emit('sfx', 'water');
      this._emit('toast', '从石砌水井装满了水壶！', 'info');
      this._emit('stateChange', this.state);
      return true;
    }

    if (def.accepts) {
      if (b.readyItemId) {
        const qty = b.readyQty || 1;
        const outId = b.readyItemId;
        b.readyItemId = null;
        b.readyQty = 0;
        this.addItem(outId, qty, 0);
        this._spawnFlyingItem(outId, b.tx + b.w * 0.5, b.ty + b.h * 0.5);
        this._spawnFloatingText(b.tx + b.w * 0.5, b.ty, `+${qty} ${ITEMS[outId].name}`, '#ffe073');
        this._emit('sfx', 'harvest');
        this._emit('stateChange', this.state);
        return true;
      }
      if (b.processing) {
        const hrs = Math.max(0.5, Math.round((b.processing.remainingMin / 60) * 10) / 10);
        this._emit('toast', `${def.name}正在加工 ${ITEMS[b.processing.outputId].name}，还需约 ${hrs} 游戏小时。`, 'info');
        return true;
      }
      const slot = this.getSelectedItem();
      if (slot && def.accepts.includes(slot.itemId)) {
        const inId = slot.itemId;
        this._consumeFromSlot(this.state.player.selectedSlot, 1);
        b.processing = {
          inputId: inId,
          outputId: def.outputId,
          outputQty: def.outputQty || 1,
          remainingMin: def.processMinutes,
          totalMin: def.processMinutes,
        };
        this._emit('sfx', 'uiClick');
        this._emit('toast', `已投入 ${ITEMS[inId].name}，${def.name}开始运转！`, 'success');
        this._emit('stateChange', this.state);
        return true;
      }
      this._emit('toast', `${def.name}：${def.desc}`, 'info');
      return true;
    }

    if (b.type === 'dormitory' || b.type === 'manor_hall' || b.type === 'coffee_house') {
      this._emit('sfx', 'uiClick');
      this._emit('openModal', 'roster');
      return true;
    }

    if (b.type === 'coop' || b.type === 'barn') {
      const count = this.state.animals.filter((a) => a.buildingId === b.id).length;
      this._emit('toast', `${def.name}：当前饲养 ${count}/${def.capacity} 只动物（可在鲁叔木工铺购买新动物）。`, 'info');
      return true;
    }

    this._emit('toast', `${def.name}：${def.desc}`, 'info');
    return true;
  }

  eatSelectedItem() {
    const slot = this.getSelectedItem();
    if (!slot) return false;
    const item = ITEMS[slot.itemId];
    if (!item || !item.energy || item.energy <= 0) {
      this._emit('toast', '当前手持物品无法食用。', 'info');
      return false;
    }
    const p = this.state.player;
    if (p.energy >= p.maxEnergy) {
      this._emit('toast', '你的体力已经满满的啦！', 'info');
      return false;
    }
    const gain = Math.round(item.energy * (1 + (slot.quality || 0) * 0.25));
    p.energy = Math.min(p.maxEnergy, p.energy + gain);
    this._consumeFromSlot(p.selectedSlot, 1);
    this._spawnParticles(p.x, p.y - 0.5, '#7de06c', 7);
    this._spawnFloatingText(p.x, p.y - 0.8, `+${gain} 体力`, '#8df57d');
    this._emit('sfx', 'harvest');
    this._emit('stateChange', this.state);
    return true;
  }

  // ==========================================================================
  // Crop Harvesting & Quality Calculation
  // ==========================================================================

  _rollCropQuality(tx, ty, worker = null) {
    let silverChance = 0.12 + (this.state.player.skills.farmingLevel - 1) * 0.04;
    let goldChance = 0.04 + (this.state.player.skills.farmingLevel - 1) * 0.025;

    // Scarecrow nearby bonus
    for (const [key, obj] of Object.entries(this.state.map.objects)) {
      if (obj.type === 'scarecrow') {
        const { tx: sx, ty: sy } = parseTileKey(key);
        if (dist(tx, ty, sx, sy) <= MACHINES.scarecrow.radius) {
          silverChance += MACHINES.scarecrow.qualityBonus;
          goldChance += MACHINES.scarecrow.qualityBonus * 0.6;
          break;
        }
      }
    }

    // Silo bonus
    const silos = this.state.buildings.filter((b) => b.type === 'silo').length;
    if (silos > 0) {
      const b = Math.min(0.16, silos * BUILDINGS.silo.qualityBonus);
      silverChance += b;
      goldChance += b * 0.7;
    }

    // Combos & Villager perk
    if (this._hasCombo('irrigation_hub')) goldChance += 0.10;
    if (this._hasVillagerPerk('tao_scholar')) {
      silverChance += 0.12;
      goldChance += 0.08;
    }

    // Active worker traits (global or harvesting worker)
    if (worker) {
      goldChance += (worker.stars - 1) * GACHA_PITY.STAR_QUALITY_BONUS;
      const wdef = WORKER_MAP[worker.workerId];
      if (wdef?.trait?.effectKey === 'crop_quality') silverChance += wdef.trait.value;
      if (wdef?.trait?.effectKey === 'farm_master') goldChance += 0.10;
      if (wdef?.trait?.effectKey === 'golden_field') {
        silverChance += wdef.trait.value;
        goldChance += wdef.trait.value * 0.8;
      }
    }
    if (this._hasActiveWorkerTrait('gravity_harvest')) goldChance += 0.20;
    if (this._hasActiveWorkerTrait('divine_harvest')) goldChance += 0.28;

    const r = Math.random();
    if (r < Math.min(0.7, goldChance)) return 2;
    if (r < Math.min(0.92, goldChance + silverChance)) return 1;
    return 0;
  }

  _rollAnimalQuality(animal) {
    let goldChance = 0.05 + animal.hearts * 0.06;
    let silverChance = 0.15 + animal.hearts * 0.08;
    if (this._hasCombo('pasture_harmony')) {
      goldChance += 0.15;
      silverChance += 0.15;
    }
    const r = Math.random();
    if (r < Math.min(0.7, goldChance)) return 2;
    if (r < Math.min(0.92, goldChance + silverChance)) return 1;
    return 0;
  }

  _harvestCropAt(tx, ty, byWorker = null) {
    const k = tileKey(tx, ty);
    const soil = this.state.map.soil[k];
    if (!soil || !soil.crop || !soil.crop.mature) return false;

    const cropDef = CROPS[soil.crop.cropId];
    if (!cropDef) return false;

    const quality = this._rollCropQuality(tx, ty, byWorker);
    const qty = cropDef.harvestYield || 1;

    if (byWorker) {
      // Workers place harvested crops in inventory if room, else ship directly to shippingBin!
      const added = this.addItem(cropDef.id, qty, quality);
      if (!added) {
        this._enqueueShipping(cropDef.id, qty, quality, 'farming');
      }
      const val = this._getEffectiveSellPrice(cropDef.id, quality) * qty;
      byWorker.todayEarned = (byWorker.todayEarned || 0) + val;
      byWorker.totalEarned = (byWorker.totalEarned || 0) + val;
    } else {
      const added = this.addItem(cropDef.id, qty, quality);
      if (!added) {
        this._enqueueShipping(cropDef.id, qty, quality, 'farming');
        this._emit('toast', `背包已满，${cropDef.name}已自动送入出货箱！`, 'info');
      }
      this._grantFarmingXp(cropDef.xp);
      this._spawnFlyingItem(cropDef.id, tx + 0.5, ty + 0.5);
      this._emit('sfx', 'harvest');
    }

    const starTag = quality === 2 ? ' ★金' : quality === 1 ? ' ★银' : '';
    this._spawnParticles(tx + 0.5, ty + 0.5, cropDef.color || '#ffe073', 8);
    this._spawnFloatingText(
      tx + 0.5,
      ty + 0.15,
      `+${qty} ${cropDef.name}${starTag}`,
      quality === 2 ? '#ffd84d' : quality === 1 ? '#d4e9ff' : '#c8f59a'
    );

    if (cropDef.regrowDays > 0) {
      soil.crop.mature = false;
      soil.crop.regrowTimer = cropDef.regrowDays;
      soil.crop.stage = 2;
    } else {
      soil.crop = null;
    }

    this.state.stats.cropsHarvested += qty;
    this._emit('stateChange', this.state);
    return true;
  }

  _grantFarmingXp(amount) {
    const s = this.state.player.skills;
    s.farmingXp += amount;
    let needed = s.farmingLevel * 55;
    while (s.farmingXp >= needed && s.farmingLevel < 10) {
      s.farmingXp -= needed;
      s.farmingLevel += 1;
      this.state.player.maxEnergy += 5;
      this.state.player.energy = Math.min(this.state.player.maxEnergy, this.state.player.energy + 15);
      this._emit('sfx', 'levelUp');
      this._emit('toast', `农耕技能提升至 Lv.${s.farmingLevel}！体力上限+5，高品质作物率提升！`, 'gold');
      needed = s.farmingLevel * 55;
    }
  }

  _grantFishingXp(amount) {
    const s = this.state.player.skills;
    s.fishingXp += amount;
    let needed = s.fishingLevel * 45;
    while (s.fishingXp >= needed && s.fishingLevel < 10) {
      s.fishingXp -= needed;
      s.fishingLevel += 1;
      this._emit('sfx', 'levelUp');
      this._emit('toast', `垂钓技能提升至 Lv.${s.fishingLevel}！钓鱼绿条更宽、珍稀鱼更易上钩！`, 'gold');
      needed = s.fishingLevel * 45;
    }
  }

  // ==========================================================================
  // Interactive Pond Fishing Mini-Game (Classic Stardew Vertical Catch Bar!)
  // ==========================================================================

  _tryCastFishingRod(tx, ty) {
    const p = this.state.player;
    const [fdx, fdy] = DIR_OFFSETS[p.facing] || [0, 1];

    // Search target tile and 1-2 tiles ahead in facing direction for water
    const probes = [
      [tx, ty],
      [Math.floor(p.x) + fdx, Math.floor(p.y) + fdy],
      [Math.floor(p.x) + fdx * 2, Math.floor(p.y) + fdy * 2],
      [Math.floor(p.x) + fdx * 3, Math.floor(p.y) + fdy * 3],
    ];
    let waterSpot = null;
    for (const [wx, wy] of probes) {
      if (inBounds(wx, wy) && this.state.map.ground[wy][wx] === TILE_TYPE.WATER) {
        waterSpot = { wx, wy };
        break;
      }
    }

    if (!waterSpot) {
      this._emit('sfx', 'error');
      this._emit('toast', '请站在池塘木栈道或小溪边，面朝水面抛竿垂钓！', 'info');
      return false;
    }

    const cost = this._getToolEnergyCost('fishing_rod');
    if (!this._consumeEnergy(cost)) return false;

    this._triggerSwing('fishing_rod', waterSpot.wx, waterSpot.wy);
    const f = this.state.fishing;
    f.phase = 'casting';
    f.bobberX = waterSpot.wx + 0.5;
    f.bobberY = waterSpot.wy + 0.5;
    const speedFactor = this.state.unlocks.water_blessing ? 0.72 : 1.0;
    f.waitTimer = randRange(1.8, 3.9) * speedFactor;
    f.biteTimer = 0;
    f.fishId = null;
    f.reelingInput = false;

    this._spawnParticles(f.bobberX, f.bobberY, '#9ee6ff', 7);
    this._emit('sfx', 'cast');
    this._emit('stateChange', this.state);
    return true;
  }

  _pickSeasonalFish() {
    const hour = Math.floor(this.state.timeMinutes / 60);
    const weather = this.state.weather;
    const season = this.state.season;

    const candidates = Object.values(FISH).filter((fish) => {
      if (!fish.seasons.includes(season)) return false;
      if (hour < fish.minHour || hour > fish.maxHour) return false;
      if (fish.weather !== 'any' && Array.isArray(fish.weather) && !fish.weather.includes(weather)) {
        return false;
      }
      return true;
    });

    const pool = candidates.length > 0 ? candidates : [FISH.carp];
    const rareBoost =
      (this.state.unlocks.water_blessing ? 1.35 : 1.0) *
      (this._hasActiveWorkerTrait('fish_master') ? 1.2 : 1.0);

    let totalW = 0;
    const weighted = pool.map((fish) => {
      const baseW = Math.max(10, Math.round((1.1 - fish.difficulty) * 100));
      const w = fish.difficulty >= 0.55 ? baseW * rareBoost : baseW;
      totalW += w;
      return { fish, w };
    });

    let r = Math.random() * totalW;
    for (const entry of weighted) {
      r -= entry.w;
      if (r <= 0) return entry.fish;
    }
    return pool[0];
  }

  _hookBiteFish() {
    const f = this.state.fishing;
    if (f.phase !== 'bite') return false;

    const rodTier = this.state.player.toolTiers.fishing_rod || 0;
    const fLvl = this.state.player.skills.fishingLevel;
    let barSize = 0.26 + rodTier * 0.035 + (fLvl - 1) * 0.01;
    if (this._hasVillagerPerk('jiang_fisher')) barSize += 0.05;
    if (this._hasActiveWorkerTrait('fish_master')) barSize += 0.04;

    f.phase = 'reeling';
    f.fishPos = 0.45;
    f.fishVel = 0;
    f.fishTarget = randRange(0.25, 0.78);
    f.fishTimer = 0.6;
    f.barSize = clamp(barSize, 0.24, 0.48);
    f.barPos = clamp(0.45 - f.barSize * 0.5, 0, 1 - f.barSize);
    f.barVel = 0;
    f.progress = 0.28;
    f.reelingInput = false;

    this._emit('sfx', 'uiClick');
    this._emit('stateChange', this.state);
    return true;
  }

  setFishingInput(holding) {
    const f = this.state.fishing;
    if (holding && f.phase === 'bite') {
      this._hookBiteFish();
    }
    f.reelingInput = !!holding;
  }

  _resetFishing() {
    this.state.fishing = createIdleFishingState();
  }

  _updateFishing(dt) {
    const f = this.state.fishing;
    if (f.phase === 'idle') return;

    if (f.phase === 'casting') {
      if (this.state.player.actionTimer <= 0.05) {
        f.phase = 'waiting';
      }
      return;
    }

    if (f.phase === 'waiting') {
      f.waitTimer -= dt;
      if (f.waitTimer <= 0) {
        const fish = this._pickSeasonalFish();
        f.fishId = fish.id;
        f.phase = 'bite';
        f.biteTimer = 1.7;
        this._spawnParticles(f.bobberX, f.bobberY, '#ffffff', 10);
        this._spawnFloatingText(f.bobberX, f.bobberY - 0.5, '！快收竿！', '#ffeb6b');
        this._emit('sfx', 'bite');
        this._emit('stateChange', this.state);
      }
      return;
    }

    if (f.phase === 'bite') {
      f.biteTimer -= dt;
      if (f.biteTimer <= 0) {
        this._resetFishing();
        this._emit('sfx', 'escape');
        this._emit('toast', '鱼儿溜走了，看到「！」时按空格或点击收竿！', 'warn');
        this._emit('stateChange', this.state);
      }
      return;
    }

    if (f.phase === 'reeling') {
      const fish = FISH[f.fishId] || FISH.carp;
      const diff = fish.difficulty || 0.3;

      // Green catch bar physics (Stardew gravity + gentle bounce)
      const accel = f.reelingInput ? 2.55 : -2.25;
      f.barVel = clamp(f.barVel + accel * dt, -1.55, 1.55);
      f.barPos += f.barVel * dt;

      if (f.barPos < 0) {
        f.barPos = 0;
        f.barVel = Math.abs(f.barVel) * 0.3;
      } else if (f.barPos > 1 - f.barSize) {
        f.barPos = 1 - f.barSize;
        f.barVel = Math.min(0, f.barVel);
      }

      // Fish behavior AI
      f.fishTimer -= dt;
      if (f.fishTimer <= 0) {
        if (fish.behavior === 'calm') {
          f.fishTarget = clamp(f.fishPos + randRange(-0.24, 0.24), 0.08, 0.92);
          f.fishTimer = randRange(0.95, 1.65);
        } else if (fish.behavior === 'sinker') {
          f.fishTarget = Math.random() < 0.65 ? randRange(0.06, 0.36) : randRange(0.45, 0.85);
          f.fishTimer = randRange(0.6, 1.15);
        } else if (fish.behavior === 'dart') {
          f.fishTarget = randRange(0.06, 0.94);
          f.fishTimer = randRange(0.42, 0.92);
        } else {
          f.fishTarget = clamp(f.fishPos + randRange(-0.42, 0.42), 0.06, 0.94);
          f.fishTimer = randRange(0.65, 1.25);
        }
      }

      const spring = 2.4 + diff * 4.4;
      const damping = 3.2;
      f.fishVel += ((f.fishTarget - f.fishPos) * spring - f.fishVel * damping) * dt;
      f.fishPos = clamp(f.fishPos + f.fishVel * dt, 0.04, 0.96);

      // Overlap check
      const inBar = f.fishPos >= f.barPos - 0.025 && f.fishPos <= f.barPos + f.barSize + 0.025;
      if (inBar) {
        f.progress += 0.27 * dt;
      } else {
        f.progress -= (0.13 + diff * 0.11) * dt;
      }

      if (f.progress >= 1) {
        const rodTier = this.state.player.toolTiers.fishing_rod || 0;
        const fLvl = this.state.player.skills.fishingLevel;
        const r = Math.random();
        const goldP = 0.08 + rodTier * 0.08 + fLvl * 0.025;
        const silverP = 0.22 + rodTier * 0.1 + fLvl * 0.03;
        const quality = r < goldP ? 2 : r < goldP + silverP ? 1 : 0;

        const added = this.addItem(fish.id, 1, quality);
        if (!added) {
          this._enqueueShipping(fish.id, 1, quality, 'fishing');
        }
        this.state.stats.fishCaught += 1;
        this._grantFishingXp(fish.xp);

        const star = quality === 2 ? ' ★金' : quality === 1 ? ' ★银' : '';
        this._spawnParticles(f.bobberX, f.bobberY, '#ffe26a', 14);
        this._spawnFlyingItem(fish.id, f.bobberX, f.bobberY);
        this._spawnFloatingText(this.state.player.x, this.state.player.y - 0.8, `钓到 ${fish.name}${star}！`, '#ffe66d');
        this._emit('sfx', 'catch');
        this._emit('toast', `成功钓起 ${fish.name}${star}！`, 'success');
        this._resetFishing();
        this._emit('stateChange', this.state);
      } else if (f.progress <= 0) {
        this._resetFishing();
        this._emit('sfx', 'escape');
        this._emit('toast', `${fish.name}挣脱鱼线逃走了，再试一次吧！`, 'warn');
        this._emit('stateChange', this.state);
      }
    }
  }

  // ==========================================================================
  // Shops, Economy, Tools, Placement, Buildings & Animals
  // ==========================================================================

  getEffectiveSellPrice(itemId, quality = 0) {
    return this._getEffectiveSellPrice(itemId, quality);
  }

  _getEffectiveSellPrice(itemId, quality = 0) {
    let price = getItemSellPrice(itemId, quality, this.state.unlocks);
    const item = ITEMS[itemId];
    if (!item || price <= 0) return 0;

    if (item.category === 'artisan' && this._hasCombo('bakery_chain')) {
      price = Math.round(price * 1.12);
    }
    if (item.category === 'animal' && this._hasActiveWorkerTrait('ranch_value')) {
      price = Math.round(price * 1.25);
    }
    if (itemId === 'wine' && this._hasActiveWorkerTrait('wine_master')) {
      price = Math.round(price * 1.15);
    }
    if (itemId === 'wine' && this._hasActiveWorkerTrait('poet_wine')) {
      price = Math.round(price * 1.5);
    }
    if ((itemId === 'artisan_bread' || itemId === 'jam') && this._hasActiveWorkerTrait('artisan_value')) {
      price = Math.round(price * 1.28);
    }
    if (item.category === 'crop' && this._hasActiveWorkerTrait('golden_field')) {
      price = Math.round(price * 1.1);
    }
    return price;
  }

  _categoryToEarningBucket(itemCategory) {
    if (itemCategory === 'crop') return 'farming';
    if (itemCategory === 'fish') return 'fishing';
    if (itemCategory === 'forage') return 'foraging';
    if (itemCategory === 'animal') return 'ranch';
    if (itemCategory === 'artisan') return 'artisan';
    return 'other';
  }

  buySeed(cropId, qty = 1) {
    const crop = CROPS[cropId];
    const count = Math.max(1, Math.floor(Number(qty) || 1));
    if (!crop) return { ok: false, error: '未知种子' };

    const disc = this._hasVillagerPerk('aqing_seeds') ? 0.9 : 1.0;
    const totalCost = Math.round(crop.seedCost * disc) * count;

    if (this.state.gold < totalCost) {
      this._emit('sfx', 'error');
      this._emit('toast', `金币不足！需要 ${totalCost}G。`, 'warn');
      return { ok: false, error: `金币不足！需要 ${totalCost}G。` };
    }

    if (!this.addItem(`seed_${crop.id}`, count, 0)) {
      this._emit('sfx', 'error');
      this._emit('toast', '背包空间已满，请先出售或出货部分物品！', 'warn');
      return { ok: false, error: '背包空间已满！' };
    }

    this.state.gold -= totalCost;
    this._emit('sfx', 'coin');
    this._emit('toast', `购入 ${crop.name}种子 ×${count}（-${totalCost}G）`, 'success');
    this._emit('stateChange', this.state);
    return { ok: true, cost: totalCost };
  }

  sellItem(invIndex, qty = 1) {
    const slot = this.state.inventory[invIndex];
    if (!slot) return false;
    const item = ITEMS[slot.itemId];
    if (!item || item.category === 'tool' || !item.sellPrice) {
      this._emit('sfx', 'error');
      this._emit('toast', '该物品无法出售。', 'warn');
      return false;
    }
    const count = clamp(Math.floor(Number(qty) || 1), 1, slot.count);
    const unitPrice = this._getEffectiveSellPrice(slot.itemId, slot.quality || 0);
    const total = unitPrice * count;

    this._consumeFromSlot(invIndex, count);
    this.state.gold += total;
    this.state.totalEarned += total;
    const bucket = this._categoryToEarningBucket(item.category);
    this.state.dayEarnings[bucket] = (this.state.dayEarnings[bucket] || 0) + total;

    this._emit('sfx', 'coin');
    this._emit('toast', `售出 ${item.name} ×${count}，获得 ${total}G！`, 'gold');
    this._emit('stateChange', this.state);
    return true;
  }

  shipItem(invIndex, qty = 1) {
    const slot = this.state.inventory[invIndex];
    if (!slot) return false;
    const item = ITEMS[slot.itemId];
    if (!item || item.category === 'tool' || !item.sellPrice) {
      this._emit('sfx', 'error');
      this._emit('toast', '工具不能放进出货箱哦。', 'warn');
      return false;
    }
    const count = clamp(Math.floor(Number(qty) || 1), 1, slot.count);
    const bucket = this._categoryToEarningBucket(item.category);
    const itemId = slot.itemId;
    const quality = slot.quality || 0;

    this._consumeFromSlot(invIndex, count);
    const unitPrice = this._enqueueShipping(itemId, count, quality, bucket);

    this._spawnFlyingItem(itemId, this.state.player.x, this.state.player.y - 0.3, 11, 5.5);
    this._emit('sfx', 'ship');
    this._emit('toast', `已将 ${item.name} ×${count} 投入出货箱（估价 ${unitPrice * count}G）。`, 'info');
    this._emit('stateChange', this.state);
    return true;
  }

  _enqueueShipping(itemId, count, quality, category) {
    const unitPrice = this._getEffectiveSellPrice(itemId, quality);
    const existing = this.state.shippingBin.find(
      (e) => e.itemId === itemId && e.quality === quality
    );
    if (existing) {
      existing.count += count;
      existing.unitPrice = unitPrice;
    } else {
      this.state.shippingBin.push({
        itemId,
        count,
        quality,
        unitPrice,
        category,
      });
    }
    return unitPrice;
  }

  upgradeTool(toolId) {
    const toolDef = TOOLS[toolId];
    if (!toolDef || !toolDef.upgradable) return { ok: false, error: '该工具不可升级' };

    const cur = this.state.player.toolTiers[toolId] || 0;
    const next = cur + 1;
    if (next >= TOOL_TIERS.length) {
      this._emit('toast', `${toolDef.name}已升至最高黄金阶！`, 'info');
      return { ok: false, error: `${toolDef.name}已升至最高黄金阶！` };
    }

    const tierDef = TOOL_TIERS[next];
    if (this.state.gold < tierDef.upgradeCost) {
      this._emit('sfx', 'error');
      this._emit('toast', `金币不足！需要 ${tierDef.upgradeCost}G。`, 'warn');
      return { ok: false, error: `金币不足！需要 ${tierDef.upgradeCost}G。` };
    }
    if (this.countItem('wood') < tierDef.woodCost || this.countItem('stone') < tierDef.stoneCost) {
      this._emit('sfx', 'error');
      this._emit('toast', `材料不足！需要木材×${tierDef.woodCost}、石料×${tierDef.stoneCost}。`, 'warn');
      return { ok: false, error: `材料不足！需要木材×${tierDef.woodCost}、石料×${tierDef.stoneCost}。` };
    }

    this.state.gold -= tierDef.upgradeCost;
    this.removeItem('wood', tierDef.woodCost);
    this.removeItem('stone', tierDef.stoneCost);
    this.state.player.toolTiers[toolId] = next;

    if (toolId === 'watering_can') {
      this.state.player.waterMax = tierDef.waterCap;
      this.state.player.waterLevel = tierDef.waterCap;
    }

    this._emit('sfx', 'levelUp');
    this._emit('toast', `锻造成功！${toolDef.name}已升级为【${tierDef.name}${toolDef.name}】！`, 'gold');
    this._emit('stateChange', this.state);
    this.save();
    return { ok: true, tier: next };
  }

  _getBuildingGoldCost(def) {
    let mult = 1.0;
    if (this._hasVillagerPerk('lu_carpenter')) mult -= 0.10;
    if (this._hasActiveWorkerTrait('master_builder')) mult -= 0.12;
    return Math.round(def.goldCost * Math.max(0.7, mult));
  }

  startBuildPlacement(buildingId) {
    const def = BUILDINGS[buildingId];
    if (!def) return { ok: false, error: '未知建筑' };

    const ownedCount = this.state.buildings.filter((b) => b.type === buildingId).length;
    if (ownedCount >= def.maxCount) {
      this._emit('sfx', 'error');
      this._emit('toast', `${def.name}已达建造上限（${def.maxCount}座）！`, 'warn');
      return { ok: false, error: `${def.name}已达建造上限（${def.maxCount}座）！` };
    }

    const goldCost = this._getBuildingGoldCost(def);
    if (this.state.gold < goldCost) {
      this._emit('sfx', 'error');
      this._emit('toast', `金币不足！需要 ${goldCost}G。`, 'warn');
      return { ok: false, error: `金币不足！需要 ${goldCost}G。` };
    }
    if (this.countItem('wood') < def.woodCost || this.countItem('stone') < def.stoneCost) {
      this._emit('sfx', 'error');
      this._emit('toast', `材料不足！需要木材×${def.woodCost}、石料×${def.stoneCost}。`, 'warn');
      return { ok: false, error: `材料不足！需要木材×${def.woodCost}、石料×${def.stoneCost}。` };
    }

    this.state.placement = {
      kind: 'building',
      id: buildingId,
      w: def.w,
      h: def.h,
      invSlot: -1,
    };
    this._emit('sfx', 'uiClick');
    this._emit('toast', `进入建造模式：点击庄园空地放置【${def.name}】（右键取消）`, 'info');
    this._emit('stateChange', this.state);
    return { ok: true };
  }

  startMachinePlacement(machineId, invSlot = -1) {
    const def = MACHINES[machineId];
    if (!def) return false;
    if (this.countItem(machineId) <= 0) {
      this._emit('sfx', 'error');
      this._emit('toast', `背包里没有 ${def.name}。`, 'warn');
      return false;
    }
    this.state.placement = {
      kind: 'machine',
      id: machineId,
      w: 1,
      h: 1,
      invSlot,
    };
    this._emit('sfx', 'uiClick');
    this._emit('toast', `点击空地放置【${def.name}】（右键取消）`, 'info');
    this._emit('stateChange', this.state);
    return true;
  }

  cancelPlacement() {
    if (!this.state.placement) return;
    this.state.placement = null;
    this._emit('sfx', 'uiClick');
    this._emit('stateChange', this.state);
  }

  _overlapsPlayer(tx, ty, w = 1, h = 1) {
    const p = this.state.player;
    const minTx = Math.floor(p.x - 0.27);
    const maxTx = Math.floor(p.x + 0.27);
    const minTy = Math.floor(p.y - 0.21);
    const maxTy = Math.floor(p.y + 0.21);
    return maxTx >= tx && minTx < tx + w && maxTy >= ty && minTy < ty + h;
  }

  canPlaceAt(kind, id, tx, ty) {
    if (kind === 'building') {
      const def = BUILDINGS[id];
      if (!def) return { ok: false, reason: '未知建筑' };
      if (this._overlapsPlayer(tx, ty, def.w, def.h)) {
        return { ok: false, reason: '请先让开此格再放置' };
      }
      const bounds = this.state.map.zones.farmableBounds;

      for (let dy = 0; dy < def.h; dy++) {
        for (let dx = 0; dx < def.w; dx++) {
          const cx = tx + dx;
          const cy = ty + dy;
          if (!inBounds(cx, cy)) return { ok: false, reason: '超出地图边界' };
          if (cx < bounds.minX || cx > bounds.maxX || cy < bounds.minY || cy > bounds.maxY) {
            return { ok: false, reason: '只能建在西侧庄园区域内' };
          }
          const g = this.state.map.ground[cy][cx];
          if (
            g === TILE_TYPE.WATER ||
            g === TILE_TYPE.BRIDGE ||
            g === TILE_TYPE.PIER ||
            g === TILE_TYPE.PATH ||
            g === TILE_TYPE.COBBLESTONE
          ) {
            return { ok: false, reason: '不能建在道路或水域上' };
          }
          if (this._findStaticStructureAt(cx, cy, true)) {
            return { ok: false, reason: '距离现有设施太近' };
          }
          if (this._findBuildingAt(cx, cy)) {
            return { ok: false, reason: '与现有建筑重叠' };
          }
          const k = tileKey(cx, cy);
          if (this.state.map.objects[k]) {
            return { ok: false, reason: '请先清理该区域的树木或杂物' };
          }
          if (this.state.map.soil[k]?.crop) {
            return { ok: false, reason: '不能覆盖已种植的作物' };
          }
        }
      }

      const previewCombos = this._previewBuildingCombos(id, tx, ty, def.w, def.h);
      return { ok: true, previewCombos };
    }

    if (kind === 'machine') {
      const def = MACHINES[id];
      if (!def) return { ok: false, reason: '未知设施' };
      if (!inBounds(tx, ty)) return { ok: false, reason: '超出边界' };
      if (this._overlapsPlayer(tx, ty, 1, 1)) {
        return { ok: false, reason: '请先让开此格再放置' };
      }
      const g = this.state.map.ground[ty][tx];
      if (g === TILE_TYPE.WATER || g === TILE_TYPE.BRIDGE || g === TILE_TYPE.PIER) {
        return { ok: false, reason: '不能放置在水域上' };
      }
      if (this._findStaticStructureAt(tx, ty, false) || this._findBuildingAt(tx, ty)) {
        return { ok: false, reason: '该格已被建筑占用' };
      }
      const k = tileKey(tx, ty);
      if (this.state.map.objects[k]) {
        return { ok: false, reason: '该格已有物品' };
      }
      if (this.state.map.soil[k]?.crop) {
        return { ok: false, reason: '不能放在作物上' };
      }
      return { ok: true, previewCombos: [] };
    }

    return { ok: false, reason: '不支持的放置类型' };
  }

  confirmPlacement(tx, ty) {
    const pl = this.state.placement;
    if (!pl) return false;

    const check = this.canPlaceAt(pl.kind, pl.id, tx, ty);
    if (!check.ok) {
      this._emit('sfx', 'error');
      this._emit('toast', check.reason || '此处无法放置！', 'warn');
      return false;
    }

    if (pl.kind === 'building') {
      const def = BUILDINGS[pl.id];
      const goldCost = this._getBuildingGoldCost(def);
      if (
        this.state.gold < goldCost ||
        this.countItem('wood') < def.woodCost ||
        this.countItem('stone') < def.stoneCost
      ) {
        this._emit('sfx', 'error');
        this._emit('toast', '金币或材料不足！', 'warn');
        this.state.placement = null;
        return false;
      }

      this.state.gold -= goldCost;
      this.removeItem('wood', def.woodCost);
      this.removeItem('stone', def.stoneCost);

      // Clear empty soil under footprint
      for (let dy = 0; dy < def.h; dy++) {
        for (let dx = 0; dx < def.w; dx++) {
          delete this.state.map.soil[tileKey(tx + dx, ty + dy)];
        }
      }

      const prevCombos = new Set(this.state.activeCombos);
      this.state.buildings.push({
        id: this._nextUid('bld'),
        type: pl.id,
        tx,
        ty,
        w: def.w,
        h: def.h,
        processing: null,
        readyItemId: null,
        readyQty: 0,
      });
      this.state.stats.buildingsBuilt += 1;
      this.state.placement = null;

      this._recomputeCombos();
      this._spawnParticles(tx + def.w * 0.5, ty + def.h * 0.5, '#f5d27a', 14);
      this._emit('sfx', 'build');
      this._emit('toast', `成功建成【${def.name}】！`, 'success');

      for (const cid of this.state.activeCombos) {
        if (!prevCombos.has(cid)) {
          const combo = BUILDING_COMBOS.find((c) => c.id === cid);
          if (combo) {
            this._emit('sfx', 'combo');
            this._emit('toast', `✨ 触发建筑相性【${combo.name}】：${combo.desc}`, 'gold');
          }
        }
      }

      this._emit('stateChange', this.state);
      this.save();
      return true;
    }

    if (pl.kind === 'machine') {
      const def = MACHINES[pl.id];
      if (pl.invSlot >= 0 && this.state.inventory[pl.invSlot]?.itemId === pl.id) {
        this._consumeFromSlot(pl.invSlot, 1);
      } else if (!this.removeItem(pl.id, 1)) {
        this.state.placement = null;
        return false;
      }

      const obj = {
        type: pl.id,
        processing: null,
        readyItemId: null,
        readyQuality: 0,
      };
      if (def.lightRadius) obj.lightRadius = def.lightRadius;
      this.state.map.objects[tileKey(tx, ty)] = obj;

      if (this.countItem(pl.id) <= 0) {
        this.state.placement = null;
      }

      this._spawnParticles(tx + 0.5, ty + 0.5, '#d9b56c', 8);
      this._emit('sfx', 'build');
      this._emit('toast', `已放置【${def.name}】！`, 'success');
      this._emit('stateChange', this.state);
      return true;
    }

    return false;
  }

  buyMachine(machineId) {
    const def = MACHINES[machineId];
    if (!def) return { ok: false, error: '未知设施' };
    if (this.state.gold < def.goldCost) {
      this._emit('sfx', 'error');
      this._emit('toast', `金币不足！需要 ${def.goldCost}G。`, 'warn');
      return { ok: false, error: `金币不足！需要 ${def.goldCost}G。` };
    }
    if (
      this.countItem('wood') < (def.woodCost || 0) ||
      this.countItem('stone') < (def.stoneCost || 0) ||
      this.countItem('fiber') < (def.fiberCost || 0)
    ) {
      const msg = `材料不足！需要木材×${def.woodCost || 0}、石料×${def.stoneCost || 0}${def.fiberCost ? `、纤维×${def.fiberCost}` : ''}。`;
      this._emit('sfx', 'error');
      this._emit('toast', msg, 'warn');
      return { ok: false, error: msg };
    }

    if (!this.addItem(machineId, 1, 0)) {
      this._emit('sfx', 'error');
      this._emit('toast', '背包空间已满！', 'warn');
      return { ok: false, error: '背包空间已满！' };
    }

    this.state.gold -= def.goldCost;
    if (def.woodCost) this.removeItem('wood', def.woodCost);
    if (def.stoneCost) this.removeItem('stone', def.stoneCost);
    if (def.fiberCost) this.removeItem('fiber', def.fiberCost);

    this._emit('sfx', 'coin');
    this._emit('toast', `已制作【${def.name}】！点击空地即可安放。`, 'success');
    this.startMachinePlacement(machineId);
    this._emit('stateChange', this.state);
    return { ok: true };
  }

  buyAnimal(animalId) {
    const def = ANIMALS[animalId];
    if (!def) return { ok: false, error: '未知牧场动物' };

    const house = this.state.buildings.find((b) => {
      const bdef = BUILDINGS[b.type];
      if (!bdef || bdef.housingType !== def.housingType) return false;
      const used = this.state.animals.filter((a) => a.buildingId === b.id).length;
      return used < bdef.capacity;
    });

    if (!house) {
      const neededName = def.housingType === 'coop' ? '木制鸡舍' : '暖红畜棚';
      const msg = `没有空余畜位！请先建造或扩建【${neededName}】。`;
      this._emit('sfx', 'error');
      this._emit('toast', msg, 'warn');
      return { ok: false, error: msg };
    }

    if (this.state.gold < def.cost) {
      this._emit('sfx', 'error');
      this._emit('toast', `金币不足！需要 ${def.cost}G。`, 'warn');
      return { ok: false, error: `金币不足！需要 ${def.cost}G。` };
    }

    this.state.gold -= def.cost;
    const sameTypeCount = this.state.animals.filter((a) => a.type === animalId).length;
    const name = def.defaultNames[sameTypeCount % def.defaultNames.length] +
      (sameTypeCount >= def.defaultNames.length ? `${sameTypeCount + 1}` : '');

    const spawnX = house.tx + house.w * 0.5 + randRange(-0.8, 0.8);
    const spawnY = Math.min(MAP_H - 2, house.ty + house.h + 0.8);

    this.state.animals.push({
      id: this._nextUid('ani'),
      type: animalId,
      name,
      buildingId: house.id,
      x: spawnX,
      y: spawnY,
      targetX: spawnX,
      targetY: spawnY,
      facing: 'down',
      walkFrame: 0,
      hearts: 0,
      pettedToday: false,
      daysSinceProduce: 0,
      hasProduce: false,
    });

    this._emit('sfx', 'heart');
    this._emit('toast', `欢迎新伙伴「${name}」（${def.name}）加入牧场！`, 'success');
    this._emit('stateChange', this.state);
    this.save();
    return { ok: true, name };
  }

  // ==========================================================================
  // Building Adjacency Combos
  // ==========================================================================

  _buildingCenter(b) {
    return { x: b.tx + b.w * 0.5, y: b.ty + b.h * 0.5 };
  }

  _previewBuildingCombos(type, tx, ty, w, h) {
    const mock = { type, tx, ty, w, h };
    const all = [...this.state.buildings, mock];
    const matched = [];
    for (const combo of BUILDING_COMBOS) {
      const [ta, tb] = combo.types;
      if (type !== ta && type !== tb) continue;
      const listA = all.filter((b) => b.type === ta);
      const listB = all.filter((b) => b.type === tb);
      let ok = false;
      for (const a of listA) {
        const ca = this._buildingCenter(a);
        for (const b of listB) {
          if (a === b) continue;
          const cb = this._buildingCenter(b);
          if (dist(ca.x, ca.y, cb.x, cb.y) <= combo.range) {
            ok = true;
            break;
          }
        }
        if (ok) break;
      }
      if (ok) matched.push(combo.id);
    }
    return matched;
  }

  _recomputeCombos() {
    const active = [];
    for (const combo of BUILDING_COMBOS) {
      const [ta, tb] = combo.types;
      const listA = this.state.buildings.filter((b) => b.type === ta);
      const listB = this.state.buildings.filter((b) => b.type === tb);
      let ok = false;
      for (const a of listA) {
        const ca = this._buildingCenter(a);
        for (const b of listB) {
          const cb = this._buildingCenter(b);
          if (dist(ca.x, ca.y, cb.x, cb.y) <= combo.range) {
            ok = true;
            break;
          }
        }
        if (ok) break;
      }
      if (ok) active.push(combo.id);
    }
    this.state.activeCombos = active;
  }

  _hasCombo(comboId) {
    return this.state.activeCombos.includes(comboId);
  }

  getActiveCombos() {
    return BUILDING_COMBOS.filter((c) => this.state.activeCombos.includes(c.id));
  }

  // ==========================================================================
  // Worker Gacha & Dispatch System (Core Pillar!)
  // ==========================================================================

  _rollRarityFromWeights(weights) {
    let total = 0;
    for (const r of RARITY_ORDER) total += weights[r] || 0;
    if (total <= 0) return 'N';
    let roll = Math.random() * total;
    for (const r of RARITY_ORDER) {
      const w = weights[r] || 0;
      if (w <= 0) continue;
      roll -= w;
      if (roll <= 0) return r;
    }
    return 'N';
  }

  _rarityRank(rarity) {
    return RARITY_ORDER.indexOf(rarity);
  }

  _expToNextGachaLevel(lv) {
    return 10 + (Math.max(1, lv) - 1) * 6;
  }

  _ensureGachaFields() {
    const g = this.state.gacha;
    if (!g.packsInventory || typeof g.packsInventory !== 'object') {
      g.packsInventory = {
        meadow_pack: 2,
        harvest_five_pack: 0,
        artisan_seal_pack: 0,
        legend_crest_pack: 0,
      };
    }
    if (!g.trophies || typeof g.trophies !== 'object') g.trophies = {};
    if (!Array.isArray(g.pendingExpToasts)) g.pendingExpToasts = [];
    if (!g.bestSpecimens || typeof g.bestSpecimens !== 'object') g.bestSpecimens = {};
    if (!Number.isFinite(g.level) || g.level < 1) g.level = 1;
    if (!Number.isFinite(g.exp) || g.exp < 0) g.exp = 0;
    if (!Number.isFinite(g.totalOpened) || g.totalOpened < 0) g.totalOpened = this.state.stats.packsOpened || 0;
    return g;
  }

  _rollSpecimenForWorker(workerDef, packId, stars = 1) {
    const statKeys = ['frm', 'crf', 'fsh', 'biz', 'lck'];
    const rolledStats = {};
    for (const k of statKeys) {
      const base = workerDef.stats?.[k] ?? 30;
      let val = base + (Math.floor(Math.random() * 20) - 7); // -7..+12 IV variance
      if (Math.random() < 0.08) {
        // 8% God-Roll Breakout (+18..+28, capped at 128)
        val += 18 + Math.floor(Math.random() * 11);
      }
      rolledStats[k] = clamp(val, 12, 128);
    }

    const foilChance = packId === 'artisan_seal_pack' || packId === 'legend_crest_pack' ? 0.24 : 0.12;
    const isFoil = Math.random() < foilChance;
    const statSum = statKeys.reduce((acc, k) => acc + rolledStats[k], 0);
    const rarityBonus = { N: 8, R: 12, SR: 16, SSR: 22, UR: 28 }[workerDef.rarity] || 8;
    const starBonus = Math.max(0, stars - 1) * 8;
    const rawScore = Math.round(statSum * 0.45) + rarityBonus + starBonus;
    const score = isFoil ? Math.round(rawScore * 1.1) : rawScore;

    const serialIdx = WORKERS.findIndex((w) => w.id === workerDef.id);
    const serial = serialIdx >= 0 ? serialIdx + 1 : 1;
    const serialText = `NO. ${String(serial).padStart(3, '0')}`;
    const randSuffix = String(1000 + Math.floor(Math.random() * 9000));
    const serialNo = `${serialText}-${randSuffix}`;

    const wishPool = STATION_WISHES[workerDef.station] || STATION_WISHES.farm;
    const wish = pickRandom(wishPool) || workerDef.quips?.[0] || '愿星谷岁岁丰收。';
    const seasonName = SEASON_META[this.state.season]?.fullName || '春季';
    const caughtLabel = `第${this.state.year}年 ${seasonName}·第${this.state.day}日`;

    return {
      rolledStats,
      isFoil,
      score,
      serial,
      serialText,
      serialNo,
      wish,
      caughtLabel,
    };
  }

  _getTrophyProgress(trophy) {
    const g = this._ensureGachaFields();
    const codexKeys = Object.keys(g.codex || {}).filter((id) => g.codex[id]?.obtained);
    const specimens = Object.values(g.bestSpecimens || {});

    switch (trophy.id) {
      case 'first_pull':
        return Math.min(1, g.totalOpened || 0);
      case 'five_pulls':
        return Math.min(5, g.totalOpened || 0);
      case 'codex_five':
        return Math.min(5, codexKeys.length);
      case 'codex_twelve':
        return Math.min(12, codexKeys.length);
      case 'first_sr':
        return codexKeys.some((id) => ['SR', 'SSR', 'UR'].includes(WORKER_MAP[id]?.rarity)) ? 1 : 0;
      case 'first_ssr':
        return codexKeys.some((id) => ['SSR', 'UR'].includes(WORKER_MAP[id]?.rarity)) ? 1 : 0;
      case 'first_ur':
        return codexKeys.some((id) => WORKER_MAP[id]?.rarity === 'UR') ? 1 : 0;
      case 'first_foil':
        return specimens.some((sp) => sp && sp.isFoil) ? 1 : 0;
      case 'god_roll_100':
        return specimens.some((sp) => sp?.stats && Object.values(sp.stats).some((v) => v >= 100)) ? 1 : 0;
      case 'first_star_up': {
        let maxS = 1;
        for (const c of Object.values(g.codex || {})) {
          if (c?.maxStars > maxS) maxS = c.maxStars;
        }
        for (const w of this.state.workers || []) {
          if (w.stars > maxS) maxS = w.stars;
        }
        return Math.min(2, maxS);
      }
      default:
        return 0;
    }
  }

  openPack(packId) {
    const pack = PACK_MAP[packId];
    if (!pack) return { ok: false, error: '未知招募包', results: [] };

    const g = this._ensureGachaFields();
    const stock = g.packsInventory[packId] || 0;
    let paidWithStock = false;
    let costPaid = 0;

    if (stock > 0) {
      g.packsInventory[packId] = stock - 1;
      paidWithStock = true;
      costPaid = 0;
    } else {
      if (this.state.gold < pack.cost) {
        this._emit('sfx', 'error');
        this._emit('toast', `金币不足！开启【${pack.name}】需要 ${pack.cost}G。`, 'warn');
        return { ok: false, error: '金币不足！', results: [] };
      }
      this.state.gold -= pack.cost;
      costPaid = pack.cost;
    }

    this.state.stats.packsOpened += 1;
    g.totalOpened += 1;

    const results = [];
    let bestRarityRank = 0;
    let metPackGuarantee = !pack.guaranteeMinRarity;
    const minGuaranteeRank = pack.guaranteeMinRarity ? this._rarityRank(pack.guaranteeMinRarity) : 0;

    let leveledUpCount = 0;
    const newlyUnlockedTrophies = [];
    const rewardedPacks = [];

    const addGachaExp = (exp, label, tone) => {
      if (exp <= 0) return;
      if (g.pendingExpToasts.length >= 24) g.pendingExpToasts.shift();
      g.pendingExpToasts.push({ label, exp, tone });
      g.exp += exp;
      while (g.exp >= this._expToNextGachaLevel(g.level)) {
        g.exp -= this._expToNextGachaLevel(g.level);
        g.level += 1;
        leveledUpCount += 1;
        const lv = g.level;
        const rewardPackId = lv % 5 === 0 ? 'legend_crest_pack' : lv % 3 === 0 ? 'artisan_seal_pack' : 'meadow_pack';
        g.packsInventory[rewardPackId] = (g.packsInventory[rewardPackId] || 0) + 1;
        rewardedPacks.push({ packId: rewardPackId, count: 1, reason: 'level_up', level: lv });
      }
    };

    const rarityExpMap = { N: 1, R: 2, SR: 4, SSR: 8, UR: 15 };
    const rarityLabelMap = { N: '普通卡', R: '精良卡', SR: '稀有卡', SSR: '超稀有卡', UR: '传说卡' };

    for (let i = 0; i < pack.count; i++) {
      g.totalPulls += 1;
      g.pitySR += 1;
      g.pitySSR += 1;

      let rarity;
      if (g.pitySSR >= GACHA_PITY.SSR_THRESHOLD) {
        rarity = Math.random() < 0.18 ? 'UR' : 'SSR';
      } else if (g.pitySR >= GACHA_PITY.SR_THRESHOLD) {
        const srWeights = {
          N: 0,
          R: 0,
          SR: pack.weights.SR || 60,
          SSR: pack.weights.SSR || 30,
          UR: pack.weights.UR || 10,
        };
        rarity = this._rollRarityFromWeights(srWeights);
      } else {
        rarity = this._rollRarityFromWeights(pack.weights);
      }

      if (i === pack.count - 1 && !metPackGuarantee && this._rarityRank(rarity) < minGuaranteeRank) {
        rarity = pack.guaranteeMinRarity;
      }

      const rank = this._rarityRank(rarity);
      if (rank >= minGuaranteeRank) metPackGuarantee = true;
      if (rank > bestRarityRank) bestRarityRank = rank;

      // Reset pity counters appropriately
      if (rarity === 'SSR' || rarity === 'UR') {
        g.pitySSR = 0;
        g.pitySR = 0;
      } else if (rarity === 'SR') {
        g.pitySR = 0;
      }

      const pool = WORKERS.filter((w) => w.rarity === rarity);
      const picked = pickRandom(pool) || WORKERS[0];
      const existing = this.state.workers.find((w) => w.workerId === picked.id);
      const prevCodex = g.codex[picked.id];

      let isNew = false;
      let isDuplicate = false;
      let isStarUp = false;
      let prevStars = 0;
      let newStars = 1;
      let isMaxDup = false;
      let refundGold = 0;
      let legacyGain = 0;
      let uid = '';

      if (!existing) {
        const maxStam = picked.id === 'w_yugong' ? 135 : 100;
        const canAutoAssign = this.getActiveWorkerCount() < this.getWorkerCap();
        const assignedStation = canAutoAssign ? picked.station : 'idle';
        const anchor = this._getStationAnchor(assignedStation === 'idle' ? 'tavern' : assignedStation);
        uid = this._nextUid('wk');
        isNew = !prevCodex?.obtained;
        newStars = 1;

        this.state.workers.push({
          uid,
          workerId: picked.id,
          stars: 1,
          level: 1,
          xp: 0,
          station: assignedStation,
          stamina: maxStam,
          maxStamina: maxStam,
          mood: 98,
          x: anchor.x + randRange(-0.6, 0.6),
          y: anchor.y + randRange(-0.4, 0.4),
          targetX: anchor.x,
          targetY: anchor.y,
          facing: 'down',
          walkFrame: 0,
          aiState: 'idle',
          workTimer: 1.0,
          bubbleText: picked.quips[0] || `你好庄园主，${picked.name}前来报到！`,
          bubbleTimer: 5.0,
          totalEarned: 0,
          todayEarned: 0,
        });

        g.codex[picked.id] = {
          obtained: true,
          count: (prevCodex?.count || 0) + 1,
          maxStars: Math.max(prevCodex?.maxStars || 1, 1),
        };
      } else if (existing.stars < GACHA_PITY.MAX_STARS) {
        prevStars = existing.stars;
        existing.stars += 1;
        newStars = existing.stars;
        existing.stamina = existing.maxStamina;
        existing.mood = 100;
        existing.bubbleText = `升至 ${existing.stars}★！干劲翻倍！`;
        existing.bubbleTimer = 5.0;
        isDuplicate = true;
        isStarUp = true;
        uid = existing.uid;

        g.codex[picked.id] = {
          obtained: true,
          count: (prevCodex?.count || 1) + 1,
          maxStars: Math.max(prevCodex?.maxStars || 1, existing.stars),
        };
      } else {
        refundGold = RARITIES[rarity].maxDupGold;
        this.state.gold += refundGold;
        g.legacyPoints += 1;
        legacyGain = 1;
        prevStars = GACHA_PITY.MAX_STARS;
        newStars = GACHA_PITY.MAX_STARS;
        isDuplicate = true;
        isMaxDup = true;
        uid = existing.uid;

        g.codex[picked.id] = {
          obtained: true,
          count: (prevCodex?.count || 5) + 1,
          maxStars: 5,
        };
      }

      // Roll unique Individual Specimen (IVs + 8% God-Roll Breakout + Foil chance)
      const spec = this._rollSpecimenForWorker(picked, packId, newStars);
      const prevBest = g.bestSpecimens[picked.id];
      const isNewFoil = spec.isFoil && !prevBest?.isFoil;
      const isBestRoll = !prevBest || spec.score > (prevBest.score || 0) || isNewFoil;

      if (isBestRoll) {
        g.bestSpecimens[picked.id] = {
          stats: { ...spec.rolledStats },
          score: spec.score,
          isFoil: spec.isFoil || !!prevBest?.isFoil,
          serialNo: spec.serialNo,
          wish: spec.wish,
          caughtLabel: spec.caughtLabel,
        };
      }

      // Queue EXP capsules for Altar Flywheel
      addGachaExp(rarityExpMap[rarity] || 1, rarityLabelMap[rarity] || '普通卡', rarity);
      if (isNew) addGachaExp(3, '新图鉴', 'new');
      if (spec.isFoil) addGachaExp(5, '异画闪卡', 'foil');

      results.push({
        workerId: picked.id,
        worker: picked,
        def: picked,
        rarity,
        isNew,
        isDuplicate,
        isStarUp,
        prevStars,
        newStars,
        isMaxDup,
        refundGold,
        legacyGain,
        isFoil: spec.isFoil,
        isNewFoil,
        isBestRoll,
        rolledStats: spec.rolledStats,
        score: spec.score,
        serial: spec.serial,
        serialText: spec.serialText,
        serialNo: spec.serialNo,
        wish: spec.wish,
        caughtLabel: spec.caughtLabel,
        uid,
      });
    }

    // Evaluate all 10 Gacha Trophies & deposit reward packs immediately
    for (const trophy of GACHA_TROPHIES) {
      if (g.trophies[trophy.id]) continue;
      if (this._getTrophyProgress(trophy) >= trophy.target) {
        g.trophies[trophy.id] = Date.now();
        newlyUnlockedTrophies.push(trophy);
        if (trophy.packRewardId && trophy.packRewardCount > 0) {
          g.packsInventory[trophy.packRewardId] =
            (g.packsInventory[trophy.packRewardId] || 0) + trophy.packRewardCount;
          rewardedPacks.push({
            packId: trophy.packRewardId,
            count: trophy.packRewardCount,
            reason: 'trophy',
            trophyId: trophy.id,
            trophyName: trophy.name,
          });
        }
        addGachaExp(trophy.expReward || 4, `奖杯·${trophy.name}`, 'trophy');
      }
    }

    this._emit('stateChange', this.state);
    this.save();

    return {
      ok: true,
      packId,
      results,
      paidWithStock,
      costPaid,
      leveledUpCount,
      newlyUnlockedTrophies,
      rewardedPacks,
    };
  }

  getPackStock(packId) {
    const g = this._ensureGachaFields();
    return Math.max(0, Math.floor(g.packsInventory[packId] || 0));
  }

  getTotalPackStock() {
    const g = this._ensureGachaFields();
    return Object.values(g.packsInventory).reduce((sum, n) => sum + Math.max(0, Math.floor(n || 0)), 0);
  }

  getGachaMeta() {
    const g = this._ensureGachaFields();
    const codexCount = Object.values(g.codex || {}).filter((c) => c?.obtained).length;
    const trophiesUnlocked = Object.keys(g.trophies || {}).length;
    return {
      level: g.level,
      exp: g.exp,
      expToNext: this._expToNextGachaLevel(g.level),
      totalOpened: g.totalOpened,
      codexCount,
      codexTotal: WORKERS.length,
      trophiesUnlocked,
      trophiesTotal: GACHA_TROPHIES.length,
      totalStock: this.getTotalPackStock(),
      pitySR: g.pitySR,
      pitySSR: g.pitySSR,
      legacyPoints: g.legacyPoints,
    };
  }

  consumePendingExpToasts() {
    const g = this._ensureGachaFields();
    if (!g.pendingExpToasts.length) return [];
    const list = [...g.pendingExpToasts];
    g.pendingExpToasts = [];
    this.save();
    return list;
  }

  getTrophyList() {
    const g = this._ensureGachaFields();
    return GACHA_TROPHIES.map((t) => {
      const unlockedAt = g.trophies[t.id] || null;
      return {
        ...t,
        unlocked: !!unlockedAt,
        unlockedAt,
        progress: unlockedAt ? t.target : this._getTrophyProgress(t),
      };
    });
  }

  getWorkerSpecimen(workerId) {
    const def = WORKER_MAP[workerId];
    if (!def) return null;
    const g = this._ensureGachaFields();
    const saved = g.bestSpecimens[workerId];
    if (saved) {
      return {
        ...saved,
        stats: { ...saved.stats },
      };
    }
    const serialIdx = WORKERS.findIndex((w) => w.id === workerId);
    const serial = serialIdx >= 0 ? serialIdx + 1 : 1;
    const wishPool = STATION_WISHES[def.station] || STATION_WISHES.farm;
    return {
      stats: { ...def.stats },
      score: this.getWorkerScore(def),
      isFoil: false,
      serialNo: `NO. ${String(serial).padStart(3, '0')}-0001`,
      wish: wishPool[serial % wishPool.length] || def.quips?.[0] || '愿星谷岁岁丰收。',
      caughtLabel: '山谷名士档案',
    };
  }

  isFavoriteWorker(workerId) {
    const favs = this.state?.gacha?.favorites;
    return Array.isArray(favs) && favs.includes(workerId);
  }

  toggleFavoriteWorker(workerId) {
    if (!WORKER_MAP[workerId]) {
      return { ok: false, error: '未知打工人', favorited: false };
    }
    if (!Array.isArray(this.state.gacha.favorites)) {
      this.state.gacha.favorites = [];
    }
    const favs = this.state.gacha.favorites;
    const idx = favs.indexOf(workerId);
    let favorited = false;
    if (idx >= 0) {
      favs.splice(idx, 1);
      favorited = false;
      this._emit('sfx', 'uiClick');
    } else {
      favs.push(workerId);
      favorited = true;
      this._emit('sfx', 'heart');
    }
    this._emit('stateChange', this.state);
    this.save();
    return { ok: true, workerId, favorited, favorites: [...favs] };
  }

  getWorkerScore(workerOrId, stars = null) {
    const def = typeof workerOrId === 'string'
      ? WORKER_MAP[workerOrId]
      : workerOrId?.stats
        ? workerOrId
        : WORKER_MAP[workerOrId?.workerId];
    if (!def) return 0;
    const owned = this.state?.workers?.find((w) => w.workerId === def.id);
    const effectiveStars = stars != null ? stars : (owned?.stars || 1);
    const s = def.stats || {};
    const statSum = (s.frm || 0) + (s.crf || 0) + (s.fsh || 0) + (s.biz || 0) + (s.lck || 0);
    const rarityBonus = { N: 8, R: 12, SR: 16, SSR: 22, UR: 28 }[def.rarity] || 8;
    const starBonus = Math.max(0, effectiveStars - 1) * 8;
    return Math.round(statSum * 0.45) + rarityBonus + starBonus;
  }

  getWorkerArchiveRank(workerId, statKey = null, overrideVal = null) {
    const def = WORKER_MAP[workerId];
    if (!def) return null;
    const total = WORKERS.length;
    const serialIdx = WORKERS.findIndex((w) => w.id === workerId);
    const serial = serialIdx >= 0 ? serialIdx + 1 : 1;
    const serialText = `NO. ${String(serial).padStart(3, '0')}`;
    const statBadge = (val) => (val >= 95 ? 'UR' : val >= 85 ? 'SSR' : val >= 72 ? 'SR' : null);

    if (statKey) {
      const val = overrideVal != null ? overrideVal : (def.stats?.[statKey] ?? 0);
      const higherCount = WORKERS.filter((w) => (w.stats?.[statKey] ?? 0) > val).length;
      const rank = higherCount + 1;
      const topPct = Math.max(1, Math.round((rank / total) * 100));
      return {
        workerId,
        statKey,
        value: val,
        rank,
        total,
        topPct,
        tierBadge: statBadge(val),
        serial,
        serialText,
      };
    }

    const sumOf = (w) => {
      const st = w.stats || {};
      return (st.frm || 0) + (st.crf || 0) + (st.fsh || 0) + (st.biz || 0) + (st.lck || 0);
    };
    const mySum = sumOf(def);
    const overallRank = WORKERS.filter((w) => sumOf(w) > mySum).length + 1;
    const overallTopPct = Math.max(1, Math.round((overallRank / total) * 100));
    const statKeys = ['frm', 'crf', 'fsh', 'biz', 'lck'];
    const stats = {};
    for (const k of statKeys) {
      const val = def.stats?.[k] ?? 0;
      const r = WORKERS.filter((w) => (w.stats?.[k] ?? 0) > val).length + 1;
      stats[k] = {
        value: val,
        rank: r,
        total,
        topPct: Math.max(1, Math.round((r / total) * 100)),
        tierBadge: statBadge(val),
      };
    }
    return {
      workerId,
      rank: overallRank,
      total,
      topPct: overallTopPct,
      score: this.getWorkerScore(def),
      serial,
      serialText,
      stats,
    };
  }

  getWorkerCap() {
    let cap = BASE_WORKER_CAP;
    for (const b of this.state.buildings) {
      const def = BUILDINGS[b.type];
      if (def?.workerCapBonus) cap += def.workerCapBonus;
    }
    return cap;
  }

  getActiveWorkerCount() {
    return this.state.workers.filter((w) => w.station !== 'idle').length;
  }

  assignWorker(uid, station) {
    const worker = this.state.workers.find((w) => w.uid === uid);
    if (!worker) return { ok: false, error: '未找到该打工人' };
    if (station !== 'idle' && !WORK_STATIONS[station]) return { ok: false, error: '无效的岗位' };

    if (station !== 'idle' && worker.station === 'idle' && this.getActiveWorkerCount() >= this.getWorkerCap()) {
      const msg = `在岗编制已满（${this.getActiveWorkerCount()}/${this.getWorkerCap()}）！请建造田园宿舍或议事厅扩编。`;
      this._emit('sfx', 'error');
      this._emit('toast', msg, 'warn');
      return { ok: false, error: msg };
    }

    worker.station = station;
    worker.aiState = 'idle';
    worker.workTimer = 0.4;
    const anchor = this._getStationAnchor(station === 'idle' ? 'tavern' : station);
    worker.targetX = anchor.x;
    worker.targetY = anchor.y;

    const wdef = WORKER_MAP[worker.workerId];
    const stName = station === 'idle' ? '休整待命' : WORK_STATIONS[station].name;
    worker.bubbleText = `收到！前往${stName}！`;
    worker.bubbleTimer = 3.5;

    this._emit('sfx', 'assign');
    this._emit('toast', `已指派 ${wdef?.name || '打工人'} 前往【${stName}】`, 'info');
    this._emit('stateChange', this.state);
    return { ok: true };
  }

  autoAssignWorkers() {
    const cap = this.getWorkerCap();
    const sorted = [...this.state.workers].sort((a, b) => {
      const da = WORKER_MAP[a.workerId];
      const db = WORKER_MAP[b.workerId];
      const ra = this._rarityRank(da?.rarity || 'N');
      const rb = this._rarityRank(db?.rarity || 'N');
      if (rb !== ra) return rb - ra;
      if (b.stars !== a.stars) return b.stars - a.stars;
      const sa = da ? da.stats.frm + da.stats.crf + da.stats.fsh + da.stats.biz : 0;
      const sb = db ? db.stats.frm + db.stats.crf + db.stats.fsh + db.stats.biz : 0;
      return sb - sa;
    });

    const hasAnimals = this.state.animals.length > 0;
    let assigned = 0;

    for (const w of sorted) {
      if (assigned >= cap) {
        w.station = 'idle';
        w.aiState = 'idle';
        continue;
      }
      const def = WORKER_MAP[w.workerId];
      let targetStation = def?.station || 'farm';
      // If ranch worker has no animals yet, let them help farm or tavern productively
      if (targetStation === 'ranch' && !hasAnimals) {
        targetStation = def.stats.crf >= def.stats.frm ? 'workshop' : 'farm';
      }
      w.station = targetStation;
      w.aiState = 'idle';
      w.workTimer = 0.4;
      const anchor = this._getStationAnchor(targetStation);
      w.targetX = anchor.x;
      w.targetY = anchor.y;
      assigned += 1;
    }

    this._emit('sfx', 'assign');
    this._emit('toast', `已完成一键最优派工（${assigned}/${cap} 名在岗）！`, 'success');
    this._emit('stateChange', this.state);
    return true;
  }

  retireWorker(uid) {
    if (this.state.workers.length <= 1) {
      this._emit('sfx', 'error');
      this._emit('toast', '庄园至少需要保留 1 名打工人陪伴打理哦！', 'warn');
      return false;
    }
    const idx = this.state.workers.findIndex((w) => w.uid === uid);
    if (idx === -1) return false;

    const worker = this.state.workers[idx];
    const def = WORKER_MAP[worker.workerId];
    const rarity = def?.rarity || 'N';
    const pension = RARITIES[rarity]?.retireGold || 25;

    this.state.workers.splice(idx, 1);
    this.state.gold += pension;
    this.state.gacha.legacyPoints += 1;

    this._emit('sfx', 'coin');
    this._emit(
      'toast',
      `${def?.name || '打工人'}光荣荣休！返还安家费 ${pension}G，获得永久传承加成 +2%（当前 +${this.state.gacha.legacyPoints * 2}%）。`,
      'gold'
    );
    this._emit('stateChange', this.state);
    this.save();
    return true;
  }

  _hasActiveWorkerTrait(effectKey) {
    return this.state.workers.some(
      (w) => w.station !== 'idle' && WORKER_MAP[w.workerId]?.trait?.effectKey === effectKey
    );
  }

  getWorkerEfficiency(worker) {
    if (!worker) return 1;
    const def = WORKER_MAP[worker.workerId];
    if (!def) return 1;

    const rarityMult = RARITIES[def.rarity]?.baseOutputMult || 1.0;
    const starMult = GACHA_PITY.STAR_EFF_MULT[clamp(worker.stars - 1, 0, 4)] || 1.0;
    const levelMult = 1 + (worker.level - 1) * 0.05;
    const moodMult = 0.75 + 0.35 * (clamp(worker.mood, 0, 100) / 100);

    let stationMult = 0.85;
    if (def.trait?.effectKey === 'polymath') {
      stationMult = 1.35;
    } else if (worker.station === def.station) {
      stationMult = 1.15;
    }

    let bonus = 0;
    if (worker.station === 'farm') {
      if (def.trait?.effectKey === 'farm_master') bonus += def.trait.value;
      if (def.trait?.effectKey === 'gravity_harvest') bonus += 0.40;
      if (def.trait?.effectKey === 'divine_harvest') bonus += def.trait.value;
    }
    if (this.state.buildings.some((b) => b.type === 'manor_hall')) bonus += 0.15;
    if (this._hasCombo('caffeinated_craft')) bonus += 0.20;
    if (worker.station === 'farm' && this._hasCombo('irrigation_hub')) bonus += 0.20;
    if (this._hasActiveWorkerTrait('global_morale')) bonus += 0.15;
    if (this._hasActiveWorkerTrait('grand_strategy')) bonus += 0.24;
    if (this._hasActiveWorkerTrait('poet_wine')) bonus += 0.30;
    if (this.state.unlocks.valley_festival) bonus += 0.20;
    if (this.state.gacha?.bestSpecimens?.[worker.workerId]?.isFoil) bonus += 0.10;

    // Active hall workers grant leadership efficiency aura
    for (const hw of this.state.workers) {
      if (hw.station === 'hall') {
        const hdef = WORKER_MAP[hw.workerId];
        if (hdef) bonus += hdef.stats.biz / 500;
      }
    }

    const legacyMult = 1 + this.state.gacha.legacyPoints * GACHA_PITY.LEGACY_STEP_BONUS;
    const total = rarityMult * starMult * levelMult * moodMult * stationMult * (1 + bonus) * legacyMult;
    return Math.round(total * 100) / 100;
  }

  // ==========================================================================
  // Autonomous Worker AI (Walking across bridges, watering, harvesting, fishing, crafting, resting)
  // ==========================================================================

  _getStationAnchor(station) {
    const z = this.state.map.zones;
    if (station === 'tavern') {
      const coffee = this.state.buildings.find((b) => b.type === 'coffee_house');
      if (coffee) return { x: coffee.tx + coffee.w * 0.5, y: coffee.ty + coffee.h + 0.5 };
      const spot = pickRandom(z.tavern.spots) || z.tavern.anchor;
      return { x: spot.tx + 0.5, y: spot.ty + 0.5 };
    }
    if (station === 'hall') {
      const hall = this.state.buildings.find((b) => b.type === 'manor_hall');
      if (hall) return { x: hall.tx + hall.w * 0.5, y: hall.ty + hall.h + 0.5 };
      const spot = pickRandom(z.hall.spots) || z.hall.anchor;
      return { x: spot.tx + 0.5, y: spot.ty + 0.5 };
    }
    if (station === 'fishing') {
      const spot = pickRandom(z.fishing.spots) || z.fishing.anchor;
      return { x: spot.tx + 0.5, y: spot.ty + 0.5, facing: spot.facing || 'down' };
    }
    if (station === 'ranch') {
      const house = this.state.buildings.find((b) => b.type === 'coop' || b.type === 'barn');
      if (house) return { x: house.tx + house.w * 0.5, y: house.ty + house.h + 0.6 };
      return { x: z.ranch.anchor.tx + 0.5, y: z.ranch.anchor.ty + 0.5 };
    }
    if (station === 'workshop') {
      const ws = this.state.buildings.find((b) => b.type === 'windmill' || b.type === 'bakery');
      if (ws) return { x: ws.tx + ws.w * 0.5, y: ws.ty + ws.h + 0.5 };
      return { x: z.workshop.anchor.tx + 0.5, y: z.workshop.anchor.ty + 0.5 };
    }
    return { x: z.farm.anchor.tx + 0.5, y: z.farm.anchor.ty + 0.5 };
  }

  _getRestSpot() {
    const coffee = this.state.buildings.find((b) => b.type === 'coffee_house');
    if (coffee) return { x: coffee.tx + coffee.w * 0.5, y: coffee.ty + coffee.h + 0.6 };
    const dorm = this.state.buildings.find((b) => b.type === 'dormitory');
    if (dorm) return { x: dorm.tx + dorm.w * 0.5, y: dorm.ty + dorm.h + 0.6 };
    return { x: 26.5, y: 18.0 };
  }

  _stepNpcToward(entity, tx, ty, speed, dt) {
    // 1. Creek bridge routing: bridges span x = 20..22, plank deck centered at y = 7.15 and y = 17.15
    let goalX = tx;
    let goalY = ty;
    const crossingWestToEast = entity.x < 19.6 && tx > 22.4;
    const crossingEastToWest = entity.x > 22.4 && tx < 19.6;

    if (crossingWestToEast || crossingEastToWest) {
      const northDist = Math.abs(entity.y - 7.15) + Math.abs(ty - 7.15);
      const southDist = Math.abs(entity.y - 17.15) + Math.abs(ty - 17.15);
      const bridgeY = northDist <= southDist ? 7.15 : 17.15;
      const entryX = crossingWestToEast ? 19.7 : 22.3;
      const exitX = crossingWestToEast ? 22.4 : 19.5;
      if (Math.abs(entity.y - bridgeY) > 0.6) {
        goalX = entryX;
        goalY = bridgeY;
      } else {
        goalX = exitX;
        goalY = bridgeY;
      }
    } else if (entity.x >= 19.6 && entity.x <= 22.4 && (tx < 19.6 || tx > 22.4)) {
      // Mid-bridge: stay aligned on wooden plank deck
      const bridgeY = Math.abs(entity.y - 7.15) <= Math.abs(entity.y - 17.15) ? 7.15 : 17.15;
      goalX = tx > 21 ? 22.5 : 19.5;
      goalY = bridgeY;
    } else if (entity.x > 22.4 && tx > 22.4) {
      // 2. Village plaza routing: never walk through/behind Tavern (x=24..27, y=14..16) or Forge (x=29..31, y=14..15)
      const goingSouthAcrossRow = entity.y < 13.7 && ty > 16.6;
      const goingNorthAcrossRow = entity.y > 16.6 && ty < 13.7;
      if (goingSouthAcrossRow || goingNorthAcrossRow) {
        const distWestLane = Math.abs(entity.x - 23.5) + Math.abs(tx - 23.5);
        const distMidLane = Math.abs(entity.x - 28.5) + Math.abs(tx - 28.5);
        const laneX = distWestLane <= distMidLane ? 23.5 : 28.5;
        if (Math.abs(entity.x - laneX) > 0.45) {
          goalX = laneX;
          goalY = goingSouthAcrossRow ? 13.2 : 17.6;
        } else {
          goalX = laneX;
          goalY = goingSouthAcrossRow ? 17.6 : 13.2;
        }
      }
    }

    const dx = goalX - entity.x;
    const dy = goalY - entity.y;
    const d = Math.hypot(dx, dy);
    if (d <= 0.12) {
      entity.walkFrame = 0;
      return dist(entity.x, entity.y, tx, ty) <= 0.45;
    }

    const step = Math.min(d, speed * dt);
    entity.x += (dx / d) * step;
    entity.y += (dy / d) * step;
    entity.facing = this._facingFromDelta(dx, dy, entity.facing);
    entity.walkFrame = (entity.walkFrame + dt * 7.5) % 4;
    return dist(entity.x, entity.y, tx, ty) <= 0.45;
  }

  _updateWorkers(dt) {
    const restSpeedMult =
      1 +
      (this.state.buildings.some((b) => b.type === 'coffee_house') ? 0.5 : 0) +
      (this._hasCombo('caffeinated_craft') ? 0.35 : 0) +
      (this._hasActiveWorkerTrait('rest_aura') ? 0.30 : 0) +
      (this.state.workers.some((w) => w.station === 'tavern') ? 0.20 : 0);

    const moodGuard = this._hasActiveWorkerTrait('mood_guard') ? 0.5 : 1.0;

    for (const w of this.state.workers) {
      const def = WORKER_MAP[w.workerId];
      if (!def) continue;

      if (w.bubbleTimer > 0) {
        w.bubbleTimer = Math.max(0, w.bubbleTimer - dt);
        if (w.bubbleTimer === 0) w.bubbleText = '';
      }

      // Idle / unassigned workers stroll gently and recover
      if (w.station === 'idle') {
        w.stamina = Math.min(w.maxStamina, w.stamina + 8 * dt);
        w.mood = Math.min(100, w.mood + 3 * dt);
        w.workTimer -= dt;
        if (w.aiState === 'walking') {
          if (this._stepNpcToward(w, w.targetX, w.targetY, 1.8, dt)) {
            w.aiState = 'idle';
            w.workTimer = randRange(3, 6);
          }
        } else if (w.workTimer <= 0) {
          // Stroll cleanly on open village plaza promenades (never inside Tavern/Forge/Well footprints)
          const useSouthPromenade = Math.random() < 0.5;
          w.targetX = randRange(23.5, 31.5);
          w.targetY = useSouthPromenade ? randRange(17.5, 18.6) : randRange(12.2, 13.2);
          w.aiState = 'walking';
        }
        continue;
      }

      // Resting state
      if (w.aiState === 'resting') {
        const restSpot = this._getRestSpot();
        const arrived = this._stepNpcToward(w, restSpot.x, restSpot.y, 2.3, dt);
        if (arrived) {
          w.walkFrame = 0;
          w.stamina = Math.min(w.maxStamina, w.stamina + 14 * restSpeedMult * dt);
          w.mood = Math.min(100, w.mood + 9 * restSpeedMult * dt);
          if (w.stamina >= w.maxStamina * 0.92) {
            w.aiState = 'idle';
            w.workTimer = 0.4;
            w.bubbleText = '精神满满，继续干活！';
            w.bubbleTimer = 3.0;
          }
        }
        continue;
      }

      // Low stamina -> head to coffee house / dormitory / tavern to rest
      if (w.stamina <= 10) {
        w.aiState = 'resting';
        const restSpot = this._getRestSpot();
        w.targetX = restSpot.x;
        w.targetY = restSpot.y;
        w.bubbleText = '累啦，去歇会儿喝杯热饮～';
        w.bubbleTimer = 3.2;
        continue;
      }

      const speed = 2.45 * (def.trait?.effectKey === 'move_speed' ? 1.15 : 1.0);

      if (w.aiState === 'idle') {
        w.workTimer -= dt;
        if (w.workTimer <= 0) {
          this._assignNextWorkerTask(w, def);
        }
        continue;
      }

      if (w.aiState === 'walking') {
        const arrived = this._stepNpcToward(w, w.targetX, w.targetY, speed, dt);
        if (arrived) {
          w.aiState = 'working';
          w.walkFrame = 0;
          if (w._taskFacing) w.facing = w._taskFacing;
        }
        continue;
      }

      if (w.aiState === 'working') {
        w.workTimer -= dt;
        if (w.workTimer <= 0) {
          this._completeWorkerTask(w, def, moodGuard);
        }
      }
    }
  }

  _assignNextWorkerTask(w, def) {
    const eff = this.getWorkerEfficiency(w);
    w._task = null;
    w._taskFacing = null;

    if (w.station === 'farm') {
      // Priority 1: Mature crop
      for (const [k, s] of Object.entries(this.state.map.soil)) {
        if (s.crop?.mature) {
          const { tx, ty } = parseTileKey(k);
          w.targetX = tx + 0.5;
          w.targetY = ty + 0.5;
          w._task = { kind: 'harvest', tx, ty };
          w.workTimer = Math.max(0.7, 1.9 / Math.sqrt(eff));
          w.aiState = 'walking';
          return;
        }
      }
      // Priority 2: Unwatered tilled soil with crop (or tilled soil)
      let fallbackUnwatered = null;
      for (const [k, s] of Object.entries(this.state.map.soil)) {
        if (s.tilled && !s.watered) {
          const { tx, ty } = parseTileKey(k);
          if (s.crop) {
            w.targetX = tx + 0.5;
            w.targetY = ty + 0.5;
            w._task = { kind: 'water', tx, ty };
            const waterBoost = def.trait?.effectKey === 'farm_speed' ? 1.15 : def.trait?.effectKey === 'divine_harvest' ? 1.6 : 1.0;
            w.workTimer = Math.max(0.55, 1.5 / (Math.sqrt(eff) * waterBoost));
            w.aiState = 'walking';
            return;
          }
          if (!fallbackUnwatered) fallbackUnwatered = { tx, ty };
        }
      }
      if (fallbackUnwatered) {
        w.targetX = fallbackUnwatered.tx + 0.5;
        w.targetY = fallbackUnwatered.ty + 0.5;
        w._task = { kind: 'water', tx: fallbackUnwatered.tx, ty: fallbackUnwatered.ty };
        w.workTimer = Math.max(0.6, 1.5 / Math.sqrt(eff));
        w.aiState = 'walking';
        return;
      }
      // Priority 3: Clear farm weeds
      for (const [k, obj] of Object.entries(this.state.map.objects)) {
        if (obj.type === 'weed') {
          const { tx, ty } = parseTileKey(k);
          w.targetX = tx + 0.5;
          w.targetY = ty + 0.5;
          w._task = { kind: 'weed', tx, ty };
          w.workTimer = Math.max(0.7, 1.7 / Math.sqrt(eff));
          w.aiState = 'walking';
          return;
        }
      }
      // Priority 4: Patrol & tend farm for modest upkeep income
      const fz = this.state.map.zones.farm;
      w.targetX = randRange(fz.minX + 0.5, fz.maxX - 0.5);
      w.targetY = randRange(fz.minY + 0.5, fz.maxY - 0.5);
      w._task = { kind: 'farm_tend' };
      w.workTimer = Math.max(3.5, 6.2 / Math.sqrt(eff));
      w.aiState = 'walking';
      return;
    }

    if (w.station === 'fishing') {
      const spot = pickRandom(this.state.map.zones.fishing.spots) || { tx: 10, ty: 18, facing: 'down' };
      w.targetX = spot.tx + 0.5;
      w.targetY = spot.ty + 0.5;
      w._taskFacing = spot.facing || 'down';
      w._task = { kind: 'auto_fish' };
      const fishBoost = def.trait?.effectKey === 'fish_master' ? 1.35 : def.trait?.effectKey === 'fish_speed' ? 1.15 : 1.0;
      w.workTimer = Math.max(4.0, 9.2 / (Math.sqrt(eff) * fishBoost));
      w.aiState = 'walking';
      return;
    }

    if (w.station === 'ranch') {
      const needPet = this.state.animals.find((a) => !a.pettedToday);
      if (needPet) {
        w.targetX = needPet.x;
        w.targetY = needPet.y;
        w._task = { kind: 'pet_animal', animalId: needPet.id };
        w.workTimer = 1.4;
        w.aiState = 'walking';
        return;
      }
      const needCollect = this.state.animals.find((a) => a.hasProduce);
      if (needCollect) {
        w.targetX = needCollect.x;
        w.targetY = needCollect.y;
        w._task = { kind: 'collect_animal', animalId: needCollect.id };
        w.workTimer = 1.4;
        w.aiState = 'walking';
        return;
      }
      const anchor = this._getStationAnchor('ranch');
      w.targetX = anchor.x + randRange(-1.5, 1.5);
      w.targetY = anchor.y + randRange(-1.0, 1.0);
      w._task = { kind: 'ranch_care' };
      w.workTimer = Math.max(4.0, 7.0 / Math.sqrt(eff));
      w.aiState = 'walking';
      return;
    }

    if (w.station === 'workshop') {
      // Collect ready artisan machines/buildings
      for (const [k, obj] of Object.entries(this.state.map.objects)) {
        if (PROCESSOR_MACHINE_TYPES.has(obj.type) && obj.readyItemId) {
          const { tx, ty } = parseTileKey(k);
          w.targetX = tx + 0.5;
          w.targetY = ty + 1.0;
          w._task = { kind: 'collect_machine', key: k, tx, ty };
          w.workTimer = 1.2;
          w.aiState = 'walking';
          return;
        }
      }
      const readyBld = this.state.buildings.find((b) => b.readyItemId);
      if (readyBld) {
        w.targetX = readyBld.tx + readyBld.w * 0.5;
        w.targetY = readyBld.ty + readyBld.h + 0.4;
        w._task = { kind: 'collect_building', buildingId: readyBld.id };
        w.workTimer = 1.2;
        w.aiState = 'walking';
        return;
      }
      const anchor = this._getStationAnchor('workshop');
      w.targetX = anchor.x + randRange(-1.2, 1.2);
      w.targetY = anchor.y + randRange(-0.8, 0.8);
      w._task = { kind: 'craft_service' };
      w.workTimer = Math.max(3.8, 7.2 / Math.sqrt(eff));
      w.aiState = 'walking';
      return;
    }

    if (w.station === 'tavern') {
      const anchor = this._getStationAnchor('tavern');
      w.targetX = anchor.x + randRange(-1.0, 1.0);
      w.targetY = anchor.y + randRange(-0.4, 0.4);
      w._task = { kind: 'tavern_service' };
      w.workTimer = Math.max(3.8, 7.0 / Math.sqrt(eff));
      w.aiState = 'walking';
      return;
    }

    // Default: 'hall'
    const anchor = this._getStationAnchor('hall');
    w.targetX = anchor.x + randRange(-1.0, 1.0);
    w.targetY = anchor.y + randRange(-0.5, 0.5);
    w._task = { kind: 'hall_service' };
    w.workTimer = Math.max(4.0, 7.2 / Math.sqrt(eff));
    w.aiState = 'walking';
  }

  _creditWorkerDirectGold(w, amount, label = '') {
    let gold = Math.max(1, Math.round(amount));
    if (this._hasCombo('grand_estate')) gold = Math.round(gold * 1.15);
    this.state.gold += gold;
    this.state.totalEarned += gold;
    this.state.dayEarnings.worker = (this.state.dayEarnings.worker || 0) + gold;
    w.todayEarned = (w.todayEarned || 0) + gold;
    w.totalEarned = (w.totalEarned || 0) + gold;
    this._spawnFloatingText(w.x, w.y - 0.85, label || `+${gold}G`, '#ffe066');
  }

  _completeWorkerTask(w, def, moodGuard) {
    const task = w._task;
    const eff = this.getWorkerEfficiency(w);

    if (task) {
      if (task.kind === 'harvest') {
        this._harvestCropAt(task.tx, task.ty, w);
      } else if (task.kind === 'water') {
        const s = this.state.map.soil[tileKey(task.tx, task.ty)];
        if (s && s.tilled && !s.watered) {
          s.watered = true;
          this._spawnParticles(task.tx + 0.5, task.ty + 0.5, '#5bb8f5', 5);
        }
      } else if (task.kind === 'weed') {
        const k = tileKey(task.tx, task.ty);
        if (this.state.map.objects[k]?.type === 'weed') {
          delete this.state.map.objects[k];
          this.addItem('fiber', 1, 0);
          this._spawnParticles(task.tx + 0.5, task.ty + 0.5, '#68b848', 5);
        }
      } else if (task.kind === 'farm_tend') {
        const pay = (5 + def.stats.frm * 0.1) * eff;
        this._creditWorkerDirectGold(w, pay, `巡田 +${Math.round(pay)}G`);
        if (def.trait?.effectKey === 'forage_bonus' && Math.random() < def.trait.value) {
          const item = Math.random() < 0.5 ? 'wild_berry' : 'mushroom';
          this.addItem(item, 1, 0);
          this._spawnFloatingText(w.x, w.y - 1.15, `寻获 ${ITEMS[item].name}！`, '#a8f582');
        }
      } else if (task.kind === 'auto_fish') {
        const fish = this._pickSeasonalFish();
        const q = Math.random() < 0.12 + (w.stars - 1) * 0.05 ? 2 : Math.random() < 0.35 ? 1 : 0;
        const unitVal = this._enqueueShipping(fish.id, 1, q, 'fishing');
        w.todayEarned = (w.todayEarned || 0) + unitVal;
        w.totalEarned = (w.totalEarned || 0) + unitVal;
        this.state.stats.fishCaught += 1;
        this._spawnParticles(w.x, w.y, '#88d8ff', 6);
        this._spawnFloatingText(w.x, w.y - 0.85, `🎣 ${fish.name}→出货箱`, '#9ee6ff');
      } else if (task.kind === 'pet_animal') {
        const a = this.state.animals.find((x) => x.id === task.animalId);
        if (a && !a.pettedToday) {
          a.pettedToday = true;
          const bondMult = (def.trait?.effectKey === 'ranch_bond' ? 1.2 : 1.0) * (this._hasCombo('pasture_harmony') ? 2.0 : 1.0);
          a.hearts = Math.min(5, a.hearts + 0.5 * bondMult);
          this._spawnParticles(a.x, a.y - 0.4, '#ff7aa2', 5);
        }
      } else if (task.kind === 'collect_animal') {
        const a = this.state.animals.find((x) => x.id === task.animalId);
        if (a && a.hasProduce) {
          const adef = ANIMALS[a.type];
          a.hasProduce = false;
          const q = this._rollAnimalQuality(a);
          const double = def.trait?.effectKey === 'ranch_double' && Math.random() < def.trait.value;
          const qty = double ? 2 : 1;
          if (!this.addItem(adef.produceId, qty, q)) {
            this._enqueueShipping(adef.produceId, qty, q, 'ranch');
          }
          const val = this._getEffectiveSellPrice(adef.produceId, q) * qty;
          w.todayEarned = (w.todayEarned || 0) + val;
          w.totalEarned = (w.totalEarned || 0) + val;
          this._spawnFloatingText(a.x, a.y - 0.7, `+${qty} ${ITEMS[adef.produceId].name}`, '#ffe785');
        }
      } else if (task.kind === 'ranch_care') {
        const pay = (6 + def.stats.frm * 0.11) * eff;
        this._creditWorkerDirectGold(w, pay, `牧场照料 +${Math.round(pay)}G`);
      } else if (task.kind === 'collect_machine') {
        const obj = this.state.map.objects[task.key];
        if (obj?.readyItemId) {
          const outId = obj.readyItemId;
          const q = obj.readyQuality || 0;
          obj.readyItemId = null;
          obj.readyQuality = 0;
          const qty = def.trait?.effectKey === 'polymath' && Math.random() < 0.25 ? 2 : 1;
          if (!this.addItem(outId, qty, q)) {
            this._enqueueShipping(outId, qty, q, 'artisan');
          }
          this._spawnFloatingText(task.tx + 0.5, task.ty, `收货 ${ITEMS[outId].name}×${qty}`, '#ffe073');
        }
      } else if (task.kind === 'collect_building') {
        const b = this.state.buildings.find((x) => x.id === task.buildingId);
        if (b?.readyItemId) {
          const outId = b.readyItemId;
          const baseQty = b.readyQty || 1;
          b.readyItemId = null;
          b.readyQty = 0;
          const qty = def.trait?.effectKey === 'polymath' && Math.random() < 0.25 ? baseQty * 2 : baseQty;
          if (!this.addItem(outId, qty, 0)) {
            this._enqueueShipping(outId, qty, 0, 'artisan');
          }
          this._spawnFloatingText(b.tx + b.w * 0.5, b.ty, `出炉 ${ITEMS[outId].name}×${qty}`, '#ffe073');
        }
      } else if (task.kind === 'craft_service') {
        let pay = (8 + def.stats.crf * 0.14) * eff;
        if (def.trait?.effectKey === 'workshop_gold') pay *= 1 + def.trait.value;
        this._creditWorkerDirectGold(w, pay, `工坊手作 +${Math.round(pay)}G`);
      } else if (task.kind === 'tavern_service') {
        let pay = (9 + def.stats.biz * 0.15) * eff;
        if (def.trait?.effectKey === 'tavern_gold') pay *= 1 + def.trait.value;
        if (def.trait?.effectKey === 'mood_guard') pay *= 1.2;
        if (def.trait?.effectKey === 'global_morale') pay *= 1.3;
        if (def.trait?.effectKey === 'poet_wine') pay *= 1.5;
        this._creditWorkerDirectGold(w, pay, `茶酒营收 +${Math.round(pay)}G`);
      } else if (task.kind === 'hall_service') {
        const pay = (8 + def.stats.biz * 0.14) * eff;
        this._creditWorkerDirectGold(w, pay, `庄园统筹 +${Math.round(pay)}G`);
      }
    }

    // Stamina, mood, XP & occasional witty quip
    let stamCost = 7;
    if (def.trait?.effectKey === 'stamina_save') stamCost *= 0.85;
    if (this._hasCombo('grand_estate')) stamCost *= 0.75;
    w.stamina = Math.max(0, w.stamina - stamCost);
    w.mood = Math.max(25, w.mood - 1.5 * moodGuard);

    w.xp += 10;
    const xpNeed = w.level * 40;
    if (w.xp >= xpNeed && w.level < 10) {
      w.xp -= xpNeed;
      w.level += 1;
      w.bubbleText = `升级到 Lv.${w.level} 啦！`;
      w.bubbleTimer = 3.5;
    } else if (Math.random() < 0.24 && def.quips?.length) {
      w.bubbleText = pickRandom(def.quips);
      w.bubbleTimer = 3.6;
    }

    w.aiState = 'idle';
    w.workTimer = randRange(0.4, 1.0);
    w._task = null;
  }

  // ==========================================================================
  // Animals, Villagers & Artisan Processors Update
  // ==========================================================================

  _updateAnimals(dt) {
    for (const a of this.state.animals) {
      const def = ANIMALS[a.type];
      if (!def) continue;
      const d = dist(a.x, a.y, a.targetX, a.targetY);
      if (d > 0.15) {
        const step = Math.min(d, def.speed * dt);
        const nx = a.x + ((a.targetX - a.x) / d) * step;
        const ny = a.y + ((a.targetY - a.y) / d) * step;
        if (!this._isTileSolid(Math.floor(nx), Math.floor(ny))) {
          a.facing = this._facingFromDelta(nx - a.x, ny - a.y, a.facing);
          a.x = nx;
          a.y = ny;
          a.walkFrame = (a.walkFrame + dt * 5.5) % 4;
        } else {
          a.targetX = a.x;
          a.targetY = a.y;
          a.walkFrame = 0;
        }
      } else {
        a.walkFrame = 0;
        if (Math.random() < dt * 0.35) {
          const home = this.state.buildings.find((b) => b.id === a.buildingId);
          const cx = home ? home.tx + home.w * 0.5 : a.x;
          const cy = home ? home.ty + home.h + 1.4 : a.y;
          a.targetX = clamp(cx + randRange(-2.5, 2.5), 2.5, 19.2);
          a.targetY = clamp(cy + randRange(-1.5, 2.2), 7.5, 20.5);
        }
      }
    }
  }

  _updateVillagers(dt) {
    const hour = this.state.timeMinutes / 60;
    for (const rv of this.state.villagers) {
      const def = VILLAGER_MAP[rv.id];
      if (!def || !def.schedule?.length) continue;

      let activeStop = def.schedule[0];
      for (const stop of def.schedule) {
        if (hour >= stop.hour) activeStop = stop;
      }
      const tx = activeStop.tx + 0.5;
      const ty = activeStop.ty + 0.5;
      if (dist(rv.x, rv.y, tx, ty) > 0.2) {
        this._stepNpcToward(rv, tx, ty, 2.1, dt);
      } else {
        rv.facing = activeStop.facing || rv.facing;
        rv.walkFrame = 0;
      }
    }
  }

  _getWorkshopSpeedMult(isKeg = false) {
    let mult = 1.0;
    if (this._hasCombo('bakery_chain')) mult += 0.30;
    for (const w of this.state.workers) {
      if (w.station !== 'workshop') continue;
      const def = WORKER_MAP[w.workerId];
      mult += 0.15;
      if (def?.trait?.effectKey === 'workshop_speed') mult += def.trait.value;
      if (def?.trait?.effectKey === 'master_builder') mult += def.trait.value;
      if (isKeg && def?.trait?.effectKey === 'wine_master') mult += def.trait.value;
    }
    return mult;
  }

  _updateProcessors(gameDeltaMin) {
    const baseSpeed = this._getWorkshopSpeedMult(false);
    const kegSpeed = this._getWorkshopSpeedMult(true);

    for (const obj of Object.values(this.state.map.objects)) {
      if (!obj.processing) continue;
      const mult = obj.type === 'keg' ? kegSpeed : baseSpeed;
      obj.processing.remainingMin -= gameDeltaMin * mult;
      if (obj.processing.remainingMin <= 0) {
        obj.readyItemId = obj.processing.outputId;
        obj.readyQuality = obj.processing.inputQuality || 0;
        obj.processing = null;
      }
    }

    for (const b of this.state.buildings) {
      if (!b.processing) continue;
      b.processing.remainingMin -= gameDeltaMin * baseSpeed;
      if (b.processing.remainingMin <= 0) {
        b.readyItemId = b.processing.outputId;
        b.readyQty = b.processing.outputQty || 1;
        b.processing = null;
      }
    }
  }

  // ==========================================================================
  // Villagers, Bundles & Mail
  // ==========================================================================

  _hasVillagerPerk(villagerId) {
    const rv = this.state.villagers.find((v) => v.id === villagerId);
    const def = VILLAGER_MAP[villagerId];
    return !!rv && !!def?.perk && rv.hearts >= def.perk.minHearts;
  }

  talkToVillager(villagerId) {
    const def = VILLAGER_MAP[villagerId];
    const rv = this.state.villagers.find((v) => v.id === villagerId);
    if (!def || !rv) return null;

    if (!rv.talkedToday) {
      rv.talkedToday = true;
      const prevHearts = rv.hearts;
      rv.heartPoints = Math.min(500, rv.heartPoints + 20);
      rv.hearts = Math.floor(rv.heartPoints / 100);
      if (rv.hearts > prevHearts) {
        this._emit('sfx', 'heart');
        this._emit('toast', `与 ${def.name} 的好感度提升至 ♥${rv.hearts}！`, 'gold');
      }
      this._emit('stateChange', this.state);
    }

    const pool = rv.hearts >= 3 ? def.dialogues.high : rv.hearts >= 1 ? def.dialogues.mid : def.dialogues.low;
    const seasonLine = def.dialogues.season?.[this.state.season];
    const text = Math.random() < 0.35 && seasonLine ? seasonLine : pickRandom(pool) || pool[0];

    this._emit('sfx', 'dialogueBlip');
    return {
      villager: def,
      runtime: rv,
      text,
      hearts: rv.hearts,
    };
  }

  giftVillager(villagerId, invIndex) {
    const def = VILLAGER_MAP[villagerId];
    const rv = this.state.villagers.find((v) => v.id === villagerId);
    const slot = this.state.inventory[invIndex];
    if (!def || !rv || !slot) {
      return { ok: false, error: '请先选择要赠送的物品。', reaction: 'neutral', text: '请先选择要赠送的物品。', hearts: rv?.hearts || 0 };
    }
    const item = ITEMS[slot.itemId];
    if (!item || item.category === 'tool') {
      return { ok: false, error: '不能把随身农具送人哦！', reaction: 'neutral', text: '不能把随身农具送人哦！', hearts: rv.hearts };
    }
    if (rv.giftedToday) {
      return { ok: false, error: '今天已经送过礼物啦，明天再来看我吧！', reaction: 'neutral', text: '今天已经送过礼物啦，明天再来看我吧！', hearts: rv.hearts };
    }

    this._consumeFromSlot(invIndex, 1);
    rv.giftedToday = true;
    this.state.stats.giftsGiven += 1;

    let reaction = 'neutral';
    let pts = 18;
    let text = def.dialogues.giftNeutral;
    if (def.loves.includes(item.id)) {
      reaction = 'love';
      pts = 85;
      text = def.dialogues.giftLove;
    } else if (def.likes.includes(item.id)) {
      reaction = 'like';
      pts = 48;
      text = def.dialogues.giftLike;
    }

    const prevHearts = rv.hearts;
    rv.heartPoints = Math.min(500, rv.heartPoints + pts);
    rv.hearts = Math.floor(rv.heartPoints / 100);

    this._spawnParticles(rv.x, rv.y - 0.6, reaction === 'love' ? '#ff5983' : '#ffcf56', 8);
    this._emit('sfx', 'heart');
    if (rv.hearts > prevHearts) {
      this._emit('toast', `与 ${def.name} 的羁绊升至 ♥${rv.hearts}！${rv.hearts >= def.perk.minHearts ? ` 解锁【${def.perk.name}】！` : ''}`, 'gold');
    }
    this._emit('stateChange', this.state);

    return { ok: true, reaction, text, hearts: rv.hearts };
  }

  donateToBundle(bundleId, itemId) {
    const bundle = BUNDLES.find((b) => b.id === bundleId);
    const progress = this.state.bundles[bundleId];
    if (!bundle || !progress || progress.completed) {
      return { ok: false, completed: false };
    }

    const req = bundle.requirements.find((r) => r.itemId === itemId);
    if (!req) return { ok: false, completed: false };

    const already = progress.submitted[itemId] || 0;
    const needed = req.count - already;
    if (needed <= 0) return { ok: false, completed: false };

    const have = this.countItem(itemId);
    if (have <= 0) {
      this._emit('sfx', 'error');
      this._emit('toast', `背包里没有 ${ITEMS[itemId]?.name || itemId}！`, 'warn');
      return { ok: false, completed: false };
    }

    const give = Math.min(have, needed);
    this.removeItem(itemId, give);
    progress.submitted[itemId] = already + give;
    this._emit('sfx', 'harvest');

    const allDone = bundle.requirements.every((r) => (progress.submitted[r.itemId] || 0) >= r.count);
    let reward = null;
    if (allDone) {
      progress.completed = true;
      reward = bundle.reward;
      if (reward.gold) {
        this.state.gold += reward.gold;
        this.state.totalEarned += reward.gold;
      }
      if (Array.isArray(reward.items)) {
        for (const ri of reward.items) {
          this.addItem(ri.itemId, ri.count, 0);
        }
      }
      if (reward.unlock) {
        this.state.unlocks[reward.unlock] = true;
      }
      this._emit('sfx', 'levelUp');
      this._emit('toast', `✨ 完成【${bundle.name}】！获得 ${reward.label}`, 'gold');
    } else {
      this._emit('toast', `向【${bundle.name}】献上了 ${ITEMS[itemId].name} ×${give}！`, 'success');
    }

    this._emit('stateChange', this.state);
    this.save();
    return { ok: true, completed: allDone, reward };
  }

  claimMail(mailId) {
    const mail = this.state.mail.find((m) => m.id === mailId);
    if (!mail || mail.read) return false;
    mail.read = true;
    if (mail.rewardGold) {
      this.state.gold += mail.rewardGold;
      this.state.totalEarned += mail.rewardGold;
    }
    if (Array.isArray(mail.rewardItems)) {
      for (const ri of mail.rewardItems) {
        this.addItem(ri.itemId, ri.count, 0);
      }
    }
    this._emit('sfx', 'coin');
    this._emit('toast', `已领取信件「${mail.title}」的随信礼物！`, 'success');
    this._emit('stateChange', this.state);
    this.save();
    return true;
  }

  // ==========================================================================
  // Overnight Day Cycle & Shipping Summary
  // ==========================================================================

  _applyWeatherAutoWater() {
    if (!WEATHERS[this.state.weather]?.autoWater) return;
    for (const s of Object.values(this.state.map.soil)) {
      if (s.tilled) s.watered = true;
    }
  }

  sleepAndAdvanceDay(passedOut = false) {
    if (this.state.pendingOvernightSummary) return null;

    this._resetFishing();
    this.state.placement = null;
    this.state.player.moveTarget = null;

    const finishingDay = this.state.day;
    const finishingSeason = this.state.season;
    const finishingYear = this.state.year;

    // 1. Settle Shipping Bin
    let shipMult = 1.0;
    if (this._hasActiveWorkerTrait('ship_bonus')) shipMult += 0.08;
    if (this._hasActiveWorkerTrait('grand_strategy')) shipMult += 0.12;

    const categories = {
      farming: 0,
      fishing: 0,
      foraging: 0,
      ranch: 0,
      artisan: 0,
      worker: this.state.dayEarnings.worker || 0,
    };

    const summaryItems = [];
    let shippingPayout = 0;

    for (const entry of this.state.shippingBin) {
      const unitPrice = Math.round(entry.unitPrice * shipMult);
      const lineTotal = unitPrice * entry.count;
      shippingPayout += lineTotal;
      const cat = categories[entry.category] !== undefined ? entry.category : 'farming';
      categories[cat] += lineTotal;
      summaryItems.push({
        itemId: entry.itemId,
        name: ITEMS[entry.itemId]?.name || entry.itemId,
        count: entry.count,
        quality: entry.quality || 0,
        unitPrice,
        total: lineTotal,
        category: cat,
      });
    }

    if (shippingPayout > 0) {
      this.state.gold += shippingPayout;
      this.state.totalEarned += shippingPayout;
    }

    const helperNotes = [];
    if (passedOut) {
      helperNotes.push('昨晚熬到午夜犯困，今早体力恢复至 75%。');
    }
    if (categories.worker > 0) {
      helperNotes.push(`在岗打工人白天已为你实时创收 ${categories.worker}G！`);
    }
    if (shipMult > 1.0 && shippingPayout > 0) {
      helperNotes.push(`议事厅名士调度加成生效，出货箱结算额外 +${Math.round((shipMult - 1) * 100)}%！`);
    }

    // 2. Advance Calendar & Weather
    let nextDay = this.state.day + 1;
    let nextSeasonIdx = this.state.seasonIndex;
    let nextYear = this.state.year;
    let seasonChanged = false;

    if (nextDay > DAYS_PER_SEASON) {
      nextDay = 1;
      nextSeasonIdx = (nextSeasonIdx + 1) % SEASONS.length;
      seasonChanged = true;
      if (nextSeasonIdx === 0) nextYear += 1;
    }

    const nextSeason = SEASONS[nextSeasonIdx];
    let nextWeather = this.state.tomorrowWeather || rollWeatherForSeason(nextSeason);
    if (seasonChanged && !(SEASON_META[nextSeason]?.weatherWeights?.[nextWeather] > 0)) {
      nextWeather = rollWeatherForSeason(nextSeason);
    }
    const afterTomorrowSeason = nextDay === DAYS_PER_SEASON
      ? SEASONS[(nextSeasonIdx + 1) % SEASONS.length]
      : nextSeason;
    const afterTomorrowWeather = rollWeatherForSeason(afterTomorrowSeason);

    this.state.day = nextDay;
    this.state.seasonIndex = nextSeasonIdx;
    this.state.season = nextSeason;
    this.state.year = nextYear;
    this.state.weather = nextWeather;
    this.state.tomorrowWeather = afterTomorrowWeather;
    this.state.timeMinutes = DAY_START_MIN;
    this.state.stats.daysPlayed += 1;
    this._drowsyWarnedToday = false;

    // 3. Overnight Crop Growth (watered crops grow!)
    let witheredCount = 0;
    const hasSpringBlessing = !!this.state.unlocks.spring_blessing;
    const hasShennong = this._hasActiveWorkerTrait('divine_harvest');

    for (const s of Object.values(this.state.map.soil)) {
      if (s.crop) {
        const cropDef = CROPS[s.crop.cropId];
        if (seasonChanged && cropDef && !cropDef.seasons.includes(nextSeason)) {
          s.crop = null;
          witheredCount += 1;
        } else if (s.watered && cropDef) {
          if (s.crop.regrowTimer > 0) {
            s.crop.regrowTimer -= 1;
            if (s.crop.regrowTimer <= 0) {
              s.crop.mature = true;
              s.crop.stage = 3;
            }
          } else if (!s.crop.mature) {
            let growth = 1;
            if ((hasSpringBlessing || hasShennong) && Math.random() < 0.35) {
              growth += 1;
            }
            s.crop.daysGrown += growth;
            if (s.crop.daysGrown >= cropDef.days) {
              s.crop.mature = true;
              s.crop.stage = 3;
            } else {
              s.crop.stage = clamp(Math.floor((s.crop.daysGrown / cropDef.days) * 3), 0, 2);
            }
          }
        }
      }
      s.watered = false;
    }

    if (seasonChanged) {
      helperNotes.push(
        `新季节【${SEASON_META[nextSeason].fullName}】到来！${witheredCount > 0 ? `${witheredCount} 格过季作物已自然枯萎。` : '快去种子铺挑选当季新品吧！'}`
      );
    }
    if (hasShennong) {
      helperNotes.push('神农氏清晨赐福，农田生机盎然、金星品质概率大幅提升！');
    }

    // 4. Morning Auto-Watering (Rain/Storm + Sprinklers)
    if (WEATHERS[nextWeather]?.autoWater) {
      this._applyWeatherAutoWater();
      helperNotes.push(`今日天气为【${WEATHERS[nextWeather].name}】，所有耕地已自动浇透！`);
    } else {
      let sprinklerCount = 0;
      for (const [k, obj] of Object.entries(this.state.map.objects)) {
        const mdef = MACHINES[obj.type];
        if (!mdef || mdef.kind !== 'sprinkler') continue;
        const { tx, ty } = parseTileKey(k);
        for (const [ox, oy] of mdef.waterOffsets) {
          const s = this.state.map.soil[tileKey(tx + ox, ty + oy)];
          if (s && s.tilled && !s.watered) {
            s.watered = true;
            sprinklerCount += 1;
          }
        }
      }
      if (sprinklerCount > 0) {
        helperNotes.push(`洒水器清晨自动浇灌了 ${sprinklerCount} 格农田！`);
      }
    }

    // 5. Villager >= 3 Hearts Morning Helper Perks
    if (this._hasVillagerPerk('lu_carpenter')) {
      this.addItem('wood', 8, 0);
      helperNotes.push('老木匠鲁叔清晨送来了 8 份木材！');
    }
    if (this._hasVillagerPerk('mo_smith')) {
      this.addItem('stone', 6, 0);
      helperNotes.push('铁匠莫师傅清晨送来了 6 份石料！');
    }
    if (this._hasVillagerPerk('aqing_seeds')) {
      let wateredByAqing = 0;
      for (const s of Object.values(this.state.map.soil)) {
        if (s.tilled && s.crop && !s.watered && wateredByAqing < 6) {
          s.watered = true;
          wateredByAqing += 1;
        }
      }
      if (wateredByAqing > 0) {
        helperNotes.push(`种子铺阿青顺路帮你浇灌了 ${wateredByAqing} 格农田！`);
      }
    }
    if (this._hasVillagerPerk('jiang_fisher') && Math.random() < 0.45) {
      const giftFish = this._pickSeasonalFish();
      this.addItem(giftFish.id, 1, 1);
      helperNotes.push(`渔夫姜伯清晨送来了一条新鲜的银星${giftFish.name}！`);
    }
    if (this._hasVillagerPerk('tao_scholar')) {
      this._grantFarmingXp(15);
      helperNotes.push('农学家陶先生分享了农艺笔记（+15 农耕经验）！');
    }
    if (this._hasVillagerPerk('su_baker')) {
      if (Math.random() < 0.45) {
        const snack = Math.random() < 0.5 ? 'flour' : 'wild_berry';
        this.addItem(snack, 1, 0);
        helperNotes.push(`烘焙师苏姨清晨送来了暖心早餐与 1 份${ITEMS[snack].name}（今日体力上限 +20）！`);
      } else {
        helperNotes.push('烘焙师苏姨为你准备了暖心早餐（今日体力上限 +20）！');
      }
    }

    // 6. Overnight Animals, Processors, Workers, Villagers & Forage Respawn
    for (const a of this.state.animals) {
      a.pettedToday = false;
      a.daysSinceProduce = (a.daysSinceProduce || 0) + 1;
      const adef = ANIMALS[a.type];
      if (adef && a.daysSinceProduce >= adef.produceDays) {
        a.hasProduce = true;
        a.daysSinceProduce = 0;
      }
    }

    // Advance overnight machine/building processing by 6 hours
    this._updateProcessors(360);

    const hasDorm = this.state.buildings.some((b) => b.type === 'dormitory');
    for (const w of this.state.workers) {
      w.stamina = w.maxStamina;
      w.mood = Math.min(100, w.mood + (hasDorm ? 40 : 25));
      w.todayEarned = 0;
      w.aiState = 'idle';
      w.workTimer = randRange(0.5, 1.5);
    }

    for (const rv of this.state.villagers) {
      rv.talkedToday = false;
      rv.giftedToday = false;
      const def = VILLAGER_MAP[rv.id];
      const first = def?.schedule?.[0];
      if (first) {
        rv.x = first.tx + 0.5;
        rv.y = first.ty + 0.5;
        rv.facing = first.facing || 'down';
      }
    }

    this._respawnDailyForage(nextSeason);

    // 7. Reset Player Morning Energy & Position
    const baseEnergy =
      BASE_MAX_ENERGY +
      (this.state.player.skills.farmingLevel - 1) * 5 +
      (this._hasVillagerPerk('su_baker') ? 20 : 0);
    this.state.player.maxEnergy = baseEnergy;
    this.state.player.energy = passedOut ? Math.round(baseEnergy * 0.75) : baseEnergy;
    const spawn = this.state.map.playerSpawn || { tx: 6, ty: 6, facing: 'down' };
    this.state.player.x = spawn.tx + 0.5;
    this.state.player.y = spawn.ty + 0.5;
    this.state.player.facing = 'down';

    // 8. Clear Shipping Bin & Daily Earnings, Open Overnight Summary Modal
    this.state.shippingBin = [];
    this.state.dayEarnings = {
      farming: 0,
      fishing: 0,
      foraging: 0,
      ranch: 0,
      artisan: 0,
      worker: 0,
      other: 0,
    };

    const summary = {
      day: finishingDay,
      season: finishingSeason,
      year: finishingYear,
      categories,
      items: summaryItems,
      shippingGold: shippingPayout,
      totalGold: shippingPayout + categories.worker,
      tomorrowWeather: nextWeather,
      helperNotes,
    };

    this.state.pendingOvernightSummary = summary;
    this._emit('sfx', shippingPayout > 0 ? 'coin' : 'uiClick');
    this._emit('openModal', 'shipping_summary', summary);
    this._emit('stateChange', this.state);
    this.save();
    return summary;
  }

  _respawnDailyForage(season) {
    const existingForage = Object.values(this.state.map.objects).filter((o) => o.type === 'forage').length;
    if (existingForage >= 6) return;

    const seasonalForage = Object.values(FORAGEABLES).filter((f) => f.seasons.includes(season));
    if (seasonalForage.length === 0) return;

    const spots = [...(this.state.map.forageSpawns || [])];
    let spawned = 0;
    const targetSpawn = Math.min(3, 6 - existingForage);

    while (spots.length > 0 && spawned < targetSpawn) {
      const idx = Math.floor(Math.random() * spots.length);
      const [fx, fy] = spots.splice(idx, 1)[0];
      const k = tileKey(fx, fy);
      if (
        !this.state.map.objects[k] &&
        !this.state.map.soil[k] &&
        !this._findBuildingAt(fx, fy) &&
        !this._findStaticStructureAt(fx, fy, false)
      ) {
        const picked = pickRandom(seasonalForage);
        this.state.map.objects[k] = { type: 'forage', itemId: picked.id };
        spawned += 1;
      }
    }
  }

  confirmNewDay() {
    if (!this.state.pendingOvernightSummary) return;
    this.state.pendingOvernightSummary = null;
    this._emit('dayStart', {
      day: this.state.day,
      season: this.state.season,
      year: this.state.year,
      weather: this.state.weather,
    });
    this._emit('stateChange', this.state);
    this.save();
  }

  // ==========================================================================
  // Inventory Helpers
  // ==========================================================================

  addItem(itemId, count = 1, quality = 0) {
    const item = ITEMS[itemId];
    const qty = Math.floor(Number(count) || 0);
    if (!item || qty <= 0) return false;
    const q = item.stackable ? clamp(Math.floor(Number(quality) || 0), 0, 2) : 0;

    if (item.stackable) {
      for (let i = 0; i < INVENTORY_SIZE; i++) {
        const slot = this.state.inventory[i];
        if (slot && slot.itemId === itemId && (slot.quality || 0) === q) {
          slot.count += qty;
          return true;
        }
      }
    }

    for (let i = 0; i < INVENTORY_SIZE; i++) {
      if (!this.state.inventory[i]) {
        this.state.inventory[i] = { itemId, count: qty, quality: q };
        return true;
      }
    }

    return false;
  }

  _consumeFromSlot(slotIndex, count = 1) {
    const slot = this.state.inventory[slotIndex];
    if (!slot) return false;
    slot.count -= count;
    if (slot.count <= 0) {
      this.state.inventory[slotIndex] = null;
    }
    return true;
  }

  removeItem(itemId, count = 1) {
    const qty = Math.floor(Number(count) || 0);
    if (qty <= 0) return true;
    if (this.countItem(itemId) < qty) return false;

    let remaining = qty;
    // Consume lower-quality stacks first so player keeps Gold stars!
    for (const targetQ of [0, 1, 2]) {
      for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
        const slot = this.state.inventory[i];
        if (slot && slot.itemId === itemId && (slot.quality || 0) === targetQ) {
          const take = Math.min(slot.count, remaining);
          slot.count -= take;
          remaining -= take;
          if (slot.count <= 0) this.state.inventory[i] = null;
        }
      }
    }
    return remaining === 0;
  }

  countItem(itemId) {
    let total = 0;
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      const slot = this.state.inventory[i];
      if (slot && slot.itemId === itemId) total += slot.count;
    }
    return total;
  }

  swapInventorySlots(idxA, idxB) {
    if (idxA < 0 || idxA >= INVENTORY_SIZE || idxB < 0 || idxB >= INVENTORY_SIZE || idxA === idxB) {
      return false;
    }
    const tmp = this.state.inventory[idxA];
    this.state.inventory[idxA] = this.state.inventory[idxB];
    this.state.inventory[idxB] = tmp;
    this._emit('sfx', 'uiClick');
    this._emit('stateChange', this.state);
    return true;
  }
}
