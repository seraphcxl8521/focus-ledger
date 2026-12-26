# 任务说明书：`focus-ledger` 项目文档同步与补齐

## 批次总览

- **目标项目与工作树（必填）**：
  - 项目 / 仓库：`seraphcxl8521/focus-ledger`
  - 工作树名称：`docs-refresh`
  - 分支：`docs/project-docs-refresh`（基于 `origin/main`）
  - 工作树本地路径：`/Volumes/Data_Mac/Workspace/orca/workspaces/focus-ledger/docs-refresh`
- **上游文档**：
  - 需求设计文档：`docs/plans/docs-refresh/requirements.md`（GitHub Issue：https://github.com/seraphcxl8521/focus-ledger/issues/16）
  - 技术实施方案：`docs/plans/docs-refresh/architecture.md`
- **总目标**：将 `focus-ledger` 的 `README.md`、沉浸专注截图、配乐设计稿电平参数与 `.opencode/skills/verify-focus-ledger/` 验收清单全部同步至最新代码现状，删除重复设计副本，严守零源码改动。

### 执行波次与并行表

| 任务 ID | 标题 | 波次 | 可并行 | 前置依赖 | 难度 | 预估改动规模 | 涉及模块/目录 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | 同步更新 `README.md`（Issue #12/#13 与文件说明表） | Wave 1 | 是 | 无 | 低 | S（修改 1 文件） | `README.md` |
| T2 | 重截沉浸专注截图 `immersive-focus-dark.png` | Wave 1 | 是 | 无 | 中 | S（替换 1 张 PNG） | `docs/screenshots/immersive-focus-dark.png` |
| T3 | 校准配乐设计稿电平并删除重复设计文件 | Wave 1 | 是 | 无 | 低 | S（删除 1 文件 + 修改 2 文件） | `design/` |
| T4 | 同步本地验证 Skill 清单（Issue #8/#12/#13） | Wave 1 | 是 | 无 | 中 | S（修改 4 文件） | `.opencode/skills/verify-focus-ledger/` |
| T5 | 全量一致性与纯文档边界集成验收 | Wave 2 | 否（串行） | T1, T2, T3, T4 | 低 | S（只读验收与收口） | 全仓校验 |

---

## T1：同步更新 `README.md`（Issue #12/#13 与文件说明表）

- **难度**：低
- **预估改动规模**：S（修改 1 个文件：`README.md`）
- **并行与依赖**：Wave 1，可与 T2、T3、T4 并行；无前置依赖
- **目标**：补全 `README.md` 中漏记的 Issue #13 记账合计跳动动效、细化 Issue #12 沉浸配乐机制，并补全「项目文件说明」表。

### 边界
- **In Scope（只做这些）**：
  - 更新 `README.md`：
    - L7（顶部简介）、L152（离线打开说明）、L166（日常使用流程）同步补入沉浸配乐；
    - L24–25（番茄钟与沉浸专注）细化 Issue #12：7 套主题独立循环编曲、默认开启（`musicEnabled: true`）、仅在「沉浸专注 + 计时运行中」自动播放（暂停/重置/完成/退出/关闭页面平滑淡出）、切换主题平滑交叉淡变、设置页独立开关与沉浸右上角静音键；
    - L64–72（个人账本，及必要时 L77）补全 Issue #13：新增流水后变化合计数字（支 / 收 / 余）0.38s 跳动反馈及 `prefers-reduced-motion`/「圆环动态场景」关闭时的降级行为；
    - L176–186（项目文件说明表）补入 `review/`（PR 审查结论）、`AGENTS.md` 与 `docs/agents/`（Agent 协作约定）。
- **Out of Scope（明确不做）**：
  - 不修改截图文件路径或重排 7 主题截图对照表。
  - 不修改 `index.html`、`sound.js` 或其他任何文件。

### 接口与契约
- 所有功能描述严格对齐 `index.html`、`sound.js` 与 `design/ledger-total-bounce-v1-20261217-225416.md`、`design/immersive-theme-music-v1-20261217-225415.md`。

