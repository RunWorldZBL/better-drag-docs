# Issue tracker

本仓的规格、子票和缺陷都进入 [RunWorldZBL/better-drag-docs 的 Issues](https://github.com/RunWorldZBL/better-drag-docs/issues)。在当前仓库用 `gh`。操作前运行 `gh repo view --json nameWithOwner,visibility,hasIssuesEnabled`，确认目标为 `RunWorldZBL/better-drag-docs`。上游技能仓只提供工具。

**PRs as a request surface: no.** 外部 PR 默认不进入需求队列。

## 接单

1. 用 `gh issue list --state open --json number,title,labels,assignees` 查找已有任务。用 `gh issue view N --comments` 读正文和讨论，`gh pr list --state open` 查在途变更。
2. 在票上确认唯一实施者、目标行为、受影响平台、前置版本和验收证据。用 `gh api repos/RunWorldZBL/better-drag-docs/issues/N --jq .issue_dependencies_summary.blocked_by` 查看未结依赖。字段缺失时查票上的明确依赖。
3. 分诊状态与派工分开。交付时说明变更、复验命令、证据与未验证环境，需跨仓协作时附对方仓库完整链接及版本。

## 获准写入时

- 发布规格或任务用 `gh issue create --title "…" --body-file FILE`。标题写可观察结果，正文写范围、验收条件与明确排除项。
- 创建子票用 `--parent N`，创建时用 `--blocked-by N` 表达真实阻塞，编辑已有票用 `gh issue edit N --add-blocked-by B`。GitHub 无法表达依赖时在正文顶部用 `Part of #N` 和 `Blocked by: #M`。跨仓不要只用裸票号。
- 用 `gh issue edit N --add-label LABEL` 和 `--remove-label LABEL` 同步[分诊结果](triage-labels.md)。补充证据用 `gh issue comment N --body-file FILE`。验收完成并获准关闭后使用 `gh issue close N`，重新核验状态。

完整命令与技能模板见 [GitHub 跟踪器原稿](../../.agents/skills/setup-matt-pocock-skills/issue-tracker-github.md)。
