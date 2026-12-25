# 私有站点预览验收

2026-12-26 · [跨仓复验](integration.md) · [独立评审](review.md) · [原生下载](native-examples.md)

## 复验入口

使用[指定工具链](environment.md)安装依赖后运行 `REQUIRE_ALL_BROWSERS=1 ./tools/dev check:all`。以下记录来自 macOS arm64、Node.js 24.21.0、pnpm 10.33.1。开发服务器、预览服务器和离线浏览器处于不同的测试路径。

| 检查 | 观察结果与证据 |
| --- | --- |
| 完整性 | [声明提取](../tools/reference.mjs)从 12 个入口建立 124 个唯一符号及其成员。每个参考项有十语说明和可检查代码。通过[安装包内容对照](../tests/release.test.ts)核对锁文件、实际运行时和类型。 |
| 指南与参考 | [指南](../tools/check-guide.mjs)使用实际工件检查 Web 与 React Native 片段。[参考](../tools/check-reference.mjs)逐条编译。首个预览的 505 个代码示例中，325 个共享模块在 Node 执行，140 个 Web 模块在 Chrome 执行，40 个原生模块进行类型检查。运行还覆盖七个 React 挂载和拖动源与投放区的组合。 |
| 用户路径 | [浏览器回归](../tools/site-test.mjs)验证主页方向、焦点、窄屏设置、历史记录、分享、搜索、拼音、收藏、开发工具及参数跳转。[交互测试](../tools/test-demo-access.mjs)检查全部 27 个示例，覆盖亮暗、键盘、触摸和 axe。 |
| 曲线与事件 | [曲线回归](../tools/test-trace.mjs)覆盖 27 种示例、十语 320 px 视口、单点和双点、按键超过 480 次后的时间窗与复位。 |
| 下载 | [下载复验](../tools/test-downloads.mjs)生成 81 个 Web 项目与 9 个原生项目。验证同一包、源码、语言和 README。Web 入口断网打开。核对实际解包安装、项目编译、浏览器组件和损坏包拦截。 |
| 生产站 | [三引擎检查](../tools/test-production.mjs)在 Chrome 159、Firefox 162 和 WebKit 27.2 无头环境执行，包含实际解码二维码、静态 API、语言及版本选择、压缩包 SHA-256。多版本时在中文实验参数和韩文 API 锚点上双向切换。 |
| 布局 | [站点检查](../tools/test-layout.mjs)覆盖 123 个布局状态，包括十语窄屏、超宽、短视口、130% 字号、浅色与深色。在其中 23 个页面及弹窗运行 axe。单独验证横屏调参及看板卡片溢出后的原生滚动。 |
| 构建 | [静态链接](../tools/test-static.mjs)、[空变更](../tools/test-incremental.mjs)、[单篇修改与断链注入](../tools/test-mutation.mjs)及[历史包](../tools/test-archive.mjs)检查。每版 1,680 个本地化路由和 10 个搜索索引。版本根路径另有默认首页。 |

## 体积和可访问性

[首屏资源预算](../tools/test-resources.mjs)在 390 × 844 的新浏览器上下文逐页加载，记录初始请求。文本按 gzip 6 估算，字体和图片计原始字节，不计 HTTP 头。当前基准上限分别为首页 240 KiB、中文入门 260 KiB、拖动参数页 300 KiB、自由拖动 335 KiB、示例总览 280 KiB。检查结果写入 `.artifacts/resource-budgets.json`。这些数值不能预测真实网络耗时。

图标随构建裁剪为 WOFF2 字体子集。示例源码按模块加载，安装包、离线运行文件及搜索索引留到用户请求时读取。浏览器自动检查用于发现特定路径的问题，不构成无障碍认证。

## React Native 类型边界

React Native 0.89.1 与 TypeScript 6.0.3 在只导入 peer 的独立程序中产生三条生成声明诊断。`AnimatedProps.d.ts` 的 TS2411、`VirtualizedList.d.ts` 的 TS2344、`ReactNativeDocument.d.ts` 的 TS2416。每条只允许在[指定文件](../tools/native-types.mjs)出现一次，所有示例的完整诊断必须与独立导入逐字相同。新增业务错误或声明错误会被[负例](../tools/test-native-types.mjs)拦截。上游修复后允许对应诊断消失。

九个原生下载组件另在独立 CLI 应用、iOS 27 模拟器及 Android API 34 模拟器验收。具体操作及限制见[复验方法](native-examples.md)。浏览器中的互动和原生设备上的运行分开记录。

## 仍需人工验收

十语内容已进行键、示例、结构和视口检查，未完成十种语言的母语逐句审校。触控板、压感笔、真实 120 Hz 显示器、真机手势以及 VoiceOver、TalkBack 实际朗读还需实机检查。当前没有公共站点、npm 正式发布或启用中的远程工作流。