### 联调方式
- 独立编辑；完成后由 T5 统一核验 `README.md` 内全部相对链接有效。

### 回滚方案
- `git checkout -- README.md`。

### 约束与注意点
- 保持原有简洁、面向用户的叙事风格，不堆砌过多内部实现术语。

### 验收标准（Definition of Done）
- [ ] `README.md` 清晰覆盖 Issue #12 沉浸配乐完整行为与 Issue #13 记账合计跳动及降级行为。
- [ ] 「项目文件说明」表已补全 `review/`、`AGENTS.md`、`docs/agents/`。
- [ ] 所有现有相对链接保持完整无断链。

---

## T2：重截沉浸专注截图 `immersive-focus-dark.png`

- **难度**：中
- **预估改动规模**：S（替换 1 张截图：`docs/screenshots/immersive-focus-dark.png`）
- **并行与依赖**：Wave 1，可与 T1、T3、T4 并行；无前置依赖
- **目标**：在本地服务环境下按原截图规格重截 `docs/screenshots/immersive-focus-dark.png`，准确呈现 Issue #12 新增的右上角配乐静音切换按钮。

### 边界
- **In Scope（只做这些）**：
  - 启动 `.opencode/skills/verify-focus-ledger/scripts/serve.sh` 提供本地页面；
  - 按 `design/readme-screenshots-v1-20261214-211306.md` 规格配置：视口 `1280 × 720`、`deviceScaleFactor: 1.5`（输出 `1920 × 1080` PNG）、深色模式（`deepblue` 或 `danxia`）、`preset: 'cruise'`、`phase: 'focus'`、`status: 'paused'`、`remainingMs: 1104000`（显示 `18:24`）、绑定 1 条当日进行中待办（2 番茄）、当日已完成 3 条 focus session（`今日 3 · 75m`）；
  - 点击 `#btn-immersive-enter` 进入沉浸全屏，等待 `ResizeObserver` + 两帧 `rAF` 稳定后截屏覆盖 `docs/screenshots/immersive-focus-dark.png`；
  - 截屏后清理本地服务进程及任何临时目录/缓存文件。
- **Out of Scope（明确不做）**：
  - 不改动其余 14 张 7 主题截图。
  - 不修改 `index.html`、`sound.js` 或提交 `verification/`、`.playwright-mcp/`、`docs/demo/`。

### 接口与契约
- 产物路径：`docs/screenshots/immersive-focus-dark.png`；分辨率 `1920 × 1080`；无损 PNG；体积硬上限 `≤ 450 KB`（目标 `≤ 300 KB`）；右上角 `#btn-music-immersive` 按钮清晰可见。

### 联调方式
- 截屏完成后用工具检查图片尺寸、文件体积并实际查看图片内容确认 UI 完整无裁切；随后由 T5 做最终收口确认。

### 回滚方案
- `git checkout -- docs/screenshots/immersive-focus-dark.png`。

### 约束与注意点
- 截图前确认本地服务退出干净，不要遗留后台进程或未跟踪的临时截图文件在工作树中。

### 验收标准（Definition of Done）
- [ ] `docs/screenshots/immersive-focus-dark.png` 尺寸为 `1920 × 1080` 且体积 `≤ 450 KB`（尽量 `≤ 300 KB`）。
- [ ] 画面为深色沉浸专注模式，清晰显示右上角配乐静音按钮（`#btn-music-immersive`）、`18:24` 倒计时与外围进度环。
- [ ] 其余 14 张截图零改动，工作树无临时截图垃圾残留。

---

## T3：校准配乐设计稿电平并删除重复设计文件

- **难度**：低
- **预估改动规模**：S（删除 1 文件 + 修改 2 文件）
- **并行与依赖**：Wave 1，可与 T1、T2、T4 并行；无前置依赖
- **目标**：消除 `design/immersive-theme-music-v1-20261217-225415.md` 与 `sound.js` 实测电平的偏差，删除与 `spec/` 重复的设计文件并修复唯一引用链接。

