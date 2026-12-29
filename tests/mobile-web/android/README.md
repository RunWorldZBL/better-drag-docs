# Android 系统 WebView 触摸回归

[测试入口](run.mjs)在 Android 模拟器中打开官网静态构建的英文实验室，使用默认参数，并单独核验看板的 `?gripOnly=true`。测试应用只有[一个 WebView](MainActivity.java)。程序不改页面、库或构建产物。

## 重跑

在官网仓库根目录执行。需要[项目工具链](../../../docs/environment.md)、已安装的仓库依赖、JDK 17、`zip`、Android SDK Platform 34 和 Build Tools 34.0.0。设置 `ANDROID_HOME`，将 JDK、`adb` 和 `emulator` 放进 `PATH`。准备 Android 14 的专用竖屏 AVD，名称以 `BetterDrag_` 或 `BetterDrag-` 开头。要求默认显示尺寸、可读多点触控轴及控制台的 `event send` 支持。

先运行 `./tools/dev build` 或使用完整静态站副本。构建测试应用只用本地工具，临时签名密钥在构建结束时删除。示例使用空闲的偶数控制台端口，请按本机专用 AVD 调整名称和端口。

```sh
sh tests/mobile-web/android/build.sh
emulator -avd BetterDrag_QC -port 5586 -read-only -no-window -no-audio \
  -no-snapshot -no-snapshot-save -cores 2 -gpu swiftshader_indirect
```

在另一终端等待该模拟器完成启动，确认名称后运行。最后一行只用于关闭本次启动的专用实例。

```sh
serial=emulator-5586
adb -s "$serial" emu avd name
adb -s "$serial" shell getprop sys.boot_completed  # 等到输出 1
node tests/mobile-web/android/run.mjs "$serial" dist
node tests/mobile-web/android/visual.mjs "$serial" dist
node tests/mobile-web/android/performance.mjs "$serial" dist
adb -s "$serial" emu kill
```

最后一个参数是站点根目录，默认 `dist`。并行构建时请传入独立副本。脚本核对 `versions.json` 中的最高版本记录和该版 `release.json`。仅在专用模拟器上安装测试包 `org.betterdrag.mobileweb`，遇到同名包会停止。Vite 预览只监听回环地址，ADB 为该实例分配临时端口。正常退出或断言失败时会关闭调试连接、移除端口转发、卸载测试包和关闭预览服务。截图、测试 APK 和编译中间文件保存在被忽略的 `.local/mobile-web-android/`，重跑会覆盖同名截图。

## 本机测试交互

[性能页用例](performance.mjs)可在专用模拟器上单独运行。进入 `en/performance/#local`，通过 Android 系统触控点开始、停止、再开始，从界面读取结果。检查原生与库各 60 个样本，耗时非负，帧间隔中位数为正，两项 P95 均不低于中位数，位置误差为 0。此项[验收](https://github.com/RunWorldZBL/better-drag-docs/issues/56)不比较绝对耗时或判定真机表现。

## 中英文显示回归

[显示测试](visual.mjs)可单独运行。它在英文和简体中文页面检查标题、触摸提示、角度读数、看板提示和首张卡片的文字及位置。通过 WebView 调试协议的 `CSS.getPlatformFontsForNode` 记录这些元素实际使用的字体，若出现系统字体则失败。五个工具按钮和六张卡片的手柄必须显示 SVG，不使用字符充当图标。依次点左旋、还原、右旋、还原，读数应为 −15°、0°、15°、0°。

每轮在 `.local/mobile-web-android/visual-*/` 保存四张截图。冷启动时 WebView 可能先报告字体就绪，屏幕仍为空白。测试会检查截图中每个图标区域的像素对比，等图标画出再点击。人工核对文字无缺字或截断、旋转方向正确、每个把手都有两列三行圆点。截图不做跨系统逐像素比较。

2026-12-27 在 Android 14、系统 WebView 113.0.5672.136 上复测 `1.0.0-dev.1`（库提交 `b0c2d2e`）。英文标题使用 BD Display，英文提示和卡片使用 BD Sans，简体汉字使用 BD SC，两种语言的角度读数均使用 BD Mono。十处抽检文字均由 Web 字体渲染。中英文工具按钮、六点手柄、角度变化及原有触摸回归均通过。

## 证据与边界

2026-12-27 在 Android 14 的专用 Pixel 6 模拟器（1080 × 2400、系统 WebView 113.0.5672.136）上，对[官网 7ad2314](https://github.com/RunWorldZBL/better-drag-docs/commit/7ad23143c3402f5a885ba17578d5a4a50d0c63aa)绑定的 `1.0.0-dev.2` 单独运行 `performance.mjs`。成功停止、重测并看到完整结果，两组样本均为 60，分位数符合上述条件，位置误差均为 0。检查了已停止和已完成截图。测试应用和专用临时实例已清理。

[驱动](webview.mjs)通过 WebView 调试协议打开实际路由、读取渲染后的 DOM 和样式、监听脚本异常。单指使用 Android 的 `input swipe` 和 `input tap`。双指由模拟器控制台向两个触点槽位发送按下、移动和抬起。屏幕坐标包含 WebView 实际偏移。手势不使用浏览器事件注入。

2026-12-26 在 Android 14 API 34、arm64、1080 × 2400、系统 WebView 113.0.5672.136 验证了 `1.0.0-dev.1`（库提交 `b0c2d2e`）。以下位移以 CSS 像素计。

| 操作       | 观察与断言                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 自由斜拖   | 握柄中心移动 64 × 32，读数同步，页面不滚动。在空白区域上滑后页面滚动约 170，坐标读数不变。                                     |
| 看板滚动   | 从右列逐一移入两张卡片，两列卡片数变为 6 和 0。滑动左列卡片标题，列表滚动 43.43，页面保持在顶部，卡片顺序不变。                |
| 多选与手柄 | 勾选两张卡片，拖其中一个手柄到空列。两张卡片按原顺序转移，两列卡片数回到 4 和 2，操作提示随手柄隐藏。                          |
| 固定手柄   | 两列未溢出时仍显示提示。滑标题不改变两列，拖手柄则移入一张卡片。                                                               |
| 双指变换   | 两指相对中心的偏移量从 ±(40, 0) 变为 ±(60, 32)。海报渲染矩阵显示缩放 1.70 倍、顺时针 28.07°，读数 170% / 28°，视口缩放仍为 1。 |

这台模拟器报告 5 个触点，`(any-pointer: coarse)` 为假。修复前的站点样式 `style-hUDBsr8i.css` 下，6 个手柄出现时操作提示仍隐藏，回归断言失败。修复后的站点样式 `style-LEBgPFL6.css` 下，溢出和固定手柄两种情况都显示了操作提示。两份站点绑定相同的库版本。

结果限于上述模拟器、WebView 和三个示例。真机手感、其他浏览器与系统版本、TalkBack 朗读和帧率尚未验证。[React Native 下载示例](../../../docs/native-examples.md)另行测试。
