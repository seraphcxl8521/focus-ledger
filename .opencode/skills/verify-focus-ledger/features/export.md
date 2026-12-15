# Markdown 导出

## Sub-features

- 入口 `#btn-cal-export`（日历卡片顶栏「导出」），打开 `#export-modal`。
- 默认范围 = 当前日历月，打开时已填好 `#export-start-date` / `#export-end-date`。
- 快捷范围 `[data-export-range="selected|week|month|prev-month"]`：选中日 / 本周 / 本月 / 上月。
- 预览摘要 `#export-summary` 与两段提示 `#export-tasks-hint` / `#export-ledger-hint`：有数据时显示「共 N 条」，无数据时显示「所选日期内暂无记录」并禁用按钮。
- 两个下载按钮 `#btn-export-tasks-md`（待办）、`#btn-export-ledger-md`（流水），文件名 `focus-ledger-tasks-<start>_<end>.md` / `focus-ledger-ledger-<start>_<end>.md`，单日时省略 `_<end>`。
- 非法范围（起止颠倒、非法日历日）在 `#export-error` 里提示并阻止导出。

## How to get to it (user POV)

右上日历卡片右上角「导出」→ 选范围或用快捷按钮 → 点「导出待办」或「导出流水」即可下载 `.md`。

## Driving it with Playwright MCP

1. 先造数据：一条今天未完成待办、一条今天已完成待办、一笔支出、一笔收入。
2. `browser_click({ target: "#btn-cal-export" })`，断言 `#export-modal` 可见、两个日期输入框已被填成当月首尾。
3. 点 `[data-export-range="selected"]`，断言两个日期都等于 `ui.selectedDate`，`#export-summary` 的条数与今天的数据条数一致。
4. 点 `#btn-export-tasks-md`。MCP 没有下载工具，用代码抓文件名与内容：

```js
// browser_run_code_unsafe
async (page) => {
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btn-export-tasks-md').click()
  ]);
  return dl.suggestedFilename();
}
```

期望 `focus-ledger-tasks-YYYY-MM-DD.md`（跨范围时是 `_` 连接起止日）。

5. 校验内容结构（下载文件路径由上一步的 `dl.path()` 给出）：首行是 `# 待办记录（日期）`，按日期分组，已完成项带完成标记，备注里的 `|` 被转义成 `\|`。
6. 把开始日期改到结束日期之后，断言 `#export-error` 出现文案且 `#btn-export-tasks-md` 不再触发下载。

## Gotchas

- 导出是纯函数 + Blob 下载，不写 `localStorage`，也不碰网络；下载失败通常是无数据导致按钮被禁用，先看 `#export-*-hint`。
- 弹窗打开期间数据变化会重绘预览（`renderDirty` 里有专门分支），但只有 `tasks` / `ledger` / `calendar` 脏区会触发。
- 空范围不是错误：按钮禁用加「所选日期内暂无记录」，不要断言 `#export-error`。
- 若你的 Playwright MCP 配置禁用了下载，退化方案是断言 `#export-summary` 计数与 `#export-*-hint` 文案，并说明这次证明只覆盖到预览层。
