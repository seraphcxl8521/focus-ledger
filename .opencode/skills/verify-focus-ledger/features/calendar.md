# 日历

## Sub-features

- 月视图 42 格（6×7，周一起始），`#cal-month-label` 显示 `YYYY 年 M 月`。
- 翻月 `#btn-cal-prev` / `#btn-cal-next`，`#btn-cal-today` 回到今天。
- 选中日 `[data-action="select-date"][data-date="YYYY-MM-DD"]`：既是日历选中态，也是全站日期选择器 —— 点一下会把左下待办和右下记账切到「当日」并同步两边的快捷录入日期。
- 三通道标记（只在当月格上出现）：
  - 右上角小点 `cal-todo-dot` = 当天有未完成待办；
  - 底色 `data-heat="1|2|3"` = 当天有流水，支出 ≤ ¥50 / ≤ ¥200 / 更高（仅有收入也落 1 档）；
  - 数字下方微点 `cal-pomo-dot` = 当天有专注记录。
- 底栏 `#cal-summary`：选中日的 待办完成数/总数、番茄数与分钟、支出、收入。

## How to get to it (user POV)

右上「日历」卡片。左右箭头翻月，点任意一天同时选中该日并让下面两张卡片切到那天。

## Driving it with Playwright MCP

1. 进入 `http://127.0.0.1:4173/`，先 `localStorage.clear()` + 重载。
2. 造数据：加一条待办（不勾选）、记一笔 ¥60 支出、跑完一次专注（见 [pomodoro.md](pomodoro.md) 的拨时钟步骤）。
3. 断言今天那格同时具备三通道：

```js
() => {
  const d = new Date(); const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const cell = document.querySelector(`[data-action="select-date"][data-date="${key}"]`);
  return { heat: cell.dataset.heat, todo: !!cell.querySelector('.cal-todo-dot'), pomo: !!cell.querySelector('.cal-pomo-dot') };
}
```

期望 `{ heat: "2", todo: true, pomo: true }`。

4. 点该格，断言 `ui.selectedDate`、`#tasks-title`、`#ledger-title` 都切到这一天，且 `ui.taskScope`、`ui.ledgerScope` 变成 `"day"`。
5. 翻月：点 `#btn-cal-next` 断言 `ui.calendarMonth` 变成下个月、`#cal-month-label` 同步、42 格里非当月格带 `is-outside`。

## Gotchas

- 日历没有独立数据，全部是 `tasks` / `ledger` / `pomodoro.sessions` 的实时投影；造数据前别指望格子上有标记。
- 热力档位看的是 `hasLedger`：只记了一笔收入、支出为 0，也照样落 1 档。
- 42 格固定，含上月末与下月初的补位格；断言某天是否在当月要看 `is-outside` 类，不要按序号猜。
- 翻月只重绘日历，账本的「本月」列表不会跟着刷新（已知缺口）。验证本月账本时点一下账本视角按钮。
- 点日期会把待办/记账从「全部」或「本月」视角拨回「当日」，这是设计行为，不是状态泄漏。
