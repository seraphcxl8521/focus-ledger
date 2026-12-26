---
name: verify-focus-ledger
description: Drive focus-ledger in a real browser to prove a change works. Launch its local static server, doctor the instance, drive the four cards (pomodoro, tasks, ledger, calendar) and the Markdown export with Playwright, and capture evidence. Use when verifying a change to index.html or sound.js, reproducing a UI bug, or checking that a user flow still works end to end.
---

# Verify focus-ledger

focus-ledger is one static page: `index.html` (inline CSS, HTML and JS) plus `sound.js`. No build step, no dependencies, no framework. All state is one `localStorage` tree.

Repo root = the directory containing `index.html`. The helper scripts resolve it themselves, so they work from any cwd.

## Launch

```
.opencode/skills/verify-focus-ledger/scripts/serve.sh start
```

Starts `python3 -m http.server` on `127.0.0.1:4173` (override with `PORT=...`), writing `verification/run/serve.pid` and `verification/run/serve.log`. It returns only when the app is usable: it polls `/` until the response contains `id="card-pomodoro"` and its bytes hash-equal the working-tree `index.html`.

Port 4173 is deliberate. A different port is a different origin from `file://` and from any tab the user opens, so this run cannot touch their real data.

Teardown: `.../serve.sh stop` — it kills only the pid it started.

## Doctor

```
.opencode/skills/verify-focus-ledger/scripts/serve.sh status
```

Prints pid, HTTP status, and whether the served `index.html` still matches the working tree. Run it first whenever a drive misbehaves; a stale server serving an older file is the usual cause. Non-zero exit means do not trust the instance.

## Drive

Harness: Playwright MCP (`tools.playwright.*`). Targets are CSS selectors, which this app makes stable — every interactive node has an id or a `data-action`.

```
tools.playwright.browser_navigate({ url: "http://127.0.0.1:4173/" })
tools.playwright.browser_type({ target: "#task-input", text: "写周报" })   // submit with { submit: true }
tools.playwright.browser_click({ target: "#btn-timer-toggle" })
tools.playwright.browser_evaluate({ function: "() => document.title" })
```

Start every run from empty storage, or counts from the previous run leak in:

```
browser_evaluate: () => { localStorage.clear(); return localStorage.length; }
browser_navigate: reload http://127.0.0.1:4173/
```

Stable handles:

| Handle | What it is |
|---|---|
| `#btn-timer-toggle` / `#btn-timer-reset` / `#btn-preset` | 开始-暂停 / 重置 / 循环档位 |
| `[data-phase="warmup"\|"focus"\|"rest"]` | 阶段切换 |
| `#timer-display` | 倒计时；`aria-label` 为 `剩余 MM:SS` |
| `#timer-status` | 状态文案，形如 `专注 · 准备就绪` / `专注 · 进行中` / `专注 · 已完成`（阶段 + 状态，两段都由脚本写入） |
| `#pomo-bound` / `#pomo-today-stat` | 绑定任务 / 今日专注统计 |
| `#task-form` + `#task-input` | 新增待办（Enter 提交） |
| `[data-task-id]` 行内 `[data-action="toggle-task"\|"bind-task"\|"delete-task"\|"edit-task"]` | 勾选 / 绑定 / 删除 / 双击改标题 |
| `#btn-clear-done`、`[data-action="task-filter"][data-filter="all"\|"active"\|"done"]` | 清除已完成 / 筛选 |
| `#ledger-form` + `#ledger-amount` `#ledger-category` `#ledger-note` | 新增流水 |
| `#btn-ledger-type` | 支出 / 收入切换 |
| `[data-action="ledger-filter"]`、`#ledger-summary`、`#ledger-ratio-bar` | 筛选 / 汇总 / 占比条 |
| `#btn-immersive-enter` / `#btn-immersive-exit`、`html[data-immersive="true"]` | 进入 / 退出沉浸全屏与沉浸态根标记 |
| `#btn-music-immersive` / `#toggle-music` | 沉浸右上角配乐静音键 / 设置页配乐开关（均读写 `settings.musicEnabled`，`aria-pressed` 与 `aria-checked` 同步） |
| `#btn-palette-immersive` / `#btn-theme-immersive` | 沉浸态切换主题 / 明暗基底 |
| `[data-action="select-date"][data-date="YYYY-MM-DD"]` | 日历格 |
| `#btn-cal-prev` / `#btn-cal-next` / `#btn-cal-today` / `#cal-month-label` | 翻月 / 回今天 / 月份标题 |
| `#btn-cal-export` → `#export-modal` → `#btn-export-tasks-md` / `#btn-export-ledger-md` | Markdown 导出 |
| `#btn-settings` → `#settings-modal` → `#btn-export-json` / `#btn-import-json` / `#btn-reset-all` | 设置与备份 |

Reading state: the app persists the whole tree on every interaction, so the persisted JSON is the cheapest assertion surface.

```
browser_evaluate: () => { const k = Object.keys(localStorage)[0]; return JSON.parse(localStorage.getItem(k)); }
```

`localStorage` holds exactly one key, generated at runtime (`index.html:2019`). Never hardcode it. A freshly loaded page has **no key at all** — nothing is persisted until the first interaction, so `Object.keys(localStorage)[0]` is `undefined` before that.

## Evidence

Write each proof to `verification/evidence/<feature>-<YYYYMMDD-HHMMSS>/` in the repo root:

- `page.png` — `browser_take_screenshot({ filename: "verification/evidence/<run>/page.png", scale: "css", fullPage: true })`
- `state.json` — `browser_evaluate({ filename: "verification/evidence/<run>/state.json", format: "json", function: "() => {...}" })`
- `notes.md` — steps taken, expected vs observed, port used

Proof standards: drive the controls a user clicks, and assert both what the user sees (`#timer-status`, list rows, calendar dots) and the stored side effect (`tasks`, `ledger`, `pomodoro.sessions`). A screenshot alone is not proof. Never reach into app internals — the module scope exposes nothing. `localStorage` is for reset and seeding, never for faking the behavior under test.

`sound.js` cannot be proven by listening: assert `typeof window.FocusSound?.playStart === 'function'`, assert `window.FocusSound.getMusicState()` returns `{ playing, theme }` and matches the expected soundtrack state, and check `tools.playwright.browser_console_messages` for anything other than the permanent `favicon.ico` 404 (the repo ships no favicon, so that error is always there). `FocusSound` exposes `unlock`, `playStart`, `playFinish`, `startMusic`, `switchMusic`, `stopMusic`, `getMusicState`; use `getMusicState()` for music assertions, not listening.

## Cleanup

```
.opencode/skills/verify-focus-ledger/scripts/serve.sh stop
tools.playwright.browser_close()
```

Cleanup removes the server and its pid file; `verification/run/serve.log` stays behind for diagnosis. It never touches `verification/evidence/`.

## Feature map

`features/README.md` indexes the maintained per-feature journeys: pomodoro, tasks, ledger, calendar, export. Read the matching file before driving a feature — each one lists its preconditions and the end state that counts as proof.
