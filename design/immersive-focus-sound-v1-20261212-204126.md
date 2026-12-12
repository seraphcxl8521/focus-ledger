# `focus-ledger` Issue #3 技术设计方案：沉浸专注全屏模式、空格键控制与 `sound.js`

## 1. 需求理解与验收标准映射

### 1.1 目标与边界
- **核心目标**：在不破坏现有单页零构建、零外部依赖、`file://` 离线即用架构的前提下，补齐三项能力：
  1. 番茄钟「沉浸专注」全屏模式（优先浏览器原生 Fullscreen API，不支持时降级为满屏覆盖层，放大展示当前主题圆环意境画与外围消褪环）；
  2. 沉浸专注模式下的 `Space` 快捷启停（释放焦点、阻止页面滚动、忽略长按 `e.repeat`、在输入框与设置弹窗打开时不拦截）；
  3. 仓库根目录新增零依赖 `sound.js`，通过只读全局对象 `window.FocusSound` 合成无爆音的开始与分阶段结束提示音，复用 `settings.soundEnabled` 并在设置弹窗提供「试听」按钮。
- **非目标与约束**：
  - 不变更 `AppState` 持久化结构与 `SCHEMA_VERSION = 1`（`focus_ledger_state_v1` 与现有 JSON 备份完全兼容）；
  - 不引入第三方库、构建工具或外部字体/音频资源，确保本地双击 `index.html` 控制台零报错、无外部请求；
  - 不改动日历、待办、记账业务逻辑及桌面 `375px` 2×2 等高布局。

### 1.2 验收标准映射

| 验收标准 | 对应设计方案 | 核心验证点 |
|---|---|---|
| 1. 点击「沉浸专注」进入全屏，仅保留居中放大版主题圆环意境画与超大倒计时，7 套主题与浅/深双基底清晰美观，桌面与移动端无溢出 | 复用原 `#card-pomodoro` 与 `.ring-stage` 双层 Canvas，以 `html[data-immersive="true"]` 隐藏非计时元素并用 `clamp(240px, min(74vw, 66dvh), 520px)` 自适应放大圆环与外环线宽 | 7 套主题 × 浅/深基底视觉清晰，桌面与移动端视口无横向/纵向溢出 |
| 2. 沉浸模式下按 `Space` 准确控制开始/暂停，长按不连发，不误触发原按钮或滚动页面 | 进入沉浸态主动 `blur()` 释放焦点；`keydown` 优先 `e.preventDefault()` 拦截滚动与按钮默认激活，过滤 `e.repeat`、IME 组合态及修饰键 | `idle`/`paused`/`finished`→`running`、`running`→`paused`；长按只触发一次；不滚动页面、不误触原按钮 |
| 3. `Esc`、退出按钮及浏览器原生退出全屏均正常返回看板且计时不断 | 监听 `fullscreenchange` / `webkitfullscreenchange` 与 `Escape` 键同步退出，退出逻辑幂等；全流程不重建 Canvas、不停止 `TimerEngine` 的 `rAF` 与 `endAt` | 三种退出路径均恢复四宫格看板，倒计时毫秒基准连续无跳变 |
| 4. 根目录新增 `sound.js`，本地双击 `index.html` 打开控制台零报错、无外部请求 | 在 `<script type="module">` 之前以经典 `<script src="./sound.js"></script>` 加载，暴露 `Object.freeze` 只读 `window.FocusSound`；调用侧做安全判空降级 | `file://` 打开零 CORS/控制台错误，Network 面板零外部请求；移除 `sound.js` 仍可安全运行 |
| 5. 开始计时播放柔和开始音效，倒计时自然归零播放优美结束音效；关闭声音开关后完全静音 | `TimerEngine.start()` 触发 `playStart()`，`TimerEngine.finish()` 按 `phase` 触发 `playFinish(phase)`；全程受 `settings.soundEnabled` 控制；设置面板接入「试听」按钮 | 开始播 `C5→G5`，专注结束播 `C5→E5→G5→D6`，预热/休息结束播 `D5→A5→D6`；静音开关关闭后全场景静音 |
| 6. 现有番茄钟、日历、待办、记账与本地存储功能无回归 | 沉浸态仅存内存不落盘，不改动 `Storage`/`Store` Schema 与其余三张卡片的渲染/委托逻辑 | 看板四宫格交互、刷新恢复、JSON 导出导入均与现状一致 |

---

## 2. 当前代码结构和相关实现点

当前仓库运行代码全部位于单文件 `index.html`（3,853 行），内部由静态 HTML + 内联 `<style>` + 内联 `<script type="module">`（6 层模块）构成。与本次需求直接相关的现有实现点如下：

