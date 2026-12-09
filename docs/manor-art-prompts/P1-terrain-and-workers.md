# P1-A：地表纹理、自然装饰、动物与像素小人序列帧（15 个文件）

> **输出目录**：`public/assets/manor/v2/terrain/` 与 `public/assets/manor/v2/workers/`
> **统一前置风格词**：拼接 `README.md` 的 **Global Positive Prefix** 与 **Global Negative Prompt**。

---

## 一、四季无缝平铺像素草皮（`terrain/` · 4 张）
> **注意**：草皮为**满铺无缝纹理（Seamless Tileable）**，**不需要**透明底，**不需要**白边。请严格对齐 `artPack.js` 四季色板！

1. `grass_spring.png`（`128×128 px`）
```text
Stardew Valley inspired 16-bit pixel art, seamless tileable top-down grass ground texture, spring palette: main base #79be55, highlights #8ed062, midtone grass blades #6cb049, tiny scattered white and yellow spring wildflowers (#fff078), soft cozy organic pixel tufts, NO borders, NO grid lines, seamless repeating pattern
```

2. `grass_summer.png`（`128×128 px`）
```text
Stardew Valley inspired 16-bit pixel art, seamless tileable top-down grass ground texture, lush summer palette: main base #69b348, bright sun-kissed highlights #7ec656, deep grass tufts #48862e, tiny scattered warm marigold and coral petals, NO borders, NO grid lines, seamless repeating pattern
```

3. `grass_autumn.png`（`128×128 px`）
```text
Stardew Valley inspired 16-bit pixel art, seamless tileable top-down grass ground texture, iconic Stardew Valley warm autumn palette: golden-amber grass #c99742, warm honey highlights #dca951, russet tufts #946728, tiny scattered fallen maple leaves in orange-red, NO borders, NO grid lines, seamless repeating pattern
```

4. `grass_winter.png`（`128×128 px`）
```text
Stardew Valley inspired 16-bit pixel art, seamless tileable top-down snow ground texture, cozy winter palette: soft powder snow #cde0e8, bright snow highlights #e2f0f5, gentle cool blue-gray snowdrift shadows #98b4c2, NO borders, NO grid lines, seamless repeating pattern
```

---

## 二、自然装饰与农场道具（`terrain/` · 7 张，PNG-32 透明底，底部居中对齐）

5. `tree_pine_tall.png`（`32×64 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a tall lush evergreen pine tree, layered forest-green needle tiers with warm top-left sunlight highlights, sturdy brown wooden trunk, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

6. `tree_pine_small.png`（`32×48 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a cute young small pine tree, three fluffy green tiers with warm top-left sunlight highlights, short brown trunk, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

7. `bush_berry.png`（`32×32 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a round lush green berry bush dotted with bright red-pink wild berries, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

8. `sunflower.png`（`32×32 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a bright cheerful blooming sunflower with golden-yellow petals, warm brown seed center, green stem and two leaves, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

9. `shipping_bin.png`（`32×32 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of the iconic Stardew Valley wooden farm shipping bin chest, warm oak wood planks with dark iron corner bands and a slightly angled hinged wooden lid, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

10. `fence_h.png`（`32×32 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a horizontal wooden farm fence segment, two vertical oak posts connected by two horizontal wooden rails extending cleanly to left and right edges for seamless horizontal tiling, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background
```

11. `fence_v.png`（`32×32 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a vertical wooden farm fence segment, oak fence post and vertical rail extending cleanly from top to bottom edges for seamless vertical tiling, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background
```

---

## 三、农场小动物（`terrain/` · 3 张，`32×32 px`，PNG-32 透明底）

12. `animal_cow.png`（`32×32 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a cute chubby white-and-brown spotted dairy cow standing happily facing slightly right, pink snout, tiny horns, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

13. `animal_sheep.png`（`32×32 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of an adorable fluffy cream-white sheep with a soft round woolly body, cute dark brown face and tiny ears, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

14. `animal_chicken.png`（`32×32 px`）
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a plump cute white farm chicken with a tiny red comb and yellow beak, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

---

## 四、地图实时走动像素小人序列帧（`workers/` · 1 张）

15. `worker_sheet.png`（`128×128 px`，4 列 × 4 行，每格 `32×32 px`，PNG-32 透明底）
- **网格规范**：必须严格对齐 `4×4` 网格（每格 `32×32 px`）：
  - **第 1 行**：农夫装束（草帽 + 绿背带裤）— 4 帧（正面站立 / 行走左脚 / 行走右脚 / 挥手干活）
  - **第 2 行**：工匠/铁匠装束（皮围裙 + 棕色短发）— 4 帧同上
  - **第 3 行**：学者/文豪装束（圆框眼镜 + 暖色长衫）— 4 帧同上
  - **第 4 行**：贵族/名流装束（小礼帽/金边马甲）— 4 帧同上
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art character sprite sheet, strict 4x4 grid (16 frames total, each cell 32x32 px), cute chibi farmer/worker villagers in top-down 3/4 view. Row 1: straw-hat farmer in green overalls (idle, walk1, walk2, work pose). Row 2: blacksmith craftsman in leather apron (idle, walk1, walk2, work pose). Row 3: scholar in warm robe and glasses (idle, walk1, walk2, work pose). Row 4: noble merchant in waistcoat (idle, walk1, walk2, work pose). Crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, no grid lines drawn
```
*(注：若单次生成 4×4 网格容易错位，建议生产 Agent 分别生成 4 个小人后再用脚本精确拼装对齐到 `128×128` 网格，确保程序裁剪零偏移！)*
