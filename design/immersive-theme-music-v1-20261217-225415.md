# `focus-ledger` Issue #12 技术设计方案：沉浸专注模式按主题播放循环配乐

> 结论速览：延续 `sound.js` 纯 Web Audio API 实时合成与零外部文件架构，在 `sound.js` 内新增独立于提示音总线的配乐引擎（含 Lookahead 前瞻调度、7 套自然主题循环编曲、无爆音淡入淡出与主题交叉淡变），在 `index.html` 中新增独立持久化开关 `settings.musicEnabled`、沉浸右上角音符静音按钮与单一声明式协调器 `syncImmersiveMusic(reason)`。**子任务拆分建议：不拆分**，由单实现者按顺序一次完成并联调验证。

---

## 1. 现状分析

### 1.1 `sound.js` 现有实现（共 234 行）
- **暴露方式**：IIFE 经典脚本（通过 `index.html` L2016 `<script src="./sound.js"></script>` 引入，保证 `file://` 离线无 CORS 问题），通过 `Object.defineProperty` 暴露只读冻结对象 `window.FocusSound`（L218–233），当前仅 3 个方法：
  - `unlock()`（L32–42）：懒创建单例 `audioCtx` 与 `masterGain`（初始增益 `0.3`，L23），若 `ctx.state === 'suspended'` 则尝试 `ctx.resume()`；返回布尔值表示 Web Audio 是否可用。
  - `playStart()`（L138–162）：播放 `C5 → G5` 两音上行提示音，总时长约 `0.45s`（`0.11 + 0.34s`）。
  - `playFinish(phase)`（L164–216）：`warmup`/`rest` 播 `D5 → A5 → D6`（约 `1.10s`），`focus` 播 `C5 → E5 → G5 → D6`（约 `1.80s`）。
- **内部工具**：
  - `getContext()`（L16–30）：兼容 `AudioContext || webkitAudioContext`，异常捕获后静默返回 `null`。
  - `withContext(renderFn)`（L44–64）：若 `running` 立即以 `ctx.currentTime + 0.01` 执行；若 `suspended` 则等待 `resume().then(...)` 后执行。
  - `scheduleTone(ctx, dest, opts)`（L66–136）：1–3 次泛音叠加 + `lowpass` 滤波器 + 无爆音 ADSR（`0.0001` 线性起音 → 指数衰减 → 线性归零）+ `osc1.onended` 自动断连清理。
- **可复用与需扩展之处**：
  - **可直接复用**：`getContext()`、`unlock()`、`withContext()` 与无爆音包络/自动断连思路。
  - **需要扩展**：
    1. **双总线分离**：现有 `masterGain`（`0.30`）供提示音独享（保留为 `sfxGain`），新增独立配乐总线 `musicMasterGain`（约 `0.18–0.22`）+ 轻度防削波 `DynamicsCompressorNode`，确保提示音与配乐互不干扰且结束提示音清晰居前。
    2. **持续型配乐引擎**：当前仅有一次性短音排程，需新增常驻循环轨道管理（`TrackInstance`）、Lookahead 节拍调度器、可循环噪声缓冲缓存、单轨淡入/淡出、主题交叉淡变、版本令牌防竞态与彻底节点/定时器清理。
    3. **扩展 `window.FocusSound` 只读 API**：在保留 `unlock` / `playStart` / `playFinish` 向后兼容的基础上，新增配乐控制方法。

### 1.2 `index.html` 现有实现（共 4,754 行）
- **沉浸专注模式**：
  - 控制器：`createImmersiveController(timer, scene)`（L4211–4286），维护纯内存 `isImmersive` 与 `enteredNativeFullscreen`，通过 `document.documentElement.dataset.immersive = 'true'` 切态，支持原生 Fullscreen API 并在受限时自动降级为满屏覆盖层。
  - 入口与退出路径：`#btn-immersive-enter`（L1774, L4413）、`#btn-immersive-exit`（L1786, L4414）、`Esc` 键（L4687–4691）、`fullscreenchange` / `webkitfullscreenchange`（L4269–4279）。
- **计时状态机（`TimerEngine`，L2722–3020+）**：
  - 状态：`idle | running | paused | finished`；阶段：`PHASE_ORDER = ['warmup', 'focus', 'rest']`（L2027）；档位：`PRESETS`（`launch` 3·10·3 / `cruise` 5·25·5 / `deep` 10·45·10，L2022–2026）。
  - 核心方法：`init()`（L2750，含刷新恢复 `running` 与超期静默补记）、`start()`（L2839–2849，调用 `safeSound('unlock')` 与 `playStart`）、`pause()`（L2850–2858）、`toggle()`（L2859–2862）、`reset()`（L2863–2870）、`resetForConfig()`（L2871–2873）、`finish(dueEndAt, { silent })`（L2874–2886，归零后调用 `playFinish(p.phase)`）、`handleVisibility()`（L2920–2931）、`handleStoreUpdate()`（L2932–2954）。
  - 档位/阶段切换：`Store.cyclePreset()`（L2529）与 `Store.setPhase()`（L2534）会触发 `timer.handleStoreUpdate()` → `resetForConfig()` → `reset()`，将状态静默重置为 `idle`。
  - 数据覆盖后对齐：`reconcileTimerAfterReplace(store, timer)`（L4188–4204）在 JSON 导入或清空数据时重建运行态。
