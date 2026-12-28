# Better Drag Docs

官网自建 UI，首页按浏览器偏好匹配十种语言，英文回退，零遥测。示例可调参，代码只读。
开工读 [项目记录](docs/project/README.md)，按[工作流](docs/agents/workflow.md)选技能。交付前运行 `./tools/dev check`，报告未验证项。技能不代替用户授权。

## Agent skills

### Issue tracker
实施前从[需求索引](docs/project/traceability.md)查票，按[工单流程](docs/agents/issue-tracker.md)接单、关联 PR 并回填验收证据。

### Triage labels
五个默认分诊标签，见 [triage-labels](docs/agents/triage-labels.md)。

### Domain docs
单一领域，先读 [GLOSSARY.md](GLOSSARY.md) 和相关 [ADR](docs/adr/)，见 [domain](docs/agents/domain.md)。

## Git 交付

提交、创建或合并 PR 前读 [Git 提交规范](docs/agents/git-commits.md)。

- 每项需求先查找或创建对应的 GitHub Issue，从最新主线开独立功能分支。并行工作使用隔离工作树，核对远端和本地差异，只暂存本批内容，保留其他会话的修改。
- 每次修改按实际功能和对话轮次拆批。在已授权范围内，每批验证通过后自动提交并推送到本仓功能分支，无需再次询问。仓库公开，不提交私密信息。标题写清改动，正文写明原因、行为变化、验证结果和关联 Issue。禁止攒成一次提交或一次推送。
- 通过关联 Issue 的 PR 评审和检查后合并，保留各批提交。验证失败先修复，无法完成时报告阻塞。禁止强推和覆盖他人分支。
- 每次交付可体验版本，用不可移动的预览标签标记官网提交及其绑定的库提交。从同一份构建更新本机和局域网，核对版本、提交和产物摘要，保留上一版回退入口。部署 Pages 或发布 npm 包需单独授权。
