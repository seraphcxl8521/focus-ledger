# focus-ledger Issue #6 设计方案：日历范围导出待办与记账 Markdown

## 1. 需求理解与验收标准映射

本次需求在右上角日历卡片顶栏新增轻量「导出」入口，打开复用现有模态风格的日期范围导出对话框，支持在纯前端离线（含 `file://` 直接打开）环境下分别生成并下载结构清晰的待办与记账 `.md` 文档，不修改现有 `localStorage` 数据结构与 JSON 备份机制。

| 验收标准 | 对应设计要点 |
| --- | --- |
| 日历顶栏新增导出按钮，在浅/深模式、7 套主题及移动端窄屏下布局整洁无溢出 | `#card-calendar .card-header` 右侧新增 `.cal-header-actions` 包裹「今天」与紧凑 `.chip-btn`「导出」按钮；复用 CSS 语义变量并在 `< 860px` 微调月份标签最小宽度 |
| 对话框支持自定义起止日期及快捷范围选择，实时显示命中待办条数与记账笔数，非法区间有清晰提示 | 新增 `#export-modal`，含两个 `<input type="date">`、`选中日`/`本周`/`本月`/`上月` 快捷范围芯片、实时统计区与错误提示框；监听 `input`/`change` 实时校验与重算 |
| 点击两个按钮可分别本地离线触发 `.md` 下载（支持 `file://`），无外部请求、控制台零报错 | 复用并抽离现有 `Blob + URL.createObjectURL + <a download>` 下载机制，MIME 为 `text/markdown;charset=utf-8`，下载后延时释放 Object URL |
| 导出的待办 `.md` 严格按日期分组，仅含所选范围内数据，完成状态与内容准确 | 闭区间 `[startDate, endDate]` 过滤 `state.tasks`，按日期升序分组、跳过空日期；组内未完成在前、已完成在后，输出 `- [ ]` / `- [x]` 与可选 `（N 番茄）` |
| 导出的记账 `.md` 顶部收支合计、分类合计及占比与分值汇总一致，按日明细完整且特殊字符不乱表 | 全程整数分 `amountCents` 累加，整数/定点数计算 1 位小数占比；输出收支合计（含总笔数）、支出/收入分类表（无数据省略子表）、按日明细表；转义 `\`、`|` 及换行符 |
| 弹窗打开时按 `Esc` 可关闭，且不误触发番茄钟 `Space`/`R`；现有四大模块无回归 | 扩展全局 `keydown` 监听统一判断任一模态框打开状态，优先关闭导出弹窗并拦截 `Space`/`R`；不修改 Store schema 与其他模块状态流 |

---

## 2. 当前代码结构与相关实现点

仓库为零构建单页应用，核心逻辑全部位于 `index.html`（4185 行，含内联 `<style>`、HTML 与 `<script type="module">`），外加根目录经典脚本 `sound.js`（234 行，音频合成）。

| 关注点 | 当前位置（`index.html`） | 关键实现与约束 |
| --- | --- | --- |
| 日历卡片顶栏与「今天」按钮 | HTML L1618–1626；CSS L233–240、L518–548；事件 L3897–3903 | `.card-header` 为 `flex` 两端对齐（`gap: 8px`）；左侧 `.cal-nav` 含上月/月份文本（`min-width: 108px`）/下月；右侧仅一个 `#btn-cal-today.chip-btn` |
| 现有模态框样式与关闭交互 | HTML L1719–1772；CSS L1113–1285、L1404–1411；JS L3852–3879 | `#settings-modal.modal-backdrop[hidden]`，内含 `.modal-panel`（`max-width: 400px`，`z-index: 100`）、`.modal-head`、`.modal-close`、`.modal-divider`、`.modal-btn-row`、`.btn-outline`（含 `:disabled` 样式）、`.import-box.is-error`；支持点击 `×`、点击遮罩（`e.target === backdrop`）、按 `Esc` 关闭；`#toast` 在 `z-index: 200` |
| 日期 / 星期 / 月份工具函数 | JS L1800–1828、L3497–3508、L3537–3546 | 已有 `DATE_RE`、`MONTH_RE`、`pad2`、`formatLocalDate`、`todayKey`、`addDaysKey`、`parseLocalDate`、`isValidDateKey`、`isValidMonthKey`、`weekdayLabel`、`monthLabel`；`buildCalendarCells` 采用**周一为一周起始**（`(first.getDay() + 6) % 7`），日历表头为 `一~日` |
| 待办与记账数据结构及持久化 | Schema/校验 L1870–2047；存储 L2049–2081；Store L2084–2239 | `STORAGE_KEY = 'focus_ledger_state_v1'`，`SCHEMA_VERSION = 1`。`tasks[]`：`{ id, title, date, completed, pomodoroCount, createdAt, completedAt }`；`ledger[]`：`{ id, type: 'expense'|'income', amountCents, category, note, date, createdAt }`。`date` 均为合法 `YYYY-MM-DD`，`amountCents` 为正安全整数。已有 `exportStateToJsonFile`（L2071–2081） |
| 番茄钟全局快捷键（`Space`/`R`） | JS L3763–3766、L4110–4143 | 监听 `document` `keydown`：先检查 `e.isComposing`，再处理 `Escape`（依次关闭设置弹窗 / 退出沉浸模式），随后 `if (modalOpen || isTypingTarget(e.target)) return;` 拦截 `Space`（开始/暂停）与非沉浸模式下的 `R`（重置） |
| 主题 / 深浅色 / 移动端 CSS | CSS L14–112、L1311–1360 | `html[data-theme="light|dark"]`（已声明 `color-scheme: light/dark`，原生日期选择器自动跟随明暗）× 7 套 `data-palette`（`fire`/`danxia`/`desert`/`forest`/`mist`/`deepblue`/`lavender`），统一通过 `--bg-*`、`--border-*`、`--text-*`、`--accent`、`--accent-soft`、`--color-danger` 驱动；移动端断点 `@media (max-width: 859px)` 切单列布局 |

