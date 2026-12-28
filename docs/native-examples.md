# 验证官网的 React Native 下载示例

官网的 React Native 下载包提供可放进现有应用的 `App.tsx`、本地依赖包和版本说明。以下检查使用一个独立的 React Native CLI 工程，按下载包的版本装依赖，并在同一个原生应用内切换九个示例。每个组件都直接来自其 ZIP。

## 重现渲染与打包检查

在官网仓库根目录使用项目指定的 Node 和 npm，安装仓库依赖并准备 Chrome。首次生成工程时需要访问 npm。可复用名称为 `BetterDragNative`、使用 npm 且带 `package-lock.json` 的干净 CLI 模板。

```sh
node tools/prepare-examples.mjs
mkdir -p .local/verify-native
(
  cd .local/verify-native
  npm exec --yes --package=@react-native-community/cli@21.1.2 -- \
    rnc-cli init BetterDragNative --version 0.89.1 --pm npm \
    --install-pods false --skip-git-init
)
node tools/verify-native.mjs .local/verify-native/BetterDragNative
```

[核验脚本](../tools/verify-native.mjs) 启动仅监听回环地址的 Vite 服务，在 Chrome 中调用官网的 `archive` 下载生成逻辑。使用英文和每个示例的默认参数，逐包校验 tgz 的 SHA-256。验证程序比较所有示例的依赖声明，使用其中一份相同的 tgz 执行 npm 安装，并对照 `package-lock.json` 校验本地文件来源及 SHA-512。

[测试入口和用例](../tests/export-native/) 在独立工程里运行。TypeScript 使用 ZIP 中的编译配置检查全部组件。Jest 用 React Native 预设、匹配 React 版本的测试渲染器和实际安装的 Better Drag 模块挂载各组件、送入响应事件并卸载。Metro 分别生成 Android 和 iOS 的生产模式 JavaScript 包。每份源映射都必须包含九个下载组件，库的入口必须指向核验工程内通过 npm 安装的文件。

结果写入 `.local/verify-native/<SHA-256 前 16 位>/`。可通过 `NATIVE_NPM_CACHE` 指定可复用的 npm 缓存。Jest 将安装包中的 ESM 一并交给 Babel 转译，该配置只用于测试。

## Android 模拟器交互

准备 JDK 17、模板所需的 Android SDK 和 NDK、ADB 以及一台名称以 `BetterDrag_` 或 `BetterDrag-` 开头的专用竖屏模拟器。使用默认屏幕尺寸，要求能读取 RGBA 屏幕数据和多点触控轴，并支持模拟器控制台的 `event send`。默认目标架构是 `arm64-v8a`，可用 `BETTER_DRAG_ABI` 指定目标。

```sh
node tools/verify-native.mjs .local/verify-native/BetterDragNative --android
node tools/verify-native-android.mjs emulator-5586
```

将示例端口换成专用模拟器的实际序列号。检查脚本使用模板的测试签名，安装并重新启动 `com.betterdragnative`。它按页面标题核对入口，向系统发送触摸事件，读取屏幕上蓝色方块的质心、面积和朝向，并在结果目录保存九张截图。双指变换用面积比的平方根估计缩放倍率，以方块的四阶复矩估计方向变化。该角度估算只适用于本次小于 45° 的方块旋转。

## iOS 模拟器交互

