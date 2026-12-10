# 星谷庄园物语 — Cross-Module Architecture & API Contracts

> **Vision**: Stardew Valley-grade living pixel valley & farming RPG **×** Manor Lord Worker Gacha & Dispatch.
> All 5 modules (`core/`, `art/`, `game/`, `render/`, `ui/` + `audio/` + `main.js`) MUST strictly follow these exact import paths, exports, data shapes, and method signatures.

---

## 1. Directory & Ownership Map

```text
works/manor/
├── core/
│   ├── config.js         (@architect) Constants, crops, fish, items, buildings, combos, 28 gacha workers, 4 packs, 6 villagers, 4 bundles
│   ├── mapGen.js         (@architect) createInitialMap(), tileKey(), parseTileKey(), inBounds()
│   └── contracts.md      (@architect) This contract specification
├── art/
│   ├── palette.js        (@art)       4-season warm Stardew color ramps & pixel shading helpers
│   └── spriteAtlas.js    (@art)       Exported class SpriteAtlas (tiles, crops, buildings, objects, characters, animals, icons, portraits, pack art)
├── game/
│   ├── state.js          (@engine)    createInitialState(), serializeState(), deserializeState()
│   └── engine.js         (@engine)    Exported class ManorEngine (simulation, farming, fishing, ranching, gacha, worker AI, day cycle)
├── render/
│   └── worldRenderer.js  (@renderer)  Exported class WorldRenderer (camera, Y-sort, day/night lighting, weather, particles, fishing bar)
├── audio/
│   └── soundEngine.js    (@ui-audio)  Exported class SoundEngine (4 seasonal BGM melodies, rain ambience, tactile & gacha SFX)
├── ui/
│   └── hud.js            (@ui-audio)  Exported class ManorHUD (Stardew clock, hotbar, energy bar, gacha/roster/shop/carpenter/dialogue/bundles/shipping modals)
├── index.html            (@ui-audio)  Entry HTML
├── style.css             (@ui-audio)  Warm Stardew oak-and-parchment styling
└── main.js               (@ui-audio)  Bootstrap wiring + window.__manor test hook
```

---

## 2. Core Data Exports (`core/config.js` & `core/mapGen.js`)

### `core/config.js`
- **Constants**: `MAP_W = 36`, `MAP_H = 24`, `TILE = 32`, `DAYS_PER_SEASON = 14`, `DAY_START_MIN = 360`, `DAY_DROWSY_MIN = 1320`, `DAY_END_MIN = 1440`, `GAME_MIN_PER_REAL_SEC = 4.0`, `HOTBAR_SIZE = 9`, `INVENTORY_SIZE = 27`, `BASE_MAX_ENERGY = 120`, `STARTER_GOLD = 520`, `BASE_WORKER_CAP = 5`, `SAVE_KEY = 'vibe_manor_stardew_v2'`.
- **Seasons & Weather**: `WEEKDAYS`, `SEASONS`, `SEASON_META`, `WEATHERS`, `TILE_TYPE`, `QUALITY`.
- **Tools**: `TOOL_TIERS` (tiers `0..3`), `TOOLS` (`hoe`, `watering_can`, `scythe`, `axe`, `pickaxe`, `fishing_rod`).
- **Farming / World Items**:
  - `CROPS` (14 crops: `parsnip`, `tulip`, `cauliflower`, `strawberry`, `blueberry`, `melon`, `corn`, `starfruit`, `sweet_yam`, `grape`, `cranberry`, `pumpkin`, `winter_root`, `crystal_fruit`). Seed item IDs are `seed_<cropId>`.
  - `FISH` (8 fish: `carp`, `sunfish`, `trout`, `catfish`, `bass`, `salmon`, `ice_perch`, `golden_koi`).
  - `RESOURCES` (`wood`, `stone`, `fiber`), `FORAGEABLES` (`wild_berry`, `daffodil`, `mushroom`, `winter_holly`), `ANIMAL_PRODUCTS` (`egg`, `milk`, `wool`), `ARTISAN_GOODS` (`wine`, `jam`, `cheese`, `mayo`, `flour`, `artisan_bread`).
  - `MACHINES` (`sprinkler`, `quality_sprinkler`, `scarecrow`, `lantern`, `keg`, `preserves_jar`, `cheese_press`).
  - `ITEMS`: unified map containing EVERY tool, seed, crop, fish, resource, forageable, animal product, artisan good, and placeable machine by `id`.