### 边界
- **In Scope（只做这些）**：
  - 更新 `design/immersive-theme-music-v1-20261217-225415.md`（L111 及相关处）：将总线目标电平从峰值 `-18 ~ -14 dBFS` 更新为实测与 `sound.js:543` 一致的口径（总线 RMS `≈ -39 dBFS`、7 主题实测 `-39.1 ~ -40.5 dBFS` 极差 1.4 dB、峰值 `≤ -24 dBFS` / 实测 `-24.3 ~ -29.0 dBFS`），注明采样方法（`destination` 前接 `AnalyserNode`、100ms 窗）及调整理由（避免与 `-13.1 dBFS` 结束提示音撞车）。
  - 删除重复文件 `design/issue-8-focus-countdown-bounce-v1-20261214-172054.md`。
  - 修改 `design/ledger-total-bounce-v1-20261217-225416.md` L36：将原指向 `design/issue-8-focus-countdown-bounce-v1-20261214-172054.md` 的链接改为 `spec/focus-ledger-plan-v2.4.md`。
- **Out of Scope（明确不做）**：
  - 不修改 `sound.js` 或 `index.html`（包括不改 `sound.js:543` 源码注释）。
  - 不修改 `spec/focus-ledger-plan-v2.4.md` 或 `review/` 历史审查文件。

### 接口与契约
- 电平参数严格对照 `sound.js`（L25, L29, L34–38, L255–321, L543）与 `review/pr-15-immersive-music-v2-20261218-062109.md`（L12, L25–37, L56）。

### 联调方式
- 完成后由 T5 运行全仓 `rg` 检查确保无 `issue-8-focus-countdown-bounce-v1-20261214-172054.md` 悬空引用。

### 回滚方案
- `git checkout -- design/immersive-theme-music-v1-20261217-225415.md design/issue-8-focus-countdown-bounce-v1-20261214-172054.md design/ledger-total-bounce-v1-20261217-225416.md`。

### 约束与注意点
- 确保修改后的相对链接在 GitHub 渲染下可正常跳转至 `spec/focus-ledger-plan-v2.4.md`（从 `design/` 目录出发使用 `../spec/focus-ledger-plan-v2.4.md`）。

### 验收标准（Definition of Done）
- [ ] `design/immersive-theme-music-v1-20261217-225415.md` 电平目标、采样方法与理由均与 `sound.js` 和 PR #15 复审记录一致。
- [ ] `design/issue-8-focus-countdown-bounce-v1-20261214-172054.md` 已删除。
- [ ] `design/ledger-total-bounce-v1-20261217-225416.md` L36 链接已更新为 `../spec/focus-ledger-plan-v2.4.md` 且有效。

---

## T4：同步本地验证 Skill 清单（Issue #8/#12/#13）

- **难度**：中
- **预估改动规模**：S（修改 `.opencode/skills/verify-focus-ledger/` 下 4 个 Markdown 文件）
- **并行与依赖**：Wave 1，可与 T1、T2、T3 并行；无前置依赖
- **目标**：将 `.opencode/skills/verify-focus-ledger/` 的验收清单同步至最新功能，补齐 Issue #8、#12、#13 的 Playwright 驱动方式与断言口径。

### 边界
- **In Scope（只做这些）**：
  - 更新 `.opencode/skills/verify-focus-ledger/SKILL.md`：`Stable handles` 补入 `#btn-music-immersive`、`#toggle-music`；`Evidence` 补入 `FocusSound.getMusicState()` 检查项。
  - 更新 `.opencode/skills/verify-focus-ledger/features/pomodoro.md`：按原有四段式模板补齐：
    - Issue #8：最后 30s 两段式动效（30–11s 单数字位轻弹 vs 10–1s 心跳+强调色+光晕）、拨时钟至 31s/11s 的驱动与降级后保留 10–1s 文字高亮的断言；
    - Issue #12：沉浸配乐的普通视图不播、沉浸+运行自动起播、`#btn-music-immersive` 静音切换、切主题换曲交叉淡变、切明暗不重启、暂停/重置/完成/退出停播的驱动与断言。
  - 更新 `.opencode/skills/verify-focus-ledger/features/ledger.md`：按原有四段式模板补齐 Issue #13 新增/删除流水后变化合计数字（支/收/余）0.38s 跳动动效，及 `prefers-reduced-motion`/「圆环动态场景」关闭时的降级断言。
  - 更新 `.opencode/skills/verify-focus-ledger/features/README.md`：同步 L13 `Not mapped yet` 说明，移除已映射的沉浸全屏与配乐。
