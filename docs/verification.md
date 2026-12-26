# 私有站点预览验收

2026-12-26 · [跨仓复验](integration.md) · [独立评审](review.md) · [原生下载](native-examples.md)

## 复验入口

使用[指定工具链](environment.md)安装依赖后运行 `REQUIRE_ALL_BROWSERS=1 ./tools/dev check:all`。以下记录来自 macOS arm64、Node.js 24.21.0、pnpm 10.33.1。开发服务器、预览服务器和离线浏览器处于不同的测试路径。

| 检查 | 观察结果与证据 |
| --- | --- |
| 完整性 | [声明提取](../tools/reference.mjs)从 12 个入口建立 124 个唯一符号及其成员。每个参考项有十语说明和可检查代码。通过[安装包内容对照](../tests/release.test.ts)核对锁文件、实际运行时和类型。 |
| 指南与参考 | [指南](../tools/check-guide.mjs)使用实际工件检查 Web 与 React Native 片段。[参考](../tools/check-reference.mjs)逐条编译。开发版 dev.1 的 124 个符号与 382 个成员共有 506 个示例。325 个共享模块在 Node 执行，141 个 Web 模块在 Chrome 执行，40 个原生模块进行类型检查。运行还覆盖七个 React 挂载和拖动源与投放区的组合。 |
| 用户路径 | [浏览器回归](../tools/site-test.mjs)验证主页方向、焦点、窄屏设置、历史记录、分享、搜索、拼音、收藏、开发工具及参数跳转。[交互测试](../tools/test-demo-access.mjs)检查全部 27 个示例，覆盖亮暗、键盘、触摸和 axe。 |
| 曲线与事件 | [曲线回归](../tools/test-trace.mjs)覆盖 27 种示例、十语 320 px 视口、单点和双点、按键超过 480 次后的时间窗与复位。 |
| 下载 | [下载复验](../tools/test-downloads.mjs)生成 81 个 Web 项目与 9 个原生项目。验证同一包、源码、语言和 README。Web 入口断网打开。核对实际解包安装、项目编译、浏览器组件和损坏包拦截。 |
| 生产站 | [三引擎检查](../tools/test-production.mjs)在 Chrome 159、Firefox 162 和 WebKit 27.2 无头环境执行，包含实际解码二维码、静态 API、语言及版本选择、压缩包 SHA-256。多版本时在中文实验参数和韩文 API 锚点上双向切换。 |
| 布局 | [站点检查](../tools/test-layout.mjs)覆盖 159 个布局状态，包括十语窄屏、超宽、短视口、130% 字号、浅色与深色。在其中 29 个页面及弹窗运行 axe，含触摸把手、双键预览和参数解释。单独验证横屏调参及看板卡片溢出后的原生滚动。 |
| 构建 | [静态链接](../tools/test-static.mjs)、[空变更](../tools/test-incremental.mjs)、[单篇修改与断链注入](../tools/test-mutation.mjs)及[历史包](../tools/test-archive.mjs)检查。每版 1,680 个本地化路由和 10 个搜索索引。版本根路径另有默认首页。 |

## 版本与原始数据

官网的 [dev.1 绑定](../vendor/artifact.json) 对应库提交 [b0c2d2e](https://github.com/RunWorldZBL/better-drag/commit/b0c2d2e988724a920f74725a5bc682a4494a9f49)。[dev.0 归档](../archives/1.0.0-dev.0.json) 保留当时的代码、安装包、API 和搜索。两套站点的 3,362 个版本内页面共校验 476,460 条链接，另有站点根首页和 404 页。缺失字段有回退入口。双键预览切到旧版时只运行旧版支持的行为，返回新版后保留原查询参数。

[性能基准](../vendor/performance.json)及[两小时对照实验](../vendor/soak.json)与库仓原始数据逐字节一致。浏览器从性能页下载后复核对应的 SHA-256。核对时间轴时，每种语言都用键盘依次选择 25 个样本，读数按相同区域设置与原始字节数对照。两条曲线以预热后的驻留起点为基准，每个时间点表达强制回收后的 JS 堆差值。更多边界和方法见[库仓测量说明](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e/docs/performance.md)。

## 移动浏览器

- [iOS WKWebView](../tests/mobile-web/ios/README.md) 使用专用模拟器上的 XCUITest，验证斜向自由拖动、空白区滚动、连续和分段交接、看板把手、双指缩放和旋转。
- [Android 系统 WebView](../tests/mobile-web/android/README.md) 使用模拟器的触控输入，验证斜向自由拖动、页面与列表滚动、多选跨列及双指变换。Android 14 上的旧版 WebView 支持触摸，但未匹配粗指针媒体查询。示例改为根据实际把手状态显示提示。
- 两套测试都访问构建出的站点。它们和桌面浏览器模拟触摸、React Native 示例是不同的运行路径。只记录相应平台和引擎实测过的行为。Android 在同时启动多套模拟器时有一次调试协议超时，保持脚本和产物不变重跑通过。

## 体积和可访问性

[首屏资源预算](../tools/test-resources.mjs)在 390 × 844 的新浏览器上下文逐页加载，记录初始请求。文本按 gzip 6 估算，字体和图片计原始字节，不计 HTTP 头。保留原有五条预算，另检查简中、繁中、日文、韩文首页及简中拖动参数、自由拖动和看板。具体上限以脚本为准。检查结果写入 `.artifacts/resource-budgets.json`。这些数值不能预测真实网络耗时。

图标随构建裁剪为 WOFF2 字体子集。示例源码按模块加载，安装包、离线运行文件及搜索索引留到用户请求时读取。浏览器自动检查用于发现特定路径的问题，不构成无障碍认证。

[字体检查](../tools/test-fonts.mjs)使用 Chromium 实际字形来源验证页面标题、正文、菜单、代码和示例，并检查首页不请求其他地区的字体。静态检查按语言核对预渲染文字，下载回归在离线页面和重建后的项目中检查字形。桌面 Windows 可使用同一套脚本，本轮未在 Windows 实机执行。浏览器缩放、抗锯齿、字重合成、主题和减少动画设置仍可能造成平台差别。

## React Native 类型边界

React Native 0.89.1 与 TypeScript 6.0.3 在只导入 peer 的独立程序中产生三条生成声明诊断。`AnimatedProps.d.ts` 的 TS2411、`VirtualizedList.d.ts` 的 TS2344、`ReactNativeDocument.d.ts` 的 TS2416。每条只允许在[指定文件](../tools/native-types.mjs)出现一次，所有示例的完整诊断必须与独立导入逐字相同。新增业务错误或声明错误会被[负例](../tools/test-native-types.mjs)拦截。上游修复后允许对应诊断消失。

九个原生下载组件另在独立 CLI 应用、iOS 27 模拟器及 Android API 34 模拟器验收。具体操作及限制见[复验方法](native-examples.md)。浏览器中的互动和原生设备上的运行分开记录。

## 仍需人工验收

[真机验收单](https://github.com/RunWorldZBL/better-drag/blob/main/docs/device-acceptance.md)按示例列出了触控、屏幕阅读器和高刷新率设备的检查步骤。

十语内容已进行键、示例、结构和视口检查，未完成十种语言的母语逐句审校。触控板、压感笔、真实 120 Hz 显示器、真机手势以及 VoiceOver、TalkBack 实际朗读还需实机检查。当前没有公共站点、npm 正式发布或启用中的远程工作流。
