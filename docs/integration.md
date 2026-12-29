# 库与官网交付约定

[库](https://github.com/RunWorldZBL/better-drag) 提供公共接口、类型、运行时和性能样本。[官网](https://github.com/RunWorldZBL/better-drag-docs) 提供翻译、结构化参考、可运行示例与下载。普通开发仅需官网仓。两仓交换可安装 npm 包，禁止从库仓源码目录直接导入。

## 框架起步项目

[框架指南](../vendor/starters/index.json)和[场景指南](../vendor/starters/basic.json)共提供六个起步项目。主包、声明、示例和起步 ZIP 都锁定到[同一份 1.1.0-dev.1 预览工件](../vendor/artifact.json)。官网的 Vue 3 示例通过 `better-drag/vue` 绑定元素。普通页面不导入 Vue 运行时。使用 npm 稳定版的读者可切回 [1.0.0 归档](../archives/1.0.0.json)。

1. 在干净的库仓安装锁定依赖，执行 `./tools/dev check:all` 并保留主包和 Vue 起步 ZIP。
2. 在官网依次运行下方的库同步命令和 `./tools/dev exec node tools/sync-starters.ts ../better-drag`。检查项目源码、包清单、锁和摘要。只有版本与提交一致的主包才能写入 ZIP。
3. 运行 `./tools/dev check:all`，从完整站下载各个项目，分别解压并执行 `npm ci` 和 `npm run build`。Pages 构建保留对应提交的 GitHub 链接，省略预览 ZIP。Vue 与 React 的 `useDrag` 分别位于 `/api/vue-useDrag/` 和 `/api/useDrag/`，在旧版中打开新版专属条目会转到对应 API 目录。

## 无打包工具的页面

从 1.1.0-dev.1 开始，预览 npm 包只提供模块、类型、许可与说明。快速入门和迁移说明中的[四份独立脚本](https://github.com/RunWorldZBL/better-drag/tree/f3e0ec22173bf3508c91a453aa8ee289181b8251/browser/1.1.0-dev.1)按库提交与版本固定。普通 script 标签选基础版 `better-drag.min.js`，需要模块导入时选 `better-drag.esm.js`。需要全部能力时选对应的 `.full.` 文件。先下载所需文件，按同目录的 `SHA256SUMS` 核对，再放入网站的 `/assets` 目录。不要把 GitHub 下载链接直接用作脚本地址。

同步库时，[工件检查](../tools/promotion.mjs)用归档的 1.1.0-dev.0 核对模块压缩结果、声明及入口读数。[同步脚本](../tools/sync-library.mjs)还会逐一核对库仓同版本浏览器脚本。官网性能页分别展示安装包字节数和剔除框架后的各入口 gzip 读数。共享模块可复用，多个入口的读数不能直接相加。

## 核对正在阅读的版本

- [绑定清单](../vendor/artifact.json) 记录库提交号、版本、入口、体积和 SHA-256。`package.json` 与锁文件依赖同一份 `vendor/<摘要前16位>/<包名>.tgz`。安装后，测试按文件顺序比对压缩包里与已安装的字节。
- 每个版本包含 `release.json`、同版 JS、搜索索引、示例、类型解释、性能样本、安装包及第三方声明。版本记录页提供库提交链接和校验值。
- 完整站的 `/versions.json` 首项保留 npm 正式版，以兼容 1.0.0 的菜单。新版菜单和测试按版本号降序读取，最高版本对应当前构建。历史站点读取相同的目录索引，只切换地址中的版本部分。版本间没有运行时混用。`dev` 只展示工作版，多版本体验使用 `preview`。
- URL 形式为 `/v/<version>/<locale>/<area>/<id>/?...#...`。可省略的首页、首篇指南和默认实验都有固定入口。`draggable` 与 React 的 `Draggable` 在忽略大小写的文件系统上通过不同路径区分。未知页提供指南及搜索入口。缺失锚点保留正文并给出提示。重命名既有地址时，保留旧路径的明确映射并加入双向浏览器用例。

## 保留上一版

在干净的官网检出中，先完成下列步骤。只对需要保留的新版本运行一次归档。

```sh
./tools/dev install --frozen-lockfile
./tools/dev check:all
./tools/dev archive
```

[归档脚本](../tools/archive.mjs) 检查工作树、构建提交号、库绑定和完整目录摘要后，仅打包当前版本目录。它同时生成 `archives/<version>.tar.gz` 和同名 `.json`。同一版本不可覆盖。下一次构建在解包前核对文件名、类型、相对路径、数量、大小、重复名称和文件摘要，解包后验证整个目录及内部绑定。历史归档没有嵌套历史包。

## 同步新库版本

库仓须先变更版本并提交。工作树干净后运行以下命令，路径假定两仓同级。

```sh
(cd ../better-drag && ./tools/dev check:all)
./tools/dev sync:library ../better-drag
./tools/dev install --no-frozen-lockfile
./tools/dev reference
```

[同步脚本](../tools/sync-library.mjs) 校验 HEAD、压缩包及性能样本，并在库仓执行两小时驻留报告的完整性检查。若测量涉及的实现和负载未变，可沿用已核验的原始报告。否则须在库仓重新测量。脚本核对通过后更新绑定、包及依赖声明。[参考提取](../tools/reference.mjs) 读取安装后的声明。检查导出差异，更新 `src/content/reference`、`src/content/guide`、`src/examples`、十语界面、版本说明和迁移步骤。

```sh
./tools/dev check:all
./tools/dev preview
```

用旧版和当前版双向检查参数、锚点、搜索与下载。将前一版归档、当前包、绑定、锁文件、内容及测试一同提交。正式版本以授权发布的标签和工件为准。开发预览通过已核实的提交同步。没有后台任务自行跟随远端。

## 对照数据的来源

同步 dev.4 时保留 [dev.3 归档](../archives/1.0.0-dev.3.json)及更早的历史版本。开发预览直接对比相邻版本，避免跨过出现退化的版本。库仓先验证长期驻留、[性能证据和门槛](https://github.com/RunWorldZBL/better-drag/blob/main/docs/performance-gates.md)。同步程序会验证受测代码是打包提交的祖先，核对两者的包源码、版本描述和依赖锁，拒绝缺少原始数据、旧版驻留证据或不一致的采样。测完以后提交的报告和说明可以使两个提交号不同。

- `vendor/artifact.json` 的 `comparisons` 记录规模、松手、屏幕和开源对照的 SHA-256。原始 JSON 由用户点击下载。Gzip 历史数据取自经过摘要校验的上一版归档，构建时还会逐项对照解压出的 `release.json`。
- [图表提取](../tools/report-data.ts)从每轮样本重算分位数、回调频率和长间隔数，生成 `vendor/summary.json`。不要手填图表读数。首页上方的核心体积入口可打开性能页。
- dev.3 和 dev.4 之间保留 `#compare`、`#display`、`#peers`、`#local`。切换到没有这些章节的 dev.0 至 dev.2 时，版本入口会注明缺失章节并定位到浏览器测量。切至不包含驻留报告的 dev.0 时定位到内存章节。dev.0 至 dev.3 不包含新版的 `#changes` 或 `#migration` 定位，选择版本前会提示改到版本历史页。
- 仅改动某一种语言的[迁移文案](../src/content/versions.json)时，只重建该语言的版本页及搜索索引。版本变更可直接搜索，安装包迁移指南仅在完整多版本站点中提供。改动一种语言的性能文案时，同步刷新该语言的搜索和性能页。新增字符按[离线字体说明](../vendor/fonts/README.md)核对。先跑 `./tools/dev check`，再用 `./tools/dev exec node tools/test-mutation.mjs` 验证缓存。

## 从 dev.4 升级到 1.0.0

运行 `npm install better-drag@1.0.0`。此前按本地文件地址安装的项目可在安装后核对依赖锁，确认已经指向正式包。运行时、入口、声明、选项和默认手感与 dev.4 相同。

- [正式包](https://www.npmjs.com/package/better-drag/v/1.0.0) 来自[干净的库提交](https://github.com/RunWorldZBL/better-drag/commit/3a83b4722330d94fd7d9d54d7e7fe478898e961d)。官网保留与注册表一致的原件，SHA-256 为 `e450ee0bdd4485d7fa2dc14521d57f8485f8077e8950fa7e821023030510ca3e`。
- [晋级检查](../tools/promotion.mjs) 对照[已归档的 dev.4](../archives/1.0.0-dev.4.json) 检查文件清单、尺寸和六份证据。允许差异只有两篇 README 以及 package.json 的版本与 homepage。历史性能对照仍为 dev.3 和 dev.4，不能把 1.0.0 解读为又一次性能改进。
- 完整站保留六个独立版本。Pages 提供当前正式版与固定的 npm 版本入口，完整站还提供对应的本地安装包、独立示例 ZIP 和历史文档。

## 从 dev.3 迁移到 dev.4

替换安装包后重新安装，检查 `gestures()` 中会发起下一次按下的结束回调。库首次观察到本次松手或取消事件时，只有当时已在跟踪该指针的手势会话能收到该事件。例如 A 结束时立即按下 B，即便复用同一个 `pointerId`，旧事件也不会结束 B。B 自己的后续松手或取消事件仍可正常结束新会话。

对同一次原生 `pointermove`、`pointerup` 或 `pointercancel`，处理该触点的 `gestures()` 绑定按创建顺序执行。即使在嵌套元素中子元素先收到按下，先创建的父绑定也会先处理该事件。浏览器可在原生回调之间执行微任务。若应用在创建各绑定之间穿插注册同阶段的 `window` 监听器，库不保证与这些监听器的相对顺序。页面隐藏时只为活动会话注册通知。应用也不应依赖 `document` 的 `visibilitychange` 监听器与手势取消回调的先后关系。

对照页首屏在 1,000 个绑定中只激活一个平移手势，分别显示移动与松手的 P95。切换规模后，移动采用每版四轮、每轮 96 次移动的样本。松手使用独立鼠标测试，每版四轮、每轮 20 次。绑定和销毁按整组计时，首次按下只操作一个元素，三者均取四轮中位数。切换百分位不改变这三个中位数。

模拟器验收与报告同步分开。用当前包在 iOS 模拟器和 Android 模拟器复测拖动、复位、缩放和旋转并记录结果后，将 `vendor/artifact.json` 中的版本和安装包 SHA-256 加入[模拟器验收记录](../src/content/simulator-checks.json)。只有版本和摘要都匹配，性能页才显示双端测试结果。真机结论另行记录。

## 构建失败与回退

静态编译、归档恢复和[链接检查](../tools/test-static.mjs) 在临时目录执行。全部通过后才交换 `dist`，交换失败时恢复原目录。若部署后发生异常，回退整组站点与版本索引。仓库中不存部署凭据。公开预览需单独构建并人工交付。

## 交付完整静态站

从已提交且工作树干净的站点运行命令。此操作仅在本机生成文件，不接触托管服务。

```sh
REQUIRE_ALL_BROWSERS=1 ./tools/dev check:all
./tools/dev package:site
```

[打包程序](../tools/package-site.mjs)核对站点提交、构建标记、库绑定和整个 `dist` 的目录摘要。ZIP 根目录含 `index.html`、`404.html`、`versions.json` 和各版本的 `v/` 子目录。文件按路径排序并使用固定时间。输出为 `.artifacts/better-drag-docs-<版本>.zip` 和同名 `.sha256` 校验文件。单版历史归档用于下一次构建，整站 ZIP 用于移交一套已经构建的完整站点。

解压到空目录，在该目录下用任意静态 HTTP 服务从根路径提供文件。若本机有 Python 3，可在解压后的目录执行下面的命令。直接双击 HTML 无法解析根路径和模块。

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

打开 [本机预览](http://127.0.0.1:4173/)。服务只供当前电脑访问。检查首页拖动、切换语言和历史版本、示例下载、性能页的原始报告。完整站点含开发包、源码示例与历史版本。需要跨设备体验时请使用受控私网。

## GitHub Pages 公开预览

[官网 #51](https://github.com/RunWorldZBL/better-drag-docs/issues/51) 使用 [Better Drag 公开预览](https://runworldzbl.github.io/better-drag-site/)。从核验过的干净提交运行 `./tools/dev build:pages`。仅把 `.artifacts/pages/` 内的静态文件和空的 `.nojekyll` 交给独立的 `RunWorldZBL/better-drag-site`。交付前核对 `.artifacts/pages.json` 中的 `clean`、官网提交和目录摘要。[静态仓库](https://github.com/RunWorldZBL/better-drag-site)只保存发布产物，有独立的 Git 历史。

项目路径为 `/better-drag-site/`。只展示当前发布版，保留十语文档、在线示例、复制、分享、性能数据与许可。源码、版本和测量提交链接可匿名打开。安装入口提供 npm 版本页和官方注册表中与版本清单逐字节匹配的 tarball 下载。已发布的 1.0.0 指南使用固定版本的 UNPKG 地址。1.1.0-dev.1 示例引用本地 `/assets/better-drag.min.js`，使用前须从 GitHub 下载脚本并自行托管。Pages 目录不放安装包本体、示例 ZIP、历史归档、整站 `dist/` 或工作目录。站点发布不会发布 npm，也不会自动部署后续提交。

[版本入口](../src/app/package-source.ts) 将 npm 地址固定到已发布的 1.0.0。新版本发布并核验后再更新。发布前检查 npm 清单、下载摘要和公开仓库链接，再执行[静态检查](../tools/test-static.mjs)。拒绝未受信任的外链、意外打进 Pages 的压缩包和版本不一致的测量报告。

旧版归档保持原始内容。1.0.0 在菜单中将其余版本列为历史版本。当前预览按版本标记开发预览和 npm 正式版，校验时以版本号、提交和工件摘要为准。

旧版专用 URL 不自动切换运行时。当前 Pages 未保留该版本时，读者可从 404 页面转到新版指南。要复现旧 API 和示例，使用本仓的完整多版本构建。

发布后匿名检查首页、语言切换、搜索、参数分享、深链接刷新和 404 返回指南，核对线上 `versions.json` 与当前版本的 `release.json`。回退时将公开仓库恢复为上一个已验证的文件树并创建新提交。首次上线可停用该站点，已经公开的文件可能仍有副本。
