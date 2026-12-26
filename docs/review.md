# 首个站点预览的独立评审

2026-12-26 · 对照 `6732aa4906de2fcd6c0ce935ffd272eace65ee05` 后的实现工作树，包含新增文件。两名评审者独立检查同一个开发预览。下方保留各自的顺序与判断。定位使用评审时的文件和行号，修复后行号可能变化。

## Standards

依据[操作规范](ui-spec.md)、[架构](architecture.md)、[跨仓交付](integration.md)和[版本决策](adr/0003-versioned-content.md)。八项规则问题如下。

1. **横屏控件被盖住。** `src/pages/examples.css:484–494` 的吸顶预览在 844 × 390 的轨道和变换示例里高于可视区域。滚动无法点到参数和完成按钮。现仅在高度够用的运动示例吸顶。[回归](../tools/site-test.mjs)逐一打开五种横屏弹层并实际点击。
2. **普通 HTTP 可以绕过安装包校验。** `src/export/index.ts:86–99` 只在 SubtleCrypto 存在时检查，曾将三字节损坏包写进 ZIP。现在两种环境都检查校验值。[下载测试](../tools/test-downloads.mjs)覆盖两条路径。[生产测试](../tools/test-production.mjs)还会检查失败提示、无文件下载和重试。
3. **断链检查在交换产物之后。** `tools/build.mjs:259–266` 会删除旧站点后再由外层命令校验。现先校验暂存目录。[故障注入](../tools/test-mutation.mjs)验证站点和构建标记都保持原值。
4. **前进时恢复错误滚动位置。** `src/app/navigation.ts:55–104` 将来源坐标写入锚点页。现优先恢复目标，后退可回到仍可见的原链接。复访 `DragOptions.onRelease` 后，目标距顶部均约 104 px。
5. **缺失字段静默失效。** `src/ui/VersionLinks.tsx:54–57` 与 `src/app/navigation.ts:19–21` 透传锚点后找不到目标时无提示。现留在原页，提供本页和搜索入口。复验使用缺失字段，评审时没有发生实际历史删除。
6. **收藏排序使用错误下标。** `src/ui/Search.tsx:34–84` 用筛选后的下标修改原数组。现在重排当前可见项，再写回对应位置。测试覆盖隐藏项、按钮及键盘拖排。
7. **首页惯性漏掉手动减少动画。** `src/pages/Previews.tsx:13–29` 曾在开启偏好后继续滑动约 22 px。现使用站内与系统合并后的设置，两种减少动画方式均实测释放后坐标不变。
8. **默认静态目录会被复制。** `vite.config.ts:4` 沿用了默认 `publicDir`。当时没有实际文件泄露。现关闭该选项，并在隔离构建中放入哨兵文件检查未被发布。

评审还给出四条工程改进建议。

1. 操作状态不清晰。`Examples.tsx`、`Lab.tsx` 和 `examples.css` 现保留当前示例参数，跳转后关闭原弹层，移动操作栏为 44 px。
2. `tools/test-downloads.mjs` 复用旧目录可能掩盖漏文件。现为每轮下载新建临时目录并清理。
3. 同步、版本菜单与归档的版本号规则存在重复和差异。三处现共用[同一判断](../src/app/version.ts)，包括预发行与构建标记。
4. 缓存清单与渲染内容分开维护可能漏掉依赖。已加入[实际修改一篇法语指南的对照](../tools/test-mutation.mjs)。将来增加输入时仍需一并维护缓存键。

## Spec

依据[官网需求](project/requirements.md)、[验收计划](project/plan.md)、[操作规范](ui-spec.md)和[架构](architecture.md)。

### 要求缺失或部分完成

1. 横屏短视口无法调整看板和照片参数。`examples.css:484–494` 的预览曾占满弹层。已调整为可滚动，并在 844 × 390、568 × 320 和窄屏检查。
2. `controls.css:113–225` 和 `examples.css:535–550` 的触控入口较小。390 px 设备复查时，滑杆、数字框、按钮和开关都达到至少 44 px 高。
3. `Hero.tsx:46–103` 只有坐标。现由实际拖动事件更新最后移动方向与读数，复位同时清空方向。
4. `src/export/index.ts:48–57` 漏掉嵌套示例的 `lab.keyboard`。已补入标签，检查下载项目在断网打开后不会显示内部键名。

