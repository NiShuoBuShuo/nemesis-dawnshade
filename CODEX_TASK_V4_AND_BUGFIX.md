# Codex 执行任务单：窗口闪动 Bug 根治 + V4 升级（4 帧自然行走 & 曜影衣柜）

> **执行说明**：请严格基于当前 Electron + TypeScript 项目的现有代码（`src/`），在不破坏 V1/V2/V3 已有功能、配置兼容性和打包脚本（`package:mac`）的前提下，按以下要求完成修复与升级，并确保 `npm run check` 全部通过。

---

## 任务一：根治“切换其他应用时角色在左上角和右下角来回闪动”的 Bug（最高优先级）

### 1. 问题根因（已定位）
- 在 `src/main.ts` 中，`screen.on('display-metrics-changed', bounds)` 与 `display-removed` 会在切换应用、切多桌面或 macOS 菜单栏/Dock 状态微变时触发 `bounds()`。
- 当前 `bounds()` 执行了：
  ```ts
  win.setBounds({
    ...area,
    width: Math.min(680, area.width),
    height: Math.min(460, area.height),
  })
  ```
  其中 `...area` 会将窗口 `(x, y)` 瞬间重置到主屏幕工作区左上角 `(area.x, area.y)`；随后下一帧渲染进程 `src/pet.ts` 收到 `area` 事件又把 `originX = NaN` 并通过 `api.move(ox, oy)` 将窗口拉回右下角，造成肉眼可见的“左上 ↔ 右下”来回闪动。

### 2. 修复要求
1. **workArea 变更去重（`src/main.ts`）**：
   - 在 `bounds()` 中比对新获取的 `nextArea = screen.getPrimaryDisplay().workArea` 与当前 `area` 的 `x, y, width, height`。
   - 若四项数值完全相同，直接 `return`，不调用 `win.setBounds` / `win.setPosition`，也不发送 `area` IPC。
2. **严禁重置窗口坐标到左上角（`src/main.ts`）**：
   - 仅在首次初始化且尚未定位，或 `workArea` 真实发生变化时调整窗口尺寸与边界；
   - 保留窗口当前的 `cur = win.getBounds()`，将 `(cur.x, cur.y)` 限制（clamp）在新的 `area` 可见范围内后更新（仅在 `x/y/width/height` 确有变化时调用 `win.setBounds(..., false)`），**严禁使用 `...area` 把窗口拍回左上角**。
   - 首次启动时，也可以直接计算右下角初始位置再 `showInactive()`，避免冷启动首帧闪过左上角。
3. **渲染进程防冗余重置（`src/pet.ts`）**：
   - 收到 `e.kind === 'area'` 时，先比对新旧 `area` 是否有实质差异；
   - 仅在 `area` 变化时更新 `area` 并夹紧角色坐标 `(x, y)`，**不要无条件把 `originX = NaN`**，只在计算出的目标 `(ox, oy)` 确实不同于当前 `(originX, originY)` 时才调用 `api.move(ox, oy)`。

---

## 任务二：升级 V4 自然 4 帧行走动画（消除滑步感）

### 1. 已就位美术资产与配置
- 4 帧联合包围盒零抖动序列帧：`assets/sprites/walk_01.png`、`walk_02.png`、`walk_03.png`、`walk_04.png`
- 配置文件 `assets/assets_manifest.json` 中的 `states.walk` 已更新为：
  - `frames`: `["sprites/walk_01.png", "sprites/walk_02.png", "sprites/walk_03.png", "sprites/walk_04.png"]`
  - `fps`: `6.5`
  - `speed_px_per_sec`: `78`
  - `motion`: `{ type: "walk_cycle", amplitude_y_px: 2.5, period_ms: 615, tilt_deg: 1.2 }`

### 2. 实现要求
- 在 `src/pet.ts` 的 `draw()` 中，`case 'walk'` 改为按 `fps`（默认 `6.5`）循环推进帧索引：
  ```ts
  const frames = s.walk.frames
  const fps = s.walk.fps || 6.5
  const idx = Math.floor((a / 1000) * fps) % frames.length
  file = frames[idx]
  ```
