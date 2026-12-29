# 官网需求与设计依据

2026-12-26 · 本页覆盖站点直接负责的决定。开发计划与发布状态见[索引](README.md)。

**官网自建 UI 体系。** React 是允许的选择。用户没有指定 Vue 3、Element UI 或 Element Plus。Pure Admin 仅用于研究组织方式与功能取舍。独立设计视觉、交互和组件，适合文档的能力自行实现，不适合的改造或舍弃。通用图标优先使用图标字体库，避免逐个引入 SVG。官网样式与拖拽库解耦。

## Q28、Q35　从体验到接入

- **查得到**　官网保留完整能力目录、指南、API、示例、参数实验室、调试工具说明、性能报告与版本记录。公开参数逐一说明名称、含义、类型、默认值、范围、适用条件、示例及平台差异。方法写清调用，事件写清触发时机和数据。
- **试得出**　示例运行时可调参数、看实时效果和曲线、查看事件日志、对照默认值、重置、分享配置、手机扫码。桌面与手机都可体验。在原生平台才能验证的交互提供真正可运行的原生示例，并标清网页演示的边界。
- **带得走**　配置变化后同步生成只读代码，支持复制与下载独立示例。提供 JavaScript、TypeScript，以及原生 Web、React、Vue 3、React Native 用法。用户在自己的 IDE 编写和修改源码，官网不提供在线代码编辑器。

## Q36　版本、增量更新和历史文档

**用户要求**　文档始终对应实际库版本，支持历史切换和增量更新。技术架构由实施方负责。

**设计方案**　稳定站点跟随正式发布标签，开发预览跟踪库主分支并显示提交号。每版文档、运行示例及下载依赖锁定同一版库。通过公开 API、配置、事件和示例依赖的差异识别受影响内容。发布前校验文档覆盖、翻译完整性、示例运行与版本一致性。保留历史链接、版本变更和迁移指南。

## Q37–Q38　识别度、主题和无障碍

- **品牌**　建立独立 Logo、品牌字体、视觉布局、配色、官网动效和 GitHub 项目封面。当前方案采用斜置六点把手、圆盘和花形图案，详见[视觉规范](../ui-spec.md)。
- **主题**　支持亮色、暗色和跟随系统，允许用户自行设置主题色并记住偏好。取色器、HEX 输入、派生色阶和明暗对比度检查是建议实现。官网强调色与示例对象用色分开。
- **无障碍**　将键盘操作、焦点可见性、色彩辨识、高对比度和减少动画纳入设计。图标按钮需要可读名称。拖拽类操作应提供键盘或等效操作路径。
- **结构**　建议自建视觉基础、通用控件、文档页面和交互示例四个部分。主题与语言由公共配置管理，示例仅通过公开接口使用库，避免官网组件反向进入核心包。

## Q39、Q42　首发十种语言

| 语言 | 标识 | 语言 | 标识 |
| --- | --- | --- | --- |
| English（回退） | `en` | 简体中文 | `zh-CN` |
| 繁體中文 | `zh-TW` | 日本語 | `ja` |
| 한국어 | `ko` | Deutsch | `de` |
| Français | `fr` | Español | `es` |
| Português（巴西） | `pt-BR` | Русский | `ru` |