| 区域 | 代码位置（`index.html`） | 当前实现要点与现状分析 |
|---|---|---|
| **番茄钟状态机（`TimerEngine`）** | L2123–2425 | 基于 `endAt` 毫秒时间戳 + 唯一 `requestAnimationFrame` + 后台兜底 `dueTimer`；状态流转为 `idle` / `running` / `paused` / `finished`。`start()`（L2273–2281）按 `paused ? remainingMs : total` 启动；`toggle()`（L2291–2294）在 `running` 时调用 `pause()`、其余状态调用 `start()`；`finish()`（L2306–2318）支持 `{ silent }` 参数，重载超期补记时传 `silent: true`。 |
| **主题圆环意境画（`RingSceneEngine`）** | L2428–3305 | 7 套程序化 Canvas 场景（`fire` 火焰、`danxia` 丹霞、`desert` 沙海、`forest` 竹影、`mist` 雾山、`deepblue` 深蓝、`lavender` 花田）× 浅/深双色板（`SCENE_PALETTES`）。全部绘制几何参数均已按画布 `size` 归一化，支持无损放大；末尾叠加随 `theme` 变化的圆心径向可读遮罩。内部已挂 `ResizeObserver`（L3241）并在 `resize()` 中按 DPR（封顶 2）重设像素尺寸并重绘 `this.sceneTime`（停格帧不跳帧）。 |
| **外围消褪环与圆环 DOM/CSS** | CSS L39–40、L362–416、L1312–1350；HTML L1393–1406；JS L2138–2236 | `#card-pomodoro` 内 `.ring-stage` 静态挂载 `#ring-scene-canvas`（`--scene-size: 196px`，移动端 `178px`）、`#ring-outer-canvas`（`--ring-size: 220px`，移动端 `200px`）与 `.ring-overlay`（`#timer-display`、`#timer-status`）。`TimerEngine` 已对 `#ring-outer-canvas` 挂 `ResizeObserver`（L2150）；但 `drawOuterRing()` 中 `lineWidth = w >= 210 ? 4.5 : 4` 与 `shadowBlur = 4` 为固定像素，放大至沉浸尺寸时需按比例缩放。 |
| **设置面板** | CSS L1113–1284；HTML L1516–1566；JS L3528–3531、L3584–3592、L3744–3798 | `#settings-modal`（`z-index: 100`，`hidden` 控制显隐）内含「结束提示音」开关 `#toggle-sound`（对应 `settings.soundEnabled`）、「圆环动态场景」开关 `#toggle-animation`、JSON 导出/导入与清空数据。当前提示音文案写为「结束提示音 / 倒计时归零时播放极轻单音提示」，无试听按钮。 |
| **本地存储与校验（`Storage`）** | L1663–1874 | 单键 `focus_ledger_state_v1`、`SCHEMA_VERSION = 1`。`validateAndNormalizeState` 含严格白名单校验（`uiKeys`、`settingKeys`、`pomoKeys`），`settings` 已有 `soundEnabled: boolean`，无需修改 Schema 即可复用。 |
| **键盘事件** | L3577–3579、L3800–3813 | `isTypingTarget()` 检查 `input, select, textarea, [contenteditable="true"]`。`document.keydown` 已支持 `Escape` 关闭设置弹窗、空格调用 `timer.toggle()`、`R` 调用 `timer.reset()`。**现有缺口**：未过滤 `e.repeat`（长按会连发抖动）、未排除 `Ctrl`/`Meta`/`Alt` 组合键与 IME 组合态 `e.isComposing`、未区分沉浸态下的 `Esc` 与 `R` 行为。 |
| **现有提示音** | L2131、L2237–2272、L2278、L2315 | `TimerEngine` 内部自持 `this.audioCtx`、`ensureAudio()` 与 `playChime()`（仅在结束时播放 587.33Hz + 1174.66Hz 单音，约 0.68s）；`start()` 仅解锁音频上下文，未播放开始音效。 |

---

## 3. 沉浸专注全屏模式设计

### 3.1 UI / UX 与入口位置
- **进入按钮位置**：在 `#card-pomodoro` 的 `.pomo-controls` 区域中（紧邻 `#btn-timer-toggle` 与 `#btn-timer-reset` 右侧）新增「沉浸专注」按钮 `#btn-immersive-enter`（带简洁全屏角标 SVG/字符 + `沉浸专注` 文本）。
  - 选择 `.pomo-controls` 而非 `.card-header` 的原因：`.card-header` 已承载节奏档位按钮与三段相位切换器，在窄屏（375px）已较紧凑；`.pomo-controls` 横向空间充裕，且不会增加 `#card-pomodoro` 垂直高度，保证桌面 `375px` 等高卡片不被撑破。
- **沉浸视图视觉呈现**：
  - 整页背景承接当前基底的 `var(--bg-page)`（浅色 `#F6F5F2` / 深色 `#111316`），隐藏顶栏、日历、待办、记账以及番茄钟的卡片头部、常规控制栏与底部任务栏；
  - 视口正中仅保留同步放大的 `.ring-stage`（当前主题圆环意境画 + 外围消褪环 + 超大居中倒计时 `#timer-display` 与极简阶段状态 `#timer-status`）；
  - **右上角退出按钮 `#btn-immersive-exit`**：低存在感圆角半透明胶囊/图标按钮（常态 `opacity: 0.45`，hover/focus-visible 升至 `0.95`，避免打断专注视线），带 `aria-label="退出沉浸专注"`；
  - **底部快捷键提示 `.immersive-hint`**：极轻文字 `Space 开始/暂停 · Esc 退出`（常态 `opacity: 0.42`，`font-size: 12px`，`pointer-events: none`，`user-select: none`）。

### 3.2 DOM 与 CSS 复用结构（零双画布同步成本）
不创建第二套 `<canvas>` 或独立弹窗视图，直接通过根节点状态属性 `html[data-immersive="true"]` 将现有 `#card-pomodoro` 切换为全视口沉浸画布：