- **Buildings & Animals**:
  - `BUILDINGS` (9 farm/manor buildings: `coop`, `barn`, `windmill`, `bakery`, `well`, `silo`, `dormitory`, `coffee_house`, `manor_hall`).
  - `BUILDING_COMBOS` (5 adjacency combos with `{ id, name, types: [a, b], range, effect, desc }`).
  - `ANIMALS` (`chicken`, `cow`, `sheep`).
- **Worker Gacha & Dispatch**:
  - `RARITY_ORDER = ['N', 'R', 'SR', 'SSR', 'UR']`, `RARITIES`, `GACHA_PITY`, `WORK_STATIONS` (`farm`, `fishing`, `ranch`, `workshop`, `tavern`, `hall`).
  - `PACKS` (4 packs: `meadow_pack`, `harvest_five_pack`, `artisan_seal_pack`, `legend_crest_pack`) & `PACK_MAP`.
  - `WORKERS` (28 original/public-domain workers) & `WORKER_MAP`.
- **Villagers & Bundles**:
  - `VILLAGERS` (6 valley villagers) & `VILLAGER_MAP`.
  - `BUNDLES` (4 Valley Restoration Community Bundles).
- **Helpers**: `getSeasonalSeeds(season)`, `getItemSellPrice(itemId, quality = 0, unlocks = null)`, `formatGameTime(minutes)`.

### `core/mapGen.js`
- `tileKey(tx, ty)` -> `"tx,ty"`
- `parseTileKey(key)` -> `{ tx, ty }`
- `inBounds(tx, ty)` -> `boolean`
- `createInitialMap()` -> `{ width, height, ground, variant, soil, objects, staticStructures, forageSpawns, zones, playerSpawn }`
  - `staticStructures` types: `'farmhouse'`, `'mailbox'`, `'shipping_bin'`, `'seed_shop'`, `'carpenter_shop'`, `'community_shrine'`, `'village_well'`, `'recruitment_tavern'`, `'blacksmith_stall'`.

---

## 3. Art Module (`art/spriteAtlas.js`)

Export: `export class SpriteAtlas`

```js
class SpriteAtlas {
  constructor()

  // Switch active season palette & invalidate/rebuild cached season tiles if needed
  setSeason(season)

  // Ground terrain tile (32x32 at canvas coords x, y)
  // soilState: null | { tilled: boolean, watered: boolean }
  drawTile(ctx, tileType, x, y, variant, season, animTime, soilState = null)

  // Crop at tile pixel origin (x, y). stage: 0..3 (3 = mature). mature: boolean (adds sparkle)
  drawCrop(ctx, cropId, stage, x, y, animTime, mature = false)

  // Multi-tile building or static landmark.
  // type: any staticStructures[].type OR any BUILDINGS key
  // x, y: top-left pixel coords; w, h: footprint in tiles
  // opts: { isNight?: boolean, lidOpen?: boolean, working?: boolean, readyItemId?: string|null, sailAngle?: number }
  drawBuilding(ctx, type, x, y, w, h, season, animTime, opts = {})

  // Single-tile object on map (at pixel origin x, y).
  // obj: { type: 'tree'|'weed'|'twig'|'rock'|'stump'|'fence'|'forage'|'lantern'|'sprinkler'|'quality_sprinkler'|'scarecrow'|'keg'|'preserves_jar'|'cheese_press',
  //        variant?, itemId?, processing?, readyItemId?, hp?, maxHp? }
  // opts: { isNight?: boolean, canopyAlpha?: number, shakeX?: number }
  drawObject(ctx, obj, x, y, season, animTime, opts = {})

  // Playable Farmer, Villager, or Gacha Worker.
  // spec: { isPlayer?: true } OR a VILLAGERS entry OR a WORKERS entry
  // x, y: feet-center pixel position in world space!
  // facing: 'down'|'up'|'left'|'right', walkFrame: number (0..3)
  // opts: { swingingTool?: string|null, swingProgress?: number (0..1), toolTier?: number,
  //         heldItemId?: string|null, isWorking?: boolean, isResting?: boolean, rarity?: string }
  drawCharacter(ctx, spec, x, y, facing, walkFrame, animTime, opts = {})

  // Ranch animal ('chicken'|'cow'|'sheep'). x, y: feet-center pixel position
  // opts: { happy?: boolean, hasProduce?: boolean }
  drawAnimal(ctx, type, x, y, facing, walkFrame, animTime, opts = {})

  // Crisp pixel item icon (any ITEMS key) drawn into box (x, y, size, size)
  // opts: { quality?: 0|1|2, toolTier?: number }
  drawItemIcon(ctx, itemId, x, y, size, opts = {})

  // Cached crisp data URL (32x32) for DOM Hotbar, Shop, Inventory, Bundles, Shipping Ledger
  getItemIconUrl(itemId, toolTier = 0)

  // Cached crisp 48x48 pixel portrait data URL for DOM Dialogue, Gacha Cards, Roster, Codex
  // kind: 'worker' | 'villager' | 'player'
  getPortraitUrl(entityId, kind = 'worker')

  // Direct canvas draw for 48x48 portrait
  drawPortrait(ctx, entityId, kind, x, y, size)

  // Wax-sealed parchment recruitment pack art for Gacha modal
  drawPackArt(ctx, packId, x, y, w, h)
  getPackArtUrl(packId)
}
```

