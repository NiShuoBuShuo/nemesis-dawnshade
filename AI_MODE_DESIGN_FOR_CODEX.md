# 奈美西斯·曜影 V2「智能伴侣模式（LLM Mode）」设计方案 & Codex 研发交接手册

> **目标**：在不破坏 V1（Electron + TypeScript）现有轻量架构、透明穿透与高颜值美学的前提下，新增可一键开关的 **LLM 智能模式**，让奈美西斯·曜影实现**自然对话 + 自主情绪动作/特效演出 + 语音/行为事件感知 + 轻量记忆 + 自然语言控桌宠**。

---

## 1. 新增美术资产（已落盘至 `assets/sprites/`）

为配合智能对话与丰富情绪反馈，美术组新增了 2 张与 V1 完全同画风、同规格（`512×512` RGBA 原生透明，脚底锚点对齐）的角色状态贴图，并已注册到 `assets/assets_manifest.json`：

| 新增文件 | 状态名 | 触发场景 |
| :--- | :--- | :--- |
| `assets/sprites/thinking.png` | `thinking` | 用户发送消息后、等待 LLM 返回期间播放（单指点唇仰望 + 头顶紫色新月星芒），替代生硬的 Loading 文字 |
| `assets/sprites/shy_pout.png` | `shy_pout` | 被夸奖/调侃/连续拖拽时由 LLM 自主触发（鼓嘴脸红轻捏丝带），极大丰富人格反差萌 |

加上 V1 原有动作，LLM 现在可以真实调度 **7 种演出状态**（`idle` / `walk` / `happy` / `shy_pout` / `skill_canopy` / `alert_focus` / `sleep`）+ 思考态 `thinking` + 底层特效 `vfx_thorns_ring.png` + 多种粒子。

---

## 2. 核心架构设计（贴合现有 `src/` 目录，零额外 npm 依赖）

现有项目基于 Electron 45 + Node 24（已原生内置 `fetch` 和 `safeStorage`），**无需安装任何 OpenAI SDK 或重型依赖**即可完成全部升级。

### 2.1 建议新增/扩展的模块划分
- `src/aiService.ts`（**主进程运行**）：
  - 读取 `assets/ai_persona_config.json` 作为默认人设与输出协议；
  - 管理配置持久化（存入 `app.getPath('userData')/ai-config.json`，API Key 优先使用 Electron `safeStorage.encryptString()` 加密存储，本地 Ollama 模式允许空 Key）；
  - 通过原生 `fetch` 调用任意 **OpenAI 兼容 Chat Completions API**（`/chat/completions`），支持 `response_format: { type: "json_object" }`，并自带 JSON 容错解析（剥离意外的 ```json 包裹，解析失败时降级为纯文本 `reply` + `idle`，绝不崩溃）；
  - 维护短期对话历史（最近 12 轮）与长期记忆「曜影笔记本」（最多 8 条，存入 `userData/ai-memory.json`）；
  - 实现 12 秒超时熔断（`AbortController`）与主动事件冷却锁（默认 10 分钟内最多主动触发 1 次 LLM 事件，避免浪费 Token）。
- `src/main.ts` & `src/preload.ts`：
  - 新增 IPC 通道：
    - `ai:chat`（渲染进程发送用户文本 -> 主进程调 LLM -> 返回结构化 `AiResponse`）
    - `ai:event`（渲染进程上报行为事件，如 `drag_repeated` / `pet_streak` / `late_night_care` / `focus_completed` -> 若智能模式开启且冷却已过，返回智能回应，否则返回 `null` 走 V1 本地台词）
    - `ai:get-config` / `ai:save-config` / `ai:test-connection` / `ai:clear-memory`
  - 新增全局快捷键 `CommandOrControl+Shift+N`：一键唤起/收起桌宠极简对话输入框。
  - 新增独立无压迫感的小窗口 `settings.html`（通过菜单栏托盘或右键菜单“智能模式设置...”打开）：配置 Provider 预设（OpenAI / DeepSeek / Gemini / 本地 Ollama）、Base URL、Model、API Key、连接测试按钮、记忆查看与清空按钮。
- `src/pet.ts` & `src/pet.css` & `src/index.html`：
  - **极简浮动输入条（Chat Dock）**：平时完全隐藏，按下快捷键或点击角色旁悬浮的暗紫星芒图标时，在角色脚下柔滑展开一条紧凑单行毛玻璃输入框（按回车发送，按 `Esc` 或点击外部自动收起；输入框展开时临时取消该区域的鼠标穿透并让窗口获取焦点 `focus()`）。
  - **思考态衔接**：发送消息瞬间，角色切入 `thinking` 状态并轻微漂浮，气泡显示柔和的暗紫呼吸点点（`···`）；收到回复后立即执行 JSON 中的“四联反馈”：
    1. 气泡展示 `reply`（支持点击气泡查看最近 10 轮折叠历史）；
    2. 角色切入 `action` 对应姿态（`shy_pout` / `happy` / `skill_canopy` / `walk` / `alert_focus` / `sleep` 等）；
    3. 按 `vfx` 和 `particles` 触发旋转荆棘光环或白花瓣/紫晶粒子；
    4. 解析并执行 `command`（如 `start_focus:30` 自动开启 30 分钟番茄钟专注结界、`stop_focus` 停止专注、`cast_canopy` 释放荆棘华盖、`toggle_walk` 切换巡游）。

---

## 3. 结构化行为反馈协议（Structured JSON）

主进程与渲染进程之间传递的标准响应类型（建议加入 `src/types.d.ts`）：

```ts
export type AiActionState =
  | 'idle'
  | 'walk'
  | 'happy'
  | 'shy_pout'
  | 'skill_canopy'
  | 'alert_focus'
  | 'sleep';

