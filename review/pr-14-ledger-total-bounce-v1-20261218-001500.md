# 审查结论：PR #14 — 记账后合计数字跳动动画（issue #13）

## 审查范围

- PR：`seraphcxl8521/focus-ledger#14`，`issue-13-ledger-total-bounce` → `main`（Draft）
- 被审代码 head SHA：`dd7bde8f1a2842354c726dd76709f42a751ae1da0dcbfd992ba400f37b2284ab`
- 基线：`origin/main` = `c1bf8dd`；本轮为首轮审查（无上一轮「必须修改」需复核）
- 关联 issue：`#13`（含 7 条验收标准，本轮以其为准）
- 变更面：`index.html`（+75/−9）、`design/ledger-total-bounce-v1-20261217-225416.md`（+274）
- 实测环境：临时检出 `dd7bde8f`，`serve.sh` 起 `http://127.0.0.1:4173/`，Playwright + Chrome 无头模式；另起 `origin/main` = `c1bf8dd` 于 4174 端口做对照
- 审查期间 PR head 无新提交（`headRefOid` 复查仍为 `dd7bde8f`）

## 结论

**建议合并**（Draft 状态与合并动作由 owner 处理）。

7 条验收标准全部通过，逐条在真实 Chromium 中实测；未发现回归。仅 3 条非阻塞建议，不影响合并。

## 验收标准逐条

| # | 验收标准 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 记支出后「支」「余」跳动一次、「收」静止；记收入后「收」「余」跳动、「支」静止 | **通过** | 支出 `51.5`：提交瞬间 `expense`/`balance` 带 `.is-bouncing`，`income` 不带；收入 `500`：`income`/`balance` 带，`expense` 不带 |
| 2 | 合计即时显示最终值，无布局抖动，约 0.4s 内落定 | **通过** | 提交后同步读取即为 `¥51.50 / ¥0.00 / -¥51.50`（收入后 `¥61.50 / ¥500.00 / ¥438.50`）；120ms 时 `transform: matrix(1.1235,0,0,1.1235,0,-4.12)`，约 520ms 时 `.is-bouncing` 已由 `animationend` 清除；合计行 `offsetHeight` 20→20，三个 `<strong>` 的 `offsetLeft/Top/Width/Height` 提交前后完全一致 |
| 3 | 新增流水不在当前统计范围、合计未变时无动画 | **通过** | 当日视图记到 `2026-12-17`、本月视图记到 `2026-11-15`：均无 `.is-bouncing`，`MutationObserver` 记录类添加次数为 0，合计文本不变；对照本月视图记到 `2026-12-05` 正常跳动 `expense+balance` |
| 4 | 切换当日/本月、筛选、日期、删除、刷新均不触发 | **通过** | 逐项点击（当日/本月、支出/全部筛选、日历切日期、删除流水）`MutationObserver` 记录均为 0；刷新后无任何 `.is-bouncing`，数值与 `localStorage` 一致 |
| 5 | 连续快速记账可重复正确触发，无叠加或残留 | **通过** | 100ms 间隔连记 3 笔，每次都重新挂上 `expense+balance` 且 `animationName=ledger-total-bounce`（重播生效）；静置 600ms 后无残留类，合计 `¥6.00` 正确；`DOMTokenList.add` 打点确认每次提交只触发 1 次、共 6 次类添加，无重复触发 |
| 6 | 7 套主题浅/深显示正常；`prefers-reduced-motion` 下不跳动且数字正常更新 | **通过** | 7 主题 × 浅/深共 14 组，1280px 与 390px 下按可达最坏金额（支出 `¥99999999.99`、余 `-¥99999999.99`）在动画峰值 130ms 采样：无横向越界（右缘 366.5px < 卡片裁剪边界 377px）、不压标题、不压占比条；`reducedMotion: reduce` 下无类、`animationName === 'none'`，合计即时为 `¥18.00` |
| 7 | 本地双击 `index.html` 打开控制台零报错，记账统计与其余功能无回归 | **通过** | `file://` 直接打开：记账后 `expense/balance` 跳动、数值正确、零控制台报错；HTTP 方式除已知 `favicon.ico` 404 外无其他请求失败；`localStorage` 字段（`type/amountCents/date/category`）、列表行数、占比条段数与图例、刷新后合计均与改动前一致 |

### 静态检查与改动面

- 内联脚本抽出去跑 `node --check`：通过；`git diff --check` 通过。
- `git diff --stat origin/main...HEAD` 仅 `index.html` 与设计稿两个文件，未触碰 `sound.js`、`STORAGE_KEY`、`getLedgerStats` 计算逻辑与数据落盘结构。
- 触发路径唯一：只有 `#ledger-form` 的 `submit` 在 `store.addLedgerEntry` 返回非空后对比前后 `getLedgerStats`；其余渲染路径只更新文本并清理类。

## 非阻塞问题（nit）

1. **统计范围过滤条件重复** — `getScopedLedgerEntries`（`index.html:4098`）与 `visibleLedgerEntries`（`index.html:4089`）各写了一份「day 按 `selectedDate` / 其余按 `calendarMonth`」的条件。建议后者复用前者，避免将来统计口径调整时两处漂移。
2. **切换支出/收入会掐断进行中的跳动** — `#btn-ledger-type` 点击直接调 `renderLedger`（`index.html:4600`），其中的 `clearLedgerSummaryBounce()` 会在 0.38s 动画未结束时移除 `.is-bouncing`。数值不受影响，仅极端时序下观感略生硬；若想更稳，可让按钮只重绘分类下拉、不触发整体 `renderLedger`。
3. **静态骨架里的 `¥0.00` 与 `formatCents` 两处硬编码** — 首帧占位金额写在 HTML（`index.html:1894-1898`），格式由 `formatCents`（`index.html:2106`）决定。当前两者一致，将来改货币符号或小数位需同步两处。

## 必须修改

无。
