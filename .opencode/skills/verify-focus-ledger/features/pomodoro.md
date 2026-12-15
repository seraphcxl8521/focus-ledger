# 番茄钟

## Sub-features

- 三档位 `launch` 3·10·3 / `cruise` 5·25·5（默认）/ `deep` 10·45·10，`#btn-preset` 单按钮循环，不平铺。
- 三阶段 `warmup` / `focus` / `rest` 独立点选，不自动连播。
- 开始 / 暂停 / 重置：`#btn-timer-toggle`、`#btn-timer-reset`，键盘 `Space` 与 `R`。
- 绑定待办：待办行 `[data-action="bind-task"]`，绑定后显示在 `#pomo-bound`。
- 归零即记录：仅 `focus` 阶段自然归零时写入 `pomodoro.sessions`，绑定任务 `pomodoroCount + 1`。
- 今日统计 `#pomo-today-stat`；页面标题同步为 `MM:SS 专注 · focus-ledger`。
- 最后 30 秒数字动效（仅 `focus` + 运行中 + motion 开启）。
- 沉浸全屏 `#btn-immersive-enter` / `Esc` 退出。

## How to get to it (user POV)

左上「番茄钟」卡片。点档位按钮换节奏，点「预热/专注/休息」选阶段，点「开始」进倒计时；要记进某个待办，先在左下待办点该行的 `▶` 绑定，再开始专注。

## Driving it with Playwright MCP

基础流程：

1. `browser_navigate` → `http://127.0.0.1:4173/`
2. `localStorage.clear()` + 重载，保证从默认 25:00 起。
3. 开始：`browser_click({ target: "#btn-timer-toggle" })`。
   断言 `#timer-status` 变成 `专注 · 进行中`、按钮变「暂停」，`document.title` 匹配 `^\d{2}:\d{2} 专注 · focus-ledger$`，持久化里 `pomodoro.status === "running"` 且 `endAt` 是未来时间戳。
4. 暂停 / 重置：再点一次 `#btn-timer-toggle` 断言 `status === "paused"`；点 `#btn-timer-reset` 断言 `status === "idle"`、`remainingMs` 回到档位时长。

归零要等 10 分钟以上，用"拨时钟"跑完真实结算路径（`init()` → `finish()` → `recordFocusSession()`）：

```js
() => {
  const k = Object.keys(localStorage)[0];
  const s = JSON.parse(localStorage.getItem(k));
  s.pomodoro.status = 'running';
  s.pomodoro.endAt = Date.now() + 3000;
  s.pomodoro.remainingMs = 3000;
  localStorage.setItem(k, JSON.stringify(s));
  return s.pomodoro;
}
```

然后 `browser_navigate` 重载，等 3–5 秒（`browser_evaluate` 里 `await new Promise(r => setTimeout(r, 4000))`），断言：

- `pomodoro.status === "finished"`，`sessions.length` 加 1，记录里 `preset` / `phase` 与档位一致；
- 绑定的任务 `pomodoroCount` 加 1；
- `#timer-status` 与 `#pomo-today-stat` 反映新记录。

## Gotchas

- 只有 `focus` 归零才记入 `sessions`；预热和休息归零不记，别把它当 bug。
- 新开页面 `localStorage` 是空的，第一次交互后才写盘 —— 拨时钟前必须先点一次「开始」或做别的操作，否则没有可改的 state。
- 记录里的时长取档位标称值（`PRESETS[preset].focus`），不是实际经过时间。
- 切档位或切阶段会静默重置当前计时并清空 `remainingMs`，这是产品设计。
- 计时权威值是 `endAt`，`remainingMs` 只是派生缓存；运行中不逐秒写盘。所以"快进"是改 `endAt` 再重载，走的是真实恢复与结算路径，不是伪造结果。
- `prefers-reduced-motion` 或设置里关掉「圆环动态场景」时动效不跑，别断言动画帧；最后 30 秒的强调色光晕只在 motion 开启时出现。
- 页面标题每秒刷新，断言用正则，不要比对精确秒数。
- 提示音需要用户手势解锁；也不能用听觉验证 —— 只断言 `window.FocusSound` 存在且无 console 报错。
