# Feature map

One file per user-facing feature, in the order a user meets them on the board. Read the matching file before driving; each one names its preconditions and the end state that counts as proof.

| Feature | Surface | File |
|---|---|---|
| 番茄钟（档位、阶段、倒计时、绑定待办、专注记录） | 左上卡片 | [pomodoro.md](pomodoro.md) |
| 待办（新增、勾选、绑定、筛选、清除已完成） | 左下卡片 | [tasks.md](tasks.md) |
| 记账（新增、支出/收入、筛选、占比、日历热力） | 右下卡片 | [ledger.md](ledger.md) |
| 日历（翻月、选日联动、三通道标记） | 右上卡片 | [calendar.md](calendar.md) |
| Markdown 导出（按日期范围导出待办与流水） | 日历顶栏「导出」 | [export.md](export.md) |

Not mapped yet: 设置里的 JSON 备份与清空、提示音。 沉浸全屏、配乐（Issue #12）与主题/明暗切换已纳入 [pomodoro.md](pomodoro.md) 的验收映射。 Add a file here when you need one of the remaining surfaces driven as a proof.

Shared rules for every journey:

- Start from empty storage (`localStorage.clear()` then reload) unless the feature file says otherwise.
- Assert the stored side effect in addition to the screen. The state lives under the single runtime-generated key: `Object.keys(localStorage)[0]` — absent until the first interaction of the run.
- A journey that cannot reach its precondition is a failure, not a reason to weaken the steps.
