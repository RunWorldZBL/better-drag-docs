# Git 提交规范

每条提交的第一行、PR 标题和最终合并标题都用 `type: 简短说明`。可加范围，如 `fix(web): 保留拖动中的指针捕获`。不兼容的变更用 `feat(api)!: 调整手势回调参数`，在正文写出迁移方式。中英文均可，类型使用小写，英文冒号后留一个空格。范围非空，不含空白和括号。

## 按实际改动选类型

| 前缀 | 适用场景 |
| --- | --- |
| `feat` | 新功能或使用者可感知的新能力 |
| `fix` | 修正错误行为 |
| `perf` | 改善性能、内存或加载开销 |
| `refactor` | 调整实现，保持外部行为 |
| `docs` | 文档、指南或说明 |
| `test` | 新增或改进测试 |
| `build` | 构建、打包或依赖 |
| `ci` | 自动检查、工作流或持续集成 |
| `style` | 仅代码排版、格式 |
| `revert` | 撤销提交，在正文保留原提交 ID |
| `chore` | 其他维护工作 |

标题说明具体变化，正文记录原因、行为变化、验证结果与完整的关联工单。独立改动分批提交。校验器只检查格式，作者和评审者负责判断类型是否准确。

## 合并 PR

1. PR 标题写出这批改动的主要行为，例如 `fix(web): 松手后清除拖动状态`。每个中间提交也要符合规范。
2. 按[工单流程](issue-tracker.md)完成评审与检查。采用合并提交保留各批记录。GitHub 默认取 PR 标题，确认最终第一行仍有类型前缀。用 CLI 或 API 合并时同样检查标题。
3. 本地创建合并提交时显式指定标题，例如 `git merge --no-ff -m "feat(web): 支持键盘拖动" topic`。Git 默认的 `Merge ...`、`Revert "..."`、`fixup!` 和 `squash!` 都不豁免。

## 安装与复验

在仓库根目录运行 `./tools/dev install --frozen-lockfile`，或用项目要求的 Node 版本运行 `node tools/install-hooks.ts`。安装器只设置本仓库的相对路径 `.githooks`，在 CI、无 Git 的源码副本或存在 Git 仓库路径覆盖时跳过。已有自定义钩子时会保留原配置，请在原有 commit-msg 钩子中调用 `node tools/commit-title.ts "$1"` 并传递失败状态。

[本地钩子](../../.githooks/commit-msg)和 [GitHub Actions](../../.github/workflows/commit-titles.yml) 共用[校验器](../../tools/commit-title.ts)。运行 `./tools/dev exec node --test tests/commit-title.test.ts` 复验提交、合并与既有钩子保护。

`main` 要求通过 `Commit titles`。本地跳过钩子的提交也要通过 PR 校验。开 PR、更新提交或编辑标题时，检查 PR 标题和该分支引入的全部提交，排除 GitHub 为检查临时创建的合并提交。网页合并时手动改写的最终标题只能在推送后检查。若发现遗漏，记录问题并修正后续流程，禁止擅自改写已共享的历史。
