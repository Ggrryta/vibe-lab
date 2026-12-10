# CC0 16×16 Pixel Art Manifest — Ninja Adventure × Tiny Farm × Hero V2 Kit

> **License**: All files in `public/assets/manor/cc0/` are **CC0 1.0 Public Domain** (Ninja Adventure Asset Pack by Pixel-Boy & AAA; see `public/assets/manor/cc0/LICENSE.txt`).
> **Grid**: Every CC0 tileset uses a strict **16×16 px** tile grid scaled **2×** onto our **32×32 px** world tiles (`TILE = 32`) with `ctx.imageSmoothingEnabled = false`.
> **Total CC0 Footprint**: Only **6 PNG sprite sheets (131 KB combined!)** for instant GitHub Pages loading!

---

## 1. Critical Loading Architecture Fix (MUST DO in `art/spriteAtlas.js`)

The live screenshot bug happened because `spriteAtlas.js` requested 66 PNGs concurrently and waited for ALL 66 to settle before firing `onReady()`.
Fix this permanently:
1. **Canvas Boot Sheets = ONLY 18 lightweight PNGs**:
   - **Tier 1 (Core World & Icons — 7 PNGs, ~150 KB total)**:
     - `../../assets/manor/cc0/TilesetFloor.png` (`352×417`)
     - `../../assets/manor/cc0/TilesetFloorDetail.png` (`256×80`)
     - `../../assets/manor/cc0/TilesetWater.png` (`208×80`)
     - `../../assets/manor/cc0/TilesetNature.png` (`350×220`)
     - `../../assets/manor/cc0/TilesetHouse.png` (`528×368`)
     - `../../assets/manor/cc0/TilesetElement.png` (`256×240`)
     - `../../assets/manor/tiny-farm/Tilemap/tilemap_packed.png` (`192×176`)
   - **Tier 2 (Characters, Animals & Hero Buildings — 13 PNGs)**:
     - `../../assets/manor/v2/workers/worker_sheet.png` (`128×128`)
     - `../../assets/manor/v2/terrain/animal_chicken_sheet.png` (`128×32`)
     - `../../assets/manor/v2/terrain/animal_cow_sheet.png` (`128×32`)
     - `../../assets/manor/v2/terrain/animal_sheep_sheet.png` (`128×32`)
     - `../../assets/manor/v2/buildings/manor_hall.png` (Farmhouse)
     - `../../assets/manor/v2/buildings/tavern.png` (Recruitment Tavern)
     - `../../assets/manor/v2/buildings/bakery.png` (Bakery)
     - `../../assets/manor/v2/buildings/coffee_house.png` (Coffee House)
     - `../../assets/manor/v2/buildings/dorm.png` (Dormitory)
     - `../../assets/manor/v2/buildings/smithy_sheet.png` (Blacksmith Stall, 256×160, 2 frames)
     - `../../assets/manor/v2/buildings/windmill_base.png` + `windmill_blades.png` (Windmill)
     - `../../assets/manor/v2/buildings/academy.png` (Manor Hall)
     - `../../assets/manor/v2/buildings/wonder_tower.png` (Community Shrine)
2. **NEVER preload the 18 `v2/portraits/*.png` or 5 `v2/packs/*.png` in the Canvas boot loader!**
   - `getPortraitUrl()` and `getPackArtUrl()` return direct URL strings (`../../assets/manor/v2/...`) which DOM `<img>` tags load natively on demand.
   - `drawPortrait()` / `drawPackArt()` (canvas-only fallback) can lazy-load on first call if ever invoked.
3. **Incremental Cache Invalidation**:
   - Whenever `tilemap_packed.png` finishes loading, immediately clear the item-icon dataURL cache and notify all `onReady` listeners so the Hotbar refreshes **immediately** (never stuck on fallback rectangles!).
   - Whenever any other sheet finishes loading, clear its dependent cache (if any) and notify `onReady` listeners (debounced or per-tier).
   - **Never draw ugly solid colored boxes as fallbacks** if a building PNG is still in flight; either fall back cleanly to the matching `TilesetHouse.png` cottage or wait 1–2 frames cleanly.

---

## 2. Exact 47-Tile Blob Auto-Tile Table (`TilesetFloor.png` & `TilesetWater.png`)

