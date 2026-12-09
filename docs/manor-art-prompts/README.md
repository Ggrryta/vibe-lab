# 《千亿打工人庄园》星露谷风（Stardew Valley）美术资产 Prompt 总纲

> **致资产生产 Agent**：本文档是 `public/assets/manor/v2/` 全套初版美术资产的**最高执行规范**。
> 本次初版目标：**完整对标《星露谷物语（Stardew Valley）》16-bit 温暖田园像素画风**（结合《开罗游戏》高辨识度建筑/小人可读性）。
> 请严格按照本目录的批次文件依次生成、后处理并落盘。

---

## 一、全局风格锁死词（Global Style Anchor）

所有生图 Prompt **必须** 继承以下核心风格词与负面约束，确保全游戏 70+ 张图画风、像素颗粒度、色温、描边完全统一：

### 1. 通用正向风格前缀（Global Positive Prefix）
```text
Stardew Valley inspired 16-bit pixel art, cozy warm pastoral indie farming game asset, crisp pixel edges, nearest-neighbor pixel grid, warm sunlight from top-left 45 degrees, soft warm shading, dark warm wood-brown pixel outline (#3b200c to #4a250d, NO pure black #000000 outline), rich cozy earthy palette, high readability, clean isolated sprite on solid pure white #FFFFFF background (for clean alpha cutout)
```
*(注：若生图工具原生支持透明背景 PNG-32，可将末尾替换为 `transparent background, PNG-32`。)*

### 2. 通用负面约束（Global Negative Prompt）
```text
blurry, anti-aliased, smooth gradient, vector art, oil painting, 3D render, realistic photo, isometric 45 degree diamond angle, pure black #000000 outline, dark gritty horror, cyberpunk neon, text, letters, numbers, watermark, signature, UI frame, messy background, cropped edges, extra limbs
```

---

## 二、强制技术与后处理流水线（每张图落盘前必做）

1. **视角统一**：
   - 建筑/地形/道具/人物：**Top-Down 3/4 俯视角**（与《星露谷物语》一致：正面朝向玩家，可见屋顶斜坡与前墙立面，**严禁斜 45° 等距菱形视角**）。
   - 名人肖像：**星露谷 NPC 对话头像风正面/微侧半身特写**。
2. **像素化与尺寸对齐**：
   - 推荐先在低分辨率像素感下保持硬边缘，最终导出**整数倍 Nearest-Neighbor（邻近采样）**到目标尺寸（如 `32×32` 逻辑像素放大 4 倍至 `128×128`，或 `128×160`）。
   - 严禁使用双线性/双三次模糊缩放，必须保留清晰可见的方形像素块感。
3. **干净去背（Alpha Cutout）**：
   - 导出 **PNG-32（带 Alpha 透明通道）**。
   - 若生图底色为纯白/纯色，去背时必须**彻底清除边缘 1px 灰边/白边（defringe）**，不得有半透明杂色残留。
4. **锚点对齐（建筑/树木/动物/人物）**：
   - **水平居中**，建筑底座或人物/动物脚底**紧贴图片底部边缘（保留 2px 透明内边距）**，顶部允许留白或屋顶自然靠近上边缘。
5. **四季参考色板（与 `works/manor/artPack.js` 一致）**：
   - 春草：`#79be55` / `#8ed062`；夏草：`#69b348` / `#7ec656`；秋草：`#c99742` / `#dca951`；冬雪：`#cde0e8` / `#e2f0f5`
   - 黄土路：`#d7a468`；水体：`#469bc2`；描边：`#3b200c` / `#4a250d`

---

## 三、分批执行顺序与文档索引

请按以下顺序分批交付，每批落盘到 `public/assets/manor/v2/` 对应子目录：

| 批次 | 文档 | 目标目录 | 包含资产 | 数量 |
| :--- | :--- | :--- | :--- | :--- |
| **P0** | [P0-buildings.md](./P0-buildings.md) | `public/assets/manor/v2/buildings/` | 10 栋核心庄园建筑 + 大风车独立旋转叶片 | 11 张 |
| **P1-A** | [P1-terrain-and-workers.md](./P1-terrain-and-workers.md) | `terrain/` & `workers/` | 四季草皮、松树、灌木、向日葵、出货箱、栅栏、3 种动物、打工人序列帧表 | 15 张 |
| **P1-B** | [P1-P3-portraits.md](./P1-P3-portraits.md) | `public/assets/manor/v2/portraits/` | 50 位世界名人像素半身肖像（分 P1 UR 10张 → P2 SSR 12张 → P3 SR/R/N 28张） | 50 张 |
| **P2** | [P2-packs-and-ui.md](./P2-packs-and-ui.md) | `packs/` & `ui/` | 4 款抽卡卡包封面 + 9 个 `24×24` 像素 UI 图标 | 13 张 |

---

## 四、每批交付自检清单（Agent 验收标准）

- [ ] 文件名与路径**逐字符一致**（全小写 + 下划线，无空格无中文）。
- [ ] 均为 **PNG-32 透明背景**（四季草皮 `grass_*.png` 与卡包封面除外，草皮为满铺无缝纹理）。
- [ ] 边缘为**硬像素锯齿（Nearest-Neighbor）**，无模糊、无白边残留。
- [ ] 图片内**无任何文字、字母、数字、签名或水印**。
- [ ] P0 建筑拼图横排预览时，10 栋建筑色温和谐、大小比例协调、一眼能分辨各自功能。
