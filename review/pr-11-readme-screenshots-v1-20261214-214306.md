# 审查结论：PR #11 — README 重写与 7 套配色截图（issue #10）

## 审查范围

- PR：`seraphcxl8521/focus-ledger#11`，`docs/readme-issue-10` → `main`（Draft）
- 被审代码 head SHA：`e8d128fc3b47d61bf7a437dc03ff17abea70b233468618468c7492be74f58f2f`
- 本轮为首轮审查（无上一轮「必须修改」需复核）
- 关联 issue：`#10`（含明确验收标准 5 条，本轮以其为准）
- 变更面：`README.md`（+193/−1）、`design/readme-screenshots-v1-20261214-211306.md`（+212）、`docs/screenshots/*.png` 15 张新增
- 环境：临时工作区 `/Volumes/Data_Mac/Workspace/orca/workspaces/focus-ledger/readme-docs-10`（检出至 `e8d128f`，`origin/main` = `5df9cc1`，`merge-base --is-ancestor` 通过）；本轮无新增提交

## 结论

**建议合并**（Draft 状态由 owner 自行处理）。

README 与截图的事实性内容经逐条对照 `index.html` / `sound.js` 源码核验，未发现错误陈述；15 张截图与相对路径全部有效，应用代码零改动。仅有 4 条非阻塞建议（见下），不影响合并。

## 验收标准逐条

| # | 验收标准 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | README 结构清晰、与线上代码实际功能完全一致（含「竹影」主题名、档位时长、快捷键、Markdown 导出、最后 30 秒跳动） | **通过** | 见下方「文案与代码逐项核对」 |
| 2 | 使用方法涵盖双击 `index.html` 离线使用与静态服务打开，并明确 `sound.js` 同目录关系 | **通过** | `README.md:139-155`：「方式一：直接双击离线打开」「请保持 `index.html` 与同目录的 `sound.js` 在一起」（加粗）、`python3 -m http.server 8080` 与 `npx serve .` |
| 3 | `docs/screenshots/` 含 7 套主题浅/深 14 张 + 沉浸专注 1 张；README 相对路径有效、无死链、排版整齐 | **通过** | 目录内恰好 15 个 PNG；脚本解析 README 全部 16 个链接，缺失 0；15 张图片引用唯一（无重复/漏引）；14 张 1740×1320、沉浸图 1920×1080，与设计稿 DPR 1.5 一致 |
| 4 | 截图含真实清晰中文演示数据（日历提醒点/热力/番茄微点、待办与记账列表），视觉干净无遮挡乱码 | **通过** | 15 张逐张目视核验（缩略 1000px 与原尺寸抽检）：右上角待办提醒点、3 档极淡热力底色、数字下方专注微点三通道齐全；待办 4 条（含绑定「专注中 2」）、记账 5 笔与「购物51% 餐饮29% 交通11%」图例清晰；中文无乱码、无截断遮挡；7 套主题意境画（火焰/丹霞/沙海驼队/翠竹/雾山/海豚/薰衣草）与浅深基底均正确区分 |
| 5 | 不修改 `index.html` 与 `sound.js`，零回归 | **通过** | `git diff --stat origin/main...HEAD -- index.html sound.js` 为空；全量变更仅 README、design 文稿、15 张 PNG |

### 文案与代码逐项核对（验收 1 的证据）