Extracted directly from Pixel-Boy's official Godot `tileset.tres`!
Applies identically to **all 4 seasonal dirt/path biomes** in `TilesetFloor.png` AND **all water banks** in `TilesetWater.png`.

### Bitmask Formula
For tile `(tx, ty)` and predicate `same(nx, ny)`:
```js
const N = same(tx, ty - 1);
const E = same(tx + 1, ty);
const S = same(tx, ty + 1);
const W = same(tx - 1, ty);
const NE = N && E && same(tx + 1, ty - 1);
const SE = S && E && same(tx + 1, ty + 1);
const SW = S && W && same(tx - 1, ty + 1);
const NW = N && W && same(tx - 1, ty - 1);
const mask = (N?1:0) | (E?2:0) | (S?4:0) | (W?8:0)
           | (NE?16:0) | (SE?32:0) | (SW?64:0) | (NW?128:0);
```
*(Out-of-bounds neighbors should return `true` for water on map edges so the creek flows seamlessly off the north/south map border, and `false` for dirt/path.)*

### Verified `BLOB_47_MAP` (`mask -> [dc, dr]` relative to biome origin)
```js
export const BLOB_47_MAP = {
  0:   [3, 3], // isolated 1x1 dot
  1:   [3, 2], // N only (bottom end cap)
  2:   [0, 3], // E only (left end cap)
  3:   [4, 3], // N+E (no NE)
  4:   [3, 0], // S only (top end cap)
  5:   [3, 1], // N+S (vertical 1-tile strip)
  6:   [4, 0], // S+E (no SE)
  7:   [4, 4], // N+S+E (no NE, no SE)
  8:   [2, 3], // W only (right end cap)
  9:   [7, 3], // N+W (no NW)
  10:  [1, 3], // E+W (horizontal 1-tile strip)
  11:  [8, 3], // N+E+W (no NE, no NW)
  12:  [7, 0], // S+W (no SW)
  13:  [7, 4], // N+S+W (no NW, no SW)
  14:  [8, 0], // E+S+W (no SE, no SW)
  15:  [8, 4], // N+E+S+W (all 4 corners cut)
  19:  [0, 2], // N+E+NE (outer bottom-left corner)
  23:  [4, 1], // N+S+E+NE (left edge, SE cut)
  27:  [6, 3], // N+E+W+NE (bottom edge, NW cut)
  31:  [9, 3], // 4 cardinals + NE only
  38:  [0, 0], // S+E+SE (outer top-left corner)
  39:  [4, 2], // N+S+E+SE (left edge, NE cut)
  46:  [6, 0], // E+S+W+SE (top edge, SW cut)
  47:  [9, 2], // 4 cardinals + SE only
  55:  [0, 1], // N+S+E+NE+SE (clean left edge)
  63:  [6, 4], // 4 cardinals + NE+SE
  76:  [2, 0], // S+W+SW (outer top-right corner)
  77:  [7, 2], // N+S+W+SW (right edge, NW cut)
  78:  [5, 0], // E+S+W+SW (top edge, SE cut)
  79:  [10, 2], // 4 cardinals + SW only
  95:  [9, 1], // 4 cardinals + NE+SW
  110: [1, 0], // E+S+W+SE+SW (clean top edge)
  111: [8, 2], // 4 cardinals + SE+SW
  127: [6, 2], // 4 cardinals + NE+SE+SW (inner corner NW)
  137: [2, 2], // N+W+NW (outer bottom-right corner)
  139: [5, 3], // N+E+W+NW (bottom edge, NE cut)
  141: [7, 1], // N+S+W+NW (right edge, SW cut)
  143: [10, 3], // 4 cardinals + NW only
  155: [1, 2], // N+E+W+NE+NW (clean bottom edge)
  159: [8, 1], // 4 cardinals + NE+NW
  175: [9, 0], // 4 cardinals + SE+NW
  191: [6, 1], // 4 cardinals + NE+SE+NW (inner corner SW)
  205: [2, 1], // N+S+W+SW+NW (clean right edge)
  207: [5, 4], // 4 cardinals + SW+NW
  223: [5, 1], // 4 cardinals + NE+SW+NW (inner corner SE)
  239: [5, 2], // 4 cardinals + SE+SW+NW (inner corner NE)
  255: [1, 1], // full center interior
};
```

---

## 3. Sheet-by-Sheet Verified Coordinates (`16×16` px grid; `sx = col*16, sy = row*16`)