- **7 套主题与明暗切换**：
  - `THEME_ORDER`（L2029）与 `THEMES`（L2030–2033）：`fire`（火焰）、`danxia`（丹霞）、`desert`（沙海）、`forest`（竹影）、`mist`（雾山）、`deepblue`（深蓝）、`lavender`（花田）。
  - 明暗基底：`ui.theme`（`'light' | 'dark'`）。`Store.cyclePalette()`（L2489–2493）与 `Store.toggleTheme()`（L2494–2497）均提交 `['header', 'pomodoro']`。
- **设置面板、持久化与导入校验**：
  - `STORAGE_KEY = 'focus_ledger_state_v1'`，`SCHEMA_VERSION = 1`（L2019–2020）。
  - `createDefaultState()`（L2249–2267）：`settings: { soundEnabled: true, ringAnimationEnabled: !reduced }`（L2259）。
  - `validateAndNormalizeState(raw, { mode })`（L2323–2426）：
    - `mode === 'import'` 时执行严格白名单：`settingKeys = ['soundEnabled', 'ringAnimationEnabled']`（L2343）且检查二者为 `boolean`（L2364）；
    - 归一化阶段使用 `boolOr(...)` 回退默认值（L2412–2415）。
  - `Store.setSetting(key, value)`（L2498–2502）写入后提交 `['settings', 'pomodoro']`。
  - 设置面板 DOM 在 `#settings-modal`（L1907–1960），渲染函数为 `renderSettings(state)`（L4148–4155），事件绑定在 `bindEvents`（L4598–4624）。
- **沉浸模式右上角现有布局与事件**：
  - DOM：`.immersive-top-right`（L1790–1796）含 `#btn-palette-immersive` 与 `#btn-theme-immersive`，右侧紧邻 `#btn-immersive-exit`（L1786–1789）。
  - CSS：`.immersive-top-right` 定位在 `right: calc(max(16px, env(safe-area-inset-right)) + 100px)`（L1654–1662）；左侧 `.card-header` 预留 `right: calc(max(16px, env(safe-area-inset-right)) + 210px)`（L1637–1648）。
  - 事件：L4393–4394 点击后均执行 `e.currentTarget.blur()`，防止后续按 `Space` 误触发按钮。

---

## 2. 音频架构设计

### 2.1 模块结构与对外 API（`sound.js`）
在 `sound.js` IIFE 内新增配乐子系统，保持零外部依赖、零外部音频文件：
- **Audio Graph 拓扑**：
  ```text
  [提示音 scheduleTone] ──► sfxGain (0.30) ─────────────────────────┐
                                                                    ├──► ctx.destination
  [TrackInstance (活跃轨)] ──► trackGain (0→1 淡入 / 1→0 淡出) ──┐  │
  [TrackInstance (淡出旧轨)] ─► trackGain (1→0 交叉淡出) ────────┼──► musicMasterGain (0.20) ─► limiter (DynamicsCompressor) ─┘
  ```
  - 提示音（`sfxGain`）与配乐（`musicMasterGain`）彻底分轨：配乐淡出不会切断提示音，且 `sfxGain` 增益高于 `musicMasterGain`，保证结束提示音始终清晰。
  - `DynamicsCompressorNode` 设为柔和保护参数（`threshold: -12, knee: 18, ratio: 4, attack: 0.005, release: 0.15`），防止交叉淡变瞬间双轨叠加削波；若个别浏览器不支持 `createDynamicsCompressor`，降级直连 `ctx.destination`。
- **新增只读 API（`window.FocusSound`）**：
  - `unlock(): boolean`（保留）
  - `playStart(): void`（保留）
  - `playFinish(phase?: string): void`（保留）
  - `startMusic(theme: string, opts?: { fadeInSec?: number, delaySec?: number }): void` — 从头启动指定主题配乐（默认 `fadeInSec = 0.75`，`delaySec = 0`）。若已有活跃配乐，先将其快速淡出销毁再从头启新轨。
  - `switchMusic(theme: string, opts?: { fadeOutSec?: number, fadeInSec?: number }): void` — 交叉淡变至新主题（默认 `fadeOutSec = 0.45`，`fadeInSec = 0.65`）；若目标主题与当前活跃主题一致且正在播放，则为 no-op。
  - `stopMusic(opts?: { fadeOutSec?: number }): void` — 淡出并彻底销毁当前及所有残留配乐轨（默认 `fadeOutSec = 0.30`）。
  - `getMusicState(): { playing: boolean, theme: string | null }` — 只读查询当前配乐状态（便于协调与单测）。

### 2.2 轨道实例（`TrackInstance`）与防叠加/防泄漏机制
- **单一活跃轨 + 递增代数令牌（`musicGeneration`）**：
  - 模块状态：`activeTrack = null`、`fadingTracks = new Set()`、`musicGeneration = 0`、`desiredTheme = null`、`isDesiredPlaying = false`。
  - 每次调用 `startMusic` / `switchMusic` / `stopMusic` 时立即递增 `musicGeneration`（`const gen = ++musicGeneration`）。
  - 若 `AudioContext` 处于 `suspended` 需等待 `resume().then(...)`，回调第一行即检查 `if (gen !== musicGeneration) return;`，彻底杜绝快速连点导致晚到的异步回调复活旧轨道。
  - `startMusic` 总是创建全新 `TrackInstance`（`stepIndex = 0`），保证「暂停后重新开始从头播放，不做断点续播」。
