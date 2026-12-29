# 官网预览验收

2026-12-29 · [跨仓复验](integration.md) · [独立评审](review.md) · [原生下载](native-examples.md)

## 复验入口

使用[指定工具链](environment.md)安装依赖后运行 `REQUIRE_ALL_BROWSERS=1 ./tools/dev check:all`。以下记录来自 macOS arm64、Node.js 24.21.0、pnpm 10.33.1。开发服务器、预览服务器和离线浏览器处于不同的测试路径。

| 检查 | 观察结果与证据 |
| --- | --- |
| 完整性 | [声明提取](../tools/reference.mjs)从 13 个入口建立 128 个唯一符号及其成员。每个参考项有十语说明和可检查代码。通过[安装包内容对照](../tests/release.test.ts)核对锁文件、实际运行时和类型。 |
| 下载与体积 | [同步脚本](../tools/sync-library.mjs)对照上版归档核验 GitHub 浏览器文件。安装包从 139,041 B 减至 57,085 B，13 个入口的 gzip 读数保持不变。六个起步项目分别离线安装、构建，生产 JS 与上版逐字节相同。首页与搜索可直达性能页 `#bundles`。 |
| 指南与参考 | [指南](../tools/check-guide.mjs)使用实际工件检查 Web 与 React Native 片段。[参考](../tools/check-reference.mjs)逐条编译。预览版 1.1.0-dev.1 的 128 个符号与 382 个成员共有 510 个示例。325 个共享模块在 Node 执行，145 个 Web 模块在 Chrome 执行，40 个原生模块进行类型检查。浏览器测试覆盖七个 React 和四个 Vue 挂载，以及拖动源与投放区的组合。 |
| 用户路径 | [浏览器回归](../tools/site-test.mjs)验证主页方向、焦点、窄屏设置、历史记录、分享、搜索、拼音、收藏、开发工具及参数跳转。[交互测试](../tools/test-demo-access.mjs)检查全部 27 个示例，覆盖亮暗、键盘、触摸和 axe。 |
| 曲线与事件 | [曲线回归](../tools/test-trace.mjs)覆盖 27 种示例、十语 320 px 视口、单点和双点、按键超过 480 次后的时间窗与复位。 |
| 下载 | [下载复验](../tools/test-downloads.mjs)生成 108 个 Web 项目（JavaScript、TypeScript、React、Vue 3 各 27 个）与 9 个原生项目。验证同一包、源码、语言和 README。Web 入口断网打开。核对实际解包安装、项目编译、浏览器组件和损坏包拦截。 |
| 生产站 | [三引擎检查](../tools/test-production.mjs)在 Chrome 159、Firefox 162 和 WebKit 27.2 无头环境执行，包含实际解码二维码、静态 API、语言及版本选择、压缩包 SHA-256。多版本时在中文实验参数和韩文 API 锚点上双向切换。 |
| 布局 | [站点检查](../tools/test-layout.mjs)覆盖 203 种布局状态，包括十语窄屏、超宽、短视口、130% 字号、浅色与深色。在其中的页面及弹窗运行 axe，含触摸把手、双键预览和参数解释。单独验证横屏调参及看板卡片溢出后的原生滚动。 |
| 构建 | [静态链接](../tools/test-static.mjs)、[空变更](../tools/test-incremental.mjs)、[单篇修改与断链注入](../tools/test-mutation.mjs)及[历史包](../tools/test-archive.mjs)检查。当前版 1,690 个本地化路由和 10 个搜索索引。版本根路径另有默认首页。 |

## 1.0.0 正式版