### Sheet A: `TilesetFloor.png` (`352×417`, 22×26 tiles)
Contains 6 complete `11×7` biome blocks!

| Biome / Use | Origin `(oc, or)` | Plain Grass Variants (rel `[dc, dr]`) | Center Fill Variants (rel `[dc, dr]`) |
|---|---|---|---|
| **Spring** (Olive Meadow + Warm Terracotta Path/Dirt) | `(0, 7)` | `[0,5]` (clean), `[1,5]`, `[2,5]`, `[3,5]`, `[4,5]`, `[2,4]`, `[3,4]` | `[1,1]` (clean), `[0,4]` (twig), `[1,4]` (pebble) |
| **Summer** (Lush Emerald Meadow + Rich Brown Path/Dirt) | `(11, 7)` | `[0,5]` (clean), `[1,5]`, `[2,5]`, `[3,5]`, `[4,5]` | `[1,1]` (clean), `[0,4]` (twig), `[1,4]` (pebble) |
| **Autumn** (Golden Ochre Meadow + Warm Amber Path/Dirt) | `(0, 0)` | `[0,5]` (clean), `[1,5]`, `[2,5]`, `[3,5]`, `[4,5]` | `[1,1]` (clean), `[0,4]` (twig), `[1,4]` (pebble) |
| **Winter** (Crisp Snow Meadow + Frost Path) | `(0, 14)` | `[0,5]` (clean), `[1,5]`, `[2,5]`, `[3,5]`, `[4,5]` | `[1,1]` (clean), `[0,4]`, `[1,4]` |
| **Village Plaza (`COBBLESTONE`)** (Warm Stone-Earth Courtyard) | `(11, 14)` | *(Draw seasonal grass underneath first, OR draw plaza blob using `(11, 14)` origin with `BLOB_47_MAP` for organic rounded courtyard edges!)* | `[1,1]` (clean stone-earth), `[1,4]` (pebble) |

> **Pro Tip for `@art` & `@renderer`**:
> - **Grass**: Use `[0,5]` on ~65% of grass tiles and `[1,5]`, `[2,5]`, `[3,5]`, `[4,5]` on ~35% via deterministic `(tx, ty)` hash so the meadow looks natural and calm — ZERO checkerboard!
> - **Farm Clearing (`DIRT`) & Dirt Footpaths (`PATH`)**: Treat `DIRT` and `PATH` as connected dirt/path tiles for `BLOB_47_MAP` so the farm clearing flows seamlessly into the curved footpaths with organic scalloped grass borders!
> - **Tilled Soil (`soilState.tilled`)**: Draw the warm tilled soil bed from `tiny-farm/Tilemap/tilemap_packed.png` (inset cleanly by 2px with soft rounded corners) on top of the dirt/grass, and apply a rich moist dark-earth multiply/overlay tint when `soilState.watered === true`!
> - **Village Plaza (`COBBLESTONE`)**: First draw the seasonal grass base tile, then overlay the `(11, 14)` warm stone-earth biome tile using `BLOB_47_MAP` (checking neighboring `COBBLESTONE` tiles) + subtle stepping stones from `TilesetFloorDetail.png` (`col 9, row 0` or `col 0, row 1`) — ZERO harsh gray brick grid!

### Sheet B: `TilesetFloorDetail.png` (`256×80`, 16×5 tiles)
Subtle ground scatter overlays drawn directly over grass/dirt/plaza (16×16 each):
- **Grass tufts (Spring/Summer/Autumn)**: `(0, 2)`, `(1, 2)`, `(2, 2)`, `(3, 2)`, `(4, 2)`
- **Wildflowers on grass**: `(5, 2)` red-orange flower cluster, `(6, 2)` sprout, `(7, 2)` clover cluster, `(2, 0)` cream blossom
- **Winter frost tufts & flowers**: `(0, 3)`, `(1, 3)`, `(2, 3)`, `(3, 3)`, `(4, 3)`, `(5, 3)`, `(6, 3)`, `(7, 3)`
- **Path pebbles & stones**: `(0, 1)` blue-grey pebbles, `(4, 0)` warm pebbles, `(9, 0)` cream stepping stones (great for village plaza accents!)
- **Twigs & sticks**: `(5, 0)`, `(6, 0)`, `(7, 0)`