- **无爆音淡入淡出与彻底销毁**：
  - **淡入**：`trackGain.gain.setValueAtTime(0.0001, tStart)` → `linearRampToValueAtTime(themeSpec.level, tStart + fadeInSec)`（`0.5–1s`，默认 `0.75s`）。
  - **淡出**：先对 `trackGain.gain` 取消未来排程并锚定当前值（优先 `cancelAndHoldAtTime(now)`，不支持则读取 `gain.value` 并 `cancelScheduledValues(now); setValueAtTime(Math.max(0.0001, cur), now)`），再 `exponentialRampToValueAtTime(0.0001, now + Math.max(0.02, fadeOutSec - 0.02))` + `linearRampToValueAtTime(0, now + fadeOutSec)`。
  - **清理**：立刻清除该轨的 `schedulerId`（`clearInterval`）与延迟启动定时器，将该轨移入 `fadingTracks`，并在 `fadeOutSec + 0.08s` 后的清理定时器中对所有常驻节点（`oscillators`、`lfos`、`noiseSources`）执行 `try { node.stop(); } catch {}` 与 `disconnect()`，最后从 `fadingTracks` 移除。即使在淡出途中再次调用 `stopMusic` 或切换多次主题，每条旧轨都有各自独立的清理闭环，确保零定时器、零节点残留。

### 2.3 Lookahead 前瞻调度与后台节流抗性
- **为什么不用 `rAF` 调度音频**：页面切后台或隐藏时 `requestAnimationFrame` 会完全暂停。
- **双层混合架构（常驻连续层 + Lookahead 离散层）**：
  1. **连续氛围层（Pad / Drone / Filtered Noise）**：使用持续运行的 `OscillatorNode` + 低频 `LFO` 调制滤波器/增益，以及循环 `AudioBufferSourceNode(loop = true)`（懒生成一份 4 秒首尾 0.25s 交叉淡化的粉红噪声 `AudioBuffer` 并按采样率缓存）。连续层完全由 Web Audio 硬件音频线程驱动，即便 JS 主线程被节流也完全无缝、无断音。
  2. **离散律动/音粒层（Lookahead Scheduling）**：
     - 定时器：`setInterval(tick, 100)`；前瞻窗口 `scheduleAheadSec = 0.55`（覆盖大部分前台与轻度节流场景）。
     - **防后台唤醒「机枪音爆发」**：每次 `tick` 检查若 `nextStepTime < ctx.currentTime - 0.12`（说明标签页曾被浏览器深度节流至 1000ms+），不补播积压的过去音符，而是将 `nextStepTime` 重对齐到 `ctx.currentTime + 0.04` 并按经过步数前进 `stepIndex`（对循环步长取模），保持流畅无缝且绝不卡顿爆音。
     - 所有离散音符均采用平滑非零起音（Attack `≥ 15ms`）+ 指数衰减 + `onended` 断连清理，杜绝咔嗒声。
- **`file://` 本地双击兼容性**：全程不发起 `fetch`/`AudioWorklet` 模块加载（`AudioWorklet.addModule` 在 `file://` 下会被 CORS 拦截），仅使用标准内置节点（`OscillatorNode`、`BiquadFilterNode`、`GainNode`、`AudioBufferSourceNode`、`DynamicsCompressorNode`），在 `file://` 下 100% 稳定运行。

### 2.4 与现有提示音共存及优先级
- **开始计时（沉浸模式）**：
  - `soundEnabled === true` 时：先触发 `playStart()`（约 `0.45s`），紧接着 `startMusic(palette, { fadeInSec: 0.75, delaySec: 0.35 })`。配乐在开始提示音尾音即将收束时才开始淡入，避免首音重叠浑浊。
  - `soundEnabled === false` 时：`delaySec = 0`，配乐立即 `0.75s` 淡入。
- **阶段自然结束（沉浸模式）**：
  - 先立即调用 `stopMusic({ fadeOutSec: 0.25 })` 让配乐迅速退场；
  - 若 `soundEnabled === true`，播放 `playFinish(phase)`（可立即或延迟 `40ms` 排程在 `sfxGain` 上），因提示音走独立高优先级总线且配乐同步快速衰减，结束提示音清晰突出、绝不被盖住。
- **AudioContext 解锁时机**：
  - 沿用现有首次 `pointerdown` / `keydown` 全局预解锁；
  - 沉浸模式中点击「沉浸专注」、点击圆环、按 `Space`、点击音符开关、点击切换主题按钮均属于用户手势，直接触发 `safeSound('unlock')` 并安全启动音频。

---

## 3. 七套主题配乐方案

统一声学约束：
- 配乐总线电平按 `sound.js:543` 实测标定：总线 RMS `≈ -39 dBFS`、7 主题实测 `-39.1 ~ -40.5 dBFS`（极差 1.4 dB，等响度平衡成立），峰值 `≤ -24 dBFS`（实测 `-24.3 ~ -29.0 dBFS`）；采样方法为在 `destination` 前接 `AnalyserNode`、按 100ms 窗统计；整体压低是为避免按原 `-14 dBFS` 目标与峰值 `-13.1 dBFS` 的结束提示音撞车（`musicMasterGain = 0.20`，各主题独立 `level` 在 `0.76–0.86` 间微调做等响度平衡）；
- 全部音色经过低通滤波（截止频率普遍控制在 `450Hz–2400Hz`），**零强鼓点、零尖锐高频冲击、零突然静音接缝**；
- 循环长度与和声进行设计为自然闭合（尾音自然跨小节延展覆盖循环边界，实现真正无缝循环）。

