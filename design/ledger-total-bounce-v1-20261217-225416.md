# `focus-ledger` Issue #13 技术设计方案：记账后合计数字跳动动画

> 适用范围：仅改 [index.html](index.html) 单文件；不改动 [sound.js](sound.js)、记账数据结构、`localStorage` 键及合计计算逻辑。

---

## 1. 现有结构与数据流

### 1.1 DOM 与样式位置

- **记账卡片**：`<section id="card-ledger" class="card" aria-label="记账列表">`（[index.html](index.html)）
  - 合计容器：`<div id="ledger-summary" class="ledger-summary tabular"></div>`（[index.html](index.html)）
  - 记账表单：`<form id="ledger-form" class="ledger-form">`（[index.html](index.html)），含 `#btn-ledger-type`、`#ledger-amount`、`#ledger-category`、`#ledger-note` 和 `.btn-submit`
- **合计相关 CSS**：[index.html](index.html)
  - `.ledger-summary`：`display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 6px; flex-shrink: 0;`（无 `overflow: hidden`）
  - `.ledger-stat`：`display: inline-flex; align-items: baseline; gap: 4px; white-space: nowrap;`
  - `.ledger-stat strong`：`font-size: 14px; font-weight: 650; color: var(--text-primary);`
  - `.ledger-stat.is-income strong`：`color: var(--color-income);`
  - 外层 `.card`（[index.html](index.html)）：`padding: 14px 16px; overflow: hidden;`（`< 860px` 视口为 `padding: 12px 14px`，[index.html](index.html)）；上方 `.card-header` 有 `margin-bottom: 10px;`（[index.html](index.html)）。

### 1.2 合计计算与渲染链路

- **范围过滤 + 统计**：`renderLedger(state, viewCtx)`（[index.html](index.html)）在 `L4083-L4090` 根据 `ui.ledgerScope` 过滤当前统计范围：
  - `day`：`state.ledger.filter(e => e.date === ui.selectedDate)`
  - `month`：`state.ledger.filter(e => e.date.startsWith(ui.calendarMonth))`
  - 随后调用 `getLedgerStats(scopedAll)`（[index.html](index.html)）计算整数分 `{ expense, income, balance, cats, denom, mode }`（其中 `balance = income - expense`）。
- **合计项与元素对应关系**（当前在 `L4087-L4090` 每次用 `innerHTML` 整块重写）：
  - 支出合计：「支」后的 `<strong>` ← `formatCents(stats.expense)`
  - 收入合计：「收」后的 `<strong>` ← `formatCents(stats.income)`
  - 余额合计：「余」后的 `<strong>` ← `formatCents(stats.balance)`
- **新增流水同步链路**：
  1. `#ledger-form` `submit`（[index.html](index.html)）调用 `parseAmountToCents(amountInput.value)`（[index.html](index.html)）校验金额（必须为正整数分，`1..9999999999`）。
  2. 调用 `store.addLedgerEntry(...)`（[index.html](index.html)），校验通过后 push 新流水并**同步**调用 `this.commit(['ledger', 'calendar'])`。
  3. `Store.commit`（[index.html](index.html)）持久化后同步触发 `store.subscribe`（[index.html](index.html)）→ `renderDirty`（[index.html](index.html)）→ `renderLedger`。
  4. `store.addLedgerEntry` 返回 `entry` 回到 `submit` 回调，此时 `#ledger-summary` 已渲染为最新最终值。
- **既有动效参考**：倒计时最后 30 秒跳动（[design/issue-8-focus-countdown-bounce-v1-20261214-172054.md](design/issue-8-focus-countdown-bounce-v1-20261214-172054.md)）在 [index.html](index.html) 与 `TimerEngine.playDisplayAnimation` / `handleDisplayAnimationEnd`（[index.html](index.html)）采用了「纯 CSS `transform` 关键帧 + 固定 DOM 节点 + 移除 class 后强制 reflow 重加 + `animationend` 清理 + JS/CSS 双重 `prefers-reduced-motion`」模式，本次保持同构风格。

---

## 2. 触发判定设计

### 2.1 核心判定：仅在 `#ledger-form` 成功新增路径内做前后整数分对比

