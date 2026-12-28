# 场景指南与作品展示

[场景指南](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/recipes/)面向正在接入功能的人，[作品展示](https://runworldzbl.github.io/better-drag-site/v/1.0.0/zh-CN/showcase/)用于直接试用。两个页面共享实验室的真实运行模块和参数规则，不加载第三方页面。放大预览时，同一个示例移动到对话框内，退出后仍保留当前状态。

## 添加场景

1. 在[场景目录](../src/collections/catalog.ts)选择现有示例、正式 API、指南和可复现参数。为新行为添加验收用例，确认参数经实验室解码后仍保持原意。不要把手势交接描述成浏览器原生滚动。
2. 在[示例源文件](../src/collections/samples/)提供可编译的 TypeScript。页面直接展示该文件。包含接入、释放资源与必要的中断处理。说明宿主需提供的 DOM 结构和回调。
3. 更新[十语说明](../src/content/collections.json)、[检索条目](../src/app/search.ts)与[页面](../src/pages/Recipes.tsx)。如需新示例模块，核对[路由预加载](../src/app/views.tsx)与[离线字体](../vendor/fonts/README.md)。保留旧版归档。

## 作品与授权

官方演示来自官网示例，四个演示均有可分享地址。社区作品通过[投稿表单](https://github.com/RunWorldZBL/better-drag/issues/new?template=showcase.yml)提交。仅管理员核实公开链接、实际用法、版本、许可和署名后，才能通过 PR 收录。图片需要单独取得许可。不得自动导入工单内容、推断客户关系或把内部演示计入社区案例。

收录时更新[作品目录](../src/collections/projects.ts)，提供项目名称、公开 HTTPS 地址、实际库版本、完整十语描述和经同意的可选署名。链接需在[静态检查](../tools/test-static.mjs)逐条核准。只提供用户主动点击的外链。撤下时删除该条目及其专属的链接许可。若收到隐私请求，先按请求范围处理，不复制私人信息。

## 验证

```sh
./tools/dev exec node --test tests/collections.test.ts tests/public-links.test.ts
REQUIRE_ALL_BROWSERS=1 ./tools/dev check:all
```

使用专用浏览器检查真实交接、预览进出、当前示例、分享链接、回退、搜索和各语言窄屏。Pages 构建单独生成站点地图与社交卡片，排除版本目录别名、重复路由、查询参数和锚点。历史版本不含这些新页面，切换版本时先显示提示，再进入旧版的示例页。站点发布与 npm 发布分别授权。
