# 产品决定与验收工单

[维护者看板（需权限）](https://github.com/users/RunWorldZBL/projects/4/views/2) · [库主规格](https://github.com/RunWorldZBL/better-drag/issues/1) · [官网主规格](https://github.com/RunWorldZBL/better-drag-docs/issues/1) · [验收方法](../verification.md)

**2026-12-29 · [浏览器下载与安装体积 #88](https://github.com/RunWorldZBL/better-drag-docs/issues/88)**　[库 #95](https://github.com/RunWorldZBL/better-drag/issues/95) 将四个浏览器文件移至 GitHub。验收覆盖[安装包与旧版比对](../../tools/promotion.mjs)、[十语下载链接与搜索结果](../../tools/test-static.mjs)、[入口体积与版本切换](../../tools/site-test.mjs)。保留 1.1.0-dev.0 的完整归档，正式版地址未变。

**2026-12-29 · [Vue 统一入口 #86](https://github.com/RunWorldZBL/better-drag-docs/issues/86)**　[库 #93](https://github.com/RunWorldZBL/better-drag/issues/93) 在本地预览提供 `better-drag/vue`。复验[预览工件与旧入口](../../tools/promotion.mjs)、[十语指南](../../tests/guide-content.test.ts)、[六个起步项目](../../tests/frameworks.test.ts)、[实验室下载](../../tools/test-downloads.mjs)和[版本切换](../../tools/test-production.mjs)。1.0.0 保留原安装方式。

**2026-12-29 · [首页介绍 #84](https://github.com/RunWorldZBL/better-drag-docs/issues/84)**　十语首页与页面摘要说明从 TypeScript 到原生 JavaScript 的编译关系，以及原生网页和任意 Web 框架的适用范围。检查首页换行、[字体覆盖](../../tools/test-fonts.mjs)和[资源预算](../../tools/test-resources.mjs)。具体接入方式见框架指南。

**2026-12-29 · [Vue 3 示例 #80](https://github.com/RunWorldZBL/better-drag-docs/issues/80)**　27 个示例直接使用 Web 接口。`./tools/dev test:downloads` 复验 108 个 Web 项目与 9 个原生项目。用手机宽度切换 Vue 3，修改参数，复制并下载，检查输出和卸载清理。

**2026-12-28 · [Git 提交规范](../agents/git-commits.md)**　[工单 #77](https://github.com/RunWorldZBL/better-drag-docs/issues/77) · [回归测试](../../tests/commit-title.test.ts)。本地提交、PR 与合并标题使用同一规则，保留原始历史和已核对的锁文件。

**2026-12-29 · [框架指南与实测矩阵 #81](https://github.com/RunWorldZBL/better-drag-docs/issues/81)**　同步[库仓的适配与验证范围](https://github.com/RunWorldZBL/better-drag/issues/89)。[起步项目清单](../../vendor/starters/index.json)独立绑定源码提交与完整站下载摘要。[跨仓复验](../integration.md)覆盖十语指南、搜索锚点、旧版回退、源码和下载。

**2026-12-28 · 官网动效**　[官网 #74](https://github.com/RunWorldZBL/better-drag-docs/issues/74) 延续 Q37、Q38。Q44–Q52 对应[全屏背景和指针](../../tools/test-atmosphere.ts)、[图形联动](../../tools/test-stage.ts)，Q53–Q58 对应[滚动接力、接管和移动端精简](../../tools/test-scroll.ts)，Q59–Q64 对应[标题手势](../../tools/test-stage.ts)与[顶栏、主题和控件](../../tools/test-controls.ts)。运行 `./tools/dev test:motion` 验证，交互边界见[视觉规范](../ui-spec.md#官网动效与真实输入)。

**2026-12-28 · 使用场景与作品**　[官网 #70](https://github.com/RunWorldZBL/better-drag-docs/issues/70) · [交付 #71](https://github.com/RunWorldZBL/better-drag-docs/issues/71) · [起步项目](https://github.com/RunWorldZBL/better-drag/issues/76) · [收录与复验说明](../collections.md)。官方演示和社区实例分开标注。后者经过授权审核，空目录如实展示。

**2026-12-28 · 1.0.0**　[官网总规格](https://github.com/RunWorldZBL/better-drag-docs/issues/1)关联[首次稳定版](https://github.com/RunWorldZBL/better-drag/issues/45)。维护者接受当前交付范围，真机、辅助朗读及母语审校未覆盖的部分见原验收票。安装说明指向 npm，原始数据继续使用测量时的版本。

**2026-12-27 · 开源与官网更新**　[Q8 的库源码与安装包](https://github.com/RunWorldZBL/better-drag/issues/70) · [官网源码与入口](https://github.com/RunWorldZBL/better-drag-docs/issues/64) · [GitHub Pages 发布](https://github.com/RunWorldZBL/better-drag-docs/issues/65)。两仓公开不等于完成 [Q41 的稳定版验收](https://github.com/RunWorldZBL/better-drag/issues/45)。外部读者可以直接通过上述公开工单查证。

**2026-12-27 性能验收**　[库 Q34](https://github.com/RunWorldZBL/better-drag/issues/44) 关联[版本对照](https://github.com/RunWorldZBL/better-drag-docs/issues/55)与[本机测试](https://github.com/RunWorldZBL/better-drag-docs/issues/56)。[数据复核](../../tests/comparison.test.ts)验证图表可由已绑定的原始样本重算。浏览器回归另测切换、取消、后台中断与窄屏显示。

**2026-12-27 dev.4**　[官网对照和版本迁移](https://github.com/RunWorldZBL/better-drag-docs/issues/58)依赖库的[松手修复](https://github.com/RunWorldZBL/better-drag/issues/66)和[六份实测](https://github.com/RunWorldZBL/better-drag/issues/68)。另有[手机复验](https://github.com/RunWorldZBL/better-drag-docs/issues/59)、[十语修订](https://github.com/RunWorldZBL/better-drag-docs/issues/60)与[读屏和操作修正](https://github.com/RunWorldZBL/better-drag-docs/issues/61)。[复验页](../device-check.md)只导出本机操作，不能代替验收人签字。

官网负责 9 项。查看[两仓完整索引](https://github.com/RunWorldZBL/better-drag/blob/main/docs/project/traceability.md)及[异步协调 Q33](https://github.com/RunWorldZBL/better-drag/issues/43)。每个 Q 对应一张验收票，修复另行跟踪。**当前状态以 GitHub 工单为准。** 点击行为查看全部断言、关联缺陷及最新复验结果。

**2026-12-27 修订**　[官网 #53](https://github.com/RunWorldZBL/better-drag-docs/issues/53) 更新 Q39 的首页语言选择规则。[语言匹配测试](../../tests/locales.test.ts)与[浏览器复验](../../tools/test-production.mjs)覆盖偏好顺序、手动选择、恢复自动和显式链接。下表保留原始验收基线。

2026-12-27 对私有预览 `1.0.0-dev.1` 做事后核查。下表固定指向[库 b0c2d2e](https://github.com/RunWorldZBL/better-drag/commit/b0c2d2e988724a920f74725a5bc682a4494a9f49)和[官网 ee38f0d](https://github.com/RunWorldZBL/better-drag-docs/commit/ee38f0da086e43fb8fe129399f05bc6a4b221cca)，便于重现修复前的行为。历史没有逐票派工记录。补录日期不代表原实现或验收日期。

| 决定 | 验收票与目标 | 原实现 | 验证入口 | 关联任务与边界 |
| --- | --- | --- | --- | --- |
| [Q28](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L74) | [#9 从指南与参数参考找到可运行示例](https://github.com/RunWorldZBL/better-drag-docs/issues/9) | [data.ts L11](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/src/app/data.ts#L11) | [api-content.test.ts L18](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/tests/api-content.test.ts#L18) | [官网 #3](https://github.com/RunWorldZBL/better-drag-docs/issues/3) · [官网 #18](https://github.com/RunWorldZBL/better-drag-docs/issues/18) · [官网 #19](https://github.com/RunWorldZBL/better-drag-docs/issues/19) |
| [Q35](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L74) | [#10 调参后分享、复制或下载同一份只读示例](https://github.com/RunWorldZBL/better-drag-docs/issues/10) | [Lab.tsx L115](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/src/pages/Lab.tsx#L115) | [site-test.mjs L139](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/tools/site-test.mjs#L139) | [官网 #3](https://github.com/RunWorldZBL/better-drag-docs/issues/3) · [官网 #20](https://github.com/RunWorldZBL/better-drag-docs/issues/20) · [官网 #21](https://github.com/RunWorldZBL/better-drag-docs/issues/21) · [官网 #22](https://github.com/RunWorldZBL/better-drag-docs/issues/22) · [官网 #23](https://github.com/RunWorldZBL/better-drag-docs/issues/23) · 待真机 |
| [Q36](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L80) | [#11 让版本、运行示例、下载与历史链接一致](https://github.com/RunWorldZBL/better-drag-docs/issues/11) | [artifact.json L4](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/vendor/artifact.json#L4) | [release.test.ts L35](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/tests/release.test.ts#L35) | [官网 #8](https://github.com/RunWorldZBL/better-drag-docs/issues/8) |
| [Q37](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L86) | [#12 形成独立品牌和视觉体系](https://github.com/RunWorldZBL/better-drag-docs/issues/12) | [Icon.tsx L16](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/src/ui/Icon.tsx#L16) | [site-test.mjs L52](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/tools/site-test.mjs#L52) | 自动化与评审 |
| [Q38](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L89) | [#13 自定义主题并提供无障碍路径](https://github.com/RunWorldZBL/better-drag-docs/issues/13) | [App.tsx L261](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/src/app/App.tsx#L261) | [preferences.test.ts L31](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/tests/preferences.test.ts#L31) | [官网 #2](https://github.com/RunWorldZBL/better-drag-docs/issues/2) · [官网 #5](https://github.com/RunWorldZBL/better-drag-docs/issues/5) · [官网 #22](https://github.com/RunWorldZBL/better-drag-docs/issues/22) · [官网 #48](https://github.com/RunWorldZBL/better-drag-docs/issues/48) · 待读屏 |
| [Q39](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L93) | [#14 默认英文并在换语言时保留上下文](https://github.com/RunWorldZBL/better-drag-docs/issues/14) | [locales.json L2](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/config/locales.json#L2) | [locales.test.ts L9](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/tests/locales.test.ts#L9) | 自动化与评审 |
| [Q40](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L105) | [#15 使用库和官网不主动上传数据](https://github.com/RunWorldZBL/better-drag-docs/issues/15) | [preferences.ts L100](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/src/app/preferences.ts#L100) | [site-test.mjs L98](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/tools/site-test.mjs#L98) | 自动化与评审 |
| [Q42](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L93) | [#16 十语覆盖正文、参数、搜索和示例](https://github.com/RunWorldZBL/better-drag-docs/issues/16) | [prerender.tsx L37](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/src/prerender.tsx#L37) | [guide-content.test.ts L83](https://github.com/RunWorldZBL/better-drag-docs/blob/ee38f0da086e43fb8fe129399f05bc6a4b221cca/tests/guide-content.test.ts#L83) | 待母语审校 · [官网 #18](https://github.com/RunWorldZBL/better-drag-docs/issues/18) |
| [Q43](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L105) | [#17 调试、录制与分享必须由使用者主动发起](https://github.com/RunWorldZBL/better-drag-docs/issues/17) | [index.ts L178](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/packages/devtools/src/index.ts#L178) | [devtools.test.ts L6](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/tests/devtools.test.ts#L6) | 自动化与评审 |

## 如何判断已验收

1. 先读票上的范围、依赖和平台。用失败轨迹或已知值复核，区分代码阅读、自动化、模拟器、真机与人工结论。
2. 实现和测试引用同一提交。跨仓变更记录双方版本、库包摘要和示例入口。失败、跳过和未覆盖单列。
3. 关闭前在票上留下可重现证据。硬件、母语和发布许可不能由自动化代签。若新证据推翻旧结论，重开对应票并保留历史。

仓库测试检查编号、归属仓、票号唯一性和固定版本链接格式。离线检查不验证远端工单状态，也不判断需求语义。