提取 5 行只读辅助函数 `getScopedLedgerEntries(state)`（复用 `renderLedger` 的原有过滤条件，不改动 `getLedgerStats`）：

```js
function getScopedLedgerEntries(state) {
  const ui = state.ui;
  return ui.ledgerScope === 'day'
    ? state.ledger.filter(e => e.date === ui.selectedDate)
    : state.ledger.filter(e => e.date.startsWith(ui.calendarMonth));
}
```

在 `#ledger-form` 的 `submit` 监听中（[index.html](index.html)）：

```js
const prevStats = getLedgerStats(getScopedLedgerEntries(store.getState()));
const entry = store.addLedgerEntry({
  type,
  amountCents,
  category: $('ledger-category').value,
  note: $('ledger-note').value,
  date: resolveLedgerDraftDate(store.getState().ui)
});
if (entry) {
  const nextStats = getLedgerStats(getScopedLedgerEntries(store.getState()));
  const changedKeys = [];
  if (nextStats.expense !== prevStats.expense) changedKeys.push('expense');
  if (nextStats.income !== prevStats.income) changedKeys.push('income');
  if (nextStats.balance !== prevStats.balance) changedKeys.push('balance');
  if (changedKeys.length) triggerLedgerSummaryBounce(changedKeys);
  // 原有清空输入、focus、跨日 toast 逻辑不变
}
```

### 2.2 全场景覆盖矩阵

| 场景 | 是否经过 `#ledger-form` submit | `changedKeys` 结果 | 实际表现 |
|---|---|---|---|
| 当前范围内新增支出 | 是 | `['expense', 'balance']` | 支、余跳动；收静止 |
| 当前范围内新增收入 | 是 | `['income', 'balance']` | 收、余跳动；支静止 |
| 查看「当日」记到其他日期 | 是 | `[]`（`scopedAll` 未变） | 不跳动，原有 toast 照常提示 |
| 查看「本月」记到其他月份 | 是 | `[]`（`scopedAll` 未变） | 不跳动 |
| 金额非法 / 为 0 / `addLedgerEntry` 返回 `null` | 是（提前退出） | 不执行触发 | 不跳动 |
| 切换当日/本月（`setLedgerUi`） | 否 | 不触发 | 不跳动，且 `renderLedger` 清理残留类 |
| 切换筛选 全部/支出/收入（`setLedgerUi`） | 否 | 不触发 | 不跳动 |
| 切换日期（`selectDate` / `jumpToday` / `shiftCalendarMonth`） | 否 | 不触发 | 不跳动 |
| 删除流水（`deleteLedgerEntry`） | 否 | 不触发 | 不跳动 |
| 导入 JSON / 清空重置 / 刷新页面 / 跨零点刷新 | 否 | 不触发 | 不跳动 |
| 编辑流水 | 当前产品无编辑入口（见 [ledger.md](.opencode/skills/verify-focus-ledger/features/ledger.md)） | 未来若新增也不经过此表单 | 不触发 |

---

## 3. 重触发机制与方案取舍

### 3.1 推荐方案：固定 DOM 节点 + 清除 class → 单次强制 reflow → 重新添加 class + `animationend` 清理

- **执行流**：
  1. `store.addLedgerEntry` 内部同步执行 `renderLedger`，在 `renderLedger` 中先调用 `clearLedgerSummaryBounce()` 移除所有 `.is-bouncing`，并直接更新 3 个 `<strong>` 的 `textContent` 为最新最终值。
  2. `addLedgerEntry` 返回后，若 `changedKeys.length > 0` 且未开启减弱动态效果，调用 `triggerLedgerSummaryBounce(changedKeys)`：
     ```js
     function clearLedgerSummaryBounce() {
       $('ledger-summary').querySelectorAll('strong.is-bouncing')
         .forEach(el => el.classList.remove('is-bouncing'));
     }

     function triggerLedgerSummaryBounce(changedKeys) {
       if (!changedKeys.length) return;
       if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
       const summary = $('ledger-summary');
       clearLedgerSummaryBounce();
       void summary.offsetWidth;
       changedKeys.forEach(key => {
         const el = summary.querySelector(`strong[data-ledger-stat="${key}"]`);
         if (el) el.classList.add('is-bouncing');
       });
     }
     ```
  3. 在 `bindEvents` 中为 `#ledger-summary` 绑定一次 `animationend` 监听：
     ```js
     $('ledger-summary').addEventListener('animationend', e => {
       if (e.animationName === 'ledger-total-bounce' && e.target.matches('strong[data-ledger-stat]')) {
         e.target.classList.remove('is-bouncing');
       }
     });
     ```

