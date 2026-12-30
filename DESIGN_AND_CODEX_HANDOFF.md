# 奈美西斯·曜影（Nemesis - Dawnshade）桌面宠物策划案 & Codex 研发交接手册

> **分工说明**：本套文档与 `assets/` 下的全套标准化透明美术素材由策划 & 美术组产出，**程序架构、窗口渲染、物理动画与系统集成交由 Codex 实现**。

---

## 1. 角色核心定位与设计灵魂

- **原型角色**：《幻塔》6.6 异能属性拟态「奈美西斯·曜影」（Nemesis - Dawnshade），专属武器「荆棘华盖」（Thorned Canopy）。
- **核心台词气质**：“一把能够毁灭穹宇的利器，亦是为你遮狂风避暴雨的伞。”
- **桌面人设**：温柔、优雅、自带暗紫哥特神秘感与守护气质，偶尔被突然拎起时会流露出可爱的小慌张。
- **最具记忆点的招牌交互**：
  1. **撑伞缓降（`fall_glide`）**：鼠标拖拽松手后，她不会硬邦邦砸到屏幕底部，而是立即高举「荆棘华盖」像降落伞一样随风左右轻摆、优雅缓降落地。
  2. **荆棘华盖结界（`skill_canopy`）**：双击角色或开启“专注守护”时，底层叠加旋转的 `vfx_thorns_ring.png` 暗紫月相荆棘光环，配合角色浮空施法姿态，辨识度拉满。

---

## 2. 美术资产清单（全部位于 `assets/`）

所有图片均为 **512×512 PNG（32-bit RGBA 原生透明通道）**，已在 Retina 高分屏 2× 显示下优化锐度，且角色均以脚底中点 `(0.5, 0.965)` 对齐；`idle_open.png` 与 `idle_blink.png` 为**像素级严格对齐**，眨眼切换零抖动。

| 文件路径 | 用途 | 动画 / 渲染说明 |
| :--- | :--- | :--- |
| `assets/sprites/idle_open.png` | 待机（睁眼） | 默认状态，搭配程序轻微上下悬浮呼吸（±5px / 3.2s） |
| `assets/sprites/idle_blink.png` | 待机（闭眼眨眼） | 每 2.8–5.6 秒随机闪烁 140ms 实现自然眨眼 |
| `assets/sprites/walk.png` | 桌面巡游 | 默认朝右，向左移动时水平镜像（`scaleX(-1)`），叠加轻微浮动步态 |
| `assets/sprites/drag.png` | 鼠标拖拽悬空 | 无多余手部遮挡；根据鼠标横向拖动速度计算钟摆式微倾（±14°） |
| `assets/sprites/fall_glide.png` | 招牌·撑伞缓降 | 松手离地高度 > 40px 触发；低重力匀速缓降 + 正弦左右轻摆 |
| `assets/sprites/happy.png` | 摸头/点击开心 | 单击角色或连续划过头部触发；弹跳微动 + 飘落白花瓣/紫晶粒子 |
| `assets/sprites/skill_canopy.png` | 彩蛋·荆棘华盖展开 | 双击角色或右键触发；底层叠加旋转发光的 `vfx_thorns_ring.png` |
| `assets/sprites/sleep.png` | 挂机打盹小憩 | 连续 3 分钟无交互进入；缓慢呼吸缩放 + 头顶飘出 `Zzz` |
| `assets/sprites/alert_focus.png` | 专注守护 / 提醒 | 番茄钟结束、喝水提醒或整点问候时切换，并弹出哥特风气泡 |
| `assets/vfx/vfx_thorns_ring.png` | 独立特效·荆棘光环 | 置于角色图层下方，持续缓慢旋转（24°/s）并带呼吸缩放 |
| `assets/ui/app_icon.png` | 应用与 Dock 图标 | 暗紫哥特星芒圆角徽章头像，可直接转换 `.icns` / `.ico` |
| `assets/preview_sheet.png` | 全套资产暗底总览图 | 用于快速核对全部 11 张资产状态 |
| `assets/assets_manifest.json` | 机器可读配置清单 | 含状态参数、物理曲线、哥特配色表与 22 条完整中文台词 |

---

## 3. 状态机与核心交互规则（供 Codex 实现）

### 3.1 基础交互矩阵
- **左键单击**：切换至 `happy`（2.2s），随机弹出 `pet_happy` 气泡台词，并在角色周围生成 6–10 个轻量 Canvas/CSS 粒子（淡紫星芒 + 小白花瓣）。
- **鼠标在头顶快速左右轻抚（抚摸判定）**：连续触发 `happy`，累计好感度（可选持久化）。
- **左键双击**：触发招牌彩蛋 `skill_canopy`（3.6s），角色轻微上浮 16px，底层淡入并缓慢旋转 `vfx_thorns_ring.png`，弹出 `skill_canopy` 台词。
- **左键按住拖拽**：立即进入 `drag` 状态，弹出 `drag_start` 台词；根据拖动水平速度 `vx` 施加弹性旋转角度（`clamp(vx * 0.35, -14deg, 14deg)`）。
- **拖拽松手**：
  - 若当前位置距屏幕工作区底边（Dock 上沿）> 40px：进入 `fall_glide`（撑伞缓降），以低重力 + 最大下落速度 `145px/s` 配合正弦横摆飘落，触地瞬间切回 `idle` 并做一次轻微弹性落地缓冲。
  - 若距离底边 <= 40px：直接吸附回底边并切回 `idle`。
