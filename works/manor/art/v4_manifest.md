# V4 Studio-Grade Sprite Sheets Manifest (`Fields of Mistria × Stardew Valley Deluxe`)

> All 37 high-craft orthogonal 3/4 painterly 16-bit pixel-art sprites are packed into **ONLY 6 lean transparent RGBA PNG sheets** in `public/assets/manor/v4/` (total 6 HTTP requests!).
> Every sprite has been flood-fill chroma-keyed, interior-hole punched, 2-pass magenta-defringed toward warm sepia `#3B2116`, tight-cropped, and **bottom-center anchored** inside its uniform cell with clean transparent margins. Visually verified against both lush meadow green (`#487234`) and twilight indigo (`#1C243E`) — **zero pink halo, zero eaten interiors**.

---

## 1. Sheet Inventory & Dimensions

| Sheet Key | Relative URL from `works/manor/` | Sheet Size | Grid | Cell Size | Bottom Margin |
|---|---|---|---|---|---|
| `v4_buildings_1` | `../../assets/manor/v4/buildings_1.png` | `512×512` | `2×2` | `256×256` | `6px` (groundline at `y = 250`) |
| `v4_buildings_2` | `../../assets/manor/v4/buildings_2.png` | `512×512` | `2×2` | `256×256` | `6px` (groundline at `y = 250`) |
| `v4_buildings_3` | `../../assets/manor/v4/buildings_3.png` | `512×512` | `2×2` | `256×256` | `6px` (groundline at `y = 250`) |
| `v4_trees_4season` | `../../assets/manor/v4/trees_4season.png` | `384×384` | `2×2` | `192×192` | `6px` (trunk base at `y = 186`) |
| `v4_crops_16` | `../../assets/manor/v4/crops_16.png` | `256×256` | `4×4` | `64×64` | `3px` (root base at `y = 61`) |
| `v4_props_9` | `../../assets/manor/v4/props_9.png` | `384×384` | `3×3` | `128×128` | `4px` (groundline at `y = 124`) |
| `v4_nature_props_9` | `../../assets/manor/v4/nature_props_9.png` | `384×384` | `3×3` | `128×128` | `4px` (groundline at `y = 124`) |
| `v4_card_biomes` | `../../assets/manor/v4/card_biomes.png` | `640×640` | `2×2` | `320×320` | `0px` (full-bleed opaque, lazy-loaded!) |
| `v4_pack_meadow` | `../../assets/manor/v4/pack_meadow.png` | `300×400` | `1×1` | `300×400` | `0px` (full-bleed 3:4 booster cover, DOM lazy!) |
| `v4_pack_starlight` | `../../assets/manor/v4/pack_starlight.png` | `300×400` | `1×1` | `300×400` | `0px` (full-bleed 3:4 booster cover, DOM lazy!) |
| `v4_pack_artisan` | `../../assets/manor/v4/pack_artisan.png` | `300×400` | `1×1` | `300×400` | `0px` (full-bleed 3:4 booster cover, DOM lazy!) |
| `v4_pack_legend` | `../../assets/manor/v4/pack_legend.png` | `300×400` | `1×1` | `300×400` | `0px` (full-bleed 3:4 booster cover, DOM lazy!) |

---

## 2. Exact Cell Coordinates & Tight Content Bounds (Local to Cell)

### `buildings_1.png` (`512×512`, `cell = 256×256`)
| Cell `[col, row]` | Building ID(s) | Pixel Slice `(sx, sy, sw, sh)` | Tight Content `(x, y, w, h)` | Footprint & Visual Notes |
|---|---|---|---|---|
| `[0, 0]` | `farmhouse` | `(0, 0, 256, 256)` | `(6, 7, 244, 243)` | `5×4` tiles — Red-shingle timber cottage w/ ivy & stone chimney (top-right chimney near `u=0.77, v=0.05`) |
| `[1, 0]` | `seed_shop` | `(256, 0, 256, 256)` | `(6, 42, 244, 208)` | `4×3` tiles — Green/white striped awning + outdoor produce crates & seed sacks |
| `[0, 1]` | `recruitment_tavern` | `(0, 256, 256, 256)` | `(6, 32, 244, 218)` | `4×3` tiles — Half-timber stone tavern w/ oak barrels, arched door & glowing lantern |
| `[1, 1]` | `carpenter_shop` | `(256, 256, 256, 256)` | `(6, 52, 244, 198)` | `4×3` tiles — Warm log cabin w/ stacked timber, sawhorse & workbench |