1. **HTML 增量（全部位于 `#card-pomodoro` 静态骨架内）**：
   - `.pomo-controls` 内新增：
     ```html
     <button id="btn-immersive-enter" class="btn-immersive-enter" type="button" title="进入沉浸专注全屏" aria-label="进入沉浸专注全屏">
       <span aria-hidden="true">⛶</span>
       <span>沉浸专注</span>
     </button>
     ```
   - `#card-pomodoro` 内部新增两枚默认仅在沉浸态显示的元素：
     ```html
     <button id="btn-immersive-exit" class="immersive-exit-btn" type="button" title="退出沉浸专注 (Esc)" aria-label="退出沉浸专注">
       <span aria-hidden="true">✕</span>
       <span>退出全屏</span>
     </button>
     <div class="immersive-hint" aria-hidden="true">Space 开始/暂停 · Esc 退出</div>
     ```
2. **CSS 核心规则**：
   - 默认非沉浸态：`.immersive-exit-btn, .immersive-hint { display: none; }`；
   - 沉浸态（`html[data-immersive="true"]`）：
     - 锁定文档滚动：`html[data-immersive="true"], html[data-immersive="true"] body { overflow: hidden; }`；
     - 隐藏非计时内容（使用 `display: none` 确保背景元素不可滚动且不进入 Tab 焦点序）：
       ```css
       html[data-immersive="true"] .topbar,
       html[data-immersive="true"] #card-calendar,
       html[data-immersive="true"] #card-tasks,
       html[data-immersive="true"] #card-ledger {
         display: none;
       }
       ```
     - 提升 `#card-pomodoro` 为满屏覆盖层（`z-index: 90`，低于 `#settings-modal` 的 `100` 与 `#toast` 的 `200`）：
       ```css
       html[data-immersive="true"] #card-pomodoro {
         position: fixed;
         inset: 0;
         width: 100vw;
         height: 100vh;
         height: 100dvh;
         max-height: none;
         margin: 0;
         border: none;
         border-radius: 0;
         box-shadow: none;
         background: var(--bg-page);
         z-index: 90;
         padding: max(24px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
       }
       html[data-immersive="true"] #card-pomodoro .card-header,
       html[data-immersive="true"] #card-pomodoro .pomo-controls,
       html[data-immersive="true"] #card-pomodoro .card-footer {
         display: none;
       }
       html[data-immersive="true"] .immersive-exit-btn { display: inline-flex; ... }
       html[data-immersive="true"] .immersive-hint { display: block; ... }
       ```
     - 原生全屏背景兜底：
       ```css
       :fullscreen::backdrop,
       :-webkit-full-screen::backdrop {
         background: var(--bg-page);
       }
       ```
3. **等比放大与外围消褪环同步**：
   - 沉浸态 CSS 变量（同时覆盖 `@media (max-width: 859px)` 断点，确保高优先级生效）：
     ```css
     html[data-immersive="true"] {
       --ring-size: clamp(240px, min(74vw, 66dvh), 520px);
       --scene-size: calc(var(--ring-size) * 0.891);
     }
     ```
     - `0.891` 精确对应常规态 `196 / 220` 的内景/外环比例，放大后呼吸缝同步协调；
     - `#timer-display` 字体按圆环直径自适应：`font-size: clamp(48px, calc(var(--ring-size) * 0.175), 92px);`；
     - `#timer-status` 字体：`font-size: clamp(14px, calc(var(--ring-size) * 0.042), 20px);`。
   - `TimerEngine.drawOuterRing()` 外环线宽与光晕自适应：
     - 当 `w <= 240`（看板常规态）：保持现有 `lineWidth = w >= 210 ? 4.5 : 4` 与 `shadowBlur = 4`，原看板视觉零变动；
     - 当 `w > 240`（沉浸放大态）：`lineWidth = clampNumber(w * 0.0205, 4.5, 10)`，`shadowBlur = clampNumber(w * 0.018, 4, 10)`，使 `480px–520px` 圆环上的消褪尾弧依然饱满满盈。
   - **切态即时清晰重绘**：进入/退出沉浸模式修改 `dataset.immersive` 后，除依靠现有 `ResizeObserver` 外，立即在下一 `requestAnimationFrame` 主动调用一次 `ringScene.resize()` 与 `timer.resizeOuter()`（均幂等），消除过渡首帧的拉伸感。

### 3.3 Fullscreen API 与满屏覆盖层降级及退出路径

新增轻量 `ImmersiveController`（或在 `Views` 层封装为内聚控制器），内部维护两个纯内存运行态：
- `isImmersive: boolean`（是否处于沉浸专注视图）
- `enteredNativeFullscreen: boolean`（本次沉浸会话是否成功进入过浏览器原生全屏）

兼容封装：
- `getFullscreenElement()` → `document.fullscreenElement || document.webkitFullscreenElement || null`
- `requestNativeFullscreen(el)` → 优先 `el.requestFullscreen?.()`，否则 `el.webkitRequestFullscreen?.()`
- `exitNativeFullscreen()` → 优先 `document.exitFullscreen?.()`，否则 `document.webkitExitFullscreen?.()`

状态流转：
1. **进入（`enter()`）**：
   - 幂等守卫：若已 `isImmersive` 直接返回；
   - 主动释放当前焦点：`document.activeElement?.blur?.()`；
   - 先同步激活满屏覆盖层：`isImmersive = true`、`enteredNativeFullscreen = false`、`document.documentElement.dataset.immersive = 'true'`，并在 `rAF` 触发双 Canvas resize；
   - 再在 `try/catch` 中尝试对 `document.documentElement`（而非单个卡片，避免遮挡 `#toast` 与 `#settings-modal` 并确保继承 `data-theme`/`data-palette`）调用 `requestNativeFullscreen`：
     - 若返回 Promise，附加 `.then(() => { if (getFullscreenElement()) enteredNativeFullscreen = true; }).catch(() => {})`；
     - 若浏览器不支持、无权限（如 iOS Safari 或受限 iframe）或抛出异常，**静默保持满屏覆盖层模式**，不报错、不回退。