> **Coordinate Convention**:
> - `drawTile`, `drawCrop`, `drawBuilding`, `drawObject` take **top-left tile pixel coordinates** `(tx * TILE, ty * TILE)`.
> - `drawCharacter` and `drawAnimal` take **feet-center world pixel coordinates** `(entity.x * TILE, entity.y * TILE)` so Y-sorting by `entity.y` aligns naturally with tile rows!
> - All offscreen canvases & draw paths MUST enforce `ctx.imageSmoothingEnabled = false`.

---

## 4. State & Simulation Engine (`game/state.js` & `game/engine.js`)

### `game/state.js`
Exports:
- `createInitialState()` -> complete fresh game state object
- `serializeState(state)` -> JSON-safe plain object
- `deserializeState(raw)` -> validated & migrated state object (or `null` if invalid)

### Exact `engine.state` Shape
```js
{
  version: 2,
  day: 1,                     // 1..14
  seasonIndex: 0,             // 0..3
  season: 'spring',           // 'spring'|'summer'|'autumn'|'winter'
  year: 1,
  timeMinutes: 360,           // 360 (6:00 AM) .. 1440 (12:00 AM)
  weather: 'sunny',           // 'sunny'|'windy'|'rain'|'storm'|'snow'
  tomorrowWeather: 'sunny',
  paused: false,
  timeScale: 1,               // 1 or 2

  gold: 520,
  totalEarned: 0,
  dayEarnings: {
    farming: 0, fishing: 0, foraging: 0, ranch: 0, artisan: 0, worker: 0, other: 0
  },
  stats: {
    cropsHarvested: 0, fishCaught: 0, packsOpened: 0,
    buildingsBuilt: 0, daysPlayed: 1, giftsGiven: 0
  },

  player: {
    x: 6.5, y: 6.5,           // in tile units (feet center)
    vx: 0, vy: 0,
    facing: 'down',           // 'down'|'up'|'left'|'right'
    walkFrame: 0,
    energy: 120,
    maxEnergy: 120,
    selectedSlot: 0,          // 0..8
    toolTiers: {
      hoe: 0, watering_can: 0, scythe: 0, axe: 0, pickaxe: 0, fishing_rod: 0
    },
    waterLevel: 24,
    waterMax: 24,
    actionTimer: 0,           // >0 while swinging tool
    actionDuration: 0.28,
    actionTool: null,
    actionTarget: null,       // { tx, ty }
    moveTarget: null,         // { x, y, onArrive?: function|null }
    skills: {
      farmingXp: 0, farmingLevel: 1,
      fishingXp: 0, fishingLevel: 1
    }
  },

  // Length INVENTORY_SIZE (27). Slots 0..8 are Hotbar.
  // Starter hotbar: [hoe, watering_can, scythe, axe, pickaxe, fishing_rod, seed_parsnip x10, wild_berry x3, null]
  inventory: [
    // null | { itemId: string, count: number, quality: 0|1|2 }
  ],

  map: {
    width: 36, height: 24,
    ground: [...],
    variant: [...],
    soil: {
      // "tx,ty": { tilled: true, watered: false, crop: null | { cropId, daysGrown, stage, regrowTimer, mature } }
    },
    objects: {
      // "tx,ty": { type, variant?, hp?, maxHp?, choppable?, permanent?, itemId?,
      //            lightRadius?, processing?: { inputId, outputId, remainingMin, totalMin } | null,
      //            readyItemId?: string | null, readyQuality?: number }
    },
    staticStructures: [...],
    forageSpawns: [...],
    zones: {...},
    playerSpawn: { tx: 6, ty: 6, facing: 'down' }
  },

  // Player-built buildings from Carpenter
  buildings: [
    // { id, type, tx, ty, w, h, processing?: { inputId, outputId, outputQty, remainingMin, totalMin } | null,
    //   readyItemId?: string | null, readyQty?: number }
  ],

  animals: [
    // { id, type: 'chicken'|'cow'|'sheep', name, buildingId, x, y, targetX, targetY,
    //   facing, walkFrame, hearts, pettedToday, daysSinceProduce, hasProduce }
  ],

  shippingBin: [
    // { itemId, count, quality, unitPrice, category }
  ],
  pendingOvernightSummary: null,
  // When sleeping: { day, season, year, categories: { farming, fishing, foraging, ranch, artisan, worker },
  //                  items: [...], totalGold, tomorrowWeather, helperNotes: [string] }

  villagers: [
    // { id, x, y, facing, walkFrame, hearts (0..5), heartPoints (0..500), talkedToday, giftedToday }
  ],

  // Worker Gacha & Dispatch State
  gacha: {
    pitySR: 0,
    pitySSR: 0,
    totalPulls: 0,
    legacyPoints: 0,
    codex: {
      // [workerId]: { obtained: true, count: number, maxStars: number }
    }
  },
  // Starter worker: 1 free N worker (阿明) already recruited & assigned to 'farm' so player sees workers alive from minute 1!
  workers: [
    // { uid, workerId, stars (1..5), level, xp,
    //   station: 'farm'|'fishing'|'ranch'|'workshop'|'tavern'|'hall'|'idle',
    //   stamina (0..100), maxStamina (100), mood (0..100),
    //   x, y, targetX, targetY, facing, walkFrame,
    //   aiState: 'walking'|'working'|'resting'|'idle',
    //   workTimer, bubbleText, bubbleTimer, totalEarned, todayEarned }
  ],
  activeCombos: [],           // array of active BUILDING_COMBOS ids

  // Interactive Fishing Mini-Game State (read by WorldRenderer!)
  fishing: {
    phase: 'idle',            // 'idle'|'casting'|'waiting'|'bite'|'reeling'
    bobberX: 0, bobberY: 0,   // world tile coords
    waitTimer: 0,
    biteTimer: 0,
    fishId: null,
    fishPos: 0.5,             // 0 (bottom) .. 1 (top)
    fishVel: 0,
    fishTarget: 0.5,
    fishTimer: 0,
    barPos: 0.35,             // bottom edge of green catch bar (0 .. 1 - barSize)
    barVel: 0,
    barSize: 0.26,            // fraction of bar height
    progress: 0.25,           // 0..1 (1 = caught, 0 = escaped)
    reelingInput: false
  },

  // Placement mode ghost (read by WorldRenderer!)
  placement: null,            // null | { kind: 'building'|'machine', id, w, h, invSlot?: number }

  bundles: {
    // [bundleId]: { submitted: { [itemId]: count }, completed: boolean }
  },
  unlocks: {},                // { spring_blessing, water_blessing, artisan_blessing, valley_festival }

  mail: [
    // { id, from, title, body, rewardGold?, rewardItems?, read: boolean }
  ],

  // Transient Visual FX (read by WorldRenderer, updated by ManorEngine.update)
  fx: {
    particles: [],            // { x, y, vx, vy, color, size, life, maxLife, gravity }
    floatingTexts: [],        // { x, y, text, color, life, maxLife }
    flyingItems: [],          // { itemId, startX, startY, x, y, t, duration }
    shakes: {}                // { "tx,ty": timer }
  }
}
```