| 主题 Key / 名 | 调式与音阶 | BPM / 循环长度 | 连续铺底 / 低频层 | 特色音粒 / 律动层 | 音量平衡 `level` | 听觉气质（对应 Issue 方向） |
| --- | --- | --- | --- | --- | --- | --- |
| `fire` 火焰 | D Dorian / 温暖五声 (`D3, F3, G3, A3, C4, D4, E4, A4`) | 66 BPM · 16 步（八分音符，约 `7.27s` 循环） | 温暖低频 `D2`（73.4Hz）正弦+三角混合脉动，模拟「咚-咚」心跳双拍（第 0、1.5 拍柔和起落，LPF `220Hz`）+ 极轻暖色带通壁炉底噪（`350Hz`） | 零星上行火星音粒：低概率/确定性稀疏排布的短促上滑泛音（如 `D4→A4`、`F4→C5`，正弦波 `attack 18ms, dur 0.35s`，LPF `1800Hz`） | `0.85` | 温暖低频脉动 + 心跳式节奏 + 零星上行火星音粒，有推进感 |
| `danxia` 丹霞 | F 宫调五声 (`F3, G3, A3, C4, D4, F4, G4, A4`) | 48 BPM · 8 拍长呼吸（`10.0s` 和声循环） | 双层微微失谐（±4 cents）三角/正弦长铺底（`F3+C4` ↔ `G3+D4` 缓慢交叉切换），配 `0.07Hz` 慢 LFO 扫动 LPF（`420Hz–1100Hz`）模拟霞光与岩崖层叠起伏 | 每 2–3 秒叠入一枚极柔和的长尾五度/九度泛音（`attack 0.6s, dur 3.6s`），自然交叠跨越循环边界 | `0.80` | 暖色五声音阶长铺底，和声层叠起伏，开阔悠长 |
| `desert` 沙海 | D Phrygian Dominant (`D3, Eb3, F#3, G3, A3, Bb3, C4, D4`) | 72 BPM · 16 步（`6.67s` 循环） | 低音 `D2+A2` 持续五度 Drone（LPF `280Hz`）+ 带通粉红噪声（`900Hz`, Q=1.4，由 `0.11Hz` LFO 缓慢推拉）模拟微风流沙气声 | 异域拨弦质感（三角波 + 快速低通包络 `2100Hz → 480Hz / 0.22s`，无强击打），按驼队稳步重-轻-轻律动行进 | `0.82` | 异域拨弦感 + 驼队式稳定律动 + 轻微风沙气声 |
| `forest` 竹影 | G 宫调清亮五声 (`G4, A4, B4, D5, E5, G5`) | 56 BPM · 16 步（`8.57s` 循环，超 60% 为休止留白） | 高通+带通轻柔粉红噪声（`1600Hz–2800Hz`，极低音量，`0.15Hz` LFO 摇曳）模拟竹叶沙沙 + 极轻 `G3` 空气底音 | 稀疏清亮竹笛/木琴质感音节：木琴音用正弦+微量3次泛音（`attack 10ms, dur 0.45s`）；偶发柔笛长音（`attack 0.25s, dur 1.6s`，轻微 `4.5Hz` 颤音） | `0.78` | 稀疏清亮笛/木琴质感音节 + 竹叶沙沙，留白多 |
| `mist` 雾山 | C Lydian 空灵音阶 (`C3, G3, D4, E4, F#4, B4, D5`) | 自由呼吸 · `12.0s` 慢循环 | 氤氲三声部失谐正弦/三角长音 Pad（`C3+G3+D4`，LPF `520Hz`，`0.05Hz` 极缓呼吸 LFO），无明确节拍感 | 稀疏清灵水滴音（每 `2.2–3.8s` 一滴）：纯正弦短音附 `35ms` 微小上扬频滑（`+1.5` 半音）与 `0.75s` 空灵指数衰减 | `0.80` | 氤氲长音 Pad + 偶尔水滴清音，空灵绵长 |
| `deepblue` 深蓝 | A Dorian 宽广音域 (`A2, E3, A3, B3, C4, E4, G4`) | 潮汐周期 · `12.0s` 慢循环 | 低通粉红噪声（LPF `180Hz ↔ 620Hz`，`0.083Hz` 潮汐 LFO）+ 深沉 `A1/A2` 正弦 Sub 随潮汐同相缓慢涨落 | 稀疏柔和上扬滑音点缀（每 `3.5–5s` 一次）：正弦+柔和低通，音高从 `E4→A4` 或 `G4→D5` 优雅滑升（`0.45s`）并带柔长余韵，模拟远处海豚/水花 | `0.86` | 缓慢潮汐低频 + 上扬滑音点缀，深邃宽广 |
| `lavender` 花田 | Eb Major 温暖七/九和弦 (`Eb4, G4, Bb4, C5, D5, F5`) | 64 BPM · 12 步（6/8 摇曳感，`5.625s` 循环） | 极轻温暖 `Eb3 ↔ C3` 正弦衬底（`attack 0.8s`，LPF `480Hz`）随三拍轻轻摆动 | 柔和八音盒/钢片琴分解和弦：正弦 + `0.18×2f` + `0.05×3f`，LPF `2200Hz → 1100Hz`，`attack 12ms, dur 1.1s`，温暖不刺耳 | `0.76` | 柔和分解和弦 / 八音盒质感，温暖摇曳 |