---

## 3. 导出按钮与导出对话框 UI/UX 及交互设计

### 3.1 日历顶栏导出入口
- 将 `#card-calendar .card-header` 右侧改为 `.cal-header-actions` 容器（`display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;`），依次放置现有 `#btn-cal-today` 与新增 `#btn-cal-export`：
  ```html
  <div class="cal-header-actions">
    <button id="btn-cal-today" class="chip-btn" type="button">今天</button>
    <button id="btn-cal-export" class="chip-btn" type="button" title="导出 Markdown" aria-label="导出 Markdown">
      <span aria-hidden="true">↓</span><span>导出</span>
    </button>
  </div>
  ```
- 风格沿用 `.chip-btn`（圆角胶囊、24px 高、极简符号 `↓` 与全局 `◐`/`⚙`/`↻`/`↺` 一致），零图标依赖，天然适配 7 套主题 × 浅/深模式。
- 窄屏防溢出：在 `@media (max-width: 859px)` 中对 `#card-calendar .cal-month-label` 调整为 `min-width: 92px;`、`.cal-nav` 调整为 `gap: 4px;`（320px 宽屏下左导航约 `152px` + 间距 `8px` + 右侧两按钮约 `96px` = `256px`，小于卡片内容区 `268px`，不换行不溢出）。

### 3.2 导出对话框 DOM 与 CSS 结构
在 `#settings-modal` 之后新增同级 `#export-modal`，完全复用 `.modal-backdrop`、`.modal-panel`、`.modal-head`、`.modal-title`、`.modal-close`、`.modal-divider`、`.chip-btn`、`.btn-outline`：