### `game/engine.js` — `export class ManorEngine`
```js
class ManorEngine {
  constructor()
  // Properties: this.state

  // Event Bus
  on(event, listener)         // Events: 'sfx', 'toast', 'openModal', 'stateChange', 'dayStart'
  off(event, listener)

  // Simulation Loop
  update(dt)                  // Clamps dt <= 0.05; updates clock, player, fishing, workers, animals, villagers, machines, fx
  save()
  load()
  resetSave()

  // Input & Player Actions
  setMoveInput(dx, dy)        // Keyboard / touch virtual D-pad direction vector
  selectHotbar(index)         // 0..8
  cycleHotbar(delta)          // mousewheel +/-1
  useSelectedTool(tx?, ty?)   // Space / Left-Click action
  interactAt(tx?, ty?)        // E / Right-Click context interaction (harvest, pet, talk, shop, machine, ship, sleep, tavern)
  handleWorldClick(tx, ty, button = 0) // Click-to-interact if adjacent or click-to-walk + interact
  setFishingInput(holding)    // Hold Space/Mouse during fishing mini-game
  eatSelectedItem()           // Eat edible held item to restore energy
  cancelPlacement()

  // Shops, Farming & Buildings
  buySeed(cropId, qty = 1)
  sellItem(invIndex, qty = 1)
  shipItem(invIndex, qty = 1)
  upgradeTool(toolId)
  startBuildPlacement(buildingId)
  startMachinePlacement(machineId, invSlot = -1)
  canPlaceAt(kind, id, tx, ty) // Returns { ok, reason?, previewCombos?: string[] }
  confirmPlacement(tx, ty)
  buyMachine(machineId)       // Buys machine into inventory (or starts placement)
  buyAnimal(animalId)

  // Worker Gacha & Dispatch (Core Pillar!)
  openPack(packId)            // -> { ok, error?, results: [{ workerId, rarity, isNew, isStarUp, newStars, isMaxDup, refundGold, uid }] }
  assignWorker(uid, station)  // station: 'farm'|'fishing'|'ranch'|'workshop'|'tavern'|'hall'|'idle'
  autoAssignWorkers()         // Smart-assigns workers to best stations up to worker cap
  retireWorker(uid)           // Modest pension (< pack cost) + permanent Legacy Bonus (exploit-free!)
  getWorkerCap()              // BASE_WORKER_CAP + dormitory/manor_hall bonuses
  getActiveWorkerCount()      // Workers with station !== 'idle'
  getActiveCombos()           // Returns array of active BUILDING_COMBOS objects
  getWorkerEfficiency(worker) // Numeric multiplier factoring rarity, stars, mood, combos, traits

  // Villagers, Bundles, Mail & Day Cycle
  talkToVillager(villagerId)  // -> { villager, runtime, text, hearts }
  giftVillager(villagerId, invIndex) // -> { ok, reaction: 'love'|'like'|'neutral', text, hearts }
  donateToBundle(bundleId, itemId)   // -> { ok, completed, reward? }
  claimMail(mailId)
  sleepAndAdvanceDay()        // Processes overnight growth, animals, helpers, shipping bin -> opens 'shipping_summary'
  confirmNewDay()             // Closes overnight summary & begins fresh morning
  togglePause()
  setTimeScale(scale)

  // Inventory Helpers
  addItem(itemId, count = 1, quality = 0)
  removeItem(itemId, count = 1)
  countItem(itemId)
  getSelectedItem()
  getTargetTile()             // { tx, ty } directly in front of player (or hovered adjacent tile)
}
```