### 3.2 备选方案取舍

- **对比 Web Animations API（`el.animate()`）**：虽省去 `offsetWidth` reflow，但关键帧参数会散落在 JS 中，无法直接复用 `@media (prefers-reduced-motion: reduce)` CSS 媒体查询兜底，且与项目已有纯 CSS `@keyframes`（`timer-slot-bounce` / `timer-heartbeat`）风格割裂。
- **对比继续使用 `innerHTML` 重建**：虽然每次重建节点无需 reflow，但必须在 `ctx` 或 `renderLedger` 参数中透传一次性动画状态，增加了 `renderLedger` 的状态耦合，且频繁销毁/重建节点不够干净。
- **结论**：采用「固定 DOM + 清类/单次 reflow/重加 + `animationend` 清理」，与 `TimerEngine` 风格完全统一，连点必从 0% 重新播放，绝不叠加、卡住或残留。

---

## 4. DOM / CSS 方案

### 4.1 固定 DOM 结构（无需额外 wrapper）

将 [index.html](index.html) 的空容器改为静态骨架，直接复用现有的 `.ledger-stat` 与 `<strong>`（标签与数字本身已分离，无需再包一层 span）：

```html
<div id="ledger-summary" class="ledger-summary tabular">
  <span class="ledger-stat">支 <strong data-ledger-stat="expense">¥0.00</strong></span>
  <span class="ledger-stat is-income">收 <strong data-ledger-stat="income">¥0.00</strong></span>
  <span class="ledger-stat">余 <strong data-ledger-stat="balance">¥0.00</strong></span>
</div>
```

`renderLedger`（[index.html](index.html)）改为仅更新三个 `strong[data-ledger-stat]` 的 `textContent`。

### 4.2 CSS 关键帧与布局安全

```css
.ledger-stat strong {
  display: inline-block;
  font-size: 14px;
  font-weight: 650;
  color: var(--text-primary);
  transform-origin: center bottom;
}

.ledger-stat strong.is-bouncing {
  animation: ledger-total-bounce 0.38s cubic-bezier(0.2, 0.9, 0.25, 1.15) both;
  will-change: transform;
}

@keyframes ledger-total-bounce {
  0%   { transform: translateY(0) scale(1); }
  32%  { transform: translateY(-4px) scale(1.12); }
  65%  { transform: translateY(1px) scale(0.98); }
  100% { transform: translateY(0) scale(1); }
}
```

- **零布局抖动**：仅对 `<strong>` 施加纯合成层 `transform`，不触及字号、行高、padding、margin；静态标签「支 / 收 / 余」与相邻合计项完全静止。
- **参数选择**：
  - 时长 `0.38s`（满足约 `0.4s` 内落定，与 `timer-heartbeat` 一致）；
  - 缓动 `cubic-bezier(0.2, 0.9, 0.25, 1.15)`（与 `timer-slot-bounce` 一致，轻快有弹性）；
  - `transform-origin: center bottom`：上跳 `-4px` + 放大 `1.12` 时视觉重心向上轻弹，基线落回自然；
  - `will-change: transform` 仅在 `.is-bouncing` 生效期间挂载，静止态不常驻合成层，避免文字发虚。
- **Overflow 与安全空间校验**：
  - 上方有 `.card-header` 的 `margin-bottom: 10px`：上跳 `-4px` + 缩放增量约 `1.7px` ≈ `5.7px < 10px`，不遮挡卡片标题与切换按钮；
  - 下方有 `.ledger-summary` 的 `margin-bottom: 6px`：回弹下沉 `+1px < 6px`，不压到占比条 `.ratio-bar`；
  - 左右 `.card` 内边距为 `16px`（窄屏 `14px`）：即使右侧「余」为较长金额（如 `-¥123456.78` 宽约 `85px`），`scale(1.12)` 单侧仅外扩约 `5.1px < 14px`，不会被 `.card { overflow: hidden }` 裁切；