```html
<div id="export-modal" class="modal-backdrop" hidden>
  <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="export-modal-title">
    <div class="modal-head">
      <h3 id="export-modal-title" class="modal-title">导出 Markdown</h3>
      <button id="btn-export-close" class="modal-close" type="button" aria-label="关闭导出">×</button>
    </div>

    <div class="export-presets" id="export-presets" role="group" aria-label="快捷日期范围">
      <button class="chip-btn" type="button" data-export-range="selected">选中日</button>
      <button class="chip-btn" type="button" data-export-range="week">本周</button>
      <button class="chip-btn" type="button" data-export-range="month">本月</button>
      <button class="chip-btn" type="button" data-export-range="prev-month">上月</button>
    </div>

    <div class="export-date-grid">
      <label class="export-field">
        <span class="export-label">开始日期</span>
        <input id="export-start-date" class="text-input export-date-input tabular" type="date" />
      </label>
      <label class="export-field">
        <span class="export-label">结束日期</span>
        <input id="export-end-date" class="text-input export-date-input tabular" type="date" />
      </label>
    </div>

    <div id="export-error" class="import-box is-error" role="alert" hidden></div>

    <div id="export-summary" class="export-summary tabular"></div>

    <div class="modal-divider"></div>

    <div class="export-actions">
      <div class="export-action-row">
        <div class="setting-info">
          <span class="setting-name">待办清单</span>
          <span id="export-tasks-hint" class="setting-desc tabular"></span>
        </div>
        <button id="btn-export-tasks-md" class="btn-outline" type="button">下载待办 (.md)</button>
      </div>
      <div class="export-action-row">
        <div class="setting-info">
          <span class="setting-name">记账明细</span>
          <span id="export-ledger-hint" class="setting-desc tabular"></span>
        </div>
        <button id="btn-export-ledger-md" class="btn-outline" type="button">下载记账 (.md)</button>
      </div>
    </div>
  </div>
</div>
```

新增专属 CSS（全部复用现有主题变量）：
- `.export-presets`：`display: flex; flex-wrap: wrap; gap: 6px;`
- `.export-date-grid`：`display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;`（在 `@media (max-width: 420px)` 回退单列 `1fr`，避免极窄屏日期输入裁切）
- `.export-field`：`display: flex; flex-direction: column; gap: 4px; min-width: 0;`
- `.export-label`：`font-size: 12px; color: var(--text-secondary);`
- `.export-date-input`：`width: 100%; height: 32px;`
- `.export-summary`：`padding: 8px 10px; border-radius: 10px; background: var(--bg-subtle); font-size: 12px; color: var(--text-secondary);`
- `.export-actions`：`display: flex; flex-direction: column; gap: 10px;`
- `.export-action-row`：`display: flex; align-items: center; justify-content: space-between; gap: 10px;`（按钮 `flex-shrink: 0;`）

### 3.3 交互细节：计数、禁用态、错误提示与关闭/快捷键拦截
1. **打开初始化**：点击 `#btn-cal-export` 时，若设置弹窗开启则先关闭；默认按当前日历所在月份 `state.ui.calendarMonth` 填充起止日期，刷新预览，显示 `#export-modal`，记录触发按钮并将焦点移入 `#btn-export-close`。
2. **快捷范围联动**：点击四个 `.chip-btn` 直接回填起止日期并触发刷新；用户手动修改任一 `<input type="date">`（同时绑定 `input` 与 `change`）时，自动比对当前 `(start, end)` 是否与四个快捷范围完全匹配，动态切换 `.is-active`。
3. **合法区间实时计数与空态提示**：
   - `#export-summary` 实时显示：`待办 X 条 · 记账 Y 笔`。
   - `#export-tasks-hint`：有数据时显示 `共 X 条待办`；0 条时显示 `所选日期内暂无记录`，`#btn-export-tasks-md.disabled = true` 且 `title="所选日期内暂无记录"`。
   - `#export-ledger-hint`：有数据时显示 `共 Y 笔流水`；0 条时显示 `所选日期内暂无记录`，`#btn-export-ledger-md.disabled = true` 且 `title="所选日期内暂无记录"`。
   - 下载完成后保持弹窗开启（便于用户连续点击另一个按钮下载），通过 `showToast('待办 Markdown 已开始下载')` / `showToast('记账 Markdown 已开始下载')` 提示。
