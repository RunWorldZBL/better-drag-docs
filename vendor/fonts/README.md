# Better Drag 字体输入

此目录只保留官网与下载示例使用的字形。用户浏览页面时没有连接字体服务的请求。普通构建使用锁文件中的 `subset-font` 和本目录的输入，无需安装 Python。生成的字体与样式写入 `.artifacts/fonts/`。

| 用途 | 来源 | 加载方式 |
| --- | --- | --- |
| BD Display、BD Sans、BD Cyrillic | Space Grotesk、Manrope | 英文标题与正文使用可变字重，西里尔字符单独匹配 |
| BD Mono | IBM Plex Mono | 拉丁等宽字形，其他字符交给正文和地区字体 |
| BD SC、BD TC、BD JP、BD KR | Noto Sans SC、TC、JP、KR | 站点使用字重 450 的静态子集，按当前语言及所需字符加载。粗体由浏览器合成 |
| BD Math、BD Indices | Noto Sans Math、Noto Sans | 公式、下标及法语数字分隔空格单独匹配 |
| BetterDrag-语言标识 | 相应地区的 Noto Sans、Space Grotesk 或 Manrope | 按下载示例的语言附带字重 700 的 TTF，注册方式见原生下载包 |

[词条提取](../../tools/font-text.mjs)与[字体构建](../../tools/fonts.mjs)把已有内容分成不重叠的 Unicode 范围。菜单中的语言名称单独裁剪。直接访问文档时，构建器按预渲染内容再生成该页的字形集合，避免为一页文字把所有分片都取下来。站内后续导航仍可以使用共享分片。下载包内嵌当前示例族所需的字形，下载工具和字体通过下载动作加载。

## 补充新字符

发现新字不在输入中时，构建检查会标出缺失字符。先确认译文和语言正确，再从仓库根目录执行以下命令，审查字形及体积差异。可用普通 Python 虚拟环境安装相同版本的依赖。

```sh
uv run --with fonttools==4.69.1 --with brotli==1.2.1 tools/refresh-fonts.py
./tools/dev check
./tools/dev test:fonts
./tools/dev exec node tools/test-resources.mjs
```

更新脚本从 [Google Fonts 固定修订](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl) 读取字体，逐个校验源文件摘要。等宽字形取自项目锁定的 Fontsource 包。上游文件暂存在 `.local/type-input/`。新增拉丁字符、特殊符号时，检查脚本末尾的字符清单及字体覆盖范围。子集使用新的内部字体名，原始字体及许可来源见 [第三方说明](../../THIRD_PARTY.md)。应用动态输入的任意文字仍可回退到设备可用字体。