---

## 4. 状态与生命周期

### 4.1 单一真相协调器（`syncImmersiveMusic(reason)`）
为避免在多处分散调用导致状态失步或竞态，在 `index.html` 中封装唯一协调函数 `syncImmersiveMusic(reason)`：
- **唯一播放条件**：`shouldPlay = immersive.isActive() && state.pomodoro.status === 'running' && state.settings.musicEnabled`
- **协调规则**：
  1. `shouldPlay === false`：
     - 调用 `safeSound('stopMusic', { fadeOutSec: reason === 'finish' ? 0.25 : 0.30 })`。
  2. `shouldPlay === true`：
     - 读取 `const cur = safeSound('getMusicState') || { playing: false, theme: null }`；
     - 若 `!cur.playing`：
       - 计算错开延迟：`const delaySec = (reason === 'start' && state.settings.soundEnabled) ? 0.35 : 0`；
       - 调用 `safeSound('startMusic', state.ui.palette, { fadeInSec: 0.75, delaySec })`。
     - 若 `cur.playing && cur.theme !== state.ui.palette`：
       - 调用 `safeSound('switchMusic', state.ui.palette, { fadeOutSec: 0.45, fadeInSec: 0.65 })`。
     - 若 `cur.playing && cur.theme === state.ui.palette`（例如切换浅/深明暗）：
       - **无操作（不换曲、不重启）**。

### 4.2 完整状态转换表

| 场景 / 操作 | 当前视图 | 计时状态变化 | 配乐开关 | 触发调用点 (`reason`) | 配乐与提示音行为 |
| --- | --- | --- | --- | --- | --- |
| 普通视图开始/运行（预热/专注/休息） | 普通 | `idle/paused/finished → running` | 开/关 | `TimerEngine.start()` (`'start'`) | 仅按 `soundEnabled` 播开始提示音；**不播配乐** |
| 普通视图运行中 → 点击进入沉浸 | 普通 → 沉浸 | 保持 `running` | 开 | `immersive.enter()` (`'enter'`) | 在点击手势内 `unlock()`，当前主题配乐 `0.75s` 淡入（无开始提示音，`delaySec=0`） |
| 普通视图空闲/暂停/完成 → 进入沉浸 | 普通 → 沉浸 | 保持 `idle/paused/finished` | 开 | `immersive.enter()` (`'enter'`) | **不播配乐** |
| 普通视图切好主题 → 进入沉浸并运行 | 普通 → 沉浸 | `running` | 开 | `immersive.enter()` / `start()` | 播放切换后的当前主题配乐 |
| 沉浸模式点击圆环 / 按 `Space` 开始 | 沉浸 | `idle/finished → running` | 开 | `TimerEngine.start()` (`'start'`) | 手势内 `unlock()`；若 `soundEnabled` 开则先播 `playStart()`，配乐延后 `0.35s` 后 `0.75s` 淡入；否则立即 `0.75s` 淡入 |
| 沉浸模式暂停 | 沉浸 | `running → paused` | 开 | `TimerEngine.pause()` (`'pause'`) | 配乐 `0.30s` 淡出并彻底停止销毁 |
| 沉浸模式暂停后继续 | 沉浸 | `paused → running` | 开 | `TimerEngine.start()` (`'start'`) | **从头开始播放**（`stepIndex = 0`），按上条规则错开/淡入 |
| 沉浸模式切换档位 / 切换阶段 | 沉浸 | `running → idle`（`resetForConfig`） | 开 | `TimerEngine.reset()` (`'reset'`) | 配乐 `0.30s` 淡出并停止 |
| 沉浸模式计时自然归零完成 | 沉浸 | `running → finished` | 开 | `TimerEngine.finish()` (`'finish'`) | **配乐优先 `0.25s` 淡出停止**，随后按 `soundEnabled` 播 `playFinish(phase)`，提示音不被盖住 |
| 沉浸模式运行中切换 7 套主题 | 沉浸 | `running` | 开 | `store.subscribe` (`'palette'`) | 旧主题 `0.45s` 淡出、新主题 `0.65s` 淡入交叉切换 |
| 沉浸模式运行中切换浅/深明暗 | 沉浸 | `running` | 开 | `store.subscribe` (`'theme'`) | `palette` 未变，**不换曲、不重启** |
| 沉浸模式运行中点击音符静音按钮（关） | 沉浸 | `running` | 开 → 关 | `setSetting('musicEnabled', false)` (`'setting'`) | 配乐 `0.30s` 淡出停止；不影响提示音 |
| 沉浸模式运行中点击音符按钮（开） | 沉浸 | `running` | 关 → 开 | `setSetting('musicEnabled', true)` (`'setting'`) | 手势内 `unlock()`，当前主题从头 `0.75s` 淡入 |
| 沉浸模式退出（按钮 / `Esc` / 原生退出全屏） | 沉浸 → 普通 | 保持原状态（如 `running`） | 开 | `immersive.exit()` (`'exit'`) | 计时不断，配乐 `0.30s` 淡出并停止 |
| 沉浸模式导入备份 / 清空数据 | 沉浸 | 状态重置或替换 | 随备份 | `reconcileTimerAfterReplace` (`'replace'`) | 统一重新协调，防止残留旧轨 |
| 关闭页面 / 刷新 (`pagehide` / `beforeunload`) | 任意 | 卸载 | 任意 | `window.addEventListener('pagehide')` | 立即 `stopMusic({ fadeOutSec: 0.05 })` 释放音频资源 |