- **Out of Scope（明确不做）**：
  - 不修改 `scripts/serve.sh`、`features/calendar.md`、`features/tasks.md`、`features/export.md`。
  - 不修改任何业务源码。

### 接口与契约
- DOM 选择器、设置键与 `FocusSound` API 名称必须严格核对 `index.html` 与 `sound.js` 源码（如 `#btn-music-immersive`、`#toggle-music`、`settings.musicEnabled`、`FocusSound.getMusicState()`、`#ledger-summary`）。

### 联调方式
- 独立更新并对照 `index.html` / `sound.js` 逐一验证选择器与 API 名称存在；由 T5 统一复核。

### 回滚方案
- `git checkout -- .opencode/skills/verify-focus-ledger/`。

### 约束与注意点
- 严格保留该目录现有的英文标题骨架与精炼风格，不写冗长教程。

### 验收标准（Definition of Done）
- [ ] `SKILL.md`、`features/pomodoro.md`、`features/ledger.md`、`features/README.md` 均已更新，完整覆盖 Issue #8 / #12 / #13 验收口径。
- [ ] 所有引用的 DOM ID、CSS 类名、localStorage 键与 `FocusSound` 方法名均在 `index.html` / `sound.js` 中真实存在。

---

## T5：全量一致性与纯文档边界集成验收

- **难度**：低
- **预估改动规模**：S（串行只读校验与必要微调收口）
- **并行与依赖**：Wave 2（串行）；前置依赖 T1、T2、T3、T4 全部完成
- **目标**：在提交与创建 Draft PR 前完成全仓一致性、截图质量与纯文档边界的最终集成验收。

### 边界
- **In Scope（只做这些）**：
  - 悬空引用检查：`rg -n "issue-8-focus-countdown-bounce-v1-20261214-172054\.md" --hidden --glob '!.git' --glob '!docs/plans/docs-refresh/*'` 确认 0 命中。
  - 相对链接检查：校验 `README.md` 及本次改动的所有 `.md` 文件内站内相对链接全部指向存在文件。
  - 截图验收：校验 `docs/screenshots/immersive-focus-dark.png` 尺寸 `1920 × 1080`、体积 `≤ 450 KB`、包含 `#btn-music-immersive` 按钮，且其余 14 张图未改动。
  - 纯文档范围检查：`git diff --stat` 与 `git status --short` 确认 `index.html`、`sound.js` 零改动，无 `docs/demo/`、`.DS_Store`、`verification/`、`.playwright-mcp/` 混入。
- **Out of Scope（明确不做）**：
  - 不修改任何业务源码。

### 接口与契约
- 满足 `requirements.md` 第 4 节全部 DoD 条目。

### 联调方式
- 在 `docs-refresh` 工作树内整合 T1~T4 全部变更后执行上述命令校验；若任一校验失败，定位对应任务返工修复后重验。

### 回滚方案
- 仅校验与必要微调；异常时按对应子任务回滚方案处理。

### 约束与注意点
- 创建 Draft PR 时务必关联 Issue #16（如 `Closes #16`）。

### 验收标准（Definition of Done）
- [ ] 全仓无已删重复文件的悬空引用。
- [ ] 所有改动 Markdown 文档的站内相对链接 100% 有效。
- [ ] `docs/screenshots/immersive-focus-dark.png` 尺寸、体积与画面内容全部达标，其余 14 张图无改动。
- [ ] `git diff --stat` 确认零源码改动、零垃圾文件混入，准备就绪可提交推送并创建 Draft PR。