- **7 套主题 × 浅/深模式适配**：动画不改变文字颜色、不叠加额外阴影或背景光晕，支出/余额沿用 `--text-primary`，收入沿用 `--color-income`，在全部 14 种主题组合下保持原生高对比度与零遮挡。

---

## 5. `prefers-reduced-motion: reduce` 处理

采用 **JS 短路 + CSS 兜底** 双保险：

- **JS**：`triggerLedgerSummaryBounce` 入口检查 `window.matchMedia('(prefers-reduced-motion: reduce)').matches`，命中则直接 `return`（不强制 reflow、不添加 `.is-bouncing`，避免 `animation: none` 下 `animationend` 不触发而残留 class）。
- **CSS**：在 [index.html](index.html) 既有的 `@media (prefers-reduced-motion: reduce)` 块中追加：
  ```css
  .ledger-stat strong.is-bouncing {
    animation: none !important;
    transform: none !important;
  }
  ```
- **数值更新**：`textContent` 更新在 `renderLedger` 中同步完成，与动画完全解耦，reduced-motion 下数字依然即时显示最终值。
- **与设置项解耦说明**：设置弹窗中的 `ringAnimationEnabled` 明确面向「圆环动态场景」（番茄钟卡片），本次记账合计跳动**仅**受系统 `prefers-reduced-motion: reduce` 控制，不绑定 `ringAnimationEnabled`。

---

## 6. 边界情况处理

1. **金额为 0 / 负数 / 非法文本**：`parseAmountToCents` 与 `addLedgerEntry` 均校验 `amountCents > 0`，直接拦截并返回 `null`，不触发动画。
2. **空状态首笔入账**：空状态三项均为 `¥0.00`；首笔支出后 `expense` 与 `balance` 变化、`income` 仍为 `0`，准确只跳「支」与「余」。
3. **长数字 / 极值金额（最大 `¥99,999,999.99`）**：`.ledger-summary` 已有 `.tabular` 等宽数字，`transform` 不改变盒模型宽度，不引发布局换行或抖动；单侧缩放外扩仍在 `.card` 内边距安全区内。
4. **快速连点 / 连续回车**：每次提交先经 `renderLedger` 清类，再单次 `offsetWidth` reflow 重加，动画立刻从 0% 重播；结束后 `animationend` 清理。
5. **动画进行中切换筛选 / 切换日期 / 切换当日-本月 / 删除 / 切支出-收入**：均触发 `renderLedger`，`clearLedgerSummaryBounce()` 立即清除未完成的 `.is-bouncing`，无错位或残留。
6. **当前筛选与新增类型不一致**：例如筛选在「支出」Tab 时新增一笔「收入」，列表虽不显示该行，但顶部合计按 `scopedAll` 计算，「收」与「余」数值确实变化，会正确触发跳动。
7. **主题 / 浅深色切换**：`cyclePalette()` / `toggleTheme()` 仅提交 `['header', 'pomodoro']`，不会触发记账重渲染或误跳动；若在 0.38s 动画中途切换主题，文字颜色随 CSS 变量平滑切换，无异常。
8. **导入 JSON / 清空数据 / 刷新页面 / 跨零点自动刷新**：不经过 `#ledger-form` submit，均不会触发动画。

---

## 7. 最小改动计划

仅修改 **[index.html](index.html)**（预计净增 ~45–55 行），**严格不改动** `localStorage` 键、状态数据结构、`getLedgerStats` 计算逻辑及 [sound.js](sound.js)：

1. **CSS**（[index.html](index.html)、[index.html](index.html)）：
   - `.ledger-stat strong` 增加 `display: inline-block; transform-origin: center bottom;`
   - 新增 `.ledger-stat strong.is-bouncing` 与 `@keyframes ledger-total-bounce`
   - `@media (prefers-reduced-motion: reduce)` 增加 `.ledger-stat strong.is-bouncing` 禁用规则
2. **HTML**（[index.html](index.html)）：
   - `#ledger-summary` 内联固定 3 个 `.ledger-stat` 与带 `data-ledger-stat="expense|income|balance"` 的 `<strong>`