### Sheet C: `TilesetWater.png` (`208×80`, 13×5 tiles)
- **47-Tile Organic Rounded Water & Earthen Banks**: Origin `(0, 0)`, uses the EXACT same `BLOB_47_MAP`!
  - Note: For `BRIDGE` and `PIER` tiles over water, treat them as `WATER` in the neighbor predicate AND draw the water tile underneath the bridge/pier planks so the creek/pond flows seamlessly beneath the wooden bridge!
- **Water Surface Details & Decor (Col 11–12, 16×16 each)**:
  - `(11, 0)` deep water fill
  - `(11, 1)` submerged pebbles
  - `(11, 2)` animated bright water glint / reflection shimmer (draw at bobbing/scrolling offset for living water!)
  - `(11, 3)` **lush green lily pad** (perfect for Crystal Fishing Pond!)
  - `(11, 4)` **swimming fish shadows** (slowly drift in pond for cozy Stardew life!)
  - `(12, 0)` **stepping boulder** (great for waterfall inlet rocks!)

### Sheet D: `TilesetNature.png` (`350×220`, 16×16 grid)
- **4-Season Hero Trees (`3×3` tiles = `48×48` px, draw scaled to `64×64`–`76×76` anchored bottom-center!)**:
  - **Spring Cherry Blossom**: `sx=128, sy=80, sw=48, sh=48` (`cols 8..10, rows 5..7`)
  - **Summer Lush Green Canopy**: `sx=176, sy=80, sw=48, sh=48` (`cols 11..13, rows 5..7`)
  - **Winter Snowy Tree**: `sx=224, sy=80, sw=48, sh=48` (`cols 14..16, rows 5..7`)
  - **Autumn Golden Maple**: `sx=272, sy=80, sw=48, sh=48` (`cols 17..19, rows 5..7`)
- **Individual Valley Trees (`2×2` tiles = `32×32` px, draw `52×52`–`60×60` anchored bottom-center)**:
  - **Pine Tree** (`variant === 'pine'`): `sx=32, sy=0, sw=32, sh=32` (`cols 2..3, rows 0..1`)
  - **Round Oak Tree** (`variant === 'oak'`): `sx=128, sy=0, sw=32, sh=32` (`cols 8..9, rows 0..1`) or `sx=288, sy=0, sw=32, sh=32` (`cols 18..19, rows 0..1`)
  - **Lush Shrubby Tree**: `sx=0, sy=0, sw=32, sh=32` (`cols 0..1, rows 0..1`)
- **Perimeter Multi-Tree Forest Clusters (`4×3` tiles = `64×48` px, for `obj.variant === 'pine_cluster' | 'oak_cluster'`)**:
  - **Pine Forest Cluster**: `sx=0, sy=32, sw=64, sh=48` (`cols 0..3, rows 2..4`)
  - **Oak Forest Cluster**: `sx=0, sy=80, sw=64, sh=48` (`cols 0..3, rows 5..7`)
- **Debris, Resources & Flora (`1×1` = `16×16` px)**:
  - **Stump**: `sx=256, sy=0, sw=16, sh=16` (`col 16, row 0`) — or large 2×2 stump `sx=224, sy=0, sw=32, sh=32`
  - **Wood Log / Twig**: `sx=272, sy=0, sw=16, sh=16` (`col 17, row 0`) or sprouted twig `sx=272, sy=16, sw=16, sh=16` (`col 17, row 1`)
  - **Rocks**: warm rock `sx=288, sy=64, 16×16` (`18, 4`); grey boulder `sx=320, sy=64, 16×16` (`20, 4`); smooth stone `sx=176, sy=176, 16×16` (`11, 11`); moss boulder `sx=240, sy=176, 16×16` (`15, 11`)
  - **Weeds**: `sx=80, sy=176, 16×16` (`5, 11`), `sx=112, sy=176, 16×16` (`7, 11`), `sx=144, sy=176, 16×16` (`9, 11`)
  - **Wildflowers (for `FLOWERS` tiles & forage)**: Sunflower `sx=16, sy=144, 16×16` (`1, 9`), White Daisy `sx=32, sy=160, 16×16` (`2, 10`), Red Poppy/Tulip `sx=80, sy=160, 16×16` (`5, 10`), Clover `sx=64, sy=176, 16×16` (`4, 11`)