- 三档位：`PRESETS` = `launch 3·10·3` / `cruise 5·25·5`（默认）/ `deep 10·45·10`（`index.html:2021-2026`），与 `README.md:15-18` 一致。
- 主题：`THEMES` 顺序 fire→danxia→desert→forest→mist→deepblue→lavender，7 组浅/深主色值（`index.html:72-91`）与 `README.md:33-41` 表格逐值一致；「竹影」显示名与内部 key `forest` 的说明见 `README.md:43`。
- 最后 30 秒动效：`countdownWindow` 仅 `phase=focus && status=running && 1–30s`，`sec<=10` 走整体心跳、否则变化位轻弹；`is-timer-final`（强调色）与动效开关解耦，`prefers-reduced-motion` 只停动效（`index.html:3029-3038`、`:485-500`），与 `README.md:21-24` 一致。
- 快捷键：`Space` 普通/沉浸均生效；`R` 受 `!immersive.isActive()` 限制；`Esc` 顺序为行内编辑（`stopPropagation`，`:4534-4538`）→ 导出弹窗 → 设置弹窗 → 沉浸全屏；修饰键与输入法组字过滤齐全（`:4672-4706`），与 `README.md:170-175` 一致。
- Markdown 导出：默认选中当前日历整月（`:4364-4370`），4 个快捷范围 `selected/week/month/prev-month`（`:4309-4317`），文件名 `focus-ledger-${kind}-<日期或范围>.md`（`:2136`），与 `README.md:53-55` 一致。
- 日历：42 格 = 6×7、周一为首（`:3977-3983`）；热力阈值 `[5000, 20000]` 分且「仅有收入、支出为 0」也落 1 档（`:2038`、`:2681-2687`）；三通道语义与 `README.md:48-51` 一致。
- 记账：占比条 `slice(0,6)` + 其余合并「其他合计」→ 最多 7 段，图例取前 3 类，`useExpense = expense>0 || income===0`（`:4096-4103`、`:2706-2710`）；分类 7/4 项、备注 40 字、整数分核算均与 `README.md:66-72` 一致。
- 待办：「清除已完成」作用于全部日期（`clearDoneTasks`，`:2585-2588`），与 `README.md:62` 的加粗提示一致；标题 120 字、双击行内编辑键位一致。
- 提示音：`C5→G5` 开始、`D5→A5→D6` 预热/休息结束、`C5→E5→G5→D6` 专注结束（`sound.js:141-196`），与 `README.md:26` 一致；`sound.js` 缺失时 `safeSound` 静默降级。
- 零依赖/离线：`index.html`、`sound.js` 内均无外部 `http(s)` 资源引用；`localStorage` 持久化、`endAt` 时间戳驱动与断点补记（`:2756-2757`、`:2898`）与 `README.md:7,20` 一致。
- 文件清单与协议：根目录实为 `index.html`、`sound.js`、`spec/`、`design/`、`docs/`、`LICENSE`，`README.md:179-188` 全部列全；`LICENSE` 为 MIT、`Copyright (c) 2026 Derek Chen`，与 `README.md:194` 一致。

## 非阻塞问题（nit）

1. **设计稿与代码/README 的占比条段数不一致** — `design/readme-screenshots-v1-20261214-211306.md:72` 写「分类占比条（最多 6 段）」，而代码实际为「前 6 类 + 其他合计」共最多 7 段（`index.html:4096-4101`），README 已在 `e8d128f` 修正为「最多 7 段」（`README.md:68`），设计稿未同步。
2. **截图体积超设计稿预算** — 设计稿 `:163` 定「单张 ≤300 KB（硬上限 450 KB）、总计 ≤3.5 MB」，实际 15 张合计 3.99 MB（3.81 MiB），沉浸图 341,909 B（约 334 KB）超软目标但未超硬上限，其余均在 300 KB 内。PR 描述已声明并说明可接受，本轮认可；若后续想收紧，可另行无损重编码。
3. **文件名 key 说明只覆盖一套主题** — `README.md:43` 仅解释「竹影 → `forest`」，而「沙海 → `desert`」「花田 → `lavender`」同样与显示名不同名，读者对照 `palette-desert-*` / `palette-lavender-*` 时仍可能困惑。
4. **移动端自适应表述偏弱** — issue #10 需求明细 §1 要求「桌面 2×2 等高四宫格与移动端单列自适应」，README 定位行只写「响应式四宫格」（`README.md:5`），未点明 `<860px` 单列。属完整度问题，不影响事实正确性。

## 必须修改

无。
