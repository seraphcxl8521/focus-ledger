# 记账

## Sub-features

- 新增支出 / 收入：`#btn-ledger-type` 切类型，`#ledger-amount` 金额、`#ledger-category` 分类（支出 7 项 / 收入 4 项）、`#ledger-note` 备注 40 字，`#ledger-form` 里点「记」提交。
- 金额一律按整数「分」存取（`amountCents`），无浮点误差；UI 上限约 ¥99,999,999.99。
- 视角 `当日 / 本月`（`[data-ledger-scope]`）；本月视图按日倒序分组并显示每日净额。
- 筛选 `全部 / 支出 / 收入`（`[data-action="ledger-filter"]`）。
- 汇总 `#ledger-summary` 的 支 / 收 / 余，占比条 `#ledger-ratio-bar`（前 6 类 + 其他合计，最多 7 段）与图例 `#ledger-ratio-legend`（前三类）。
- 合计跳动动效（Issue #13）：新增流水后仅发生变化的合计数字（支 / 收 / 余）跳动 0.38s（`strong[data-ledger-stat="expense|income|balance"]` 挂 `.is-bouncing`，`@keyframes ledger-total-bounce`），其余合计项与标签静止；`prefers-reduced-motion: reduce` 下不跳动，数值仍即时更新。
- 删除 `[data-action="delete-ledger"]`；流水不支持原地编辑。
- 记账变动即时刷新日历的支出热力底色。

## How to get to it (user POV)

右下「记账」卡片。默认支出，填金额、选分类、可选备注，点「记」；点最左的「支出↻」切成收入。

## Driving it with Playwright MCP

1. 从干净状态进入 `http://127.0.0.1:4173/`。
2. 支出：`browser_type({ target: "#ledger-amount", text: "51.5" })`，`browser_select_option({ target: "#ledger-category", values: ["餐饮"] })`，点 `.btn-submit`。
   断言列表出现一行「餐饮」与 `-51.50` 形态的金额，`ledger[0].amountCents === 5150`，`type === "expense"`，`date` 是今天。
3. 收入：点 `#btn-ledger-type` 切到收入，分类选项变为 4 项，再记一笔 500。
   断言 `#ledger-summary` 的 支 / 收 / 余 三项数值分别是 `51.50`、`500.00`、`448.50`。
4. 筛选与删除：点「支出」筛选只剩支出行；点行尾 `×` 后 `ledger` 长度减 1，汇总同步重算。

### Issue #13：新增后变化合计数字跳动

前置：干净状态，`ledgerScope === "day"`（默认），未开启 `prefers-reduced-motion: reduce`。

1. 新增支出 `51.5`（分类餐饮）后立刻 `browser_evaluate` 读取 `#ledger-summary` 三个 `strong[data-ledger-stat]`：
   - 断言 `expense` 与 `balance` 带 `.is-bouncing`、`income` 不带；文本已同步为最终值 `¥51.50` / `¥0.00` / `-¥51.50`；
   - 断言 `getComputedStyle(expenseEl).animationName === "ledger-total-bounce"`、`animationDuration === "0.38s"`；`#ledger-summary` 的 `offsetHeight` 与三个 `strong` 的 `offsetLeft/Top/Width/Height` 与提交前一致（零布局抖动）；
   - 等约 450ms 后断言三者均无 `.is-bouncing`（`animationend` 已清理）。
2. 切收入再记 `500`：立刻断言 `income` 与 `balance` 带 `.is-bouncing`、`expense` 不带；文本为 `¥51.50` / `¥500.00` / `¥448.50`。
3. 非变化/非新增不触发：
   - 在当日视图把记账日期切到其他日期记一笔：给 `#ledger-custom-date-input` 赋值其他日期并派发 `change`（触发真实监听，`ui.ledgerDraftDateMode === "custom"` 且 `ui.ledgerDraftCustomDate !== ui.selectedDate`），再提交表单，断言 `#ledger-summary` 无任何 `.is-bouncing`、三项文本不变（`changedKeys` 为空）；
   - 点 `#btn-ledger-type`、切换当日/本月、切换筛选、点日历切日期、删除一笔流水、刷新页面，均断言 `#ledger-summary` 无 `.is-bouncing`（删除流水不触发跳动，只有 `#ledger-form` 成功新增路径会触发）。
4. 连续快速记账：以约 100ms 间隔连续提交 3 笔支出，断言每次提交后 `expense` / `balance` 都重新挂上 `.is-bouncing` 且 `animationName === "ledger-total-bounce"`，静置约 600ms 后无残留类，合计文本准确。
5. 降级：通过 Playwright `emulateMedia({ reducedMotion: 'reduce' })` 后新增一笔支出：
   - 断言三项文本即时更新为最终值；
   - 断言 `#ledger-summary` 内无 `.is-bouncing`，`getComputedStyle` 的 `animationName === "none"`、`transform === "none"`（JS 入口短路 + CSS 兜底双保险）。
   - 设置面板的「圆环动态场景」（`ringAnimationEnabled`）只影响番茄钟圆环/数字动效，不控制记账合计跳动；验证记账降级请用系统 `prefers-reduced-motion`，不要关 `#toggle-animation` 来断言记账不跳。

## Gotchas

- 金额解析走 `parseAmountToCents`：非法输入被拒绝且不提交，断言 `ledger` 长度没变。
- 切支出/收入会重建分类下拉，先切类型再选分类，否则选中的值会被覆盖。
- 本月视角读的是 `ui.calendarMonth`。翻月不会重绘账本（已知缺口，`shiftCalendarMonth` 只提交 `calendar` 脏区），验证本月列表时显式点一下账本视角按钮刷新。
- 占比条最多 7 段（前 6 类 + 其他合计），图例只显示前 3 类 —— 别拿图例条数推断分类数。
- 没有编辑入口：改一笔记录要删掉重记。
- 合计跳动只在 `#ledger-form` 成功 `addLedgerEntry` 且 `expense/income/balance` 至少一项变化时触发；删除流水、切换视角/筛选/日期、导入 JSON、清空数据、刷新都不触发。
- 当前范围的合计未变时不跳：例如在「当日」视图把流水记到别的日期，或「本月」视图记到别的月份，`changedKeys` 为空，无 `.is-bouncing`。
- 记账跳动只受系统 `prefers-reduced-motion: reduce` 控制，与设置里的「圆环动态场景」`ringAnimationEnabled` 解耦；关闭 `#toggle-animation` 不会停记账跳动。
- 动画结束由 `#ledger-summary` 的 `animationend` 清理 `.is-bouncing`；reduced-motion 下 JS 提前 `return` 不加类，别用 `animationend` 去等它。