### Sheet E: `TilesetHouse.png` (`528×368`, 33×23 tiles)
- **Wooden Footbridges & Pier Planks**:
  - **Horizontal Wooden Bridge** (`3×3` tiles = `48×48` px): `sx=160, sy=240, sw=48, sh=48` (`cols 10..12, rows 15..17`)
    - Single repeatable horizontal bridge column (`1×3`): left end `col 10`, middle plank `col 11`, right end `col 12` (row 15 = top rail + plank, row 16 = plank deck, row 17 = bottom rail + plank!)
    - For a 2-tile-tall bridge: top row uses `row 15`, bottom row uses `row 17` (or `row 16` for middle deck + `row 17` for bottom!).
  - **Wooden Fishing Pier Deck**: Use the warm horizontal plank deck `col 11, row 16` (`sx=176, sy=256, 16×16`) + pier rail cap `col 10, row 16` on the west tip (`sx=160, sy=256, 16×16`) + wooden support pilings underneath into water!
- **Cozy Village Buildings & Stalls (100% cohesive with CC0 terrain!)**:
  - **`seed_shop`** (Blue-Awning Seed & General Shop, `3×3` = `48×48` px): `sx=256, sy=0, sw=48, sh=48` (`cols 16..18, rows 0..2`) + optional produce basket accents `(19, 14)` & `(20, 14)`!
  - **`carpenter_shop`** (Dark-Timber Woodworker Lodge, `4×3` = `64×48` px): `sx=304, sy=0, sw=64, sh=48` (`cols 19..22, rows 0..2`) + stacked timber logs `(31, 16..17)`!
  - **`coop`** (Warm Timber A-Frame Coop, `3×3` = `48×48` px): `sx=416, sy=0, sw=48, sh=48` (`cols 26..28, rows 0..2`)
  - **`barn`** (Grand Thatch-Roof Ranch Barn, `4×5` = `64×80` px): `sx=400, sy=112, sw=64, sh=80` (`cols 25..28, rows 7..11`) — OR classic red-shingle roof house `sx=192, sy=0, sw=64, sh=48` (`cols 12..15, rows 0..2`)!
  - **`silo`** (Tall Round Timber/Stone Silo Tower, `3×4` = `48×64` px): `sx=464, sy=64, sw=48, sh=64` (`cols 29..31, rows 4..7`)
  - **Cozy Wooden Fences (`16×16` tiles)**:
    - Horizontal rail: `col 11, row 7` (`sx=176, sy=112`) or `col 12, row 7` (`sx=192, sy=112`)
    - Fence post / corner: `col 8, row 6` (`sx=128, sy=96`), `col 9, row 6` (`sx=144, sy=96`)
    - Palisade wood fence: `col 10..12, row 5` (`sx=160..192, sy=80`)
  - **Shrine Arch / Decorative Banners**: Red Torii Shrine `sx=16, sy=80, sw=32, sh=32` (`cols 1..2, rows 5..6`), colorful village banners `cols 22..28, rows 20..21`.

### Sheet F: `TilesetElement.png` (`256×240`, 16×15 tiles)
- **Warm Wooden Street Lantern Post (`1×2` = `16×32` px)**: `sx=96, sy=48, sw=16, sh=32` (`col 6, rows 3..4`) — anchor bottom-center on tile! Glows warmly at dusk/night!
- **Shipping Bin (`1×1` = `16×16` px, scale to fit 2×1 or crisp 44×44 chest + side crate!)**:
  - Closed wooden chest: `sx=96, sy=0, sw=16, sh=16` (`col 6, row 0`)
  - Open wooden chest (`opts.lidOpen === true`): `sx=112, sy=0, sw=16, sh=16` (`col 7, row 0`)
  - Side wooden crate: `sx=0, sy=0, sw=16, sh=16` (`col 0, row 0`)
