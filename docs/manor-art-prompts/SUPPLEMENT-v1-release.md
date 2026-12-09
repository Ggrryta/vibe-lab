# 初版发布补齐批次（P0 12 张 + P1 17 张 = 共 29 张）

> **致资产生产 Agent（Workbuddy）**：本文件汇总本次初版发布前最后补齐的 29 张资产。
> 请先遵循 [README.md](./README.md) 的全局星露谷风格锁死词与去背/锐化流水线，并特别注意以下**两条历史避坑经验**：
> 1. **建筑视角锁死**：`academy.png` 和 `wonder_tower.png` **必须**与 `public/assets/manor/v2/buildings/manor_hall.png`、`tavern.png` 保持一致的**正面 3/4 俯视角（底边水平、前立面正对屏幕下方，严禁斜 45° 等距菱形视角）**。建议用 `manor_hall.png` 做图生图参考或使用 `JRPG flat front-facing 2D sprite` 措辞。
> 2. **白色区域保护（肖像与卡背）**：多位名人（爱因斯坦、牛顿、达·芬奇、李白、孔子等）有**白发、白胡子、白衣或白羽扇**，**严禁按颜色全局删除白色像素**！去背必须使用**仅限画布外围四边连通域的 Flood-Fill**，确保人物内部白色像素 100% 不透明。

---

## 第一部分：P0｜初版发布必补（12 张）

### A. 10 位 UR 人类群星像素肖像（`public/assets/manor/v2/portraits/` · `128×128 px`，PNG-32 透明底）
直接读取 [P1-P3-portraits.md](./P1-P3-portraits.md) 中的 **「第一批：P1 · 10 位 UR 人类群星」**（`celeb_001.png` ~ `celeb_010.png`）：
- `celeb_001.png` 爱因斯坦
- `celeb_002.png` 牛顿
- `celeb_003.png` 袁隆平
- `celeb_004.png` 诸葛亮
- `celeb_005.png` 达·芬奇
- `celeb_006.png` 秦始皇
- `celeb_007.png` 居里夫人
- `celeb_008.png` 尼古拉·特斯拉
- `celeb_009.png` 艾伦·图灵
- `celeb_010.png` 武则天

### B. 2 座中后期奇观建筑（`public/assets/manor/v2/buildings/` · `128×160 px`，PNG-32 透明底，底部留 `2px` 居中对齐）
直接读取 [P0-buildings.md](./P0-buildings.md) 新增的第 12、13 项：
- `academy.png`（🏛️ 群星大书院：紫金学者风书院建筑）
- `wonder_tower.png`（🗼 千亿巴别塔：层叠金辉石塔奇观）

---

## 第二部分：P1｜强烈建议补齐（17 张）

### A. 12 位 SSR 时代巨擘像素肖像（`public/assets/manor/v2/portraits/` · `128×128 px`，PNG-32 透明底）
直接读取 [P1-P3-portraits.md](./P1-P3-portraits.md) 中的 **「第二批：P2 · 12 位 SSR 时代巨擘」**（`celeb_011.png` ~ `celeb_022.png`）：
- `celeb_011.png` 李白
- `celeb_012.png` 苏轼
- `celeb_013.png` 马斯克
- `celeb_014.png` 乔布斯
- `celeb_015.png` 巴菲特
- `celeb_016.png` 梵高
- `celeb_017.png` 爱迪生
- `celeb_018.png` 鲁班
- `celeb_019.png` 沈万三
- `celeb_020.png` 孔子
- `celeb_021.png` 拿破仑
- `celeb_022.png` 巴尔扎克

### B. 1 张精致像素卡背（`public/assets/manor/v2/packs/card_back.png` · `196×312 px`，PNG-32 透明底）
见 [P2-packs-and-ui.md](./P2-packs-and-ui.md) 第 5 项（深红木橡木+鎏金边角+星辰罗盘徽章，无文字无字母）。

### C. 4 枚新功能像素 UI 图标（`public/assets/manor/v2/ui/` · `24×24 px`，PNG-32 透明底）
见 [P2-packs-and-ui.md](./P2-packs-and-ui.md) 第 10~13 项：
- `icon_rank.png`（庄园星级勋章）
- `icon_job.png`（转职学士帽）
- `icon_tea.png`（延寿长生茶杯）
- `icon_bgm.png`（音乐音符）
