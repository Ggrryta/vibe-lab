# P4：动物与建筑动态序列帧（6 个文件）

> **致资产生产 Agent（Workbuddy）**：本文件用于产出游戏内动态效果所需的精灵表（Sprite Sheets）。
> 请严格遵循 [README.md](./README.md) 的全局星露谷风格锁死词，并注意：**多帧序列图务必基于现有单帧原图做延伸或精确网格拼装**，确保帧间角色/建筑位置不抖动、不偏移！

---

## 一、3 张动物 4 帧动画表（`public/assets/manor/v2/terrain/`）

> **强制规格**：
> - 尺寸：**`128×32 px`**（严格横向等宽 4 格，每格精确 `32×32 px`），PNG-32 透明底。
> - **不要自带地面阴影**（阴影由程序统一在脚底绘制）。
> - **底部锚点**：每格内动物脚底距底边留 `2px`（即 `y = 30` 为脚底线），水平居中于各自 `32×32` 格子内。
> - **白色动物保护**：`animal_cow_sheet` 与 `animal_chicken_sheet` 严禁全局按颜色删白色，仅从外部四边做 Flood-Fill 去背！

### 1. `animal_cow_sheet.png`（`128×32 px`）
- **参考底图**：`public/assets/manor/v2/terrain/animal_cow.png`
- **4 帧内容（左 → 右）**：`站立 | 迈步A（左前蹄抬起） | 迈步B（右前蹄抬起） | 低头吃草`
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art sprite sheet, strict 4x1 horizontal strip (4 frames, each cell 32x32 px, total 128x32), cute white-and-brown spotted dairy cow facing right, NO ground shadow: Frame 1 standing idle, Frame 2 walking step A (left front hoof lifted), Frame 3 walking step B (right front hoof lifted), Frame 4 head lowered grazing grass. Crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, no grid lines drawn
```

### 2. `animal_sheep_sheet.png`（`128×32 px`）
- **参考底图**：`public/assets/manor/v2/terrain/animal_sheep.png`
- **4 帧内容（左 → 右）**：`站立 | 迈步A | 迈步B | 低头吃草`
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art sprite sheet, strict 4x1 horizontal strip (4 frames, each cell 32x32 px, total 128x32), adorable fluffy cream-white sheep with dark brown face, NO ground shadow: Frame 1 standing idle, Frame 2 walking step A (front leg lifted), Frame 3 walking step B (opposite leg lifted), Frame 4 head lowered grazing grass. Crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, no grid lines drawn
```

### 3. `animal_chicken_sheet.png`（`128×32 px`）
- **参考底图**：`public/assets/manor/v2/terrain/animal_chicken.png`
- **4 帧内容（左 → 右）**：`站立 | 迈步A | 迈步B | 低头啄米`
- **生图 Prompt**：
```text
Stardew Valley inspired 16-bit pixel art sprite sheet, strict 4x1 horizontal strip (4 frames, each cell 32x32 px, total 128x32), plump cute white farm chicken with red comb and yellow beak, NO ground shadow: Frame 1 standing idle, Frame 2 walking step A (left foot lifted), Frame 3 walking step B (right foot lifted), Frame 4 head bobbing down pecking seeds. Crisp pixel edges, dark warm wood-brown outline (#4a250d), isolated on solid pure white #FFFFFF background, no grid lines drawn
```

---

## 二、（可选）小人步态加强（覆盖 `public/assets/manor/v2/workers/worker_sheet.png`）

- **尺寸**：`128×128 px`（严格 `4×4` 网格，每格 `32×32 px`，PNG-32 透明底）
- **改造要求**：
  - 以现有 `public/assets/manor/v2/workers/worker_sheet.png` 为基准，**第 1 列（站立）与第 4 列（干活）保持不变**。
  - **仅加强第 2 列（迈左腿、摆右手）和第 3 列（迈右腿、摆左手）**：把双腿跨步幅度与手臂摆动幅度明显拉大（脚步左右拉开 3~4px 差异），让小人在地图上走动时步态更活泼！

---

## 三、（可选）2 栋动态建筑 2 帧表（`public/assets/manor/v2/buildings/`）

> **强制要求**：**强烈建议直接基于现有 `wheat_field.png` 与 `smithy.png` 做图生图高保真重绘或像素级局部动画合成**，确保左右两帧的建筑外框、屋顶、墙体、底边锚点 **100% 像素级重合不抖动**！

### 1. `wheat_field_sheet.png`（`256×128 px`，横向 2 帧各 `128×128`）
- **参考底图**：`public/assets/manor/v2/buildings/wheat_field.png`
- **2 帧内容（左 → 右）**：
  - **左帧（`x: 0..128`）**：所有金黄麦穗整体**向左微倾**（微风吹拂左摆）。
  - **右帧（`x: 128..256`）**：所有金黄麦穗整体**向右微倾**（微风吹拂右摆）。
  - 耕地泥土块、左上稻草人、右下木麦筐位置保持完全一致。

### 2. `smithy_sheet.png`（`256×160 px`，横向 2 帧各 `128×160`）
- **参考底图**：`public/assets/manor/v2/buildings/smithy.png`
- **2 帧内容（左 → 右）**：
  - **左帧（`x: 0..128`）**：熔炉**火光旺盛**（亮橙黄烈焰向外跃动、炉口与铁砧高光更亮，可带 1~2 颗火星）。
  - **右帧（`x: 128..256`）**：熔炉**火光柔和**（暗红余烬、火苗收缩、炉口亮度减弱）。
  - 石砌外墙、灰瓦屋顶、烟囱、木门、铁砧与水桶位置保持完全一致。
