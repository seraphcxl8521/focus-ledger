# 记账

## Sub-features

- 新增支出 / 收入：`#btn-ledger-type` 切类型，`#ledger-amount` 金额、`#ledger-category` 分类（支出 7 项 / 收入 4 项）、`#ledger-note` 备注 40 字，`#ledger-form` 里点「记」提交。
- 金额一律按整数「分」存取（`amountCents`），无浮点误差；UI 上限约 ¥99,999,999.99。
- 视角 `当日 / 本月`（`[data-ledger-scope]`）；本月视图按日倒序分组并显示每日净额。
- 筛选 `全部 / 支出 / 收入`（`[data-action="ledger-filter"]`）。
- 汇总 `#ledger-summary` 的 支 / 收 / 余，占比条 `#ledger-ratio-bar`（前 6 类 + 其他合计，最多 7 段）与图例 `#ledger-ratio-legend`（前三类）。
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

## Gotchas

- 金额解析走 `parseAmountToCents`：非法输入被拒绝且不提交，断言 `ledger` 长度没变。
- 切支出/收入会重建分类下拉，先切类型再选分类，否则选中的值会被覆盖。
- 本月视角读的是 `ui.calendarMonth`。翻月不会重绘账本（已知缺口，`shiftCalendarMonth` 只提交 `calendar` 脏区），验证本月列表时显式点一下账本视角按钮刷新。
- 占比条最多 7 段（前 6 类 + 其他合计），图例只显示前 3 类 —— 别拿图例条数推断分类数。
- 没有编辑入口：改一笔记录要删掉重记。
