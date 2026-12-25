# Better Drag Docs

Better Drag 独立官网与技术文档工程。自建 UI、可运行示例、只读代码、十种语言与历史版本。

当前是开发前置工程。正式官网尚未构建或部署。 [English](README.md) · [项目记忆与决定](docs/project/README.md) · [架构方案](docs/architecture.md) · [实施计划](docs/project/plan.md) · [配套仓库](https://github.com/RunWorldZBL/better-drag)

## 本地验证

```sh
./tools/dev doctor
./tools/dev install --frozen-lockfile
./tools/dev check
./tools/dev check:all
```

需要 Node.js 24.21.0 和 pnpm 10.33.1。最后一步还需要 Chrome，或用 `CHROME_PATH` 指定 Chromium 可执行文件。[环境手册](docs/environment.md) 包含 Windows 和原生平台说明。

检查包含格式和静态检查、类型边界、技能完整性、分诊标签、文档相对链接、语言配置、浏览器测试页构建。完整检查还会用独立无头浏览器验证鼠标、模拟触摸与键盘输入。验收产品时必须另外验证真实行为。

## 协作

从[本仓工单](https://github.com/RunWorldZBL/better-drag-docs/issues)和[代理工作流](docs/agents/workflow.md)进入。先核对[术语](GLOSSARY.md)与[决策](docs/adr/)，涉及另一个仓时遵循[跨仓约定](docs/integration.md)。本项目采用 [MIT](LICENSE)，第三方技能保留[原始许可](.agents/skills/LICENSE)。
