# iOS 模拟器里的官网触摸测试

在官网仓库根目录使用[项目工具链](../../../docs/environment.md)，准备 Xcode、iPhone 17 设备类型、iOS 27.0 运行时，以及能加载 `xcodeproj` 的 Ruby。先生成完整静态站，或直接使用已有构建。

```sh
./tools/dev build
```

如使用 Homebrew 的 CocoaPods 和 Ruby，在以下命令前设置 `export GEM_HOME="$(brew --prefix cocoapods)/libexec"` 和 `export BETTER_DRAG_RUBY="$(brew --prefix ruby)/bin/ruby"`。

```sh
node tests/mobile-web/ios/run.mjs dist
```

单独验证[性能页本机测试](https://github.com/RunWorldZBL/better-drag-docs/issues/56)时运行 `node tests/mobile-web/ios/run.mjs dist --performance`。默认执行完整套件，包含性能页用例。

第一个参数是站点根目录，省略时读取已有的 `.local/mobile-web-ios/site`。并行构建时请传入独立副本。脚本核对版本元数据和库压缩包 SHA-256，只在 `127.0.0.1` 提供静态文件。每次创建独立的 `.local/mobile-web-ios/run-*/` 工作目录和一台临时的 `BetterDrag-Web-` 模拟器，使用两个构建任务，关闭签名和并行测试，结束时关闭服务并删除本次创建的模拟器。用 Xcode 打开命令输出的 `.xcresult` 可查看测试记录和截图。

[WKWebView 外壳](Host.swift)直接加载英文和简体中文参数实验室页面及英文性能页。[XCUITest](Smoke.swift)发送系统触摸，从页面的辅助功能树读取控件位置和文字，不注入脚本。

- 进入 `en/performance/#local`，点开始、停止、重新开始。完成后从辅助功能树读取原生与库两列数据，各 60 个样本，耗时非负，帧间隔中位数为正，两项 P95 均不低于中位数，位置误差为 0。模拟器不用于比较绝对耗时或判定真机表现。
- 斜拖把手时页面不滚动，在空白处上划时页面可滚动，把手相对页面不动。
- 同样上拖 130 点，面板移动 90 点。连续模式将余下 40 点传给内容，分段模式在下一次上拖 25 点后才移动内容。
- 中英文看板固定把手时检查滚动提示。拖卡片正文不换列，拖左侧把手可换列并显示 Moved 或“已移动”。
- 中英文变换页检查触摸提示和五个工具按钮的可访问名称。点左旋、还原、右旋、还原后，读数依次为 −15°、0°、15°、0°。
- 捏合放大至配置上限 150%，继续旋转后检查页面角度变化。系统送达的双指轨迹可能偏离 XCUITest 请求值。

人工核对 `en-controls`、`zh-CN-controls` 和两种语言的 `*-board-start` 截图。检查文字是否缺字或截断、旋转和复位图标是否清楚、卡片左侧是否有两列三行圆点。XCUITest 不读取逐字使用的字体名称。本组覆盖 iOS 模拟器的 WKWebView。未验证独立 Safari、真机、VoiceOver 朗读或系统滚动视图之间的手势交接。

## 验证记录

2026-12-27 在 iPhone 17 模拟器的 iOS 27.0（24A434）上，对[官网 7ad2314](https://github.com/RunWorldZBL/better-drag-docs/commit/7ad23143c3402f5a885ba17578d5a4a50d0c63aa)绑定的 `1.0.0-dev.2` 单独运行 `--performance`。系统触摸停止后显示已停止，重测完成，辅助功能树中两列均为 60 个样本，分位数符合上述条件，位置误差均为 0。检查了停止、完成和滚动后表格的截图。

2026-12-27 在 iPhone 17 模拟器、iOS 27.0（24A434）复验 `1.0.0-dev.1`，库提交 `b0c2d2e`。8 项 XCUITest 全部通过，未跳过用例。中英文页面的五个工具按钮可点，旋转和还原的角度读数符合预期。两种语言都能拖动六点手柄换列。人工检查变换和看板截图，未见缺字或图标空白。

2026-12-26 在 iPhone 17 模拟器、iOS 27.0（24A434）复验 `1.0.0-dev.1`，库提交 `b0c2d2e`。5 项 XCUITest 全部通过，未跳过用例。斜拖移动 76 × −38 点，空白处滑动页面 80 点。面板两种模式得到上面的 90、40、25 点分配。拖正文未换列，拖把手横移约 183 点后换列。捏合后显示 150%、−4°，旋转后为 142%、48°。数值记录本轮系统生成的轨迹，交互断言使用容差。