### `buildings_2.png` (`512×512`, `cell = 256×256`)
| Cell `[col, row]` | Building ID(s) | Pixel Slice `(sx, sy, sw, sh)` | Tight Content `(x, y, w, h)` | Footprint & Visual Notes |
|---|---|---|---|---|
| `[0, 0]` | `coop` | `(0, 0, 256, 256)` | `(9, 6, 238, 244)` | `3×2` tiles — Elevated wooden chicken coop w/ ramp & golden hay bales |
| `[1, 0]` | `barn` | `(256, 0, 256, 256)` | `(24, 6, 208, 244)` | `4×3` tiles — Classic gambrel-roof red ranch barn w/ white X-doors & hay loft |
| `[0, 1]` | `bakery` | `(0, 256, 256, 256)` | `(9, 6, 237, 244)` | `3×3` tiles — Warm brick bakery w/ bread display window, flour sack & chimney |
| `[1, 1]` | `coffee_house` | `(256, 256, 256, 256)` | `(16, 6, 224, 244)` | `3×2` tiles — Cozy red-striped awning café w/ sidewalk bistro table & chair |

### `buildings_3.png` (`512×512`, `cell = 256×256`)
| Cell `[col, row]` | Building ID(s) | Pixel Slice `(sx, sy, sw, sh)` | Tight Content `(x, y, w, h)` | Footprint & Visual Notes |
|---|---|---|---|---|
| `[0, 0]` | `blacksmith_stall` | `(0, 0, 256, 256)` | `(6, 12, 244, 238)` | `3×2` tiles — Open timber forge pavilion w/ glowing stone hearth, bellows & anvil |
| `[1, 0]` | `windmill` | `(256, 0, 256, 256)` | `(44, 6, 168, 244)` | `3×3` tiles — Plaster stone windmill tower on cobble plinth w/ crisp timber sails |
| `[0, 1]` | `community_shrine`, `manor_hall` | `(0, 256, 256, 256)` | `(6, 61, 244, 189)` | `3×2` / `4×3` tiles — Blue-slate-roof stone hall w/ arched double doors, lanterns & planters |
| `[1, 1]` | `dormitory` | `(256, 256, 256, 256)` | `(20, 6, 215, 244)` | `3×2` tiles — Two-story warm timber cottage w/ balcony, flower boxes & ivy |

> *(Buildings not in the 12 hero V4 cells — `silo`, `well`, `village_well`, `mailbox` — continue using crisp CC0 `TilesetHouse.png` / `TilesetElement.png` sprites, which share the same warm dark-brown outline & sunlit palette!)*

### `trees_4season.png` (`384×384`, `cell = 192×192`)
| Cell `[col, row]` | Tree ID | Pixel Slice `(sx, sy, sw, sh)` | Tight Content `(x, y, w, h)` | Seasonal Mapping |
|---|---|---|---|---|
| `[0, 0]` | `spring_cherry` | `(0, 0, 192, 192)` | `(17, 6, 158, 180)` | Spring hero cherry blossom (`cherry`, or spring deciduous trees!) |
| `[1, 0]` | `summer_oak` | `(192, 0, 192, 192)` | `(18, 6, 155, 180)` | Lush emerald oak (`oak` in spring/summer, summer hero trees!) |
| `[0, 1]` | `autumn_maple` | `(0, 192, 192, 192)` | `(19, 6, 154, 180)` | Warm amber-crimson autumn maple (autumn `cherry` & `oak`!) |
| `[1, 1]` | `winter_pine` | `(192, 192, 192, 192)` | `(35, 6, 122, 180)` | Snow-laden evergreen pine (winter `pine` & winter groves; pair with CC0 pine for green non-winter pines!) |

> **Anchor Tip**: Because each tree cell has its trunk base at `y = 186` (`192 - 6`), draw each tree anchored bottom-center at `(tx * TILE + TILE/2, (ty + 1) * TILE + 2)` at ~`88–104 px` tall (or `112–124 px` for `*_cluster` perimeter trees with subtle overlap) so full lush canopies sway gracefully with `canopyAlpha` transparency when the player walks behind them!