4. **非法区间错误提示**：
   - 任一日期为空或未通过 `isValidDateKey`：`#export-error` 显示 `请选择完整的开始与结束日期`。
   - `startDate > endDate`：`#export-error` 显示 `开始日期不能晚于结束日期`。
   - 非法状态下隐藏 `#export-summary`，两个下载按钮均 `disabled = true`，副文案置为 `--`。
5. **弹窗打开期间数据变更同步**：在 `renderDirty` 中检测 `!$('export-modal').hidden` 且 `dirty` 含 `tasks`/`ledger`/`calendar` 时调用 `renderExportModal`，防止后台番茄钟完成或跨午夜后预览数据过期。
6. **关闭与快捷键拦截策略**：
   - 点击 `#btn-export-close`、点击 `#export-modal` 遮罩（`e.target === $('export-modal')`）、按 `Escape` 均调用 `closeExportModal(ctx)` 并归还焦点。
   - 更新全局 `keydown`（L4110）：
     ```js
     const settingsOpen = !$('settings-modal').hidden;
     const exportOpen = !$('export-modal').hidden;
     const modalOpen = settingsOpen || exportOpen;
     if (e.key === 'Escape') {
       if (exportOpen) { closeExportModal(ctx); return; }
       if (settingsOpen) { closeSettingsModal(ctx); return; }
       if (immersive.isActive()) { e.preventDefault(); immersive.exit(); return; }
       return;
     }
     if (modalOpen || isTypingTarget(e.target)) return;
     ```
   - 导出弹窗开启期间，全局 `Space` 与 `R` 均被完全拦截，关闭后立即恢复。

---

## 4. Markdown 生成逻辑

所有生成函数均为纯函数，无副作用，便于核对与验证。

### 4.1 公共格式化与转义规则
- **标题日期文案**：
  - 单日（`startDate === endDate`）：`${startDate}`（如 `# 待办记录（2026-12-13）`）
  - 区间（`startDate !== endDate`）：`${startDate} ~ ${endDate}`（如 `# 待办记录（2026-12-01 ~ 2026-12-13）`）
- **文件命名**：
  - 待办：单日 `focus-ledger-tasks-${startDate}.md`，区间 `focus-ledger-tasks-${startDate}_${endDate}.md`
  - 记账：单日 `focus-ledger-ledger-${startDate}.md`，区间 `focus-ledger-ledger-${startDate}_${endDate}.md`