3. **JS**：
   - `renderLedger` 附近（[index.html](index.html)）：新增 `getScopedLedgerEntries(state)`、`clearLedgerSummaryBounce()`、`triggerLedgerSummaryBounce(changedKeys)`；`renderLedger` 改为调用 `getScopedLedgerEntries`、`clearLedgerSummaryBounce()` 并更新 3 个 `strong[data-ledger-stat]` 的 `textContent`。
   - `bindEvents`（[index.html](index.html)）：
     - `#ledger-summary` 绑定 `animationend` 清理 `.is-bouncing`；
     - `#ledger-form` `submit` 中在 `store.addLedgerEntry` 前后计算 `prevStats` / `nextStats` 差集并调用 `triggerLedgerSummaryBounce(changedKeys)`。

---

## 8. 最小验证计划

### 8.1 语法与静态检查

- 提取 [index.html](index.html) 内联 `<script>` 执行 `node --check` 确认零语法错误。
- `git diff --stat` 确认仅修改 `index.html`，未触碰 `localStorage` 键、数据结构和 `getLedgerStats`。

### 8.2 关键浏览器冒烟验证（基于 `verify-focus-ledger`）

启动本地服务 `.opencode/skills/verify-focus-ledger/scripts/serve.sh start`（`http://127.0.0.1:4173/`），清空 `localStorage` 后用 Playwright 逐项断言：

1. **精准触发与自动清理**：
   - 新增支出 `51.5` → 立即断言 `strong[data-ledger-stat="expense"]` 与 `balance` 含 `.is-bouncing`，`income` 不含；文本即时更新为 `¥51.50` / `¥0.00` / `-¥51.50`；等待 `~450ms` 后三者均无 `.is-bouncing`。
   - 切收入新增 `500` → 立即断言 `income` 与 `balance` 含 `.is-bouncing`，`expense` 不含；文本即时更新为 `¥51.50` / `¥500.00` / `¥448.50`。
2. **零布局抖动**：提交前后采集 `.ledger-summary` 高度及 3 个 `.ledger-stat` 位置，确认无布局位移。
3. **范围外不触发**：当日视图选其他日期记一笔、本月视图选跨月日期记一笔 → 合计未变且无 `.is-bouncing`。
4. **非新增操作不触发**：切换当日/本月、切换筛选、点日历切日期、删除流水、刷新页面 → 均无 `.is-bouncing`。
5. **连续快速记账**：约 `100ms` 间隔连续提交 3 笔支出 → 每次均可重新挂上 `.is-bouncing`，最终总额准确，静置 `~500ms` 后无残留 class。
6. **主题与 `prefers-reduced-motion`**：
   - 遍历 7 套主题 × 浅/深模式抽检显示正常、无裁切与遮挡；
   - `emulateMedia({ reducedMotion: 'reduce' })` 下新增支出 → 数值即时更新、无 `.is-bouncing`、`getComputedStyle` 中 `animationName === 'none'`。
7. **控制台与既有记账回归**：按 [features/ledger.md](.opencode/skills/verify-focus-ledger/features/ledger.md) 核验 `localStorage` 持久化字段与分类占比条，检查控制台除已知 `favicon.ico` 404 外零报错。

### 8.3 无需验证的未改模块

番茄钟倒计时 / 圆环动画 / 沉浸全屏模式、[sound.js](sound.js) 音频合成、待办清单增删改查、Markdown 导出及 JSON 导入导出均未修改，本次无需做全量回归。

---

## 9. 并行拆分评估

- **结论：不建议拆分并行子任务，由 1 名实现者顺序完成即可。**
- **原因**：
  1. 全部改动高度集中在单个文件 [index.html](index.html) 的 ~50 行范围内，CSS 类名/关键帧名、HTML `data-ledger-stat` 属性、JS 渲染与 submit 触发强耦合。
  2. 多子任务并行编辑同一单文件必然产生合并冲突与约定同步开销，远超单人顺序实施成本。
  3. 仅适合按「单 worker 编码 → 独立 Playwright 验证」两阶段串行推进，无需横向并行拆分。