2. **退出（`exit({ skipNativeExit = false } = {})`）**：
   - 幂等守卫：若 `!isImmersive` 直接返回；
   - `isImmersive = false`、`enteredNativeFullscreen = false`、`delete document.documentElement.dataset.immersive`；
   - `document.activeElement?.blur?.()`；
   - 在 `rAF` 触发双 Canvas resize 还原看板清晰度；
   - 若 `!skipNativeExit && getFullscreenElement()`，调用 `exitNativeFullscreen()` 并 `.catch(() => {})`。
3. **四条退出路径全覆盖**：
   - **点击角落退出按钮**：调用 `exit()`；
   - **浏览器退出全屏（原生 Esc / 顶部退出条 / 手势）**：监听 `fullscreenchange` 与 `webkitfullscreenchange`：
     - 当 `getFullscreenElement()` 非空且 `isImmersive` 为真时，标记 `enteredNativeFullscreen = true`；
     - 当 `getFullscreenElement()` 为 `null` 且 `isImmersive && enteredNativeFullscreen` 时，调用 `exit({ skipNativeExit: true })` 同步返回看板；
     - （用 `enteredNativeFullscreen` 守卫可避免降级模式中无关或异步失败导致的误退出）
   - **降级满屏覆盖层按 `Esc`**：原生不会拦截 `Esc`，由 `document.keydown` 捕获 `Escape` 调用 `exit()`；
   - **原生全屏未拦截 `Esc` 的环境**：`keydown` 同样安全走到 `exit()`，因 `exit()` 幂等，与随后触发的 `fullscreenchange` 不冲突。

### 3.4 桌面端与移动端适配
- **视口计算实测值**（`--ring-size: clamp(240px, min(74vw, 66dvh), 520px)`）：
  - 桌面 `1440×900`：`min(1065px, 594px)` → 封顶 `520px`，上下留白充裕；
  - 笔记本 `1280×720`：`min(947px, 475px)` → `475px`，底部提示不重叠；
  - 手机竖屏 `375×812`：`min(277px, 536px)` → `277px`，左右边距各 ~49px；
  - 手机横屏 `667×375`：`min(493px, 247px)` → `247px`，不截断底部提示；
  - 极小视口（如 `320×568`）：`min(236px, 375px)` 配合下限可设为 `clamp(216px, min(74vw, 66dvh), 520px)`，确保 320px 宽屏仍有左右安全呼吸边距。
- **刘海屏安全区**：退出按钮与底部提示使用 `env(safe-area-inset-top/right/bottom)`，避免被系统状态栏或底部手势条遮挡。
- **触屏无键盘兜底**：在沉浸态下点击/轻触 `.ring-stage` 亦可切换 `timer.toggle()`（`.ring-stage` 为非聚焦 `<div>`，不抢占键盘焦点、不影响桌面 `Space` 逻辑），解决移动端无物理空格键的启停操作，同时严格保持零多余按钮的极简界面。

---

## 4. Space 键控制设计

### 4.1 状态转换契约
在沉浸专注模式下（以及常规看板聚焦非输入区时），按下 `Space` 调用 `timer.toggle()`，准确执行以下状态转换：

| 当前 `pomodoro.status` | 按 `Space` 执行动作 | 目标状态 | 行为与音效说明 |
|---|---|---|---|
| `idle` | `timer.start()` | `running` | 按当前档位与阶段满额时长启动，开启唯一 `rAF` 与 `dueTimer`；`soundEnabled` 为真时播 `playStart()` |
| `running` | `timer.pause()` | `paused` | 冻结 `remainingMs = Math.max(0, endAt - Date.now())`，`endAt = null`，停止 `rAF` 与 `dueTimer`，画面停格；不播音效 |
| `paused` | `timer.start()` | `running` | 以剩余 `remainingMs` 续跑，重设 `endAt` 并恢复 `rAF`；`soundEnabled` 为真时播 `playStart()` |
| `finished` | `timer.start()` | `running` | 按当前阶段满额时长重新开始；`soundEnabled` 为真时播 `playStart()` |

### 4.2 焦点释放、防滚动、忽略 `repeat` 与例外规则

1. **主动焦点释放**：
   - 点击 `#btn-immersive-enter` 进入沉浸模式时，在 `enter()` 首行调用 `document.activeElement?.blur?.()`，确保焦点不留在原按钮或看板任意控件上；
   - 点击 `#btn-immersive-exit` 退出沉浸模式时同样 `blur()`，防止回到看板后按空格误触发退出按钮。
2. **输入态判定增强 (`isTypingTarget`)**：
   ```js
   function isTypingTarget(target) {
     if (!(target instanceof Element)) return false;
     return target.isContentEditable || Boolean(target.closest('input, select, textarea, [contenteditable]'));
   }
   ```