- **自主行为 AI（非忙碌时）**：
  - 每隔 12–25 秒随机决定：保持 `idle`（60%）、向左/右开始 `walk` 巡游一段距离（30%）、或原地触发一次简短微动作/自言自语（10%）。
  - 鼠标靠近屏幕边缘时自动掉头，绝不跑出可见工作区。
- **挂机休眠**：连续 180 秒无用户交互自动切入 `sleep`；任意鼠标点击或拖拽立即唤醒回 `idle`。

### 3.2 进阶守护功能（建议一期同步落地）
1. **哥特暗紫对话气泡**：参考 `assets_manifest.json` 的 `theme` 配色（深紫半透明毛玻璃 `#181424` + 淡紫金细边框 + 打字机或柔滑淡入动画），气泡自动显示在角色头顶安全区域（靠近屏幕上沿时自动挪到侧方）。
2. **「荆棘华盖」专注番茄钟**：
   - 右键菜单或状态栏菜单可一键开启（默认 25 分钟专注 / 5 分钟休息）。
   - 专注期间：角色安静待在屏幕角落，脚下可选择保留极低透明度（25%）缓慢旋转的 `vfx_thorns_ring.png` 作为“专注结界”指示器，并暂停自主乱跑。
   - 专注结束：切换至 `alert_focus` + 弹出温柔提醒气泡 + 可选柔和提示音。
3. **右键菜单 & macOS 菜单栏（Tray）控制**：
   - 释放「荆棘华盖」彩蛋
   - 开启/停止专注番茄钟（25m / 45m）
   - 切换缩放尺寸（小 160px / 中 220px / 大 300px）
   - 切换“允许自由巡游 / 固定原地”
   - 切换“窗口置顶（Always on Top）”与“鼠标穿透模式（只看不可点，防误触）”
   - 显示 / 隐藏 / 退出

---

## 4. 技术架构建议（优先 macOS，兼顾跨平台）

- **首选方案：Tauri 2 (Rust + Web/HTML5 Canvas/CSS) 或 Electron (TypeScript + HTML5)**
  - **为什么推荐**：Web 层做 CSS/Canvas 补间动画（呼吸、弹簧摇晃、撑伞正弦缓降、光环旋转、粒子飘落、毛玻璃气泡）效果极度丝滑，开发最快，且天然支持透明无边框置顶窗口。
  - **macOS 关键细节**：
    - 窗口配置：`transparent: true`, `decorations: false`, `alwaysOnTop: true`, `hasShadow: false`，并启用多桌面可见（`NSWindowCollectionBehaviorCanJoinAllSpaces`），切换全屏/桌面时奈美西斯也能一直陪在身边。
    - **精准点击穿透**：非透明像素区域响应鼠标，完全透明背景区域将鼠标事件透传给底层应用（避免矩形透明窗口挡住用户点代码编辑器或浏览器）。
    - **工作区底边识别**：使用屏幕 `visibleFrame / workArea` 的底边作为“地面”，这样她会稳稳站在 macOS Dock 上方而不是掉进 Dock 后面。
- **备选轻量方案：Python + PySide6 (Qt6)**（如果不希望引入 Node/Rust 工具链，Qt 的 `WA_TranslucentBackground` + `FramelessWindowHint` + `QGraphicsOpacityEffect` 也能很好实现）。

---

## 5. 可直接发给 Codex 的启动 Prompt

你可以把下面这段话直接复制给 Codex，让它基于当前目录直接开工：

```text
请帮我在当前目录下实现「奈美西斯·曜影（Nemesis - Dawnshade）」桌面宠物应用（优先完美适配 macOS，兼容 Windows）。

项目目录里已经准备好了全套标准化美术资产与配置：
- 策划与研发规范：./DESIGN_AND_CODEX_HANDOFF.md
- 资产与台词配置表：./assets/assets_manifest.json
- 角色透明贴图（512x512 RGBA）：./assets/sprites/*.png
- 独立特效光环：./assets/vfx/vfx_thorns_ring.png
- 应用图标：./assets/ui/app_icon.png

请严格读取 DESIGN_AND_CODEX_HANDOFF.md 和 assets/assets_manifest.json，按以下要求实现完整可运行的桌宠项目：
1. 使用 Electron + TypeScript（或 Tauri 2，优先选你最稳妥、一条命令即可本地启动的方案）构建透明无边框置顶窗口，支持 macOS 菜单栏托盘图标与多桌面常驻，且透明区域不拦截鼠标点击。
2. 完整实现 8 个角色状态（idle 含自然眨眼与呼吸悬浮、walk 左右镜像巡游、drag 速度驱动钟摆晃动、fall_glide 招牌撑伞低重力正弦缓降、happy 摸头粒子反馈、skill_canopy 叠加底层旋转 vfx_thorns_ring 光环、sleep 挂机打盹、alert_focus 专注提醒）。
3. 实现哥特暗紫毛玻璃风格对话气泡（读取 manifest 中的 dialogues）、轻量粒子特效（白花瓣与紫晶星芒）、右键菜单（缩放、固定/巡游、番茄钟专注模式、置顶/穿透开关、触发彩蛋）。
4. 提供清晰的 README.md 和一键启动命令，并确保代码运行前完成基础自检。
```
