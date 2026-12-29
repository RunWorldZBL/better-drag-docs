[![Better Drag 官网 · 27 个示例。上手就能拖。](docs/brand/readme-zh.png)](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/)

<p align="center">
  <a href="https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/">⚡ <strong>打开官网</strong></a> &nbsp; · &nbsp;
  <a href="https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/examples/">交互示例</a> &nbsp; · &nbsp;
  <a href="https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/api/">API 参考</a> &nbsp; · &nbsp;
  <a href="https://github.com/RunWorldZBL/better-drag">拖拽库</a> &nbsp; · &nbsp;
  <a href="README.md">English</a>
</p>

## 文档也能上手玩

把滑块拨到极端，双指旋转一张海报，再把三张卡片一口气甩进隔壁列。**27 个交互示例、10 篇指南、10 种语言**。你每改一次参数，都能看到它怎样改变手感、事件和代码。

| 从这里开始 | 动手试 |
| --- | --- |
| [场景指南](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/recipes/) | 动手试面板交接、异步预览和多选看板，复制可编译的 TypeScript。 |
| [作品展示](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/showcase/) | 体验官方演示，也可以[提交自己的项目](https://github.com/RunWorldZBL/better-drag/issues/new?template=showcase.yml)。 |
| [第一次拖动](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/guide/start/) | 下载匹配版本，用几行 TypeScript 拖动自己的元素。 |
| [双指变换](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/lab/transform/) | 在手机上捏合、旋转海报，观察缩放比例和角度。 |
| [跨列排序](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/lab/board/?gripOnly=true&capacity=6) | 拖动六点把手，试试把整组选中的卡片移到另一列。 |
| [实测数据](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/performance/#compare) | 切换到 10,000 个绑定，对比 dev.3 和 dev.4 的松手 P95。 |

**你正在读官网源码仓。** [better-drag](https://github.com/RunWorldZBL/better-drag) 实现手势和物理模型。这里用 React 和自建 UI 编写官网、翻译与示例，再把 Pages 专用静态文件交给 [better-drag-site](https://github.com/RunWorldZBL/better-drag-site)。浏览官网无需账号。

## 在你的项目里使用

通过 npm 安装 [Better Drag 1.0.0](https://www.npmjs.com/package/better-drag/v/1.0.0)。

```sh
npm install better-drag@1.0.0
```

上述命令安装正式版。要体验 `better-drag/vue`，请在本地预览的框架指南下载 Vue 起步项目，解压后执行 `npm ci` 和 `npm run dev`。已有项目可复制随附的主包，运行 `npm install ./better-drag-1.1.0-dev.1.tgz`。该预览未发布到 npm。历史版本和性能测量仍保留原始版本及提交。

如果页面不用打包工具，请从 [GitHub](https://github.com/RunWorldZBL/better-drag/tree/f3e0ec22173bf3508c91a453aa8ee289181b8251/browser/1.1.0-dev.1) 下载基础版或完整版的 IIFE 或 ESM，按 `SHA256SUMS` 核验文件后放到自己的网站。四份独立脚本已从预览安装包移出，正式版 1.0.0 的文件保持不变。

## 本地运行

使用 Node.js 24.21.0 和 pnpm 10.33.1。官网已经带有所需版本的库安装包，可以单独检出。只有更新库版本时才需要另一个仓库。

```sh
./tools/dev install --frozen-lockfile
./tools/dev dev
```

打开 Vite 输出的本机地址。查看含历史版本的完整站点，运行 `./tools/dev build` 后再运行 `./tools/dev preview`。静态站点按域名根路径生成。本机地址生成的二维码会指向扫码设备自己。跨设备体验需要两台设备均可访问的私有站点。

要让手机和电脑同时看到同一份构建，执行 `./tools/dev build` 后使用 `./tools/dev preview:pair --lan <本机私网IPv4> --port 4173`。后续构建通过校验后两个地址同步更新，刷新页面即可。详见[预览与字体检查](docs/environment.md)。

## 体验路线

1. 在首页拖动三个图形中的任意一个，或聚焦图形后按方向键。用右下角的按钮复位。
2. 进入实验室的自由拖动示例，对比松手即停、惯性和吸附。参数说明区分示例设置与库默认行为。查看事件、曲线和改动前后的数值。
3. 打开代码页签，复制片段或下载当前配置的项目。Web 示例有可离线打开的 `index.html`。React Native 示例提供能放进原生工程的 `App.tsx`。每个下载包都带有同版本的库。
4. 按 Ctrl/⌘ K，搜索 `onRelease` 或中文拼音。打开具体字段，切换语言、收藏页面，再通过版本入口对照历史文档。
5. 在开发工具中录制并回放手势。主动导出前，录制数据只保存在内存。本站不收集使用数据。

从首页打开**性能**，或搜索 `P95`。选择同一规模查看 dev.3 和 dev.4 的[移动处理](vendor/scale.json)、[松手耗时](vendor/release-cost.json)、[实屏刷新](vendor/display.json)和[同任务对照](vendor/comparison.json)。展开各阶段耗时，可分别查看整组创建、按下和整组销毁。**本机测试**需要主动启动，在当前页使用合成输入，结果留在内存中。

版本页列出各版改动。在 dev.4 的松手回调中按下另一手势，即便复用指针编号，新手势也不会被旧松手事件结束。详见[迁移说明](docs/integration.md#从-dev3-迁移到-dev4)。进入[看板示例](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/lab/board/?gripOnly=true&capacity=6)，用把手跨列移动卡片，列表溢出时滑动卡片标题即可滚动。在[双预览示例](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/lab/preview/?compareKeys=true&flushOnRelease=true&debounce=500&latency=120)中松开滑块，A 先开始处理，B 继续等待。可在运动曲线里对照两项结果。

官网提供十篇指南、27 个示例和十种语言。首页按浏览器偏好选择语言，没有匹配时使用英文。手动选择会保留，可从语言菜单恢复「跟随浏览器」。带语言的链接按指定语言打开，不影响你的偏好。主题、无障碍偏好、收藏和浏览历史保存在浏览器中。

在干净检出中构建并通过检查后，可用 `./tools/dev package:site` 生成完整站点。把 `.artifacts/` 中的 ZIP 解压到空目录，从本地 HTTP 服务的根路径打开，无需联网安装依赖即可切换 1.1.0-dev.1、1.1.0-dev.0、1.0.0 及其五个历史预览版，共八个版本。

## 开发和复验

```sh
./tools/dev doctor
./tools/dev check
./tools/dev check:all
```

`check` 校验源码、公开 API、翻译、示例并构建静态站点。`check:all` 还会用浏览器检查触控、键盘、辅助功能、下载项目和增量构建。请先安装 Chrome。Firefox、WebKit 与原生模拟器分别见[环境说明](docs/environment.md)和[原生下载验收](docs/native-examples.md)。

- [更新运行时并保留历史文档](docs/integration.md)
- [项目记录](docs/project/README.md) · [视觉与操作规范](docs/ui-spec.md) · [独立评审](docs/review.md)
- [词汇表](GLOSSARY.md) · [开发流程](docs/agents/workflow.md) · [本仓 Issues](https://github.com/RunWorldZBL/better-drag-docs/issues)
- [第三方声明](THIRD_PARTY.md) · [技能许可](.agents/skills/LICENSE)

[在线官网](https://runworldzbl.github.io/better-drag-site/) 提供当前正式版。完整构建保留多版本和示例下载。源码采用 [MIT 许可](LICENSE)，字体、图标和第三方组件保留各自的许可。

[站点架构](docs/architecture.md) · [复验结果](docs/verification.md) · [验收索引](docs/project/traceability.md)

[反馈文档或示例问题](https://github.com/RunWorldZBL/better-drag-docs/issues/new?template=docs.yml) · [维护示例与审核投稿](docs/collections.md)