3. **统一 `document.keydown` 精确判定顺序**：
   ```js
   document.addEventListener('keydown', e => {
     if (e.isComposing) return;

     const modalOpen = !$('settings-modal').hidden;
     if (e.key === 'Escape') {
       if (modalOpen) {
         closeSettingsModal();
         return;
       }
       if (immersive.isActive()) {
         e.preventDefault();
         immersive.exit();
         return;
       }
       return;
     }

     if (modalOpen || isTypingTarget(e.target)) return;
     if (e.ctrlKey || e.metaKey || e.altKey) return;

     const isSpace = e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar';
     if (isSpace) {
       e.preventDefault();
       if (e.repeat) return;
       timer.toggle();
       return;
     }

     if (!immersive.isActive() && (e.key === 'r' || e.key === 'R')) {
       if (e.repeat) return;
       e.preventDefault();
       timer.reset();
     }
   });
   ```
   - **关键细节说明**：
     - **`e.preventDefault()` 必须写在 `if (e.repeat) return;` 之前**：若长按空格键时 repeat 事件未调用 `preventDefault()`，浏览器会从第 2 个 repeat 事件开始触发页面滚动或触发焦点按钮。先阻止默认行为再忽略 repeat 可彻底消除抖动与滚动；
     - **输入框与设置弹窗例外**：`modalOpen || isTypingTarget(e.target)` 在 `Space` 判断之前返回，确保在待办输入、行内编辑、记账金额/备注或打开设置弹窗时完全不拦截空格键；
     - **沉浸态禁用 `R` 误触重置**：沉浸模式界面不展示重置按钮，禁用 `R` 可防止深度专注中误按清零；退出回到看板后 `R` 重置照常可用，且修复了此前 `Cmd/Ctrl+R` 刷新浏览器被误拦截的问题。

---

## 5. 新增零依赖 `sound.js` 设计

### 5.1 文件位置、加载方式与只读全局 API
- **文件位置**：仓库根目录 `sound.js`（纯原生 ES5/ES6 经典脚本，零外部依赖、零 `import`/`export`）。
- **加载顺序**：在 `index.html` 的 `</body>` 前、内联 `<script type="module">` **之前**引入：
  ```html
  <script src="./sound.js"></script>
  <script type="module">
  ```
  使用经典 `<script>` 而非 ES Module `import`，保证本地双击 `index.html`（`file://` 协议）时无浏览器 CORS 拦截且同步暴露 `window.FocusSound`。
- **只读全局对象暴露**：
  ```js
  (function (global) {
    'use strict';
    // ... AudioContext & synthesis implementation ...
    const api = Object.freeze({
      unlock,
      playStart,
      playFinish
    });
    try {
      Object.defineProperty(global, 'FocusSound', {
        value: api,
        writable: false,
        configurable: false,
        enumerable: true
      });
    } catch {
      if (!global.FocusSound) global.FocusSound = api;
    }
  })(window);
  ```
- **API 契约**：
  - `window.FocusSound.unlock(): boolean` — 懒初始化 `AudioContext` 并在 `suspended` 时尝试 `resume()`；返回当前环境是否支持 Web Audio。
  - `window.FocusSound.playStart(): void` — 播放开始专注提示音（`C5 → G5`，约 `0.45s`）。
  - `window.FocusSound.playFinish(phase?: 'focus' | 'warmup' | 'rest'): void` — 按阶段播放结束提示音（`'focus'` 或缺省播大九和弦四音琶音；`'warmup'` / `'rest'` 播三音清铃）。

### 5.2 `AudioContext` 自动播放策略解锁机制
1. **懒创建单例**：模块内部持有一个 `audioCtx = null`，首次调用 `unlock()` / `playStart()` / `playFinish()` 时通过 `window.AudioContext || window.webkitAudioContext` 创建。
2. **首次用户手势预解锁**：在 `index.html` 的 `bindEvents` 中注册一次性全局交互监听（`pointerdown` 与 `keydown`，`{ capture: true, passive: true, once: true }`），首次交互即调用 `safeSound('unlock')`，确保即使用户仅通过键盘操作或切到后台倒计时归零，上下文也已处于 `running` 状态。
3. **异步 `resume()` 防吞音调度**：`sound.js` 内部封装 `withContext(renderFn)`：
   - 若 `ctx.state === 'running'`：立即以 `ctx.currentTime + 0.01`（预留 10ms 调度缓冲）同步渲染音频图；
   - 若 `ctx.state === 'suspended'`：调用 `ctx.resume().then(() => { if (ctx.state === 'running') renderFn(ctx, ctx.currentTime + 0.01); }).catch(() => {})`，避免在未恢复的时钟基准上排程导致首音符丢失或爆音。

### 5.3 无爆音合成管线（ADSR + 泛音叠加 + 低通柔化）
每个乐音通过公共辅助函数 `scheduleTone(ctx, dest, opts)` 合成，信号链路如下：

```text
Osc1 (fundamental f,   sine,     gain: 1.00) ─┐
Osc2 (2nd harmonic 2f, sine/tri, gain: h2  ) ─┼─► BiquadFilter (lowpass, cutoffStart → cutoffEnd, Q≈0.7)
Osc3 (3rd harmonic 3f, sine,     gain: h3  ) ─┘        │
                                                       ▼
                                          Note GainNode (smooth ADSR)
                                                       │
                                                       ▼
                                          Master GainNode (anti-clipping ceiling, e.g. 0.30)
                                                       │
                                                       ▼
                                                ctx.destination
```