### 超出范围

独立检查未发现有证据的越界功能。在所测页面未观察到第三方请求或使用数据上传。

### 实现与要求不一致

5. `Previews.tsx:7–27` 的吸附为 32 px，实验室为 40 px，惯性回弹配置也不同。现共用 [configuration](../src/examples/motion/index.ts)，两边按一次右键都是 40 px。
6. 首页忽略手动减少动画。已传入合并后的偏好，实测松手时与之后的位置相同。
7. 直接从实验室入口调整灵敏度时失焦。`context.tsx` 现将首个示例别名归一化，连续三次方向键从 1 调到 1.3，焦点保留。
8. 后退再前进只有地址正确。`navigation.ts` 已恢复字段位置和焦点，回归包含失效字段的恢复路径。
9. 设置纵向与惯性后导出提示仍声称自由拖动、松手即停。下载与在线页面现共用[提示函数](../src/examples/hint.ts)。站内减少动画是当前设备偏好，不修改下载参数。
10. 旋钮曾使用像素说明且混用量纲。现按时间对齐各指标，标出角度、百分比、极值和每个事件的数据。[曲线测试](../tools/test-trace.mjs)覆盖 27 个示例、十语窄屏和滚动窗口。

评审另指出跨版本锚点缺失风险。未知锚点的提示和恢复已在当前版本验证。每次引入新归档还要跑真实双向切换。

原规格报告的摘要写了九项，逐条列出了十项。本页按明细保留。标准评审有 8 项规则问题和 4 项建议，主要影响为横屏遮挡与安装包校验。规格评审有 10 项明细及 1 项历史风险，影响最大的是横屏无法调参。

# 1.0.0-dev.1 增量评审