准备 Xcode、CocoaPods 及一台名称以 `BetterDrag-` 或 `BetterDrag_` 开头的专用 iOS 模拟器。先完成本页的渲染与打包检查。iOS 核验复用库仓中可运行 `NativeSmoke` 的临时工程，原生外壳及 Pods 来自该工程。若首次创建，请在库仓按 [React Native 模拟器说明](https://github.com/RunWorldZBL/better-drag/blob/e9de5e3/docs/native.md) 准备。以下命令假设两仓同级，`sim` 为这台专用模拟器的标识。

```sh
xcrun simctl boot "$sim"
# 如需生成首次使用的临时外壳和 UI 测试目标
(cd ../better-drag && node tools/native.mjs ios "$sim")
node tools/verify-native-ios.mjs ../better-drag/.local/native/BetterDragNative "$sim"
xcrun simctl shutdown "$sim"
```

[检查脚本](../tools/verify-native-ios.mjs) 临时替换隔离工程中的 UI 测试及窗口初始化代码，运行结束后恢复两处文件。请勿同时在该临时工程中运行其他任务。Xcode 使用模拟器 SDK，关闭签名与测试并行，Xcode 和 Metro 各限两个工作进程。打包时将 JavaScript 工程根目录指向官网核验工程。脚本检查 Hermes 源映射中的九个组件和实际执行的库模块，逐一比对文件路径和源码内容。

[触摸测试](../tests/export-native/ios-gallery.swift) 逐页切换入口、拖动、捏合、旋转、点击及长按。仅在辅助动作测试中，临时外壳显示[两个测试按钮](../tests/export-native/ios-actions.swift)，通过 UIKit 向具有可调整特征的原生视图发送增加和减少动作。断言读取屏幕上可访问视图的位置。双指检查从 XCUITest 截图核对面积及方向变化，方块朝向以 90° 为周期，不能据此推断连续旋转的完整角度。测试结果包和导出的截图保存在本页前述结果目录中。

## 2026-12-28 · npm 1.0.0

本轮使用[库 v1.0.0](https://github.com/RunWorldZBL/better-drag/tree/v1.0.0) 的[正式包](https://registry.npmjs.org/better-drag/-/better-drag-1.0.0.tgz)，SHA-256 为 `e450ee0bdd4485d7fa2dc14521d57f8485f8077e8950fa7e821023030510ca3e`。从[官网模板](https://github.com/RunWorldZBL/better-drag-docs/commit/8e589674329c881180faddce532139c5790a87d2)生成九份英文默认配置 ZIP，逐项核对 63 个成员。每份独立离线安装、复核 96 个包文件并按原配置检查类型，均通过。另用 React Native 0.89.1、React 19.3.1 和 TypeScript 6.0.3 的共享工程逐一运行九个入口。

### 首次布局与输入

六个有边界的示例曾用手柄自身宽度作为容器初值，导致测量前的横向范围为零。回放位移 (40, 20) 时只保留了纵向 20。第一轮修正为等到布局报告正宽才显示手柄。六次 Android 冷启动中两次在触摸前没有手柄，其中一次连续取样五秒仍未出现。

最终模板在挂载时读取容器的实际宽度，也监听后续的 `onLayout`。即使首个通知没有到达，也能使用正宽测量值。收到布局通知后以该值为准，明确的零宽不会被迟到的测量覆盖。两条路径都没有正宽时不接受拖动。约束取自容器，嵌入窄屏面板时也不用屏幕宽度猜测可用空间。

保持 npm 包不变，只有六份 ZIP 中的 `App.tsx` 发生变化。[消费测试](../tests/export-native/consumer.test.tsx)在第一轮模板上 8 项失败、9 项通过，最终模板 17 项全部通过。另用未布局、零宽、宽度 360 三种输入验证六个示例，共 18 项通过。

### 双端模拟器

- iPhone 17 模拟器、iOS 27.0。4 项 XCUITest 全部通过。自由与受控拖动各移动 76 × 38 点，限制水平时为 76 × 0，网格吸附为 80 × 40。三者反向拖回和辅助增减均回到原位。双指捏合、旋转和重新挂载复位已检查。
- Android API 34 模拟器。首次运行九个入口通过，自由与受控拖动各移动 170 × 81 像素，限制水平时为 170 × 0，吸附为 210 × 105。三者反向拖回偏差为零。双指缩放约 1.70 倍，旋转约 28.1°，重新挂载后恢复初值。
- 两端的 Release 构建和源码映射都已检查，受测模块与各自的 ZIP 和 npm 包文件一致。这里的复位指反向拖回或重新挂载。模拟器辅助操作不代表读屏软件实际朗读。

### Android 冷启动记录

同一 APK 用原有的 900 毫秒启动等待，在六次独立开机的模拟器中各测一次首拖。第一轮还包括全部九个入口。第 1、2、4、5 轮均移动 170 × 81 像素。第 3、6 轮只测到 0 × −1 像素，保留为失败。六轮都出现了手柄。

第 6 轮的系统输入记录显示松手点已达到目标，随后应用窗口在取样前销毁并重建。Android 14 把[重建原因写成十六进制](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-14.0.0_r1/services/core/java/com/android/server/wm/ActivityRecord.java#L9112-L9118)，此次的 `80000000` 表示[资源路径变化](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-14.0.0_r1/core/java/android/content/pm/ActivityInfo.java#L915)。新页面的初始位置无法用来推断前一页面的拖动结果。第 4、5 轮无重建事件，第 3 轮没有同等系统记录，原因未定。

另在同一个已启动的模拟器上以同一 APK 做七轮独立应用启动。四轮沿用原流程，一轮选受控拖动，一轮直接触摸默认手柄，一轮把应用启动等待改为五秒。七轮的首次位移均为 170 × 81 像素。每轮只测一次首拖，均未记录到页面重建。这组结果和前述六次重新开机分别统计。

为分开验证开机阶段与应用启动阶段，复验时可先用 `adb -s emulator-5554 shell cat /proc/uptime` 查看专用模拟器的开机时长。另组实验先等设备运行满 60 秒再安装同一 APK，保留应用启动等待 900 毫秒和原位移断言。60 秒只用于这组对照。应用代码没有增加启动延迟。遇到重建时，保留失败截图、触点终点、应用生命周期和最终窗口记录。追加样本单独登记在[官网验收工单](https://github.com/RunWorldZBL/better-drag-docs/issues/1)，不覆盖初测。

### 如何区分窗口重建与位移不足

[后续排查的复验步骤、35 次分组与事件时间线](https://github.com/RunWorldZBL/better-drag/issues/73#issuecomment-8136847609)使用相同的 1.0.0 安装包和九份示例。重新构建 APK 时换了临时测试签名，应用实际执行的 Hermes 字节码与原轮次 SHA-256 相同。每轮只拖一次，在松手后立即请求一帧，并保留原始 1,200 毫秒的末帧检查。

| Android API 34 对照 | 观察 |
| --- | --- |
| 原示例重新开机 8 次 | 8 次首拖达到目标。3 次窗口在拖动前已经重建，重建后方块的初始画面与原第 3 轮末帧逐像素相同。 |
| 原示例在松手后触发资源变化 | 两次均先移动 170 × 81 像素，随后系统记录到重建，末帧读到 0 × −1。两次末帧 PNG 均和第 3 轮一致。 |
| 诊断工程使用 Better Drag 或直接使用 React Native 响应事件 | 在松手后约 270 或 450 毫秒主动重建 Activity，两种实现各三次都先移动，随后返回初始画面。没有重建的对照组保持位移。 |

在附有回调记录的资源变化实验中，`onRelease` 和 `onSettled` 已返回等效的 170 × 81 像素，`commit` 为真。旧页面销毁后，新示例从默认位置挂载。若产品需要在重建后恢复位置，可在 `onSettled` 确认提交时由宿主保存 `position`，重新创建组件时传回 `options.position`。保存位置的状态应能跨越对应的[系统重建](https://developer.android.com/guide/topics/resources/runtime-changes)。受控实验能复现第 3 轮的现象，无法补回当时缺失的日志。

[验收脚本](../tools/verify-native-android.mjs)在取样前后读取 `dumpsys window displays` 的当前焦点，只在同一个示例窗口内比较位移和变换。窗口变化时报告 `Android window changed` 和两帧差值，无法确认唯一窗口时报告 `window unavailable`。两种情况都使本轮失败，需检查窗口生命周期。同一窗口的位移不足仍由原断言拦截。脚本不自动重试，不上传或保存系统窗口清单。

## 2026-12-27 · dev.4

基于[五版私有站点](https://github.com/RunWorldZBL/better-drag-docs/commit/ecf9791f8691343c8a1106810a4be1ca9ad176bf)和[库 bbc750a](https://github.com/RunWorldZBL/better-drag/commit/bbc750a49a5e5b1abfa0b5c9f56e50921c086c50)。Chrome 从冻结页面实际下载九份默认英文示例，逐一核对 63 个 ZIP 成员。每份解压到独立空目录，使用存有依赖的 npm 缓存离线安装。核对安装清单、模块解析与本地库包的 96 个文件，再检查各自的原始 tsconfig。九份均通过。

在另一个共享消费工程运行九个组件。React Native 0.89.1、React 19.3.1、TypeScript 6.0.3。两套类型检查、9 项 Jest、iOS 和 Android 的 Metro 与 Release 构建通过。通过源码映射核对各组件和安装后的模块。Android APK 包含的 Hermes 字节码与构建输出一致，iOS 应用中的字节码与独立重编的结果一致。

- iPhone 17 模拟器，iOS 27.0。辅助增减、拖动、手势识别和双指变换共 4 项 XCUITest 通过，无跳过。辅助增减检查目标响应，不判断 VoiceOver 实际朗读。
- Android API 34 模拟器。九个入口通过。自由拖动和受控拖动均移动 170 × 81 像素，水平限制为 170 × 0，网格吸附为 210 × 105，双指放大至约 1.70 倍并旋转约 28.1°。
- 两端按顺序测试，保留截图和构建证据。独立安装和类型检查覆盖每个 ZIP，原生交互通过同一个消费工程执行，未覆盖全部参数组合或实体设备。

## 2026-12-27 · dev.3

从[官网构建](https://github.com/RunWorldZBL/better-drag-docs/commit/9971e643256dd4fd6718a61508863e411f048511)的离线页面下载九个使用英文默认值的 React Native 项目。对照独立执行打包逻辑生成的 ZIP，逐一核对 63 个文件。[库 d137f3b](https://github.com/RunWorldZBL/better-drag/commit/d137f3b7ad88811d8c305665723cc8940c6c00f7) 的安装包 SHA-256 为 `84f5e220693a1bb7180a7f7dc583d1e4f13833be3aa73c0c07472d453e82bfb1`。

使用 React Native 0.89.1、React 和测试渲染器 19.3.1。独立消费工程通过类型检查、9 项渲染测试和两端的 Release 构建。两份 Metro 映射各验证九个组件和 16 个库模块，Hermes 映射核对九个组件及有执行映射的 13 个库模块。APK 内嵌字节码与构建结果相同，iOS 应用中的字节码与独立重编结果相同。

- iPhone 17 模拟器、iOS 27.0 的 4 项 XCUITest 覆盖九个入口。自由与受控拖动各移动 76 × 38 点，水平限制为 76 × 0，网格吸附为 80 × 40，辅助操作增减后回到原位。
- Android API 34 模拟器的九项操作均通过。自由与受控拖动各移动 170 × 81 像素，水平限制为 170 × 0，网格吸附为 210 × 105，双指变换约为 1.70 倍和 28.1°。

两个模拟器分开执行，本轮均首次通过。九个入口使用同一个消费工程，未覆盖全部参数组合、真实设备、完整运动曲线或读屏软件的实际朗读。

## 2026-12-27 · dev.2

使用 [dev.2 工件](../archives/1.0.0-dev.2.json) 的英文默认值，从九份下载包取出组件，装入一个独立的 React Native 0.89.1、React 19.3.1 CLI 应用。核对九份 ZIP 中的库包，渲染测试 9/9、双端 Metro、Hermes 和 Android Release 构建均通过。模拟器使用拆分版本页文案前的下载内容，本次拆分保留全部 60 条原文。

- iOS 27.0、iPhone 17 模拟器。4 项 XCUITest 覆盖 9 个入口。自由与受控拖动均移动 76 × 38 点，水平限制为 76 × 0，网格吸附为 80 × 40。辅助动作增减后回到原位。
- Android API 34、arm64 模拟器。首次启动未读到示例列表，在手势断言前停止，原因未确定。错开其他模拟器并等待系统就绪后，同一 APK 和原脚本的九项检查通过。自由与受控均移动 170 × 81 像素，水平限制为 170 × 0，吸附为 210 × 105，双指缩放约 1.70 倍、旋转约 28.1°。

本次没有为每个组件创建单独的原生工程。未覆盖所有参数组合、完整运动曲线、物理设备和读屏实际朗读。

## 2026-12-26 · dev.1

2026-12-26 使用库版本 `1.0.0-dev.1`、提交 [b0c2d2e](https://github.com/RunWorldZBL/better-drag/commit/b0c2d2e988724a920f74725a5bc682a4494a9f49)，tgz 的 SHA-256 为 `728d04fdb28c04f231a27bd5f4d5dbd84af3b5405ac6212752644f775f08f3d8`。React 和测试渲染器均为 19.3.1，React Native 为 0.89.1。九个组件均通过渲染及双平台 Metro 打包。Android 34 Google APIs arm64 模拟器的屏幕为 1080 × 2400 像素。

| 入口 | Android 检查 |
| --- | --- |
| free、controlled | 实际移动 169 × 80 像素，两种绘制方式一致 |
| inertia、bounce | 本轮位移分别为 214 × 102 和 212 × 101 像素，未测量完整运动曲线 |
| snap | 横向两格、纵向一格，移动 210 × 105 像素 |
| axis | 对角线拖动后只移动水平方向 |
| multi | 拖动第一个独立方块，移动 58 × 81 像素 |
| transform | 两个触点同时缩放和旋转，实测 1.70 倍、顺时针 28.1° |
| recognizers | 点击后界面显示 tap 结束 |

iOS 27.0 使用 iPhone 17 模拟器。四项 XCUITest 全部通过，覆盖九个入口。

| 入口 | iOS 检查 |
| --- | --- |
| free、controlled | 触摸移动 76 × 38 点。辅助动作增加 10 点，减少后回到原位 |
| inertia、bounce | 拖动并检查可见位移，未测量完整运动曲线 |
| snap | 拖动后吸附至 80 × 40 点。辅助动作增加 40 点，减少后回到原位 |
| axis | 对角线手势只产生横向 76 点位移 |
| multi | 依次移动两个方块，分别确认另一个保持位置 |
| transform | 双指捏合后屏幕方块约放大 3 倍，旋转后朝向发生变化 |
| recognizers | 点击和长按分别显示 tap 和 longPress 结束 |

逐项比对两个平台的 Metro 源映射，九份 `App.tsx` 和 16 个库模块与各自 ZIP 和已安装源码一致。Android 还比对了 APK 内的 Hermes 字节码，iOS 通过构建产物的 Hermes 源映射复核打包来源。上一个开发版的[记录](https://github.com/RunWorldZBL/better-drag-docs/blob/08749a2/docs/native-examples.md)单独保留。

本轮没有在物理设备运行下载组件，没有检验屏幕阅读器实际朗读、所有非默认参数或九个独立安装工程。