**无爆音关键约束**：
- **Attack**：从 `0.0001` 使用 `linearRampToValueAtTime(peak, t0 + attack)` 平滑抬升（`12–22ms`），规避瞬时阶跃咔嗒声；
- **Decay / Sustain / Release**：采用 `exponentialRampToValueAtTime(sustainLevel, t0 + attack + decay)` 后衔接 `exponentialRampToValueAtTime(0.0001, tEnd)`，再在 `tEnd + 0.015` 处 `linearRampToValueAtTime(0, tEnd + 0.015)` 彻底归零；
- **安全停止与资源释放**：所有振荡器在 `tEnd + 0.03` 执行 `stop()`，并在基频振荡器 `onended` 回调中断开本音符全链路节点（`osc.disconnect()`、`filter.disconnect()`、`gain.disconnect()`），防止长时间运行内存泄漏。

### 5.4 三套音色精确参数

音高基准（A4 = 440Hz）：`C5 = 523.25`、`D5 = 587.33`、`E5 = 659.25`、`G5 = 783.99`、`A5 = 880.00`、`D6 = 1174.66`。

| 音效 | 音符序列与起音偏移 | 单音包络与总时长 | 泛音与低通调音 | 听觉气质 |
|---|---|---|---|---|
| **开始音效** `playStart()` | `C5` (`+0.00s`) → `G5` (`+0.11s`) | Attack `12ms`，Decay/Release 至 `0.28s` / `0.34s`；总时长约 **`0.45s`** | `2f` sine `0.22` + `3f` sine `0.06`；lowpass `2800Hz → 1800Hz` | 轻盈通透的两音上行竖琴/露珠五度泛音 |
| **专注结束** `playFinish('focus')` | `C5` (`+0.00s`) → `E5` (`+0.14s`) → `G5` (`+0.28s`) → `D6` (`+0.44s`) | Attack `18ms`，Decay `160ms` 至 `0.42×peak`，柔和指数尾音各延展 `~1.35s`；总时长约 **`1.80s`** | `2f` triangle `0.24` + `3f` sine `0.08`；lowpass `2600Hz → 1450Hz` 模拟空气阻尼 | 温润舒展的大九和弦（Cmaj9）风铃四音琶音，空灵不刺耳 |
| **预热 / 休息结束** `playFinish('warmup' \| 'rest')` | `D5` (`+0.00s`) → `A5` (`+0.13s`) → `D6` (`+0.27s`) | Attack `14ms`，尾音各约 `0.78s–0.83s`；总时长约 **`1.10s`** | `2f` sine `0.26` + `3f` sine `0.07`；lowpass `3000Hz → 1700Hz` | 明快轻盈的三音清铃，清晰提示阶段收尾 |

### 5.5 静音控制、缺失降级与试听按钮接入
1. **安全降级调用包装（位于 `index.html`）**：
   - `TimerEngine` 移除旧的 `this.audioCtx`、`ensureAudio()` 与 `playChime()`；
   - 统一通过 `window.FocusSound` 安全调用：
     - `TimerEngine.start()`：先调 `window.FocusSound?.unlock?.()`；若 `this.store.getState().settings.soundEnabled`，调用 `window.FocusSound?.playStart?.()`；
     - `TimerEngine.finish(dueEndAt, { silent = false })`：若 `!silent && state.settings.soundEnabled`，调用 `window.FocusSound?.playFinish?.(p.phase)`；
     - `window.FocusSound` 缺失（如用户只拷贝了 `index.html`）或 Web Audio 不可用时，全程静默降级、零控制台报错。
2. **静音保证**：
   - `settings.soundEnabled === false` 时，`start()` 与 `finish()` 均不调用任何播放函数；
   - 页面刷新恢复运行态（`init()` 直接走 `startLoop()`）或超期补记（`finish(endAt, { silent: true })`）同样不触发播放。
3. **设置面板文案更新与「试听」按钮接入**：
   - 将 `#settings-modal` 中提示音项更新为：
     - 标题：`提示音`
     - 说明：`开始计时与倒计时归零时播放柔和乐音`
   - 在 `#toggle-sound` 左侧（同一 `.setting-row` 右侧 `.setting-actions` 容器内）放置紧凑次级按钮 `<button id="btn-sound-preview" class="btn-outline btn-sm" type="button">试听</button>`：
     - **静音态处理**：当 `settings.soundEnabled === false` 时，`renderSettings()` 将 `#btn-sound-preview` 设为 `disabled`（并在 `title` 中提示「开启提示音后可试听」），严格满足「关闭声音开关后完全静音」，无歧义；
     - **试听行为**：当 `settings.soundEnabled === true` 时点击「试听」，若 `window.FocusSound` 不可用则弹轻提示「当前环境不支持提示音」；否则先 `unlock()`，立即播放 `playStart()`，清理此前未执行的预览定时器后在 `650ms` 后播放 `playFinish(store.getState().pomodoro.phase)`，让用户一次点击即可体验开始与结束两段核心音效；关闭设置弹窗或关闭提示音开关时清理该 `setTimeout`，防止残余播音。

---

## 6. 计时连续性、主题同步与零回归策略

1. **计时状态全程不中断**：
   - `TimerEngine` 维持既有 `endAt` 绝对时间戳驱动与唯一 `rAF` + `dueTimer`；
   - 进出沉浸模式仅切换 `document.documentElement.dataset.immersive` 与调整 Canvas 尺寸，不销毁 DOM、不修改 `pomodoro.status`/`endAt`/`remainingMs`、不重启 `rAF`；
   - 处于 `paused` / `finished` 状态时切入/切出沉浸模式，`RingSceneEngine.resize()` 重绘原 `this.sceneTime` 停格帧，`TimerEngine.resizeOuter()` 重绘原 `currentProgress()`，既不丢帧也不误启动动画。