[Q39 修订 · 2026-12-27](https://github.com/RunWorldZBL/better-drag-docs/issues/53)　当前版官网首页和版本首页未指定语言时，优先使用手动选择，否则按浏览器的语言列表依次匹配，最后回退英文。浏览器跟随系统时，系统语言设置也会生效。中文优先按 Hans 或 Hant 区分简繁，未指定文字时港澳台使用繁体。葡语使用巴西葡语。语言菜单可恢复自动匹配。

带语言的链接按地址显示，不改写手动偏好。旧版把每次访问都记作选择，无法区分主动选择和沿用默认值。升级时保留旧的非英文记录，旧英文记录恢复自动匹配。无需改动历史版本。禁用脚本时，无语言入口使用英文静态页，各语言的直接链接仍可访问。

覆盖界面、文档正文、API 解释、示例说明、图示、搜索、实验室参数、错误和开发者提示、变更记录与迁移指南。API 标识符和代码保持原文。切换语言时保留库版本、章节、阅读位置与当前参数。GitHub 提供中英文 README。

## Q40、Q43　零遥测

库和官网均不主动采集或上传使用数据，不加入第三方访问统计。主题、语言、收藏和最近访问保存在用户本机。调试、录制和分享由用户主动控制。项目可以查阅 GitHub 及 npm 已有公开指标和主动反馈。

## Q41　完整交付

用户选择 A。首次正式发布覆盖全部约定能力、插件、调试工具、平台适配、官网、十种语言、示例和报告，并完成充分验证。开发期间可以分模块组织工作，早期只交付编辑器功能或少量演示的建议已撤回。

## Pure Admin 的参考价值与取舍

2026-12-24 的调研查阅了 [vue-pure-admin](https://github.com/pure-admin/vue-pure-admin) 与[独立文档仓库](https://github.com/pure-admin/pure-admin-doc) 的公开源码，未逐项实测线上站。Vue 3 与 Element Plus 是参考项目的实现背景。以下按用户的最新说明区分参考功能与本项目的实现建议。

- [设置面板](https://github.com/pure-admin/vue-pure-admin/blob/main/src/layout/components/lay-setting/index.vue#L331-L422)集中展示明暗模式、主题色、三类导航布局和内容宽度。[主题实现](https://github.com/pure-admin/vue-pure-admin/blob/main/src/layout/hooks/useDataThemeChange.ts#L15-L90)定义八套预设并派生色阶。建议 Better Drag 增加取色器和 HEX 输入，分开保存品牌、界面强调色和演示对象颜色，检查明暗两套状态的可读性。
- [响应式布局](https://github.com/pure-admin/vue-pure-admin/blob/main/src/layout/index.vue#L91-L121)随容器宽度展开、折叠或隐藏导航。[偏好存储](https://github.com/pure-admin/vue-pure-admin/blob/main/src/utils/responsive.ts)分离语言、布局和其他设置。建议官网按使用目的提供阅读、调参、全屏体验布局。手机切换时保留参数和阅读位置。
- [语言资源](https://github.com/pure-admin/vue-pure-admin/blob/main/src/plugins/i18n.ts#L26-L35)和[切换逻辑](https://github.com/pure-admin/vue-pure-admin/blob/main/src/layout/hooks/useTranslationLang.ts)内置中英文。Better Drag 需要覆盖正文、参数解释、图示、搜索和示例说明；语言切换保留版本、章节与调试参数。API 标识符保持原文。
- [菜单搜索](https://github.com/pure-admin/vue-pure-admin/blob/main/src/layout/components/lay-search/components/SearchModal.vue#L95-L134)支持中文拼音与标题匹配，[收藏列表](https://github.com/pure-admin/vue-pure-admin/blob/main/src/layout/components/lay-search/components/SearchHistory.vue#L109-L137)支持拖动排序。建议扩展到方法、参数、事件和示例全文，用 Better Drag 自己完成收藏排序、分栏缩放及手机面板交接。
- [文档配置](https://github.com/pure-admin/pure-admin-doc/blob/master/docs/.vuepress/config.js#L147-L221)包含示例展示、一键复制、阅读进度和统计插件。保留只读代码与复制。按 Q43 排除统计插件。

**可借鉴的组织方式**　把偏好集中到一处，阅读页控制密度和字号，实验页留出足够拖动空间。可比较左侧、顶部和混合导航，按屏幕与内容选择可用布局。多标签、面包屑、最近访问、收藏、命令式搜索、偏好导入导出和局部重置按文档用途取舍。保留高价值功能，不照搬管理后台的业务结构。

**官网也能验证库**　建议用 Better Drag 实现分栏宽度调节、标签和收藏拖排、实验滑杆、二维取色区域、移动端面板与内容交接。每个交互也要有不依赖拖拽的使用路径。

文档呈现参考 [Motion 拖动指南](https://motion.dev/docs/react-drag) 的行为讲解、[Swiper API](https://swiperjs.com/swiper-api) 的参数与事件分组、[Swiper Demos](https://swiperjs.com/demos) 的示例索引和 [use-gesture 配置](https://use-gesture.netlify.app/docs/options/) 的选项解释。