---

## 5. World Renderer (`render/worldRenderer.js`)

Export: `export class WorldRenderer`

```js
class WorldRenderer {
  constructor(canvas, engine, atlas)
  resize()
  render(nowSec, dt)
  screenToTile(clientX, clientY)  // -> { tx, ty, worldX, worldY }
  setZoom(zoom)                   // Clamped 1.25 .. 3.0 (desktop default ~2.0)
  adjustZoom(delta)
  centerOnPlayer(instant = false)
  setHoveredTile(tx, ty)          // Tile cursor highlight & placement ghost target
}
```

### Rendering Responsibilities
1. `ctx.imageSmoothingEnabled = false` on main canvas and all offscreen buffers.
2. Viewport tile culling (`minTx..maxTx, minTy..maxTy`).
3. Layer order:
   - Ground tiles + animated water + tilled/watered soil + rain puddles.
   - Placement ghost (green/red tiles + sprinkler water-offset preview + golden combo link lines to synergistic buildings!) OR subtle golden tile cursor on target tile.
   - Strictly Y-sorted entities: crops, objects (with hit shake), buildings (with windmill sail rotation, night window glow, ready-item bubble), animals (with produce/heart bubble), villagers (with talk/heart cue), **gacha workers** (with rarity-colored name tag, SSR/UR sparkle aura, working/resting/speech bubble!), playable farmer (with tool swing & held item).
   - Overhead tree canopy translucency when player walks behind tree.
   - Seasonal ambient particles (Spring petals, Summer sunbeams/night fireflies, Autumn leaves, Winter snow, Rain/Storm streaks & splash rings, ambient butterflies/birds, chimney smoke).
   - Continuous Day/Night color grading + offscreen lighting overlay with warm amber light cutouts around Farmhouse, Village Shops, Recruitment Tavern, Street Lanterns, and Player at dusk/night!
   - World-space FX: engine `particles`, `flyingItems`, `floatingTexts`.
   - Fishing bobber + ripple + `!` bite alert + **Stardew vertical Fishing Mini-Game bar** drawn crisp right beside the player whenever `engine.state.fishing.phase === 'reeling'`.