- **换行与编码**：统一 `\n`，文档末尾保留单个换行符，不添加 UTF-8 BOM（避免部分解析器将首行 `# ` 识别失败）。
- **单行任务标题清洗 `escapeMarkdownInline(text)`**：将 `\r\n`/`\r`/`\n` 替换为空格并 `.trim()`，防止异常导入数据中的换行破坏 `- [ ]` 任务列表。
- **表格单元格转义 `escapeMarkdownCell(text)`**：
  ```js
  function escapeMarkdownCell(value) {
    return String(value ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/\|/g, '\\|')
      .replace(/\r\n|\r|\n/g, '<br>');
  }
  ```
  先转义反斜杠 `\` 再转义管道符 `|`，防止原文 `\|` 被二次转义为 `\\|` 截断列；换行转为 `<br>`，兼容 GitHub/Obsidian/Notion/Typora/VS Code 表格渲染。空备注输出 `—`（与现有记账列表 UI L3689 一致）。

### 4.2 待办 Markdown：`buildTasksMarkdown(tasks, startDate, endDate)`
1. 输入为已过滤到 `[startDate, endDate]` 的待办数组。
2. 按 `task.date` 分组为 `Map<date, Task[]>`，按日期升序排列，跳过无待办日期。
3. **组内排序**（严格按需求正文规则，Issue 示例中 `[x]` 在前仅为示意）：
   - 第一键：未完成在前、已完成在后（`Number(a.completed) - Number(b.completed)`）。
   - 第二键：`createdAt` 升序（`String(a.createdAt || '').localeCompare(String(b.createdAt || ''))`），再以 `id` 升序兜底。
4. **行格式**：
   - `- [${task.completed ? 'x' : ' '}] ${escapeMarkdownInline(task.title)}${task.pomodoroCount > 0 ? `（${task.pomodoroCount} 番茄）` : ''}`（0 番茄省略后缀）。

### 4.3 记账 Markdown：`buildLedgerMarkdown(entries, startDate, endDate)`
全程基于整数分 `amountCents` 精确汇总，零浮点误差。

1. **带符号金额 `formatSignedCents(cents)`**：正数返回 `+${formatCents(cents)}`（如 `+¥612.00`），负数返回 `formatCents(cents)`（如 `-¥12.50`），0 返回 `¥0.00`。
2. **百分比 `formatPercentCents(partCents, totalCents)`**：
   ```js
   function formatPercentCents(partCents, totalCents) {
     if (!totalCents) return '0.0%';
     const tenths = Math.round((partCents * 1000) / totalCents);
     return `${Math.floor(tenths / 10)}.${tenths % 10}%`;
   }
   ```
3. **第一部分：收支合计（`## 收支合计`）**：
   - 累加 `totalExpenseCents`、`totalIncomeCents`，`balanceCents = totalIncomeCents - totalExpenseCents`，补齐需求要求的「总笔数」：
     ```md
     ## 收支合计
     - 总支出：¥188.00
     - 总收入：¥800.00
     - 结余：+¥612.00
     - 总笔数：6 笔
     ```
4. **第一部分：分类合计（`## 分类合计`）**：
   - 分别聚合支出、收入 `Map<category, { count, cents }>`；按 `cents` 降序 → `count` 降序 → `CATEGORIES[type].indexOf(cat)` 升序排列。
   - 仅当支出分类非空时输出 `### 支出分类`，仅当收入分类非空时输出 `### 收入分类`；无记录的类别不输出对应子表。
   - 字段与对齐：`分类 | 笔数 | 金额 | 占比`（`| --- | ---: | ---: | ---: |`），金额使用 `formatCents(item.cents)`。
5. **第二部分：按日明细（`## 按日明细`）**：
   - 按 `entry.date` 升序分组（跳过无流水日期）。
   - 日标题：`### YYYY-MM-DD（支 ¥63.00 · 收 ¥0.00）`（基于当日整数分小计）。
   - 当日流水按 `createdAt` 升序（`id` 升序兜底）输出表格：
     - 表头：`类型 | 分类 | 金额 | 备注`（`| --- | --- | ---: | --- |`）
     - 类型：`收入` / `支出`；分类：`escapeMarkdownCell(e.category)`；金额：`+¥...` / `-¥...`；备注：`e.note ? escapeMarkdownCell(e.note) : '—'`。

---

## 5. 浏览器本地下载实现

复用当前仓库已验证兼容 `file://` 离线场景的方案，抽离公共函数 `downloadTextFile(content, filename, mimeType)`（同时复用于既有 `exportStateToJsonFile`）：

```js
function downloadTextFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
```

- **离线与 `file://` 兼容**：纯本地内存 `Blob` + Object URL，零网络请求、无 CORS 问题；保持内联于 `index.html` 现有 `<script type="module">`，不拆分需跨文件 `import` 的外部模块。
- **资源释放**：点击后立即 `a.remove()`，延时 `1000ms` 调用 `URL.revokeObjectURL(url)`，兼顾内存释放与 Safari/Firefox 异步读取。
- **MIME**：Markdown 用 `'text/markdown;charset=utf-8'`，JSON 备份维持 `'application/json'`。

---

## 6. 日期范围过滤与快捷范围语义