- **Mailbox / Village Notice Post (`1×1` = `16×16` px)**: `sx=16, sy=32, sw=16, sh=16` (`col 1, row 2`) — cozy roofed wooden post!
- **Roofed Stone Well (`1×2` = `16×32` px, scale cleanly to 2×2 building footprint!)**: `sx=64, sy=80, sw=16, sh=32` (`col 4, rows 5..6`); open stone well ring: `sx=96, sy=96, sw=16, sh=16` (`col 6, row 6`)
- **Scarecrow (`1×1` = `16×16` px)**: `sx=240, sy=0, sw=16, sh=16` (`col 15, row 0`) — LITERALLY A CHARMING PIXEL SCARECROW!
- **Artisan Machines (`1×1` = `16×16` px)**:
  - **`keg`** (Oak Barrel): `sx=64, sy=0, sw=16, sh=16` (`col 4, row 0`) (or `tiny-farm` wine barrel `col 1, row 7`)
  - **`preserves_jar`** (Red Preserves Crock): `sx=48, sy=0, sw=16, sh=16` (`col 3, row 0`)
  - **`cheese_press`** (Ceramic Press Vat): `sx=112, sy=16, sw=16, sh=16` (`col 7, row 1`)
  - **Water Bucket**: `sx=80, sy=0, sw=16, sh=16` (`col 5, row 0`)
  - **Harvest Wheelbarrow** (scenic village/farm prop): `sx=32, sy=48, sw=32, sh=32` (`cols 2..3, rows 3..4`)

---

## 4. Recommended Rendering Pipeline (`worldRenderer.js` + `spriteAtlas.js`)

1. **`drawTile(ctx, tileType, x, y, variant, season, animTime, soilState, neighborMasks)`** (optional 9th parameter `neighborMasks` — backward-compatible with `core/contracts.md`!):
   - `worldRenderer.js` computes 8-neighbor bitmasks (`dirtMask`, `waterMask`, `cobbleMask`) from `map.ground` (caching them once on map load/change!) and passes `{ dirtMask, waterMask, cobbleMask, ground, tx, ty }` to `drawTile`!
   - When `neighborMasks` is omitted, `drawTile` defaults cleanly to mask `255` (full tile).
2. **Organic Layering**:
   - **Grass**: `TilesetFloor.png` seasonal grass tile + subtle deterministic `TilesetFloorDetail.png` grass tuft/flower overlay on ~18% of open grass tiles.
   - **Dirt & Path**: `TilesetFloor.png` seasonal 47-tile `BLOB_47_MAP[dirtMask]` — automatically produces soft, rounded, scalloped grass-to-dirt edges with ZERO straight lines!
   - **Village Plaza (`COBBLESTONE`)**: Seasonal grass base + `TilesetFloor.png` `(11, 14)` warm stone-earth 47-tile `BLOB_47_MAP[cobbleMask]` + occasional subtle stepping stone from `TilesetFloorDetail.png (9, 0)`.
   - **Water (`WATER`, and base layer under `BRIDGE` & `PIER`)**: Seasonal grass base + `TilesetWater.png` 47-tile `BLOB_47_MAP[waterMask]` + animated `TilesetWater.png (11, 2)` shimmer + occasional lily pad `(11, 3)` & swimming fish shadows `(11, 4)` in center water tiles!
   - **Bridges & Pier**: Drawn over the autotiled water using `TilesetHouse.png` wooden bridge planks (`cols 10..12, rows 15..17`)!
   - **Trees**: `obj.variant === 'cherry'` (Spring) / seasonal hero tree (`TilesetNature.png` `48×48` 4-season tree!), `'pine'`, `'oak'`, `'pine_cluster'`, `'oak_cluster'` — NO clipped soldier row at `y=0`!
3. **Hero Buildings (Best of Both Worlds)**:
   - Keep the high-craft 16-bit Stardew PNGs from `v2/buildings/` for: `farmhouse` (`manor_hall.png`), `recruitment_tavern` (`tavern.png`), `bakery` (`bakery.png`), `coffee_house` (`coffee_house.png`), `dormitory` (`dorm.png`), `blacksmith_stall` (`smithy_sheet.png`), `windmill` (`windmill_base.png` + `windmill_blades.png`), `manor_hall` (`academy.png`), `community_shrine` (`wonder_tower.png`).
   - Use crisp CC0 `TilesetHouse.png` / `TilesetElement.png` for: `seed_shop`, `carpenter_shop`, `coop`, `barn`, `silo`, `well`, `village_well`, `shipping_bin`, `mailbox`.
4. **Hotbar & UI Icons (`tiny-farm/Tilemap/tilemap_packed.png`)**:
   - Because Tier 1 loads ONLY 7 tiny sheets (~150 KB), `tilemap_packed.png` loads instantaneously and `atlas.onReady()` immediately re-renders the Hotbar with crisp pixel tools, seeds, crops, and items — ZERO solid-color fallback squares!
