# Third-party notices

Better Drag Docs code is available under the [MIT license](LICENSE). Other projects keep their own terms. A build writes the actual notices for the selected version to `dist/v/<version>/licenses/notice.txt`. A historical archive carries the notices from its own build.

| Component | Use | Source for the notice |
| --- | --- | --- |
| Space Grotesk, Manrope, IBM Plex Mono | Headings, UI and code | `vendor/fonts/spacegrotesk-OFL.txt`, `vendor/fonts/manrope-OFL.txt` (pinned Google Fonts revision) and `vendor/fonts/ibmplexmono-OFL.txt` (Fontsource) |
| [Noto Sans SC, TC, JP, KR](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/notosanssc) | Locale-specific website and example subsets, including native TTF files | `vendor/fonts/notosanssc-OFL.txt` (identical notice for all four regional fonts) |
| Noto Sans Math and Noto Sans | Mathematical symbols and spacing | `vendor/fonts/notosansmath-OFL.txt`, `vendor/fonts/notosans-OFL.txt` |
| [Remix Icon](https://remixicon.com) | Interface glyphs in the locally hosted WOFF2 font | `remixicon/License`, titled Remix Icon License v1.0 in 4.9.1. The package metadata also contains an older identifier. The build includes the actual file. |
| [country-flag-icons](https://github.com/catamphetamine/country-flag-icons) | Local SVG flags in the language picker | MIT license in the bundled module notices |
| Better Drag, React, React DOM, scheduler | Live interactions and rendering | Bundled module notices |
| [Vue](https://github.com/vuejs/core) | Offline Vue example previews | `vue/LICENSE` in the Vue download's `LICENSE.txt` |
| qrcode and its dependencies | Generate the local share code | Bundled module notices |
| fflate | Build downloadable projects in the browser | Bundled module notices |
| @noble/hashes | Verify the package digest on origins without SubtleCrypto | Bundled module notices |
| pinyin-pro | Generate search aliases for Chinese during the build | Installed package notice. Production serves the static index. |

The logo, grip, disc and rosette are rendered by the site. [Brand rendering](tools/brand.mjs) captures the artwork from a local browser. Example downloads have a separate `LICENSE.txt`. Development skills are vendored with [their license](.agents/skills/LICENSE) and [source file hashes](.agents/skills.lock.json).

The [font generation script](tools/refresh-fonts.py) records the exact inputs. The generated subsets have distinct internal names. Web examples embed local font data. Native examples ship the matching regional TTF and instructions for registering it in the host application.