- 保留与步频匹配的轻微重心起伏（`amplitude_y_px`）与极小倾角（`tilt_deg`），向左行走时保持整体水平镜像（`sx = dir`）。
- 确保 `init` 预加载逻辑会加载所有 `frames`（现有 `flatMap((s) => s.frames)` 已兼容，同时确认 `types.d.ts` 中 `walk` 补上可选 `fps?: number` 字段）。

---

## 任务三：实现《幻塔》风格「曜影衣柜」（发饰叠层 + 时装包热插拔）

### 1. 已就位美术资产与配置
- 衣柜配置：`assets/wardrobe.json`
- 首批 2 款独立透明发饰贴图（`256×256` RGBA）：
  - `assets/accessories/acc_thorn_crown.png`（暗紫荆棘小皇冠）
  - `assets/accessories/acc_gothic_cat_ears.png`（哥特蕾丝猫耳发箍）
- 时装扩展目录约定：`assets/outfits/<outfit_id>/sprites/<state>.png`（当前默认皮肤为 `dawnshade_default`，对应 `assets/sprites/`）。

### 2. 实现要求
1. **配置读取与持久化**：
   - 主进程读取 `assets/wardrobe.json`，在 `settings.json` 中持久化当前选中的 `outfit`（默认 `dawnshade_default`）与 `accessory`（默认 `none`），并通过 `init` 与 `settings` IPC 同步到渲染进程。
   - 动态扫描 `assets/outfits/<id>/sprites/` 是否存在真实图片文件：仅有实际贴图的时装标记为可用；未放贴图的皮肤槽位不展示或标记为“敬请期待”。
2. **整套时装热插拔 + 安全回退**：
   - 渲染进程加载状态图时，若当前 `outfit !== 'dawnshade_default'`，优先尝试加载该皮肤目录下对应帧；若某帧文件不存在，自动无缝回退到默认 `assets/sprites/<frame>`，**绝不白屏或抛异常**。
3. **独立发饰叠层渲染（`src/pet.ts`）**：
   - 当选中了非 `none` 发饰且当前 `pose` 不在发饰的 `hide_in_states`（如 `fall_glide`）中时，在 Canvas 中**角色同一变换坐标系内**（绘制角色 `drawImage` 之后、`ctx.restore()` 之前）叠加绘制发饰图片：
     - 锚点中心：`(anchor.x * size, anchor.y * size)`
     - 旋转：`anchor.rotate_deg`
     - 绘制边长：`anchor.scale * size`
   - 这样发饰会自动跟随角色的缩放、呼吸起伏、走路倾角以及左右镜像（`sx = dir`），完全不穿帮。
4. **交互入口与换装演出**：
   - 在托盘菜单、右键菜单以及设置窗口中新增「曜影衣柜」分组，支持一键切换发饰（原版白花蕾丝发饰 / 暗紫荆棘小皇冠 / 哥特蕾丝猫耳发箍）和已安装的时装。
   - 每次切换发饰或时装时，在角色周围触发一阵 `white_petal` + `violet_sparkle` 粒子特效，并弹出一条简短的换装气泡台词（如“换上这个感觉怎么样？很合身吧。”）。

---

## 任务四：测试与自检验收

1. 在 `tests/` 中补充单元测试，覆盖：
   - `workArea` 未变化时不触发窗口位移、变化时保持原位置 clamp 而不跳回左上角的纯逻辑测试；
   - `walk` 4 帧步态索引按 `fps` 正确循环推进测试；
   - 发饰在 `hide_in_states` 中隐藏、常规状态正确计算锚点以及时装缺失帧自动回退默认皮肤的测试。
2. 更新 `src/main.ts` 的 `--smoke` 冒烟测试（如适用），验证 4 帧行走与切换发饰不报错。
3. 运行 `npm run check`（`tsc && node --test tests/*.cjs`），确认零类型错误、所有测试全部通过。