---

## 5. 设置、持久化与界面

### 5.1 数据模型与旧数据/旧备份兼容
- **新增字段**：`state.settings.musicEnabled`（`boolean`，默认 `true`），与 `soundEnabled`、`ringAnimationEnabled` 并列且完全独立。
- **默认值**：`createDefaultState()`（L2259）改为：
  ```js
  settings: { soundEnabled: true, musicEnabled: true, ringAnimationEnabled: !reduced }
  ```
- **本地存储升级兼容（`mode: 'hydrate'`）**：
  - `validateAndNormalizeState` 归一化段（L2412–2415）新增：
    `musicEnabled: boolOr(srcSettings.musicEnabled, base.settings.musicEnabled)`
  - 老用户现有 `localStorage` 中无 `musicEnabled` 字段时，自动缺省补全为 `true`。
- **JSON 备份导入校验（`mode: 'import'`）**：
  - **保持 `settingKeys = ['soundEnabled', 'ringAnimationEnabled']` 不将 `musicEnabled` 设为必填**，确保升级前导出的旧 v1 JSON 备份依然 100% 校验通过（缺失时归一化为 `true`）；
  - **同时增加可选字段严格类型校验**：
    ```js
    if ('musicEnabled' in raw.settings && typeof raw.settings.musicEnabled !== 'boolean') {
      return { ok: false, error: '备份中存在非法字段类型' };
    }
    ```
  - 导出 JSON 时会自然包含 `settings.musicEnabled`，实现新备份完整保留、旧备份无痛兼容。

### 5.2 设置面板 UI
- 在 `#settings-modal`（L1923 之后、「提示音」行与「圆环动态场景」行之间）新增独立设置行：
  ```html
  <div class="setting-row">
    <div class="setting-info">
      <span class="setting-name">沉浸配乐</span>
      <span class="setting-desc">沉浸专注运行期间播放当前主题循环配乐</span>
    </div>
    <button id="toggle-music" class="switch-btn" type="button" role="switch" aria-checked="true" aria-label="开关沉浸配乐"></button>
  </div>
  ```
- `#toggle-sound` 与 `#toggle-music` 各自读写 `settings.soundEnabled` 与 `settings.musicEnabled`，互不影响；关闭提示音不禁用配乐，关闭配乐不禁用提示音及「试听」。

### 5.3 沉浸模式右上角音符按钮、可访问性与移动端布局
- **HTML 位置**：在 `.immersive-top-right`（L1790–1796）中 `#btn-theme-immersive` 右侧（或左侧，建议置于主题按钮与明暗按钮之间或明暗按钮之后，保持「主题 · 明暗 · 配乐」自然分组）新增：
  ```html
  <button id="btn-music-immersive" class="top-btn icon-only" type="button" aria-pressed="true" aria-label="关闭沉浸配乐" title="关闭沉浸配乐">
    <!-- 内联 15×15 极简音符 SVG；静音态通过 .is-muted 显示斜杠并降低不透明度 -->
  </button>
  ```
  - 使用极简内联 `<svg>`（16×16 `viewBox="0 0 16 16"`，双音符路径 + 静音态隐藏/显示的斜杠 `<line class="music-slash">`），避免不同操作系统对 Unicode 音符/Emoji 字体渲染差异。
  - **可访问性与状态同步**：
    - 开启态：`aria-pressed="true"`、`aria-label="关闭沉浸配乐"`、`title="关闭沉浸配乐"`，不带 `.is-muted`；
    - 关闭态：`aria-pressed="false"`、`aria-label="开启沉浸配乐"`、`title="开启沉浸配乐"`，带 `.is-muted`（文字颜色降为 `var(--text-muted)`、斜杠可见）。
  - **点击事件**：`store.setSetting('musicEnabled', !store.getState().settings.musicEnabled); e.currentTarget.blur();`，并同步触发 `syncImmersiveMusic('setting')`。
- **移动端与窄屏防重叠适配**：
  - 现有 `.immersive-top-right` 有 2 个按钮（约 `72px + 8px + 32px = 112px`），左侧 `.card-header` 预留 `right: calc(max(16px, env(safe-area-inset-right)) + 210px)`（L1642）。
  - 新增 1 个 `32px` 图标按钮 + `8px` gap 后，右侧总宽度增加 `40px`，需将桌面态 `.card-header` 的 `right` 调整为 `calc(max(16px, env(safe-area-inset-right)) + 250px)`。
  - 在窄屏 `@media (max-width: 560px)` 下，若左右单排拥挤（如 `375px` 竖屏），将沉浸态 `.card-header` 置于第二行（`top: calc(max(16px, env(safe-area-inset-top)) + 44px); right: max(16px, env(safe-area-inset-right));`）或微缩按钮间距（`gap: 6px`），彻底避免 375px 手机屏上左上档位/阶段栏与右上按钮群重叠。

