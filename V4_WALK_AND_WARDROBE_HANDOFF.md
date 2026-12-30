# 奈美西斯·曜影 V4 升级方案（自然 4 帧行走循环 + 《幻塔》风格曜影衣柜）& Codex 交接手册

> **本次升级目标**：
> 1. 将原有的单图摇摆走路升级为 **4 帧无缝真实步态循环（Walk Cycle）**，彻底消除滑步感；
> 2. 复刻《幻塔》6.6「奈美西斯·曜影」支持自由换时装与穿戴饰品的特性，建立可扩展的 **「曜影衣柜」双层换装架构**（整套时装目录热插拔 + 独立发饰贴图跨皮肤叠戴）。

---

## 1. 更自然的行走动画（4 帧真实步态循环）

美术组已使用**联合包围盒（Union BBox）像素级对齐**生成了 4 帧连贯行走贴图（均位于 `assets/sprites/`，`512×512` RGBA，零抖动）：
- `walk_01.png`：右脚前迈（Contact）
- `walk_02.png`：双腿交错收拢（Passing）
- `walk_03.png`：左脚前迈（Opposite Contact）
- `walk_04.png`：反向交错回位（Passing）

### Codex 实现要点
- `assets/assets_manifest.json` 中 `states.walk` 已更新为 4 帧数组与 `fps: 6.5`（约 `154ms/帧`）。
- 播放 `walk` 状态时，按 `walk_01 -> walk_02 -> walk_03 -> walk_04` 循环切帧；水平移动速度 `78px/s` 与步频同步，并把旧版的夸张摇摆（`amplitude_y_px: 6, tilt_deg: 3`）收敛为极轻微自然的脚步重心起伏（`amplitude_y_px: 2.5, tilt_deg: 1.2`），让双腿交替迈步成为视觉主角。
- 向左行走时对角色容器（含发饰叠层）整体水平镜像 `scaleX(-1)`。

---

## 2. 《幻塔》风格「曜影衣柜」系统（时装热插拔 + 独立发饰叠层）

配置文件：`assets/wardrobe.json`

### 2.1 独立发饰叠层（已交付 2 款可直接试戴）
- 已落盘两款 `256×256` RGBA 独立透明发饰贴图：
  - `assets/accessories/acc_thorn_crown.png`（暗紫荆棘小皇冠）
  - `assets/accessories/acc_gothic_cat_ears.png`（哥特蕾丝猫耳发箍）
- **渲染方式**：在角色 `<img>` 同级容器内叠加一个 `<img class="accessory-layer">`，根据 `wardrobe.json` 中的 `anchor: { x, y, scale, rotate_deg }` 定位在头顶并随角色呼吸/迈步/镜像完全同步运动；在 `hide_in_states`（如 `fall_glide` 双手举伞挡住头顶时）自动平滑隐藏。
- **优势**：只需画 1 张独立发饰图，即可无缝叠戴在所有已有和未来新增的时装上。

### 2.2 整套时装皮肤包热插拔（`assets/outfits/<outfit_id>/sprites/`）
- 预留标准化目录热插拔机制：切换时装 `outfit_id` 时，优先加载 `assets/outfits/<outfit_id>/sprites/<state>.png`，若某个冷门状态暂未提供该皮肤版本，自动无缝回退到默认皮肤 `assets/sprites/<state>.png`（绝不白屏或报错）。
- **换装演出**：切换衣服或发饰时，播放一次短暂的暗紫星芒闪光过渡动画 + 飘落白花瓣粒子，并在气泡中说一句专属换装台词（如“换上这件感觉怎么样？很合身吧。”）。
- **持久化 & 入口**：在右键菜单、菜单栏托盘与设置面板新增「曜影衣柜（换装 / 换发饰）」子菜单，选择结果自动持久化到 `userData` 配置中。

---

## 3. 可直接发给 Codex 的 V4 升级启动 Prompt

```text
请基于当前 Electron + TypeScript「奈美西斯·曜影」桌宠项目，按照 ./V4_WALK_AND_WARDROBE_HANDOFF.md 完成 V4 升级：

已准备好的新美术资产与配置：
- 4 帧零抖动步态序列帧：./assets/sprites/walk_01.png ~ walk_04.png（已注册到 ./assets/assets_manifest.json）
- 2 款独立透明发饰贴图：./assets/accessories/acc_thorn_crown.png、./assets/accessories/acc_gothic_cat_ears.png
- 衣柜配置文件：./assets/wardrobe.json

请实现以下内容并保持现有 V1~V3 功能不受影响：
1. 升级行走动画引擎：按 assets_manifest.json 的 frames 与 fps（6.5 FPS）流畅循环播放 walk_01~walk_04，将位移速度与轻微重心起伏同步，消除旧版滑步感。
2. 实现「曜影衣柜」系统（读取 assets/wardrobe.json）：
   - 支持整套时装皮肤包热插拔加载（优先读 outfits/<id>/sprites/，缺失帧自动回退默认 assets/sprites/）；
   - 实现头顶发饰叠加层（按 anchor 的 x/y/scale/rotate_deg 渲染，随角色呼吸、行走、左右镜像同步移动，在 hide_in_states 中自动隐藏）；
   - 切换发饰/时装时触发短暂的紫晶星芒过渡与换装提示气泡，并持久化当前穿搭。
3. 在右键菜单与设置窗口中加入「曜影衣柜（切换发饰 / 切换时装）」入口，补充单元测试（多帧步态推进测试、皮肤缺失回退测试、发饰锚点与隐藏状态测试），运行 npm run check 确保全部通过。
```