### 6.1 边界与校验规则
- **合法性校验 `validateExportRange(startDate, endDate)`**：起止日期均须通过 `isValidDateKey`（正则 + `Date` 反校验排除 `2026-02-30` 等非法日历日期），且满足 `startDate <= endDate`。
- **闭区间包含起止当天**：`item.date >= startDate && item.date <= endDate`，标准化 `YYYY-MM-DD` 字符串比较天然支持跨月、跨年、闰年 2 月 29 日，无时区或夏令时偏移问题。
- **空数据**：合法区间但命中 0 条时，不显示错误提示，仅禁用对应下载按钮并提示「所选日期内暂无记录」，点击处理器内部做二次空值拦截。

### 6.2 快捷范围准确语义
新增纯函数：`getMonthRange(ym)`（`new Date(y, m, 0)` 精确求月末）、`shiftMonthKey(ym, delta)`（`new Date(y, m - 1 + delta, 1)` 支持跨年）、`getWeekRange(dateStr)`（与日历周一表头一致，`(day + 6) % 7` 偏移得周一至周日）。

| 场景 / 快捷按钮 | 计算基准 | 精确范围语义 |
| --- | --- | --- |
| 打开对话框默认填充 | `state.ui.calendarMonth`（当前日历所在月份） | `getMonthRange(state.ui.calendarMonth)` |
| `选中日` | `state.ui.selectedDate` | `{ start: selectedDate, end: selectedDate }` |
| `本周` | `todayKey()`（本地今天所在自然周，周一至周日） | `getWeekRange(todayKey())`（自动支持跨月/跨年） |
| `本月` | `todayKey().slice(0, 7)`（本地当前自然月） | `getMonthRange(todayKey().slice(0, 7))` |
| `上月` | `shiftMonthKey(todayKey().slice(0, 7), -1)`（本地当前自然月的上月） | `getMonthRange(prevYm)`（1 月自动跨年至上年 12 月） |

---

## 7. 文件级修改清单

本次实现**仅修改 1 个文件**，不修改 `sound.js`，不引入构建工具或外部依赖：

| 文件 | 修改区域 | 修改要点 |
| --- | --- | --- |
| `index.html` | `<style>` — Calendar（L518 附近）与 Responsive（L1312 附近） | 新增 `.cal-header-actions`；移动端微调 `.cal-month-label` 最小宽度与 `.cal-nav` 间距防溢出 |
| `index.html` | `<style>` — Modal 区块之后（L1285 附近） | 新增 `.export-presets`、`.export-date-grid`、`.export-field`、`.export-label`、`.export-date-input`、`.export-summary`、`.export-actions`、`.export-action-row` 及超窄屏单列规则 |
| `index.html` | `<body>` — `#card-calendar .card-header`（L1619–1626） | 用 `.cal-header-actions` 包裹 `#btn-cal-today` 并新增 `#btn-cal-export` |
| `index.html` | `<body>` — `#settings-modal` 之后（L1772 附近） | 新增 `#export-modal` 对话框结构 |
| `index.html` | `<script type="module">` — 工具与导出区（L1803–1850、L2071–2081） | 新增 `getMonthRange`、`shiftMonthKey`、`getWeekRange`、`formatSignedCents`、`formatPercentCents`、`escapeMarkdownInline`、`escapeMarkdownCell`、`filterByDateRange`、`buildExportFilename`、`buildTasksMarkdown`、`buildLedgerMarkdown`、`downloadTextFile`（并复用至 `exportStateToJsonFile`） |
| `index.html` | `<script type="module">` — 视图与事件区（L3719、L3852、L3897、L4110、L4156） | 新增 `openExportModal`、`closeExportModal`、`renderExportModal`、`applyExportPreset`；绑定打开/关闭/快捷范围/日期输入/两个下载按钮事件；扩展 `renderDirty` 与全局 `keydown` 拦截；在 `ctx` 中维护 `exportRange` 与焦点恢复引用 |

---

## 8. 是否适合拆分并行

