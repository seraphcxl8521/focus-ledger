# 需求设计文档：`focus-ledger` 项目文档同步与补齐

- **目标项目**：`seraphcxl8521/focus-ledger`
- **工作树 / 分支**：`docs-refresh` / `docs/project-docs-refresh`
- **GitHub Issue**：[#16](https://github.com/seraphcxl8521/focus-ledger/issues/16)
- **日期**：2026-12-26
- **状态**：Approved（已由 Owner 确认）
- **变更性质**：纯文档与截图更新（零源码改动）

## 1. 背景与目标

`focus-ledger` 在 `2026-12-14 ~ 12-18` 陆续合入了 PR #9（Issue #8 专注倒计时最后 30s 两段式跳动动效）、PR #14（Issue #13 记账新增后变化合计数字跳动动效）和 PR #15（Issue #12 沉浸专注 7 主题循环配乐及电平二次标定）。

目前仓库存在以下文档与代码脱节：
- `README.md` 漏记 Issue #13、对 Issue #12 沉浸配乐描述过于简略、文件说明表缺项；
- `docs/screenshots/immersive-focus-dark.png` 早于 Issue #12，缺少右上角配乐静音切换按钮；
- `design/immersive-theme-music-v1-20261217-225415.md` 中配乐电平目标与实测标定参数不一致；
- `.opencode/skills/verify-focus-ledger/features/*.md` 未覆盖 Issue #8 / #12 / #13；
- `design/issue-8-focus-countdown-bounce-v1-20261214-172054.md` 与 `spec/focus-ledger-plan-v2.4.md` 逐字节完全重复。

**本次目标**：保持项目轻量、零依赖定位，在不引入重型文档结构的前提下，将 `README.md`、沉浸模式截图、配乐设计稿与本地验收清单全部拉齐至最新代码现状；全程不修改 `index.html`、`sound.js` 等任何实现代码。

## 2. 需求范围（In Scope）

### 2.1 同步 `README.md`
- **补全 Issue #13（个人账本）**：补充新增流水后变化合计数字（支 / 收 / 余）0.38s 跳动反馈，以及对 `prefers-reduced-motion` 的降级支持。
- **细化 Issue #12（沉浸专注配乐）**：写清 7 套主题各自独立循环编曲、默认开启（`musicEnabled: true`）、仅在「沉浸专注 + 计时运行中」自动播放（暂停/重置/完成/退出/关闭页面平滑淡出）、切换主题平滑交叉淡变、设置页独立开关与沉浸右上角静音键。
- **补全「项目文件说明」表**：补入已提交的 `review/`（PR 审查结论），以及 `AGENTS.md` / `docs/agents/`（Agent 协作约定），确保无悬空引用。

### 2.2 重截过时的沉浸专注截图
- 启动本地静态服务（`.opencode/skills/verify-focus-ledger/scripts/serve.sh`），在沉浸专注模式下重截 `docs/screenshots/immersive-focus-dark.png`，清晰展示 Issue #12 新增的右上角配乐静音切换按钮（`btn-music-immersive`）。
- 其余 14 张 7 主题浅/深截图保持不动。

### 2.3 同步配乐设计稿电平标定说明
- 对照 `review/pr-15-immersive-music-v2-20261218-062109.md` 与当前 `sound.js` 实测实现，同步更新 `design/immersive-theme-music-v1-20261217-225415.md` 中的配乐电平目标与实测标定参数。

### 2.4 同步本地验证 Skill 验收清单
- 增量更新 `.opencode/skills/verify-focus-ledger/features/*.md`，补齐 Issue #8（专注最后 30s 两段式跳动）、Issue #12（7 主题沉浸配乐播放/静音/淡出/交叉淡变）和 Issue #13（记账合计跳动动效与 `prefers-reduced-motion` 降级）的验收条目。

### 2.5 清理重复设计文件
- 删除与 `spec/focus-ledger-plan-v2.4.md` 逐字节重复的 `design/issue-8-focus-countdown-bounce-v1-20261214-172054.md`，保留 `spec/focus-ledger-plan-v2.4.md`。

### 2.6 过程文档落盘
- 本次需求、实施方案与任务说明书统一落盘于 `docs/plans/docs-refresh/`：
  - `requirements.md`
  - `architecture.md`
  - `tasks.md`

## 3. 明确不做（Out of Scope）
- 不修改 `index.html`、`sound.js` 或任何功能/样式代码。
- 不新建 `ARCHITECTURE.md`、`CHANGELOG.md` 等额外文档体系。
- 不重截未受影响的 14 张 7 主题截图。
- 不提交本地未跟踪的 `docs/demo/`（演示视频与封面）或清理主工作树外的残留本地目录。

## 4. 验收标准（Definition of Done）
- [ ] `README.md` 完整准确覆盖 Issue #12 沉浸配乐机制、Issue #13 记账合计跳动动效及最新项目文件说明，全篇无断链。
- [ ] `docs/screenshots/immersive-focus-dark.png` 已重截并清晰展示沉浸模式下右上角配乐静音按钮，其余 14 张截图零改动。
- [ ] `design/immersive-theme-music-v1-20261217-225415.md` 中配乐电平参数与 `sound.js` 实测代码完全一致。
- [ ] `.opencode/skills/verify-focus-ledger/features/` 已补齐 Issue #8 / #12 / #13 的验收项。
- [ ] `design/issue-8-focus-countdown-bounce-v1-20261214-172054.md` 已删除且全仓无悬空引用。
- [ ] `git diff --stat` 确认零源码（`index.html`、`sound.js`）改动，未误提交 `docs/demo/` 或 `.DS_Store`。
