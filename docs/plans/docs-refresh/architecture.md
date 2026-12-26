# 技术实施方案：`focus-ledger` 项目文档同步与补齐

- **目标项目**：`seraphcxl8521/focus-ledger`
- **工作树 / 分支**：`docs-refresh` / `docs/project-docs-refresh`
- **工作树本地路径**：`/Volumes/Data_Mac/Workspace/orca/workspaces/focus-ledger/docs-refresh`
- **上游需求文档**：[requirements.md](requirements.md) · GitHub Issue [#16](https://github.com/seraphcxl8521/focus-ledger/issues/16)
- **日期**：2026-12-26
- **状态**：Approved（已由 Owner 确认）

## 1. 总体方案与波次结构

本次为轻量单页项目的**纯文档与单张截图同步**，严守零源码改动（不动 `index.html`、`sound.js`），不新建重型文档体系。按「Wave 1 四个互斥并行任务 → Wave 2 串行全量验收」执行，文件级零重叠：

```text
Wave 1（可并行 · 4 个互斥域）
├── T1 [低] 同步 README.md                   -> README.md
├── T2 [中] 重截沉浸专注截图                  -> docs/screenshots/immersive-focus-dark.png
├── T3 [低] 配乐设计稿校准与重复文件清理      -> design/immersive-theme-music-v1-20261217-225415.md
│                                                删 design/issue-8-focus-countdown-bounce-v1-20261214-172054.md
│                                                改 design/ledger-total-bounce-v1-20261217-225416.md (L36)
└── T4 [中] 同步本地验证 Skill 清单           -> .opencode/skills/verify-focus-ledger/{SKILL.md,features/README.md,features/pomodoro.md,features/ledger.md}
                     │
                     ▼（全部完成后）
Wave 2（串行收口）
└── T5 [低] 全量一致性与边界验收              -> 悬空引用、相对链接、截图规格、零源码改动检查
```

## 2. 各任务域详细设计

### 2.1 T1：`README.md` 同步
- **L7（顶部简介）**、**L152（离线打开说明）**、**L166（日常使用流程）**：补入沉浸专注 7 主题循环配乐说明。
- **L24–25（番茄钟与沉浸专注）**：细化 Issue #12 沉浸配乐机制——7 套主题各自独立循环编曲、默认开启（`musicEnabled: true`）、仅在「沉浸专注 + 计时运行中」自动播放（暂停/重置/完成/退出/关闭页面平滑淡出）、切换主题平滑交叉淡变、设置页独立开关与沉浸右上角静音键（`btn-music-immersive`）。
- **L64–72（个人账本）**（及 L77 如有必要）：补入 Issue #13 新增流水后变化合计数字（支 / 收 / 余）0.38s 跳动反馈，以及 `prefers-reduced-motion` /「圆环动态场景」关闭时的降级行为。
- **L176–186（项目文件说明表）**：补入 `review/`（PR 审查结论）、`AGENTS.md` 与 `docs/agents/`（Agent 协作约定）。

### 2.2 T2：重截 `docs/screenshots/immersive-focus-dark.png`
- 使用 `.opencode/skills/verify-focus-ledger/scripts/serve.sh` 启动本地静态服务。
- 严格遵循 `design/readme-screenshots-v1-20261214-211306.md` 规范：
  - 视口：`1280 × 720`，`deviceScaleFactor: 1.5`（输出 `1920 × 1080` PNG）；
  - 主题与明暗：深色模式（`theme: 'dark'`），选用 `deepblue`（深蓝·深色）或 `danxia`（丹霞·深色）；
  - 预置状态：`preset: 'cruise'`、`phase: 'focus'`、`status: 'paused'`、`remainingMs: 1104000`（`18:24`）、绑定 1 条当日进行中待办（累计 2 番茄）、当日已完成 3 条 focus session（`今日 3 · 75m`）；
  - 点击 `#btn-immersive-enter` 进入 `html[data-immersive="true"]`，等待 `ResizeObserver` + 两帧 `rAF` 稳定后截屏；
  - 确认右上角配乐静音切换按钮（`#btn-music-immersive`）清晰可见；
  - 体积预算：无损 PNG，硬上限 `≤ 450 KB`（目标 `≤ 300 KB`）；其余 14 张截图保持零改动。

### 2.3 T3：设计稿电平校准与重复文件清理
- **`design/immersive-theme-music-v1-20261217-225415.md`**：
  - 将 L111（及其他相关处）总线目标电平从峰值 `-18 ~ -14 dBFS` 同步更新为 `sound.js:543` 与 PR #15 复审实测口径：**总线 RMS `≈ -39 dBFS`（7 主题实测 `-39.1 ~ -40.5 dBFS`，极差 1.4 dB 等响度成立）、峰值 `≤ -24 dBFS`（实测 `-24.3 ~ -29.0 dBFS`）**；
  - 注明采样方法（`destination` 前接 `AnalyserNode`、100ms 窗采样）与调整原因（若按 `-14 dBFS` 会与 `-13.1 dBFS` 的结束提示音撞车）。
  - 保持零源码改动，不修改 `sound.js`。
- **删除重复文件**：删除 `design/issue-8-focus-countdown-bounce-v1-20261214-172054.md`（与 `spec/focus-ledger-plan-v2.4.md` 逐字节重复）。
- **修正引用**：将 `design/ledger-total-bounce-v1-20261217-225416.md` L36 指向该文件的链接改为 `spec/focus-ledger-plan-v2.4.md`。

### 2.4 T4：同步本地验证 Skill 文档（`.opencode/skills/verify-focus-ledger/`）
- **`SKILL.md`**：`Stable handles` 补入 `#btn-music-immersive`、`#toggle-music`；`Evidence` 补入 `FocusSound.getMusicState()` 断言口径。
- **`features/pomodoro.md`**：沿用既有四段式模板（`Sub-features` / `How to get to it` / `Driving it with Playwright MCP` / `Gotchas`），补齐：
  - **Issue #8**：30–11s 单数字位轻弹 vs 10–1s 心跳+强调色+光晕两段式动效，及降级后仍保留 10–1s 文字高亮的断言；
  - **Issue #12**：普通视图不播、沉浸+运行自动起播、`#btn-music-immersive` 静音切换、切主题换曲交叉淡变、切明暗不重启、暂停/重置/完成/退出停播的 Playwright 驱动与断言。
- **`features/ledger.md`**：沿用既有四段式模板，补齐 **Issue #13** 新增/删除流水后变化合计数字（支/收/余）0.38s 跳动动效，及 `prefers-reduced-motion` /「圆环动态场景」关闭时的降级断言。
- **`features/README.md`**：同步 L13 `Not mapped yet` 描述，移除已纳入验收映射的沉浸全屏/配乐项。

## 3. 集成验收标准（Wave 2 · T5）
1. `rg -n "issue-8-focus-countdown-bounce-v1-20261214-172054\.md" --hidden --glob '!.git' --glob '!docs/plans/docs-refresh/*'` 返回 0 命中；
2. `README.md` 内全部相对链接（15 张截图 + `./LICENSE`）均存在有效；
3. `docs/screenshots/immersive-focus-dark.png` 尺寸为 `1920 × 1080`、体积 `≤ 450 KB`、含右上角 `#btn-music-immersive` 按钮，其余 14 张截图无变更；
4. `git diff --stat` 与 `git status --short` 确认零源码（`index.html`、`sound.js`）改动，无 `docs/demo/`、`.DS_Store` 或临时验证产物混入。
