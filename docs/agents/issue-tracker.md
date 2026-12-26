# Issue tracker

本仓的规格、子票和缺陷都进入 [RunWorldZBL/better-drag-docs 的 Issues](https://github.com/RunWorldZBL/better-drag-docs/issues)。在当前仓库用 `gh`。操作前运行 `gh repo view --json nameWithOwner,visibility,hasIssuesEnabled`，确认目标为 `RunWorldZBL/better-drag-docs`。上游技能仓只提供工具。

**PRs as a request surface: no.** 外部 PR 默认不进入需求队列。

## 从需求到验收

1. 查[本仓主规格](https://github.com/RunWorldZBL/better-drag-docs/issues/1)和[需求索引](../project/traceability.md)。先查开放及已关闭的关联票，避免重复。若需新票，按授权写清目标与不做的事、可观察结果、前置依赖和唯一实施者，再开始改代码。
2. 把任务加入[两仓看板](https://github.com/users/RunWorldZBL/projects/4/views/2)，挂到适用的父票，跨仓写完整 URL。任务待处理用 Todo，接手后用 In Progress。分诊标签说明任务性质，不代替验收。
3. 在分支和 PR 说明中关联本仓票号。逐项对照原决定，列出失败和通过证据、平台、提交、未验证项与回退方法。合并前查自动检查和独立评审。只对合并后即满足全部条件的票使用自动关闭。
4. 验收证据回填原票，核验关闭与 Done 一致。未达标项保留开放，写明具体缺口。新增决定在索引中补链接与检查，历史基线保留原版本。

## 两仓联查

在库仓执行 `./tools/dev exec node tools/verify-issues.ts`。通过当前 gh 账号只读检查两仓 43 张验收票的编号、主规格、负责人和看板状态。常规 `check` 不需要私有看板权限。

关闭验收票前，先解除全部阻塞。在最近 20 条评论中保留以下格式的最新验收记录。各项单独成行，附本仓 40 位提交链接。未达标时结论写“待人工”或“待修复”，并列出下一次复验的步骤。脚本检查记录格式和依赖状态，证据是否支持实际结论仍需评审。

```md
## 验收记录

**结论** 通过

**结果** 写出预期行为、实测结果和未验证边界

**复验** 写出版本、平台、命令或手动步骤

在这里附上受测提交链接
```

## 接单

1. 用 `gh issue list --state open --json number,title,labels,assignees` 查找已有任务。用 `gh issue view N --comments` 读正文和讨论，`gh pr list --state open` 查在途变更。
2. 在票上确认唯一实施者、目标行为、受影响平台、前置版本和验收证据。用 `gh api repos/RunWorldZBL/better-drag-docs/issues/N --jq .issue_dependencies_summary.blocked_by` 查看未结依赖。字段缺失时查票上的明确依赖。
3. 分诊状态与派工分开。交付时说明变更、复验命令、证据与未验证环境，需跨仓协作时附对方仓库完整链接及版本。

## 获准写入时

- 发布规格或任务用 `gh issue create --title "…" --body-file FILE`。标题写可观察结果，正文写范围、验收条件与明确排除项。
- 创建子票用 `--parent N`，创建时用 `--blocked-by N` 表达真实阻塞，编辑已有票用 `gh issue edit N --add-blocked-by B`。GitHub 无法表达依赖时在正文顶部用 `Part of #N` 和 `Blocked by: #M`。跨仓不要只用裸票号。
- 用 `gh issue edit N --add-label LABEL` 和 `--remove-label LABEL` 同步[分诊结果](triage-labels.md)。补充证据用 `gh issue comment N --body-file FILE`。验收完成并获准关闭后使用 `gh issue close N`，重新核验状态。

完整命令与技能模板见 [GitHub 跟踪器原稿](../../.agents/skills/setup-matt-pocock-skills/issue-tracker-github.md)。
