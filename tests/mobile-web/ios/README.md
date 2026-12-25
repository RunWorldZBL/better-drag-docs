# iOS 模拟器里的官网触摸测试

在官网仓库根目录使用[项目工具链](../../../docs/environment.md)，准备 Xcode、iPhone 17 设备类型、iOS 27.0 运行时，以及能加载 `xcodeproj` 的 Ruby。先将完整的生产构建复制到专用目录。已有副本可直接复测，换构建时请先移走旧副本，避免混入旧资源。

```sh
./tools/dev build
mkdir -p .local/mobile-web-ios
test ! -e .local/mobile-web-ios/site && cp -R dist .local/mobile-web-ios/site
```

如使用 Homebrew 的 CocoaPods 和 Ruby，在以下命令前设置 `export GEM_HOME="$(brew --prefix cocoapods)/libexec"` 和 `export BETTER_DRAG_RUBY="$(brew --prefix ruby)/bin/ruby"`。

```sh
node tests/mobile-web/ios/run.mjs
```

脚本核对副本的版本元数据和库压缩包 SHA-256，只在 `127.0.0.1` 提供静态文件。每次创建一台临时的 `BetterDrag-Web-` 模拟器，使用两个构建任务，关闭签名和并行测试，结束时关闭服务并删除本次创建的模拟器。请勿在同一目录并发执行。用 Xcode 打开命令输出的 `.xcresult` 可查看测试记录和截图。

[WKWebView 外壳](Host.swift)直接加载英文参数实验室页面。[XCUITest](Smoke.swift)发送系统触摸，从页面的辅助功能树读取控件位置和文字，不注入脚本。

- 斜拖把手时页面不滚动，在空白处上划时页面可滚动，把手相对页面不动。
- 同样上拖 130 点，面板移动 90 点。连续模式将余下 40 点传给内容，分段模式在下一次上拖 25 点后才移动内容。
- 固定把手时检查滚动提示。拖卡片正文不换列，拖左侧把手可换列并显示 Moved。
- 捏合放大至配置上限 150%，继续旋转后检查页面角度变化。系统送达的双指轨迹可能偏离 XCUITest 请求值。

本组覆盖 iOS 模拟器的 WKWebView。未验证独立 Safari、真机、VoiceOver 朗读或系统滚动视图之间的手势交接。

## 本次记录

2026-12-26 在 iPhone 17 模拟器、iOS 27.0（24A434）复验 `1.0.0-dev.1`，库提交 `b0c2d2e`。5 项 XCUITest 全部通过，未跳过用例。斜拖移动 76 × −38 点，空白处滑动页面 80 点。面板两种模式得到上面的 90、40、25 点分配。拖正文未换列，拖把手横移约 183 点后换列。捏合后显示 150%、−4°，旋转后为 142%、48°。数值记录本轮系统生成的轨迹，交互断言使用容差。