[官网工件清单](../vendor/artifact.json)记录正式 npm 安装包、源提交和六份历史报告的摘要。[发布工单](https://github.com/RunWorldZBL/better-drag/issues/45)记录最终验证。安装包来自 [库 3a83b47](https://github.com/RunWorldZBL/better-drag/commit/3a83b4722330d94fd7d9d54d7e7fe478898e961d)。与 dev.4 对照，96 个文件中有 93 个逐字节相同，差异只涉及中英文说明和清单。在空项目里从 npm 官方注册表运行 `npm install better-drag`，只新增这一个包。比对全部 96 个安装文件与原始压缩包的内容，验证六个入口、斜向拖动和 TypeScript NodeNext 编译。

[原生示例](native-examples.md)使用正式安装包复测。六份性能报告保留原始受测版本。

## 版本与原始数据

此前的 [dev.4 绑定](../archives/1.0.0-dev.4.json) 记录打包提交和六份原始报告的摘要。[dev.3 归档](../archives/1.0.0-dev.3.json)固定在官网提交 [0b484fd](https://github.com/RunWorldZBL/better-drag-docs/commit/0b484fd408d6b186b07ef704d9927f3193ad8530)。[dev.2](../archives/1.0.0-dev.2.json)、[dev.1](../archives/1.0.0-dev.1.json) 和 [dev.0](../archives/1.0.0-dev.0.json) 的历史代码和下载仍相互独立。dev.2 采用官网 [9e807ab](https://github.com/RunWorldZBL/better-drag-docs/commit/9e807ab76f16179c15eda982fedf5680db6066ce) 归档，配套库为 [70fe998](https://github.com/RunWorldZBL/better-drag/commit/70fe998110c56749c3f7ea56e57d14ad4f3e3f13)。

[规模对照](../vendor/scale.json)含 15 组，每版每组 4 × 96 个移动样本。切换规模和百分位时用实际数据复算。绑定、按下和销毁另取四轮中位数。[独立松手测试](../vendor/release-cost.json)覆盖四种手势绑定规模，每版每组有 4 × 20 次可信松手事件。手势结束回调必须在对应的松手事件分发期间触发且只触发一次。dev.2 与 dev.3 的对照中，万绑定松手 P95 从 4.6 增至 11.5 毫秒。在后续 dev.3 和 dev.4 的对照中，千绑定从 1.2 降到 0.2 毫秒，万绑定从 11.1 降到 0.2 毫秒。单个绑定仍为 0.2 毫秒。两次追加测量都通过原门槛，展示组按千绑定整组销毁中位数选择。[三组原始数据和未通过的读数](https://github.com/RunWorldZBL/better-drag/blob/bbc750a49a5e5b1abfa0b5c9f56e50921c086c50/docs/performance-evidence/README.md)均保留。[前台 Chrome](../vendor/display.json) 在同一显示器上验证 60、120 和 144 Hz。浏览器间隔与处理耗时来自两次独立的操作。[开源对照](../vendor/comparison.json)按每种任务显示实际参加的实现，双触点仅对照两版 Better Drag。点击下载后按文件校验 SHA-256。

本机测试只在读者操作后运行。两条路径分别向隐藏元素派发 60 批、每批 64 个合成移动，另预热一批。它包含构造事件和更新样式的时间。离开、页面失焦、按 Escape、中途取消和清理失败均有检查。不要与实体显示器实验的输入计时混为一谈。另提供 [Android WebView](../tests/mobile-web/android/README.md) 及 [iOS WKWebView](../tests/mobile-web/ios/README.md) 的系统触控复验。

[性能基准](../vendor/performance.json)及[两小时对照实验](../vendor/soak.json)与库仓原始数据逐字节一致。浏览器从性能页下载后复核对应的 SHA-256。核对时间轴时，每种语言都用键盘依次选择 25 个样本，读数按相同区域设置与原始字节数对照。两条曲线以预热后的驻留起点为基准，每个时间点表达强制回收后的 JS 堆差值。更多边界和方法见[库仓测量说明](https://github.com/RunWorldZBL/better-drag/blob/bbc750a49a5e5b1abfa0b5c9f56e50921c086c50/docs/performance.md)。

通过两端预览测试时额外设置 `PREVIEW_TEST_LAN` 为本机私网地址，再运行 `./tools/dev exec node --test tools/test-preview-pair.mjs`。10 项均通过，包含占用端口时的清理，以及两端校验失败保留原版本。

### dev.4 的数据来源

dev.4 的十语报告把松手和移动分列，装卸时间使用四轮中位数。基线保留[原版 dev.3 的统计](https://github.com/RunWorldZBL/better-drag/blob/d137f3b7ad88811d8c305665723cc8940c6c00f7/docs/performance.md)。[dev.4 的安装包](https://github.com/RunWorldZBL/better-drag/blob/bbc750a49a5e5b1abfa0b5c9f56e50921c086c50/publish.json)与[实际测量提交](https://github.com/RunWorldZBL/better-drag/blob/26f545c4ae2a96da646c486cb78a448e5ad3a916/publish.json)的包源码、版本定义及锁文件一致。安装包 SHA-256 为 `d9c145a5e55d02d48e48a4374460099da4ff3e678373ac595dcd1fe91c851775`。

[模拟器标记](../src/content/simulator-checks.json)同时匹配版本与安装包摘要。两端在测量提交的源码上复验拖动、复位、捏合与旋转。对应候选包与官网包逐文件比对，除中英文 README 中的提交信息外，运行时、类型与清单未变。完整设备记录另见[库仓核验](https://github.com/RunWorldZBL/better-drag/blob/bbc750a49a5e5b1abfa0b5c9f56e50921c086c50/docs/verification.md)。

### 从原始事件核对界面

执行 `./tools/dev build` 后，可用 `./tools/dev exec node tools/verify-report-values.mjs` 独立复算。它读取与版本清单摘要匹配的[移动](../vendor/scale.json)、[松手](../vendor/release-cost.json)、[实屏](../vendor/display.json)和[同任务对照](../vendor/comparison.json)原件，使用最近秩计算百分位，取四轮中间两数的平均作为装卸中位数。校验程序不读取图表摘要。

在 390 × 844 的 Chrome 触摸视口，每种语言核对 380 个可见读数，合计 3,800 个。逐项操作规模、P50 / P95 / P99、绑定阶段和任务选择器。在每个刷新率下分别选择五种指标，检查只显示对应的表头和数值列。仅检查隐藏表格里的文本可能漏掉切换失效。

## 移动浏览器

- [iOS WKWebView](../tests/mobile-web/ios/README.md) 使用专用模拟器上的 XCUITest，验证斜向自由拖动、空白区滚动、连续和分段交接、看板把手、双指缩放和旋转。
- [Android 系统 WebView](../tests/mobile-web/android/README.md) 使用模拟器的触控输入，验证斜向自由拖动、页面与列表滚动、多选跨列及双指变换。Android 14 上的旧版 WebView 支持触摸，但未匹配粗指针媒体查询。示例改为根据实际把手状态显示提示。
- 两套测试都访问构建出的站点。它们和桌面浏览器模拟触摸、React Native 示例是不同的运行路径。只记录相应平台和引擎实测过的行为。早期版本同时启动多套模拟器时，Android 曾有一次调试协议超时，保持脚本和产物不变重跑通过。dev.4 的三套测试首次均通过。

2026-12-27 使用[五版官网提交 ecf9791](https://github.com/RunWorldZBL/better-drag-docs/commit/ecf9791f8691343c8a1106810a4be1ca9ad176bf)的冻结成品，完整站点含 12,003 个文件，SHA-256 为 `d4972a56e264591fc899f6ac80574d2f92fa32a9b4d2ffe8985e9a1ad2851b16`。开始和结束时重新计算目录摘要并核对已安装的库包。两套系统测试分别执行。

- iPhone 17 模拟器，iOS 27.0。9 项 WKWebView 测试通过。斜拖、面板交接、看板滚动与换列、缩放旋转和本机性能测试均有系统触摸记录。
- Android API 34 模拟器，WebView 113.0.5672.136。系统输入、性能页和视觉三套测试通过。拖动手柄时页面未滚动，空白处滚动可用。双指操作得到约 170% 和 28°，视口缩放保持为 1。
- 两端都以系统触摸运行、停止并重新开始本机测试。检查两列各 60 个样本，P95 不低于中位数，位置误差为 0。这些数据用来判断交互流程是否正确，未用模拟器时间估算手机性能。

首次简中看板截图偏浅，可能截在演示区淡入期间。原图没有帧时间记录，无法确认具体原因。[Android 视觉检查](../tests/mobile-web/android/visual.mjs)改为在原等待时间内确认演示区及祖先完整显示、字体加载完成、连续两次布局一致，再确认图标可触及并截屏。复测相同的网站文件，英文和简中各 6 个手柄的绿色通道最大、最小值之差均为 157，简中原截图为 96。这个数值只用来比较两次截图，不能替代可访问性对比度检查。

2026-12-27 使用 dev.3 的四版站点，站点 SHA-256 前缀为 `17f7f7e3`。iPhone 17 模拟器上 iOS 27.0 的 9 项 WKWebView 用例通过。Android 14 模拟器上 WebView 113 的性能、手势和视觉脚本均通过。两端都通过系统触摸开始、停止、重新开始并完成本机测试。原生和库各有 60 批有效样本，位置最大误差均为 0。模拟器读数只用于核对流程和结果的完整性。

另用 Chrome、Firefox 和 WebKit 的生产构建逐一检查十种语言，覆盖 320、390、820、1,000 和 1,440 像素宽度。150 组组合检查默认状态、最大规模、切换分位数、慢速布局任务和展开后的装卸与松手数据。切换到缺少当前章节的旧版前，入口会说明替代章节。Firefox 首次将同一路径的两次加载视为缓存复用，返回 304。把旧版入口和驻留直达入口分到不同的浏览器上下文后，三引擎均通过首次文档请求和内容检查。

2026-12-27 针对同一 dev.2 包，在版本说明拆分前的官网构建上另跑模拟器回归。iPhone 17 模拟器的 iOS 27.0 WKWebView 八项通过，斜拖移动 76 × −38 点，连续交接为 90 + 40，分段交接为 90 + 0，重新按下后移动 25 点。Android 14 WebView 113 上斜拖移动 64 × 32，列内滚动页面保持原位，双指变换约 1.70 倍、28.07°，页面缩放保持 1。模拟器的输入不能代替手机手感验收。

## 体积和可访问性

正式版 1.0.0 的 22 项首屏预算全部通过。390 × 844 冷启动下，繁中首页加载 227,204 B，预算为 222 KiB。十语性能页为 223,132 至 305,212 B。对比数据来自归档，首屏资源按当前页面复测。

dev.4 复核 Chrome 159、Firefox 162 和 WebKit 27.2，十种语言各用五档宽度，共 150 组。抽查切换规模、分位数、装卸阶段、慢速负载、字体放大和强制颜色。另跑 163 组站点布局和可访问性检查。移动尺寸下检查两个新版章节在各语言中的 100 个版本入口和提示，实际点击 20 次跳至旧版，均定位到有效页面。

22 项首屏预算保持不变。繁中首页实际加载 226,868 B，上限 222 KiB。十语性能页为 222,542 至 304,730 B，未预加载六份原始数据。使用[资源测试](../tools/test-resources.mjs)的 390 × 844 冷启动口径，文本按 gzip 级别 6 计算，二进制取原文件字节。

dev.3 的首轮构建中，繁中首页加载 227,733 字节，超出 222 KiB 的预算 405 字节。性能说明改为随页面加载，共用模块只导入前端需要的工件字段。复测降到 226,175 字节。十种语言的性能页为 219,884 至 302,212 字节。十项性能页和十二项原有预算均通过，六份原始样本在用户选择下载时才请求。

dev.2 加入版本说明后，繁中首页初始资源为 227,746 字节，超出 222 KiB 的预算 418 字节。六项说明随版本页加载，十语逐项比对未改变内容。拆分后降至 226,385 字节。该版合入加载占位和历史归档后实测 225,475 字节，12 项预算均通过。

[首屏资源预算](../tools/test-resources.mjs)在 390 × 844 的新浏览器上下文逐页加载，记录初始请求。文本按 gzip 6 估算，字体和图片计原始字节，不计 HTTP 头。覆盖首页、拖动参数、示例、自由拖动、看板和十种语言的性能页。具体上限以脚本为准。检查结果写入 `.artifacts/resource-budgets.json`。这些数值不能预测真实网络耗时。

图标随构建裁剪为 WOFF2 字体子集。示例源码按模块加载，安装包、离线运行文件及搜索索引留到用户请求时读取。浏览器自动检查用于发现特定路径的问题，不构成无障碍认证。

[字体检查](../tools/test-fonts.mjs)使用 Chromium 实际字形来源验证页面标题、正文、菜单、代码和示例，并检查首页不请求其他地区的字体。静态检查按语言核对预渲染文字，下载回归在离线页面和重建后的项目中检查字形。桌面 Windows 可使用同一套脚本，本轮未在 Windows 实机执行。浏览器缩放、抗锯齿、字重合成、主题和减少动画设置仍可能造成平台差别。

## React Native 类型边界

React Native 0.89.1 与 TypeScript 6.0.3 在只导入 peer 的独立程序中产生三条生成声明诊断。`AnimatedProps.d.ts` 的 TS2411、`VirtualizedList.d.ts` 的 TS2344、`ReactNativeDocument.d.ts` 的 TS2416。每条只允许在[指定文件](../tools/native-types.mjs)出现一次，所有示例的完整诊断必须与独立导入逐字相同。新增业务错误或声明错误会被[负例](../tools/test-native-types.mjs)拦截。上游修复后允许对应诊断消失。

九个原生下载组件另在独立 CLI 应用、iOS 27 模拟器及 Android API 34 模拟器验收。具体操作及限制见[复验方法](native-examples.md)。浏览器中的互动和原生设备上的运行分开记录。

## 已确认的验收范围

[真机验收单](https://github.com/RunWorldZBL/better-drag/blob/main/docs/device-acceptance.md)按示例列出了触控、屏幕阅读器和高刷新率设备的检查步骤。

十语内容已进行键、示例、结构和视口检查，未完成十种语言的母语逐句审校。桌面已验证实体显示器，维护者也反馈了手机拖动手感。手机高刷新率、触控板、压感笔、真机手势和 VoiceOver、TalkBack 朗读未逐设备、逐项实测。本仓的 [PR 检查](../.github/workflows/verify.yml)只读取仓库并运行验证。维护者确认接受上述验收范围。后续部署与 npm 发版仍按授权执行。