2. **7 套主题与浅/深明暗基底完全同步**：
   - 所有沉浸视图背景、文字、按钮与外环均只消费根元素 `<html data-theme data-palette>` 下的语义 CSS 变量（`--bg-page`、`--text-primary`、`--text-secondary`、`--border-subtle`、`--accent`、`--accent-glow`、`--ring-track`、`--timer-shadow`）；
   - `RingSceneEngine` 共享同一套 `SCENE_PALETTES[palette][theme]` 与明暗自适应圆心径向遮罩，7 套自然主题 × 浅/深基底在超大尺寸下自动保持高对比可读性。
3. **本地存储与四宫格零回归**：
   - `isImmersive` 为纯内存 UI 瞬态，绝不写入 `AppState` 或 `localStorage`（刷新页面自然回到常规四宫格看板，且 `validateAndNormalizeState` 严格导入校验白名单无需变更，已有备份文件 100% 兼容）；
   - 退出沉浸模式移除 `data-immersive` 后，`.topbar` 与三张看板卡片即时恢复原网格流，原有待办、日历、记账的事件委托、日期联动、热力底色与滚动作业零改动。

---

## 7. 文件级修改清单与要点

| 文件 | 操作 | 修改要点 |
|---|---|---|
| `sound.js` | **新增** | 1. IIFE 零依赖脚本，暴露只读 `window.FocusSound`（`unlock` / `playStart` / `playFinish`）；<br>2. 懒初始化 `AudioContext` + `withContext` 异步 `resume()` 调度；<br>3. `scheduleTone` 实现无爆音平滑 ADSR + 2/3 次泛音叠加 + 低通滤波 + `onended` 节点释放；<br>4. 精确配置 `playStart`（`C5→G5`，~0.45s）、`playFinish('focus')`（`C5→E5→G5→D6`，~1.8s）与 `playFinish('warmup'\|'rest')`（`D5→A5→D6`，~1.1s）。 |
| `index.html` | **修改** | 1. **CSS**：新增 `.btn-immersive-enter`、`.immersive-exit-btn`、`.immersive-hint`、`.setting-actions` / `.btn-sm` 样式；新增 `html[data-immersive="true"]` 满屏覆盖层、非计时元素隐藏、超大圆环/字体自适应变量、`safe-area-inset` 与 `:fullscreen::backdrop` 规则（并确保覆盖 `< 860px` 媒体查询变量）；<br>2. **HTML**：在 `#card-pomodoro` 的 `.pomo-controls` 加入 `#btn-immersive-enter`，卡片内加入 `#btn-immersive-exit` 与 `.immersive-hint`；在 `#settings-modal` 更新提示音文案并加入 `#btn-sound-preview`；在 `<script type="module">` 前加入 `<script src="./sound.js"></script>`；<br>3. **`TimerEngine`**：移除旧 `audioCtx` / `ensureAudio()` / `playChime()`，改为安全调用 `window.FocusSound`（`start()` 播开始音、`finish()` 按 `phase` 播结束音）；`drawOuterRing()` 增加放大态线宽与 `shadowBlur` 自适应；<br>4. **`Views` & `bindEvents`**：新增 `createImmersiveController`（Fullscreen API 封装、满屏覆盖层降级、`fullscreenchange` / `webkitfullscreenchange` 同步、`blur()` 焦点释放与双 Canvas 切态重绘）；绑定进入/退出沉浸按钮、沉浸态点击圆环触屏兜底、首次手势音频解锁；更新 `renderSettings` 与 `#btn-sound-preview` 试听及定时器清理；升级 `isTypingTarget` 与全局 `keydown`（`e.isComposing`、`Esc` 分级退出、修饰键守卫、`Space` 先 `preventDefault` 再过滤 `e.repeat`、沉浸态屏蔽 `R`）。 |

---

## 8. 实现任务拆分判断

### 结论：**不拆分**

### 理由
1. **改动体量小且集中**：本次仅涉及新建 1 个小文件（`sound.js`，约 130–160 行）和修改 1 个现有文件（`index.html`，净增量约 180–230 行），总变更约 350 行，单实现者连贯完成效率更高。
2. **主文件单点耦合**：沉浸全屏 CSS/DOM、`TimerEngine` 音效与外环适配、设置弹窗试听、键盘事件与 `fullscreenchange` 状态同步全部集中在 `index.html` 内，拆给多个并行 Worker 会直接产生同一文件合并冲突。
3. **最终验证需端到端联调**：即使将 `sound.js` 单独拆出，也必须等待合并后才能在浏览器里验证「进入沉浸 → 按 Space 触发 `playStart` → 归零触发 `playFinish(phase)` → 静音与试听」的完整链路，拆分带来的编排与合流成本高于并行收益。

### 推荐单人执行顺序
1. 编写 `sound.js` 并验证语法与 `window.FocusSound` 只读导出；
2. 在 `index.html` 引入 `sound.js`，改造 `TimerEngine` 音效接入与设置面板「试听」按钮；
3. 在 `index.html` 实现沉浸专注全屏 UI/CSS、Fullscreen API + 覆盖层降级、外环放大适配及 `Space`/`Esc` 键盘控制；
4. 执行第 9 节的最基础检查确认无回归。

