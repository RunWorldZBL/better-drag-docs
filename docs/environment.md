# 本地开发环境

在仓库根目录执行命令。基础检查需要 Git、Node.js 24.21.0（含 npm）和 pnpm 10.33.1。版本分别由 `.nvmrc`、`package.json` 的 `packageManager` 指定。首次使用 Corepack 下载指定的 pnpm、首次安装依赖时通常需要联网。

## macOS 和 Linux

已安装 nvm 的开发者可在交互式终端运行一次 `nvm install`，它会读取 `.nvmrc`。也可以自行安装指定版本的 Node.js 并加入 PATH。随后运行：

```sh
./tools/dev doctor
./tools/dev install --frozen-lockfile
./tools/dev check
```

`tools/dev` 优先使用 `$NVM_DIR` 或 `$HOME/.nvm` 中的指定 Node.js，再检查 PATH。它通过 Corepack 调用 pnpm，缺少 Corepack 时可使用 PATH 中的同版本 pnpm。所有路径调整只作用于当前命令及其子进程，脚本不会修改 shell 配置。

## Windows PowerShell

安装 Git 和指定版本的 Node.js，重新打开终端。如果 `corepack.cmd` 不可用，请把同版本的 pnpm 加入 PATH，并将以下命令中的 `corepack.cmd pnpm` 替换为 `pnpm.cmd`。在 WSL 内使用上面的 Linux 步骤。

```powershell
node --version
npm.cmd --version
corepack.cmd pnpm --silent run doctor
corepack.cmd pnpm install --frozen-lockfile
corepack.cmd pnpm check
```

pnpm 自带同名的 `doctor` 命令。直接使用 pnpm 时请写 `pnpm run doctor`，以运行仓库的环境检查。

## 验证非登录环境

在 macOS 或 Linux 上，已使用 nvm 默认安装目录且 Corepack 已缓存对应 pnpm 时，可以用最小环境复查。首条命令应输出 `10.33.1`，第二条应报告四项基础检查通过。

```sh
env -i HOME="$HOME" PATH=/usr/bin:/bin COREPACK_ENABLE_NETWORK=0 ./tools/dev --version
env -i HOME="$HOME" PATH=/usr/bin:/bin COREPACK_ENABLE_NETWORK=0 ./tools/dev doctor
```

`doctor` 仅使用 Node.js 标准库。基础检查失败会返回非零退出码。GitHub CLI、浏览器、原生开发工具均为可选项。检查只识别常见安装位置和版本，不验证 GitHub 登录、浏览器自动化、设备连接或原生构建。

## 原生平台排查

- **Android** 需要时准备 JDK 17 和 Android SDK。脚本保留已有的 `JAVA_HOME` 和 `ANDROID_HOME`。未设置时会查找 Homebrew 或 Linux 常见目录中的 JDK 17，并依次检查 `ANDROID_SDK_ROOT`、`$HOME/Library/Android/sdk` 和 `$HOME/Android/Sdk`。自定义安装或 Windows 环境请手动设置这两个主目录，并将 JDK 的 `bin`、SDK 的 `platform-tools` 和 `emulator` 加入 PATH。
- **macOS** 上 Homebrew 安装的 JDK 可能未注册到系统。若 `/usr/libexec/java_home -V` 查不到 Java，先查看 `./tools/dev doctor` 报告的 Java 和 javac 版本。另装的 `sdkmanager` 也可能指向不同的 SDK，查看组件时请显式指定 SDK 根目录。
- **iOS** 需要 macOS、完整 Xcode 和对应模拟器运行时。模拟器 SDK 版本与已安装运行时版本可以不同。

以下查询命令只列出组件和设备，不启动模拟器。

```sh
# 在已设置 ANDROID_HOME 的 macOS 或 Linux 终端中
sdkmanager --sdk_root="$ANDROID_HOME" --list_installed
"$ANDROID_HOME/emulator/emulator" -list-avds

# 仅 macOS
xcrun simctl list runtimes
xcrun simctl list devices available
```

## 浏览器和静态站点

基础构建与类型检查用 `./tools/dev check`。全量 `./tools/dev check:all` 还需要本机 Chrome。开发站和预览站默认仅绑定本机。下列命令安装与锁文件匹配的 Firefox 和 WebKit 到工程缓存，并把三引擎都设为必测。

```sh
export PLAYWRIGHT_BROWSERS_PATH="$PWD/node_modules/.cache/browsers"
node node_modules/playwright-core/cli.js install --no-remove firefox webkit
REQUIRE_ALL_BROWSERS=1 ./tools/dev check:all
./tools/dev preview
```

未安装可选引擎时，生产站测试会逐一提示跳过。Linux 如需安装浏览器系统依赖，可在专用的 CI 运行环境中使用 Playwright CLI 的 `install --with-deps`。本机执行时先了解系统改动及权限要求。

构建输出为 `dist/`。需要支持目录的 `index.html`、根目录的 `404.html` 和版本目录中的静态资源。生产主机应对 `/versions.json` 与当前首页进行重新验证。Vue、Element 和云端预览服务都不属于运行前置条件。

## 电脑与手机共用一个预览

先执行 `./tools/dev build`，再用 `./tools/dev preview:pair --lan <本机局域网IPv4> --port 4173`。Windows 可用 `node tools/preview-pair.mjs --lan <本机局域网IPv4> --port 4173`。同一个进程监听回环和指定私网地址。手机与电脑连接同一局域网，手机打开私网入口。请在可信局域网使用，服务不含用户登录。按 Ctrl+C 同时停止两端。

重新构建后，服务校验完整文件集合并一次切换两端。缺失文件、校验失败或构建中断时，保留上次通过校验的内容。重新加载已打开的标签页即可看到新页面。两端的 `X-Preview-SHA256` 应与 `.artifacts/built.json` 的 `siteSha256` 相同。内容指纹资源允许浏览器私有缓存，页面和版本清单不缓存。

## 字体与跨平台截图

正常开发和构建自动准备字体。检出后首次运行浏览器测试前先执行 `./tools/dev build`。在安装 Chrome 的 macOS、Linux 或 Windows 上，使用 Node.js 24 运行 `node tools/test-fonts.mjs`。非标准 Chrome 路径通过 `CHROME_PATH` 指定。脚本检查十语页面实际使用的字体和网络请求，截图位于 `.artifacts/typography/screens/`。移动端参见 [Android](../tests/mobile-web/android/README.md) 和 [iOS](../tests/mobile-web/ios/README.md)。[新增字形与授权](../vendor/fonts/README.md)。

## 持续集成

[PR 工作流](../.github/workflows/verify.yml)使用只读权限安装依赖、准备引擎并运行全套检查。[副本](ci/verify.yml)便于核对。远程结果见各 PR 对应提交的 Actions 记录。工作流没有部署或发布步骤。