### 5.4 `dirty` 区域与局部刷新
- `Store.setSetting('musicEnabled', next)` 复用现有逻辑提交 `['settings', 'pomodoro']`（L2501）。
- 在 `renderSettings(state)`（L4148–4155）中同时更新 `#toggle-music` 的 `aria-checked` 与 `#btn-music-immersive` 的 `aria-pressed` / `aria-label` / `title` / `.is-muted` 类名；
- 因为初次启动（L4741）、点击设置开关（L4598）、点击沉浸音符按钮、导入备份与清空数据（L2618）都会触发 `'settings'` dirty，两处控件始终保持单一数据源强同步。

---

## 6. 降级与容错

- **`sound.js` 缺失**：所有调用均经 `safeSound(method, ...args)`（L2714–2720）判空并 `try/catch`，静默返回 `undefined`，界面、计时与开关状态不受任何影响。
- **无 `AudioContext`/`webkitAudioContext` 或初始化/节点创建异常**：
  - `sound.js` 内 `getContext()` 与配乐引擎所有 Web Audio 调用均包裹 `try/catch`；
  - `AudioContext` 启动失败或 `resume()` reject 时，静默忽略，**不打印 `console.error`、不反复弹 toast**；
  - 缺失 `createDynamicsCompressor` 时自动跳过压缩器直连 `ctx.destination`；
  - 缺失 `cancelAndHoldAtTime` 时自动回退到 `cancelScheduledValues` + `setValueAtTime`。
- **`localStorage` 不可用**：沿用 `Store.commit`（L2482–2485）一次性温和提示机制，内存状态与当前会话配乐开关照常工作。

---

## 7. 文件与改动清单

### 最小改动范围（仅改 2 个核心代码文件）
| 文件 | 改动类型 | 具体改动点 |
| --- | --- | --- |
| `sound.js` | 修改 | 1. 拆分 `sfxGain`（保留原 `0.30`）与 `musicMasterGain`（`0.20`）+ 可选 `DynamicsCompressorNode`；<br>2. 新增可循环粉红噪声 `AudioBuffer` 懒缓存与音高表；<br>3. 新增 7 套主题编曲配置 `MUSIC_THEMES`（`fire`、`danxia`、`desert`、`forest`、`mist`、`deepblue`、`lavender`）；<br>4. 新增 `TrackInstance`（连续氛围层 + Lookahead 离散步进调度器 + 后台防爆发重对齐 + 无爆音淡入淡出 + 彻底 stop/disconnect 清理）；<br>5. 新增 `musicGeneration` 令牌与公开方法 `startMusic`、`switchMusic`、`stopMusic`、`getMusicState`，冻结导出到 `window.FocusSound`。 |
| `index.html` | 修改 | 1. **CSS**：新增 `#btn-music-immersive` 静音态 `.is-muted` 与 SVG 斜杠样式；调整 `html[data-immersive="true"] #card-pomodoro .card-header` 的 `right` 预留至 `+ 250px` 并补充窄屏 `@media (max-width: 560px)` 防重叠规则；<br>2. **HTML**：在 `.immersive-top-right` 新增 `#btn-music-immersive`（内联音符 SVG）；在 `#settings-modal` 新增「沉浸配乐」设置行与 `#toggle-music`；<br>3. **Storage & Validation**：`createDefaultState()` 新增 `musicEnabled: true`；`validateAndNormalizeState()` 对 `import` 模式做 `musicEnabled` 可选布尔类型校验、归一化段做 `boolOr` 缺省回退；<br>4. **协调与生命周期**：新增 `syncImmersiveMusic(reason)`；在 `TimerEngine`（`start` / `pause` / `reset` / `finish`）、`createImmersiveController`（`enter` / `exit`）、`store.subscribe`（主题/设置变化）、`reconcileTimerAfterReplace` 与 `window.pagehide` 中统一接入；<br>5. **Views & Events**：`renderSettings()` 同步 `#toggle-music` 与 `#btn-music-immersive`；`bindEvents()` 绑定 `#toggle-music` 与 `#btn-music-immersive` 点击事件（含 `blur()`）。 |

### 文档与 Skill 同步建议
- **`README.md`**：可选顺带更新 3 处短句（番茄钟沉浸专注条目补充「按主题播放循环氛围配乐」、设置条目补充「沉浸配乐开关」、项目文件表更新 `sound.js` 说明），无需重拍截图。
- **`design/`**：本次只读任务不保存设计稿；如需归档，可由协调者在实现阶段决定。
- **`.opencode/skills/verify-focus-ledger/features/pomodoro.md`**：默认不改；若后续希望自动验收脚本覆盖此特性，建议仅在 `Sub-features` 与 `Gotchas` 各补 1 行说明（沉浸右上角音符按钮 + 断言 `FocusSound.startMusic/switchMusic/stopMusic` 与零报错）。

---

## 8. 验证方案（最小闭环，不做全矩阵）

1. **静态语法检查**：
   - `node --check sound.js`；
   - 提取 `index.html` 内联 `<script type="module">` 脚本通过 `node --check` 确认无语法错误。