### `crops_16.png` (`256×256`, `cell = 64×64`)
| Cell `[col, row]` | Crop / Stage ID | Pixel Slice `(sx, sy, sw, sh)` | Tight Content `(x, y, w, h)` |
|---|---|---|---|
| `[0, 0]` | `parsnip` | `(0, 0, 64, 64)` | `(5, 3, 54, 58)` |
| `[1, 0]` | `strawberry` | `(64, 0, 64, 64)` | `(3, 10, 58, 51)` |
| `[2, 0]` | `cauliflower` | `(128, 0, 64, 64)` | `(3, 12, 58, 49)` |
| `[3, 0]` | `tulip` | `(192, 0, 64, 64)` | `(11, 3, 42, 58)` |
| `[0, 1]` | `blueberry` | `(0, 64, 64, 64)` | `(3, 7, 58, 54)` |
| `[1, 1]` | `melon` | `(64, 64, 64, 64)` | `(3, 10, 58, 51)` |
| `[2, 1]` | `starfruit` | `(128, 64, 64, 64)` | `(3, 9, 58, 52)` |
| `[3, 1]` | `corn` | `(192, 64, 64, 64)` | `(14, 3, 36, 58)` |
| `[0, 2]` | `pumpkin` | `(0, 128, 64, 64)` | `(3, 11, 58, 50)` |
| `[1, 2]` | `cranberry` | `(64, 128, 64, 64)` | `(3, 5, 58, 56)` |
| `[2, 2]` | `grape` | `(128, 128, 64, 64)` | `(3, 5, 58, 56)` |
| `[3, 2]` | `sweet_yam` | `(192, 128, 64, 64)` | `(3, 7, 58, 54)` |
| `[0, 3]` | `winter_root` | `(0, 192, 64, 64)` | `(4, 3, 56, 58)` |
| `[1, 3]` | `crystal_fruit` | `(64, 192, 64, 64)` | `(5, 3, 53, 58)` |
| `[2, 3]` | `sprout_mid` (Stage 2 leafy growth) | `(128, 192, 64, 64)` | `(3, 6, 58, 55)` |
| `[3, 3]` | `seedling` (Stage 1 tiny sprout) | `(192, 192, 64, 64)` | `(3, 10, 58, 51)` |

> **Crop Growth Stage Mapping**:
> - `stage === 0`: tiny planted seed dots in soil (crisp warm pixel dots)
> - `stage === 1`: `crops_16 [3, 3]` (`seedling`, drawn ~`26×26`)
> - `stage === 2`: `crops_16 [2, 3]` (`sprout_mid`, drawn ~`34×34`)
> - `stage >= 3` (`mature`): crop's dedicated cell from `crops_16.png` drawn ~`38×38`–`42×42` anchored at bottom-center of tile (`x + 16, y + 30`) so lush crops pop above the soil bed! Also usable directly in `drawItemIcon` / `getItemIconUrl` for all 14 harvested crops!

### `props_9.png` (`384×384`, `cell = 128×128`)
| Cell `[col, row]` | Prop / Machine ID | Pixel Slice `(sx, sy, sw, sh)` | Tight Content `(x, y, w, h)` | Render Size & Notes |
|---|---|---|---|---|
| `[0, 0]` | `keg` | `(0, 0, 128, 128)` | `(4, 4, 119, 120)` | Draw ~`38×38` anchored bottom-center — Oak wine barrel on cradle w/ brass tap |
| `[1, 0]` | `preserves_jar` | `(128, 0, 128, 128)` | `(9, 4, 109, 120)` | Draw ~`36×36` — Wooden preserves tub w/ berry jam drip |
| `[2, 0]` | `cheese_press` | `(256, 0, 128, 128)` | `(15, 4, 98, 120)` | Draw ~`38×38` — Timber screw press w/ golden wheel of cheese |
| `[0, 1]` | `sprinkler` | `(0, 128, 128, 128)` | `(8, 4, 112, 120)` | Draw ~`34×34` — Copper irrigation valve on stone plinth |
| `[1, 1]` | `quality_sprinkler` | `(128, 128, 128, 128)` | `(11, 4, 105, 120)` | Draw ~`36×36` — Ornate 4-nozzle golden sprinkler |
| `[2, 1]` | `scarecrow` | `(256, 128, 128, 128)` | `(12, 4, 104, 120)` | Draw ~`44×44` — Smiling burlap-and-straw-hat scarecrow |
| `[0, 2]` | `lantern` | `(0, 256, 128, 128)` | `(31, 4, 66, 120)` | Draw ~`46–52` tall — Timber street post w/ ornate iron bracket & glowing amber lantern |
| `[1, 2]` | `shipping_bin` | `(128, 256, 128, 128)` | `(4, 30, 120, 94)` | Draw ~`56×44` on `2×1` footprint — Sturdy iron-banded wooden shipping chest |
| `[2, 2]` | `arch_bridge` | `(256, 256, 128, 128)` | `(4, 48, 120, 76)` | **Hero Arched Wooden-and-Stone Footbridge!** Draw spanning `3×2` bridge tiles (`96×64` or `104×68` centered over `(20..22, 6..7)` & `(20..22, 16..17)` above the autotiled creek!) |