---

## 9. 最基础检查方案（仅必要检查）

1. **离线加载与降级检查**：以 `file://` 直接在浏览器打开 `index.html`，确认控制台 0 报错、无外部网络请求、`typeof window.FocusSound === 'object'` 且不可覆写；临时改名 `sound.js` 刷新一次确认启动/结束/试听均不抛未捕获异常，再恢复文件名。
2. **沉浸模式视觉与响应检查**：点击「沉浸专注」进入全屏，抽检浅色与深色基底下 7 套主题（确认居中放大圆环意境画、外围消褪环与倒计时清晰可读），分别在桌面（如 `1440×900`）与移动端视口（如 `375×812`）确认无横向/纵向溢出，角落退出按钮与底部提示位置正常。
3. **Space 键控制与例外检查**：沉浸模式下在 `idle` / `running` / `paused` / `finished` 间按 `Space` 验证状态切换准确；长按 `Space` 2 秒确认仅切换一次且无页面滚动、不误触发原按钮；在看板聚焦待办/记账输入框或打开设置弹窗时按 `Space` 确认正常输入且不启停计时。
4. **多路径退出与计时连续性检查**：在计时 `running` 状态下分别通过 `Esc`、点击角落退出按钮、以及浏览器原生退出全屏返回看板，确认倒计时连续不中断且双 Canvas 恢复清晰尺寸；在不支持/拒绝 `requestFullscreen` 的环境（或临时 stub `requestFullscreen` 抛错）确认自动降级满屏覆盖层且 `Esc`/退出按钮正常返回。
5. **音效与静音/试听检查**：开启提示音后点击开始/按 `Space` 听开始音效，调短剩余时间或等待短阶段自然归零验证专注结束（4 音大九和弦）与预热/休息结束（3 音清铃）区分正确；点击设置面板「试听」验证可正常听音；关闭提示音开关后验证开始、归零均完全静音且试听禁用。
6. **既有功能冒烟检查**：退出沉浸态后快速操作一次日历选日、新增/勾选待办、新增记账及刷新页面，确认本地存储与四宫格联动无回归。

---

## 10. 风险、边界情况与对应处理

| 风险 / 边界情况 | 可能表现 | 对应处理策略 |
|---|---|---|
| **Fullscreen API 不可用或被拒绝**（iOS Safari、受限 iframe、浏览器策略） | 调用 `requestFullscreen()` 抛异常或 Promise reject，导致无法进入沉浸模式或控制台出现未捕获 rejection | 进入沉浸态时先同步应用 `html[data-immersive="true"]` 满屏覆盖层，再 `try/catch` + `.catch(() => {})` 调用原生全屏；失败时静默保持覆盖层模式。 |
| **原生全屏 `Esc` 拦截与 `fullscreenchange` 竞态** | 按 `Esc` 时原生退出后又被 `keydown` 处理、或降级态下误触发 `fullscreenchange` 立即退回 | 维护 `enteredNativeFullscreen` 标志（仅在确认进入原生全屏后退回 `null` 时由 `fullscreenchange` 触发退出），且 `exit()` 全程幂等。 |
| **按钮焦点残留导致 `Space` 双重触发** | 点击「沉浸专注」后焦点仍留在按钮上，按 `Space` 触发 `keydown` 切换后在 `keyup` 再次触发按钮 `click` | `enter()` / `exit()` 首行调用 `document.activeElement?.blur?.()`，且 `keydown` 对 `Space` 始终优先 `e.preventDefault()`。 |
| **长按 `Space` 连发与滚动泄漏** | 长按空格导致倒计时疯狂在开始/暂停间抖动或页面下滚 | 先执行 `e.preventDefault()` 拦截所有空格默认动作，再判断 `if (e.repeat) return;` 丢弃连发事件。 |
| **`AudioContext` 挂起态首音被吞或爆音** | 首次点击开始或倒计时归零时首音符缺失、出现咔嗒声 | 首次任意手势预调用 `unlock()`；`withContext` 在 `suspended` 时等 `resume().then(...)` 后以 `ctx.currentTime + 0.01` 排程；全音符采用非零起音线性 Attack + 指数衰减 + 线性归零 + 延迟 `stop()` 与 `onended` 断连。 |
| **超大圆环 Canvas 切换瞬间模糊或性能下降** | 从 `220px` 切至 `520px` 首帧拉伸模糊，或高 DPR 屏幕内存激增 | DPR 保持现有 `Math.min(devicePixelRatio, 2)` 封顶（`520px × 2 = 1040px`，单帧绘制开销安全可控）；切换 `data-immersive` 后在下一 `rAF` 显式补调 `ringScene.resize()` 与 `timer.resizeOuter()`。 |
| **刷新重载恢复 / 导入替换误播提示音** | 页面刷新时正在运行的计时器误播开始音，或已超期番茄补记时突兀响铃 | 刷新恢复运行态仅调用 `startLoop()` 不走 `start()`；超期补记与导入覆盖均传 `{ silent: true }`，保持完全静默。 |
| **试听连点或关窗后残留播音** | 用户连续点击「试听」或点击后立刻关闭设置/静音，650ms 后仍意外播结束音 | 记录 `previewTimerId`，每次点击「试听」、关闭设置弹窗或关闭 `soundEnabled` 开关时均先 `clearTimeout(previewTimerId)`。 |