**结论：不拆分。**

原因：
1. **单文件强耦合**：全部改动集中在单一文件 `index.html`（预计增量约 250–320 行），CSS 类名、弹窗 DOM ID、纯导出函数与事件/快捷键拦截紧密耦合。
2. **并行合并冲突成本高于收益**：拆分为多个子任务并行修改 `index.html` 同一 `<style>`、`<body>` 与 `<script type="module">` 区域会产生必然冲突与额外联调成本，单任务顺序实现更干净高效。

---

## 9. 最基础检查方案

仅列出必要验证项：

1. **离线加载**：直接通过 `file:///.../index.html` 在浏览器打开，确认控制台零报错、Network 零外部请求。
2. **顶栏与响应式**：验证 `#btn-cal-export` 在浅/深模式、切换至少 2 套主题及 375px 窄屏下无溢出或错位。
3. **弹窗交互与快捷键**：
   - 翻页至非当前月后打开弹窗确认默认填充该日历月；点击 4 个快捷范围验证起止日期与实时计数。
   - 输入开始晚于结束验证错误提示与按钮禁用；选择无记录区间验证按钮置灰与「所选日期内暂无记录」提示。
   - 弹窗开启时按 `Space`/`R` 确认不触发番茄钟；分别用 `Esc`/遮罩/`×` 关闭弹窗，关闭后确认 `Space`/`R` 恢复生效。
4. **导出文件核对**：构造含单日与跨月/跨年、未完成与已完成待办（0 与 >0 番茄）、支出/收入多分类及仅单类别、空备注、含 `|` 与换行的备注数据，分别下载两个 `.md` 文件，核对文件名、日期边界、排序、整数分汇总与占比、表格转义无错列。
5. **核心无回归快检**：确认设置弹窗与 JSON 备份导出、日历选日联动待办与记账正常。

---

## 10. 风险、边界情况与对应处理

| 风险 / 边界情况 | 影响 | 对应处理 |
| --- | --- | --- |
| 备注或待办标题含 `\|`、`\`、换行符 | 破坏 Markdown 表格列数或任务列表项 | 单元格按 `\` → `\|` → `<br>` 顺序转义；待办标题将换行替换为空格；分类列同步防御性转义 |
| 金额汇总浮点误差 | 总额、结余或占比失真 | 全程基于整数 `amountCents` 运算，最后整除/取模格式化两位小数与 1 位小数百分比 |
| 多分类占比四舍五入和为 `99.9%` / `100.1%` | 正常舍入现象 | 每类按真实分值独立保留 1 位小数，不人为篡改末项，确保单类占比与分值严格一致 |
| 仅支出或仅收入时除零或出现空子表 | 出现 `NaN%` 或冗余空表 | 仅在对应类别笔数 `> 0` 且总分 `> 0` 时渲染对应子表，占比函数内置零分母防护 |
| 闰年 2 月、大小月、跨年上月/本周 | 日期越界或少算/多算一天 | 全部使用本地 `Date`（`new Date(y, m, 0)`、`new Date(y, m - 1 + delta, 1)`、`parseLocalDate`）计算，避免 UTC 解析偏移 |
| 原生 `<input type="date">` 被清空或半输入 | `value` 为空字符串引发异常 | 统一经 `isValidDateKey` 校验，不合法即进入错误态并禁用下载按钮 |
| Safari / Firefox 过早吊销 Object URL | 下载中断或空文件 | 保持 `setTimeout(() => URL.revokeObjectURL(url), 1000)` 延时释放 |
| 弹窗开启期间后台番茄钟结束或跨午夜 | 预览条数或番茄数过期 | `renderDirty` 监听数据更新时同步刷新已打开的导出弹窗；点击下载实时读取最新 state |
| Issue 示例与文字规则的 2 处细微差异 | 照搬示例会偏离验收要求 | 以正文规则为准：① 待办组内**未完成在前、已完成在后**；② 记账「收支合计」包含**总笔数**行 |