### `nature_props_9.png` (`384×384`, `cell = 128×128`)
| Cell `[col, row]` | Nature / Prop ID | Pixel Slice `(sx, sy, sw, sh)` | Tight Content `(x, y, w, h)` | Render Size & Notes |
|---|---|---|---|---|
| `[0, 0]` | `green_pine` | `(0, 0, 128, 128)` | `(24, 4, 79, 120)` | Lush snow-free emerald pine tree for Spring/Summer/Autumn (`pine` & `pine_cluster`)! |
| `[1, 0]` | `water_well` | `(128, 0, 128, 128)` | `(16, 4, 96, 120)` | Cobblestone & terracotta-roofed well w/ hanging bucket (`well` & `village_well`, `2×2` footprint) |
| `[2, 0]` | `wood_fence` | `(256, 0, 128, 128)` | `(4, 69, 120, 55)` | Warm honey-wood post-and-rail fence (`fence`, spans tile cleanly at `36×18` anchored bottom-center) |
| `[0, 1]` | `mossy_rock` | `(0, 128, 128, 128)` | `(4, 42, 120, 82)` | Smooth mossy farm boulder (`rock`, draw ~`30×22` anchored bottom-center) |
| `[1, 1]` | `tree_stump` | `(128, 128, 128, 128)` | `(4, 19, 120, 105)` | Rustic tree stump + firewood log (`stump` full cell, or log crop for `twig`!) |
| `[2, 1]` | `berry_bush` | `(256, 128, 128, 128)` | `(4, 21, 120, 103)` | Lush wildflower & berry bush (`weed` / `forage` / lush farm shrub, draw ~`32×28`) |
| `[0, 2]` | `mailbox` | `(0, 256, 128, 128)` | `(28, 4, 71, 120)` | Country wooden mailbox w/ red flag (`mailbox`, draw ~`28×44` anchored bottom-center) |
| `[1, 2]` | `tilled_soil` | `(128, 256, 128, 128)` | `(4, 25, 120, 99)` | Organic rounded 3-furrow tilled soil bed (slice exact content `(132, 281, 120, 99)` centered into `30×28` tile; multiply dark moist tint for watered soil!) |
| `[2, 2]` | `fishing_pier` | `(256, 256, 128, 128)` | `(4, 12, 120, 112)` | Wooden plank fishing pier deck w/ corner pilings (slice `(260, 268, 120, 112)` spanning `PIER` tiles cleanly over pond water!) |

### `card_biomes.png` (`640×640`, `cell = 320×320`, full-bleed opaque, lazy-loaded!)
| Cell `[col, row]` | Biome ID | Pixel Slice `(sx, sy, sw, sh)` | Mapped Stations & Cover-Crop Notes |
|---|---|---|---|
| `[0, 0]` | `farmstead` | `(0, 0, 320, 320)` | `farm` — Sunlit cottage, strawberry/pumpkin beds & golden lane (bias cover-crop slightly down `v ≈ 0.58`) |
| `[1, 0]` | `cherry_pond` | `(320, 0, 320, 320)` | `fishing` — Cherry blossom arched bridge, lotus pond & wooden pier (center cover-crop `v ≈ 0.54`) |
| `[0, 1]` | `village_tavern` | `(0, 320, 320, 320)` | `tavern`, `hall` — Twilight lantern-lit half-timber village square & stone well (bias cover-crop slightly down `v ≈ 0.62`) |
| `[1, 1]` | `windmill_forge` | `(320, 320, 320, 320)` | `workshop`, `ranch` — Autumn stone windmill, glowing hearth forge & waterwheel (center cover-crop `v ≈ 0.54`) |

### Full-Bleed 3:4 Booster Pack Covers (`300×400` opaque PNGs, DOM lazy-loaded!)
| Pack ID (`PACKS`) | Relative URL from `works/manor/` | Theme & Metallic Foil Crimp Palette |
|---|---|---|
| `meadow_pack` | `../../assets/manor/v4/pack_meadow.png` | Emerald Straw Hat & Clover — emerald-gold foil crimp |
| `harvest_five_pack` | `../../assets/manor/v4/pack_starlight.png` | Midnight Starlight Moon & Star — midnight-indigo & silver-gold crimp |
| `artisan_seal_pack` | `../../assets/manor/v4/pack_artisan.png` | Royal Amethyst 8-Point Sunburst — royal-amethyst & gold crimp |
| `legend_crest_pack` | `../../assets/manor/v4/pack_legend.png` | Imperial Crimson Royal Crown — imperial-crimson & burnished gold crimp |

---

## 3. Lean Boot Budget Summary
- **Tier 1 (Core Terrain & Crops — 8 sheets)**: 6 `cc0/` sheets + `tiny-farm/Tilemap/tilemap_packed.png` + `v4/crops_16.png`
- **Tier 2 (V4 Buildings, Trees, Props, Characters, Animals — 9 sheets)**: `v4/buildings_1.png`, `v4/buildings_2.png`, `v4/buildings_3.png`, `v4/trees_4season.png`, `v4/props_9.png`, `v2/workers/worker_sheet.png`, `v2/terrain/animal_{chicken,cow,sheep}_sheet.png`
- **TOTAL CANVAS PRELOAD = ONLY 18 SHEETS** (7 packed V4 master sheets + 6 CC0 terrain sheets + Tiny-Farm + worker_sheet + 3 animal sheets) — zero mis-sliced CC0 props!
