# P0：庄园 10 栋核心建筑 + 大风车叶片（11 个文件）

> **输出目录**：`public/assets/manor/v2/buildings/`
> **统一前置风格词**：所有 Prompt 均需拼接 `README.md` 中的 **Global Positive Prefix** 与 **Global Negative Prompt**。
> **通用锚点要求**：水平居中，底座紧贴底部（留 2px 透明内边距），Top-Down 3/4 俯视角（正面朝向玩家，严禁斜 45° 等距视角）。

---

## 1. `manor_hall.png` — 庄园主大宅
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：最气派的星露谷风双层木石庄园主洋房，红瓦尖顶、暖黄亮灯格子窗、木门廊、小金旗帜。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a grand cozy two-story manor farmhouse, warm red shingled pitched roof with stone chimney, cream timber-framed walls with dark oak beams, glowing warm yellow paned windows, welcoming wooden front porch with flower boxes and a tiny golden pennant flag on the roof peak, stone foundation steps, crisp pixel edges, warm sunlight from top-left 45 degrees, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

## 2. `wheat_field.png` — 摸鱼麦田
- **尺寸**：`128×128 px`（PNG-32 透明底）
- **设计要点**：整齐暖褐色星露谷耕地 + 金黄饱满麦穗 + 角落可爱稻草人与木麦筐。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a cozy golden wheat farm plot, neat rows of rich warm brown tilled soil (#d7a468) filled with lush ripe golden-yellow wheat stalks, a cute straw-hat scarecrow in the top-left corner, a small wooden harvest crate overflowing with wheat sheaves in the bottom-right corner, crisp pixel edges, warm sunlight from top-left 45 degrees, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background
```

## 3. `orchard.png` — 画饼果园
- **尺寸**：`128×128 px`（PNG-32 透明底）
- **设计要点**：2~3 棵圆润丰茂的星露谷风果树，挂满红彤彤大苹果，树下放一篮刚摘的果筐。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 view of a lush fruit orchard grove, two to three round fluffy green fruit trees heavy with bright red apples, rich grassy patch underneath with fallen petals, a woven wicker basket overflowing with red apples resting by the tree trunk, crisp pixel edges, warm sunlight from top-left 45 degrees, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background
```

## 4. `windmill_base.png` — 大风车磨坊（塔身，不含叶片）
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：高耸奶白色石砌/木架风车塔 + 棕色圆锥顶 + 门口麻袋（**严禁画风车叶片**，叶片由 `windmill_blades.png` 单独叠加旋转）。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a tall rustic countryside windmill tower WITHOUT blades or sails, cream-white stone and timber-framed cylindrical tower, warm brown conical shingled roof with a central wooden axle hub facing forward, wooden arched door at the base with tied flour sacks beside it, NO windmill blades, NO sails, crisp pixel edges, warm sunlight from top-left 45 degrees, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

## 5. `windmill_blades.png` — 大风车叶片（独立旋转层）
- **尺寸**：`128×128 px`（PNG-32 透明底）
- **设计要点**：居中对称十字木框白布风车叶，**旋转中心精确在 `(64, 64)`**，供程序原地旋转。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, flat front-facing symmetrical 4-blade wooden windmill sails cross, centered exactly in the middle of the canvas, warm oak wooden lattice frames with cream-white canvas cloth sails, small round wooden hub in the dead center, crisp pixel edges, warm sunlight from top-left, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background
```

## 6. `bakery.png` — 画大饼烘焙坊
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：温馨砖石小面包屋、顶部石烟囱、门口木橱窗摆着金黄圆面包/大饼招牌。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a cozy village bakery cottage, warm terracotta-orange tiled roof with a brick chimney puffing tiny white smoke, cream plaster and warm brick walls, large wooden display window showing golden-brown round loaves of bread, small wooden hanging sign shaped like a golden croissant/bread, warm lantern by the door, crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

## 7. `coffee_house.png` — 续命咖啡馆
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：复古木质咖啡小馆、棕白条纹遮阳篷、招牌上画着冒热气的白瓷咖啡杯、门口小圆桌。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a charming wooden coffee house cafe, warm espresso-brown shingled roof, brown-and-cream striped fabric awning over the front window, wooden signboard with a steaming white ceramic coffee cup icon (no text), tiny round bistro table with two chairs outside the door, warm cozy window glow, crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

## 8. `mine.png` — KPI 矿坑
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：灰褐岩石小山包 + 木梁支撑的漆黑矿洞口 + 矿车轨道 + 闪亮金矿石与铁镐。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a cozy mine entrance built into a warm gray-brown rocky hillside, sturdy wooden timber beams framing a dark mine tunnel entrance, iron minecart tracks leading out with a small wooden minecart filled with shiny gold ore nuggets, a pickaxe leaning against rocks and a glowing warm lantern hanging on the beam, crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

## 9. `smithy.png` — 996 铁匠铺
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：深灰石砌工坊 + 敞开式红火熔炉 + 铁砧铁锤 + 烟囱，暖红火光质感。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a sturdy stone blacksmith workshop (inspired by Stardew Valley Clint's smithy), dark slate-gray shingled roof with a heavy stone furnace chimney, open side forge glowing with warm bright orange-red fire, heavy iron anvil and hammer sitting outside on a wooden stump, wooden water quenching barrel, crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

## 10. `tavern.png` — 带薪摸鱼酒馆
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：紫红/深暖色屋顶的欧式乡村小酒馆（参考星露谷星之果实餐吧）、门口大橡木酒桶、挂着暖黄小灯笼与酒杯木牌。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a lively countryside tavern inn (inspired by Stardew Valley Stardrop Saloon), rich plum-burgundy tiled roof, warm timber and stone walls, glowing amber arched windows, two large oak wine barrels flanking the wooden double doors, warm glowing lanterns and a hanging wooden sign with a frothy beer mug icon (no text), crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

## 11. `dorm.png` — 蜗居员工宿舍
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：蓝灰瓦顶的双层温馨木头公寓，整齐两排亮着暖黄灯光的小窗户与门口花盆。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, top-down 3/4 front-facing view of a cozy two-story wooden worker dormitory cabin, slate-blue shingled pitched roof, warm honey-pine log cabin walls, two neat rows of four small glowing warm-yellow windows with wooden shutters, cute flower pots by the front wooden porch and a tiny laundry line on the side, crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

---

## 12. `academy.png` — 群星大书院（中后期奇观）
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：紫金学者风大书院，与 `manor_hall.png` / `tavern.png` 保持完全一致的**正面 3/4 俯视角（前立面正对屏幕下方、底边水平，严禁斜 45° 等距视角）**。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, JRPG flat front-facing 2D sprite, top-down 3/4 front-facing view (horizontal bottom edge, NO isometric 45 degree angle) of a grand scholarly academy hall, rich royal purple and gold-trimmed dome and pitched roofs, warm cream stone facade with tall arched library windows glowing warm yellow, grand wooden double doors with twin stone pillars and golden star crest above the lintel (NO text), crisp pixel edges, warm sunlight from top-left 45 degrees, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```

## 13. `wonder_tower.png` — 千亿巴别塔（终极奇观）
- **尺寸**：`128×160 px`（PNG-32 透明底）
- **设计要点**：层叠金辉石塔奇观，同样保持**正面 3/4 俯视角（底边水平、正面朝下，严禁斜 45° 等距）**。
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art, JRPG flat front-facing 2D sprite, top-down 3/4 front-facing view (horizontal bottom edge, NO isometric 45 degree angle) of a majestic multi-tiered golden stone wonder tower (Tower of Babel inspired), 3 receding warm sandstone and gleaming gold-trimmed tiers with arched colonnades, glowing golden beacon brazier and starry finial at the top spire, lush tiny hanging vines on the stone terraces, grand arched front entrance at the bottom center, crisp pixel edges, warm sunlight from top-left 45 degrees, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, bottom-center aligned
```
