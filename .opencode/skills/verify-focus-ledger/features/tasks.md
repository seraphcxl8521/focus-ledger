# 待办

## Sub-features

- 新增：`#task-input` 回车提交，标题上限 120 字，默认落到「今天」。
- 日期快捷栏：`今天` / `明天` / `选日期`（`[data-task-date-mode]`），点日历某天后自动同步。
- 勾选完成 `[data-action="toggle-task"]`；双击标题行内改名（`[data-action="edit-task"]`，Esc 退出，回车保存）。
- 绑定到番茄钟 `[data-action="bind-task"]`，按钮文案在 `▶` 与「专注中」之间切换，同一时刻只有一条绑定。
- 筛选 `全部(n) / 进行中(n) / 已完成(n)`（`[data-action="task-filter"]`）。
- 视角 `当日 / 全部`（`[data-task-scope]`），全部视角下每行多一个日期标签。
- 清除已完成 `#btn-clear-done`：作用于**所有日期**，不只是当前视角。
- 删除 `[data-action="delete-task"]`；删除已绑定项时自动解绑，历史专注记录保留。

## How to get to it (user POV)

左下「待办」卡片。输入框敲标题回车就加一条；点行首圆圈标记完成；点行尾 `▶` 绑定到番茄钟；顶行切换「当日/全部」。

## Driving it with Playwright MCP

1. `browser_navigate` → `http://127.0.0.1:4173/`，先 `localStorage.clear()` + 重载。
2. `browser_type({ target: "#task-input", text: "写周报", submit: true })`。
   断言列表出现一行含「写周报」，`tasks` 长度为 1，`tasks[0].date` 等于今天，`completed === false`。
3. 勾选：`browser_click({ target: '[data-task-id="<id>"] [data-action="toggle-task"]' })`。
   断言该行带 `is-done`，`completed === true`，`completedAt` 非空；`全部(1) / 进行中(0) / 已完成(1)` 三处计数同步。
4. 绑定：点 `[data-action="bind-task"]` 断言 `pomodoro.activeTaskId` 等于该 id，`#pomo-bound` 出现标题，按钮变「专注中」。
5. 清除已完成：点 `#btn-clear-done` 断言列表清空、`tasks` 为空、`activeTaskId` 也被解绑。

## Gotchas

- 待办列表是整段 `innerHTML` 重建，滚动位置和焦点会丢；连续输入时每一步都重新取 `data-task-id`，不要缓存 ref。
- 「清除已完成」跨日期生效，只关注 `当日` 视角时会误以为删多了。
- 删除正在绑定的待办会自动解绑，`pomodoro.sessions` 保留 —— 别期待统计里也跟着减。
- 绑定可以在计时运行中改，最终番茄记到归零那一刻绑定的任务上。
- 行内编辑状态存在 `ctx.editingTaskId`，不在 Store 里；刷新会退出编辑。
