# 技能与交付

先查 [项目记录](../project/README.md)、本仓规则与工作树。明确票号、变更范围和授权。使用前打开对应目录的 `SKILL.md`，尊重技能 frontmatter。无需重跑初始化。

| 阶段 | 技能与产物 |
| --- | --- |
| 需求 | 需要用户决策时用 `grilling`，已有 Q1–Q43 不重问。术语不清查 `domain-modeling`。 |
| 规划 | 用户点名 `grill-with-docs`、`to-spec`、`to-tickets`、`triage` 时才执行对应阶段。指定现有票可直接接单。 |
| 实施 | 点名 `implement` 处理单票，点名 `implement-spec` 处理整份规格。接口与验证边界用 `codebase-design`，不确定的交互可隔离 `prototype`。按 `tdd` 逐个验证行为，保留同一命令的失败与通过证据。难复现缺陷用 `diagnosing-bugs`。 |
| 评审 | 实施后用 `code-review` 对照票和实际结果。明确区分独立评审与自查。PR 正文用 `pr`，权限内再发出。 |
| 维护 | 撰写代理指引用 `writing-for-agents`。点名 `handoff`、`retro`、`improve-codebase-architecture`、`setup-matt-pocock-skills` 时分别处理交接、复盘、架构建议和重新配置。 |
| 官网文档 | `perfect-docs` 来自上游 in-progress，作为试验性参考，侧重示例编译、公开导出覆盖、互链和重定向。以本站实际版本和多语言需求为准。 |

## 权限和证据

- 原版技能中出现的提交、推送、外部写入、并行派工、清理、发布等动作均受本次授权约束。先保护工作树已有内容，避免复用其他人的进行中分支。
- 交接给出行为、版本、复现命令、已验证和未验证范围。浏览器、模拟器和真机证据分开。不要上传私人记录、账号凭据、设备身份、用户内容或本机路径。
- 只读上下文从 [docs/project](../project/README.md) 进入。受邀本机可另查 git 忽略的 `.local/`。仓库工程记录不依赖私人工作区。

## 技能来源

[原版 Matt Pocock skills · 688f28b](https://github.com/mattpocock/skills/tree/688f28b1fffc493a91d0d92f4a41ec1a8a853194)。目录在 [.agents/skills](../../.agents/skills/)，[MIT 许可](../../.agents/skills/LICENSE)，[来源与逐文件校验值](../../.agents/skills.lock.json)。已复制完整目录，无需全局安装。升级时对照固定提交的原始目录与授权说明，同步审阅技能、引用文件和校验值，再运行仓库检查。