---

## 6. Audio Module (`audio/soundEngine.js`)

Export: `export class SoundEngine`

```js
class SoundEngine {
  constructor()
  unlock()                  // Resume/create AudioContext on first user gesture
  setMuted(muted)
  toggleMute()              // -> boolean (new muted state)
  isMuted()                 // -> boolean
  setSeason(season)         // Smoothly selects seasonal pastoral BGM sequence
  setWeather(weather)       // Enables/fades soft pink-noise rain ambience for 'rain'|'storm'
  play(name, opts = {})
}
```

Supported `play(name, opts)` keys:
`'hoe'`, `'water'`, `'seed'`, `'harvest'`, `'chop'`, `'mine'`, `'coin'`, `'ship'`, `'cast'`, `'bite'`, `'catch'`, `'escape'`, `'levelUp'`, `'heart'`, `'rooster'`, `'dialogueBlip'`, `'uiClick'`, `'error'`, `'build'`, `'packTear'`, `'cardFlip'`, `'rarity'` (`opts.rarity`: `'N'|'R'|'SR'|'SSR'|'UR'`).

---

## 7. UI & Entry Point (`ui/hud.js` & `main.js`)

### `ui/hud.js`
Export: `export class ManorHUD`
```js
class ManorHUD {
  constructor(engine, renderer, atlas, sound)
  update(dt)                // Lightweight throttled HUD refresh (clock, energy, gold, hotbar, active workers)
  openModal(modalName, data = null)
  closeModal()
  showToast(text, tone = 'info') // tone: 'info' | 'success' | 'gold' | 'warn' | 'rare'
}
```

Supported `modalName` values:
- `'gacha_tavern'`: **🎴 招募酒馆 / 抽打工人** (4 wax-sealed packs, pity counters for SR & SSR/UR, animated pack tear & card flip reveal with rarity glow, Duplicate Star-Up banner!)
- `'roster'`: **👥 名士派工与图鉴** (Active workers with pixel portraits, stars, station selector, stamina/mood bars, `一键派工`, retire with legacy bonus, plus 28-worker Codex tab!)
- `'seed_shop'`: **🌱 阿青种子杂货铺** (Seasonal seeds buy tab + Sell backpack items tab)
- `'carpenter_shop'`: **🔨 鲁叔木工与牧场铺** (9 farm/manor buildings with combo hints, 7 machines, 3 ranch animals)
- `'blacksmith'`: **⚒️ 莫师傅铁匠铺** (Upgrade Hoe, Watering Can, Axe, Pickaxe, Fishing Rod across Copper/Steel/Gold tiers)
- `'villager'`: **💬 村民对话盒** (Classic Stardew bottom portrait box, hearts `♥♥♥♡♡`, dialogue typewriter, Gift held item button)
- `'bundles'`: **✨ 星谷收集龛 / 庄园日志** (4 Community Bundles with one-click item donation, Villager friendships, Farm stats, Save/Reset)
- `'shipping_summary'`: **🌙 夜间出货结算** (Categorized Farming/Fishing/Foraging/Ranch/Artisan/Worker gold breakdown, grand total, helper notes, tomorrow weather, `开启新的一天` button)
- `'mailbox'`: **📬 庄园邮箱** (Claim welcome letters, helper gifts & festival notices)

### `main.js`
- Calls `initWork('manor')` from `../../src/shared/transition.js`.
- Instantiates `SoundEngine`, `SpriteAtlas`, `ManorEngine`, `WorldRenderer`, `ManorHUD`.
- Binds engine `'sfx'`, `'toast'`, `'openModal'`, `'dayStart'` events to `sound`, `atlas`, and `hud`.
- Runs 60 FPS `requestAnimationFrame` loop with real `dt` and periodic autosave.
- Exposes `window.__manor = { engine, renderer, atlas, hud, sound }` for clean verification.