基线 `08749a2`，分开复查站点规范和 [Q1–Q43](https://github.com/RunWorldZBL/better-drag/blob/main/docs/project/decisions.md)，工作树包含两套移动端 WebView 回归。以下按评审原顺序记录。

## Standards

1. **窄屏触摸区域。** 版本页的三个字段入口只有约 23 px 高，两个实验室按钮及参数面板的重试按钮低于 44 px。现由 [controls.css](../src/ui/controls.css) 覆盖版本页和重试按钮。[布局检查](../tools/test-layout.mjs) 进一步发现异步加载的示例样式曾把参数说明的六个参考链接改回 32 px。对应[页面规则](../src/pages/examples.css)已修正。
2. **重试后键盘焦点丢失。** [参数说明](../src/ui/OptionGuide.tsx)在请求期间保持按钮，成功且焦点还在该按钮时转移到说明段落。[生产测试](../tools/test-production.mjs)模拟请求失败，按 Enter 重试后检查焦点。
3. **空选择器导致假通过。** [站点测试](../tools/site-test.mjs)在离开修图页前先确认曝光参数行存在，再检查没有指向不存在的 API 链接。
4. 判断项 possible Duplicated Code。版本页曾重复维护两个查询串。现在与参考页共用[字段到示例的映射](../src/examples/option-map.ts)，并且版本页构建输入包含示例目录和映射。
5. 判断项 possible Mysterious Name。看板中的 `counts` 同时更新卡片数、滚动状态和触摸把手，现改为 `columnUpdates`。

## Spec

1. **中 · Q25、Q33。** [异步指南](../src/content/guide/snippets.json)按 Esc 时曾撤销刚排入的复位任务。已区分节点移除与正常取消。Chrome 执行指南中的 TypeScript，从 0 拖到 80 再按 Esc，预览恢复为 0。
2. **中 · Q38。** 上下键、Home、End 曾绕过松开刷新。现在[预览示例](../src/examples/tools/index.ts)共用释放策略。[回归](../tools/test-motion-demos.mjs)覆盖指针和全部六个按键。
3. **中 · [Q33](https://github.com/RunWorldZBL/better-drag/blob/b0c2d2e988724a920f74725a5bc682a4494a9f49/docs/project/decisions.md#L67)。** 文案曾承诺其他键的启动时间不变。十语说明已明确全局节流和并发限制。[双键调度回归](../tools/test-motion-demos.mjs#L365)验证对照模式把同一色相同时排入 A、B，两项的模拟耗时相同。单独放行 A 时，B 仍受全局间隔限制。两个键的虚线状态各自等到 `whenIdle(key)`，包含过期但无法取消的任务。[曲线](../tools/test-trace.mjs)分开展示两个键。

规范轴有 3 项规则问题和 2 项判断意见，最影响操作的是触摸目标和键盘焦点。规格轴有 3 项中等问题，最容易带入用户代码的是取消时旧预览残留。本轮还在实际解压的项目中发现普通严格模式对可选键的类型推导不同，已显式声明事件数据类型并重跑下载检查。

## 2026-12-27 · dev.2 事后核查

[需求索引](project/traceability.md)以 dev.1 固定提交为起点。独立复查了示例与声明的对应关系、URL 处理、键盘焦点、减少动画和录制边界。下列验证不覆盖真机读屏或母语审校。

- [#2](https://github.com/RunWorldZBL/better-drag-docs/issues/2) 和 [#5](https://github.com/RunWorldZBL/better-drag-docs/issues/5) · 系统设置和站内偏好分别检查按钮、卡片及伪元素的计算样式。窄屏从分享面板用快捷键搜索，保留外层面板。选中当前示例时曾留下分享面板并锁住滚动。复用主线的抽屉关闭逻辑，选中结果后才释放两层。跨页和同页导航、缺少 requestClose 的环境均已覆盖。
- [#3](https://github.com/RunWorldZBL/better-drag-docs/issues/3) · 连续的无效参数曾漏删。现对照分享地址和还原的实验设置，保留合法值。
- [#4](https://github.com/RunWorldZBL/better-drag-docs/issues/4)、[#18](https://github.com/RunWorldZBL/better-drag-docs/issues/18) 和 [#19](https://github.com/RunWorldZBL/better-drag-docs/issues/19) · 修正异步调度的决定编号、滚轮方向和预览副本描述。录制示例用旧包时有四组行为与新约定不符，验收以安装后的同版工件为准。直接导入源码只用于诊断。
- [#20](https://github.com/RunWorldZBL/better-drag-docs/issues/20) · 原生检查误把同名祖先目录当成模块，导致正常下载示例也被拒绝。按安装工程边界核对入口，同时用外部源码和重复依赖验证拒绝路径。
- [#21](https://github.com/RunWorldZBL/better-drag-docs/issues/21) · 390 × 844 触摸模拟中，卡片贴边放大后再次按下曾跳近 50 像素。复用按可用区域校正尺寸的实现，同时保存第一指的已拖位移，再次按下中心不动，下一步手指移动 10 像素，卡片跟随 10 像素。
- [#22](https://github.com/RunWorldZBL/better-drag-docs/issues/22) · 短横屏上预览区域接收手势，最初只能在窄边滚动到首项参数。沿用移动端已有的调参布局。竖屏上下排，短横屏左右排，参数区单独滚动。触摸检查实际改变参数并操作预览。
- [#23](https://github.com/RunWorldZBL/better-drag-docs/issues/23) · 缩放手柄原来只更新预览，分享地址会带上旧值。复核移动端反馈后撤回只区分标签的方案，沿用已有角度联动。预览调到 70° 后检查参数、只读代码和分享地址，再从参数回到 65° 并刷新，最后复位。旋转往返须保留已编辑尺寸。
- [#48](https://github.com/RunWorldZBL/better-drag-docs/issues/48) · 保留 15 像素的传统滚动条复验，德语调试页的长标题使 305 像素内容区横向溢出 5 像素。简中首页的语言菜单曾让下方链接只露出 12 像素宽的点击区。让长标题按需换行，窄屏菜单在视口两侧留出边距。两项回归均先失败后通过，传统滚动条下重跑 159 个布局未再报告问题。