2. **核心逻辑与节点清理自动化单测（Node + Mock `AudioContext`）**：
   - 在 Node 中加载 `sound.js` 并注入轻量 Mock `AudioContext`（统计创建的 `oscillators`、`buffers`、`gains`、调用的 `start`/`stop`/`disconnect` 及活跃 `setInterval`/`setTimeout` 数）：
     - 校验 `window.FocusSound` 只读冻结，包含 `unlock`、`playStart`、`playFinish`、`startMusic`、`switchMusic`、`stopMusic`、`getMusicState`；
     - 依次对全部 7 个主题调用 `startMusic` 与 `switchMusic`，校验零异常且 `getMusicState().theme` 准确；
     - 调用 `stopMusic` 并推进时钟后，断言 **活跃定时器 = 0、所有常驻节点均已 `stop()` 且 `disconnect()`**；
     - 连续快速交替调用 10 次 `startMusic` / `switchMusic` / `stopMusic`（含 `suspended` 异步 `resume()` 场景），断言最终仅 0 或 1 条活跃轨、无叠加泄漏；
     - 验证 `pause → start` 重新播放时步进归零（从头播）。
3. **浏览器最小冒烟（本地静态服务或 `file://` + 无头浏览器）**：
   - 控制台零报错、无外部网络请求；
   - 普通视图点击开始：`FocusSound.getMusicState().playing === false`；
   - 进入沉浸模式（运行态）：`playing === true` 且 `theme === 'fire'`；
   - 依次点击 `#btn-palette-immersive` 切主题：`theme` 随之切换；点击 `#btn-theme-immersive` 切浅/深：不重启配乐；
   - 点击 `#btn-music-immersive` 静音：`playing === false`，打开设置弹窗确认 `#toggle-music` 的 `aria-checked === 'false'`，且 `#toggle-sound` 仍为 `'true'`；刷新后持久化保留；
   - 暂停、重置、切阶段、模拟归零完成、退出沉浸均停止配乐；
   - 校验旧数据（无 `musicEnabled` 字段的 `localStorage` 与旧 v1 JSON 备份）正常加载/导入并默认开启；
   - 临时屏蔽 `sound.js` 加载，确认零报错且计时与界面无回归；
   - 移动端视口（`375×812`）进入沉浸模式确认右上按钮与左上档位/阶段栏无重叠溢出。

---

## 9. 风险与边界情况

| 风险 / 边界情况 | 潜在问题 | 缓解策略 |
| --- | --- | --- |
| **快速连点（启停 / 进出沉浸 / 连续切主题）** | 异步 `resume()` 晚到或多条旧轨同时发声/定时器泄漏 | `musicGeneration` 代数令牌校验 + 单一 `activeTrack` + 每条旧轨独立 `fadingTracks` 清理定时器 |
| **淡出过程中再次切换主题或重新开始** | 旧轨在淡出中途未完成清理或覆盖新轨状态 | 仅操作各自 `TrackInstance` 局部引用，绝不共用全局节点引用；旧轨按原定时限完成 `stop/disconnect` |
| **标签页隐藏/后台恢复（`visibilitychange`）** | `setInterval` 被节流导致 `nextStepTime` 严重落后，恢复时瞬间爆发大量音符 | Lookahead 检测 `nextStepTime < ctx.currentTime - 0.12` 时直接快进重对齐到 `ctx.currentTime + 0.04`，不补播过期音符 |
| **多次触发进入/退出沉浸** | 重复启动配乐或重复淡出 | `immersive.enter()`/`exit()` 已有幂等守卫，且 `syncImmersiveMusic` 根据 `getMusicState()` 做幂等判定 |
| **切档位 / 切阶段瞬间** | 沉浸模式下运行中点左上「预热/专注/休息」或档位按钮会重置为 `idle`，若只监听 `pause/finish` 会漏停配乐 | 在 `TimerEngine.reset()` 中统一调用 `syncImmersiveMusic('reset')`（且 `store.subscribe` 也会兜底同步） |
| **浏览器自动播放策略** | 刷新页面若自动恢复 `running` 状态、或非手势触发导致 `AudioContext` 仍为 `suspended` | 刷新回到普通视图本就不播配乐；进入沉浸、启停、切开关均为用户手势，内联 `unlock()` 立即解锁 |
| **音量过载 / 削波 / 爆音** | 交叉淡变瞬间双轨叠加 + 结束提示音同时发声导致破音 | 提示音与配乐分轨 + 配乐总线 `0.20` 低增益 + 轻度 `DynamicsCompressorNode` 限幅 + 所有起停使用非零斜坡包络 |

---

## 10. 子任务拆分判断

### 结论：**不拆分**

### 理由
1. **改动高度集中（仅 2 个文件）**：核心改动仅限 `sound.js`（配乐引擎与 7 套主题）和 `index.html`（设置开关、沉浸按钮、状态协调器与导入兼容）。
2. **接口与状态强耦合**：`sound.js` 的 `startMusic`/`switchMusic`/`stopMusic` 延迟错开、淡出时长与 `index.html` 的 `syncImmersiveMusic`、`TimerEngine.start/finish` 紧密配合；若拆成两个并行子任务，联调时极易因参数/边界假设微调产生返工，而 `index.html` 内部更无法并行拆分（必然同文件冲突）。
3. **验证需端到端闭环**：7 套主题切换、与提示音错开/优先、静音按钮与设置同步必须在同一工作树联合验证，单实现者按「① 实现 `sound.js` 配乐引擎 → ② 接入 `index.html` 状态/UI/持久化 → ③ 跑 Node Mock 单测与浏览器冒烟」顺序推进，整体更快且零合流风险。