export interface AiTurnResponse {
  reply: string;
  action: AiActionState;
  vfx: 'none' | 'thorns_ring';
  particles: 'none' | 'white_petal' | 'violet_sparkle' | 'amethyst_shard' | 'sleep_zzz';
  mood_delta: number;
  command: string; // "none" | "start_focus:25" | "stop_focus" | "toggle_walk" | "cast_canopy"
  memory_note?: string;
  fallback?: boolean; // true 表示网络失败或未配置 Key，已优雅降级
}
```

---

## 4. 安全、成本与体验防呆设计

1. **双模式零侵入**：右键菜单 & 菜单栏托盘提供「智能模式（AI 伴侣）」复选框。关闭时 100% 为零网络、零延迟的 V1 纯本地桌宠；开启但未填 API Key 时，提示打开设置面板并优雅回退本地台词。
2. **macOS 透明窗口输入焦点要点**：Electron 透明悬浮桌宠窗口默认可能设置了 `focusable: false` 或点击穿透；当用户点击“聊天按钮”或按 `Cmd+Shift+N` 打开输入框时，主进程需动态确保窗口可聚焦（`win.setIgnoreMouseEvents(false)` + `win.focus()`），收起输入框后立即恢复原本的透明穿透状态。
3. **测试覆盖**：扩展 `tests/`，新增纯单元测试验证 `aiService` 的 JSON 容错解析（含 Markdown 代码块包裹、非法 action 枚举回退、command 指令解析、冷却锁逻辑）。

---

## 5. 可直接发给 Codex 的 V2 升级启动 Prompt

把下面这段话直接发给当前目录下的 Codex，即可在现有代码上无缝完成 V2 智能模式升级：

```text
请基于当前已经完成的 Electron + TypeScript「奈美西斯·曜影」桌宠项目，按照新方案无缝升级 V2「智能伴侣模式（LLM Mode）」。

新增的设计文档与美术资产已全部就位：
- V2 设计与交接规范：./AI_MODE_DESIGN_FOR_CODEX.md
- 人设 Prompt 与行为协议配置：./assets/ai_persona_config.json
- 已更新的资产清单（新增 thinking、shy_pout）：./assets/assets_manifest.json
- 新增透明贴图：./assets/sprites/thinking.png、./assets/sprites/shy_pout.png

请严格阅读 AI_MODE_DESIGN_FOR_CODEX.md 与 assets/ai_persona_config.json，在不破坏现有 V1 所有功能与打包脚本的前提下实现以下升级：
1. 在主进程新增 src/aiService.ts（仅使用 Node 原生 fetch，不新增冗余 npm 依赖），支持任意 OpenAI 兼容接口（内置 OpenAI / DeepSeek / Gemini / 本地 Ollama 预设），使用 Electron safeStorage 加密保存 API Key，严格解析结构化 JSON（含容错降级、12s 超时熔断、12 轮短期记忆 + 8 条长期记忆 + 10 分钟主动事件冷却锁）。
2. 在桌宠渲染层接入 thinking（等待回复思考态）和 shy_pout（害羞微嗔态），实现极简哥特暗紫毛玻璃单行输入框（支持角色旁快捷按钮与全局快捷键 Cmd/Ctrl+Shift+N 唤起，正确处理 macOS 悬浮窗聚焦与收起后恢复鼠标穿透），收到 LLM 回复后联动执行气泡回复 + 角色动作切换 + 特效/粒子 + 系统指令（如 start_focus:30 自动开启番茄钟）。
3. 在右键菜单与 macOS 菜单栏托盘中增加「智能模式开关」和「智能模式设置...」独立小窗（支持切换预设、填 Base URL/Model/API Key、一键测试连接、查看与清空记忆）。
4. 补充单元测试覆盖 JSON 容错解析、枚举校验、指令解析与冷却逻辑，并运行 npm run check 确保全部通过。
```
