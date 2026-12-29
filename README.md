[![Better Drag Docs · 27 live demos. Take one for a spin.](docs/brand/readme.png)](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/)

<p align="center">
  <a href="https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/">⚡ <strong>Open the site</strong></a> &nbsp; · &nbsp;
  <a href="https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/examples/">Examples</a> &nbsp; · &nbsp;
  <a href="https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/api/">API reference</a> &nbsp; · &nbsp;
  <a href="https://github.com/RunWorldZBL/better-drag">Library</a> &nbsp; · &nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>

## Documentation you can throw across the screen

Send a tile flying. Twist a poster. Drag three cards into the next column. Then change one setting and watch what happens to the motion, the events and the code.

**27 interactive examples　·　10 guides　·　10 languages**

| Start here | Get your hands on it |
| --- | --- |
| [Recipes](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/recipes/) | Compare handoff modes, preview queues and multi-select boards. Copy working TypeScript. |
| [Showcase](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/showcase/) | Play with the official demos and [submit your own project](https://github.com/RunWorldZBL/better-drag/issues/new?template=showcase.yml). |
| [First drag](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/guide/start/) | Get the matching build and move an element with a few lines of TypeScript. |
| [Pinch and rotate](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/lab/transform/) | Pinch and rotate a poster. Watch the scale and angle change. |
| [Sortable board](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/lab/board/?gripOnly=true&capacity=6) | Grab a six-dot handle and move a selection across columns. |
| [Performance](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/performance/#compare) | Set the scale to 10,000 bindings and compare dev.3 and dev.4 release times. |

**This is the website source.** [better-drag](https://github.com/RunWorldZBL/better-drag) powers the gestures and physics. This repository contains the React site, UI components, translations and demos. [better-drag-site](https://github.com/RunWorldZBL/better-drag-site) hosts the static output built for GitHub Pages.

## Use the library

Install [Better Drag 1.0.0](https://www.npmjs.com/package/better-drag/v/1.0.0) in your own app.

```sh
npm install better-drag@1.0.0
```

The command above installs the stable release. To try `better-drag/vue`, download the Vue starter from the local framework guide, extract it and run `npm ci` and `npm run dev`. For an existing project, copy the included tarball and run `npm install ./better-drag-1.1.0-dev.1.tgz`. The preview is unpublished. The performance reports keep the original dev.3 and dev.4 measurements.

For a page without a bundler, download a basic or full IIFE or ESM file from [GitHub](https://github.com/RunWorldZBL/better-drag/tree/f3e0ec22173bf3508c91a453aa8ee289181b8251/browser/1.1.0-dev.1). Check its SHA-256 against `SHA256SUMS` and serve it from your own site. The preview package no longer contains the four standalone scripts. The [stable release](https://www.npmjs.com/package/better-drag/v/1.0.0) keeps its existing files.

## Run the full site locally

Use Node.js 24.21.0 and pnpm 10.33.1. The locked dependency is a local archive of the library. A separate library checkout is only needed when updating that archive.

```sh
./tools/dev install --frozen-lockfile
./tools/dev dev
```

Open the loopback URL printed by Vite. For the complete static site, including archived versions, use `./tools/dev build` and `./tools/dev preview`. Hosting assumes the root of a domain. A loopback QR code points at the scanning device. To share across devices, use a private origin that both can reach.

To serve the same verified snapshot on a computer and phone, build the site and run `./tools/dev preview:pair --lan <local-private-IPv4> --port 4173` on a trusted network. Both listeners switch together after a successful build. See [preview and font checks](docs/environment.md).

## A five-minute tour

1. Drag any of the three shapes or focus one and press the arrow keys. Choose **Open playground**.
2. Try **Free drag**. Compare the default release with inertia, then add snapping. The option guide distinguishes demo settings from library defaults. Switch between the event log, graph and changed values.
3. Open the code tab. Copy a snippet or download a project with the exact package used by the example. JavaScript, TypeScript, React and Vue 3 downloads include an offline `index.html`. Native downloads include `App.tsx` for a React Native project.
4. Search for `onRelease` with Ctrl/⌘ K. Jump to the member, switch language and save the page. Choose a different version to compare the same location.
5. In **DevTools**, record a gesture and replay it. Recordings stay in memory until you choose to export. The site uses no analytics.

Open **Performance** from the home page or search for `P95`. Compare movement and release costs for dev.3 and dev.4 at the same scale. Expand the timings to see how long it takes to create and tear down a group of bindings. Check the [raw movement samples](vendor/scale.json), [release timings](vendor/release-cost.json), [display measurements](vendor/display.json) and [same-task comparisons](vendor/comparison.json). **Test this device** only runs on request. It uses simulated input in the current tab and does not upload results.

Open **Versions** to compare previews. In dev.4, a gesture started inside a release callback keeps running even if it reuses the previous pointer ID. See the [migration guide](docs/integration.md#从-dev3-迁移到-dev4). In the [board demo](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/lab/board/?gripOnly=true&capacity=6), drag a handle to move a card. When a column overflows, swipe a card title to scroll. In the [paired preview](https://runworldzbl.github.io/better-drag-site/v/1.0.0/en/lab/preview/?compareKeys=true&flushOnRelease=true&debounce=500&latency=120), release the slider to start A while B still waits. The graph tracks each result separately.

The site covers ten guides, 27 examples and ten languages. The home page uses the first supported language in your browser preferences and falls back to English. The language menu remembers your choice. Select “Use browser language” to resume automatic matching. Links that specify a language keep it without changing your preference. Appearance, accessibility preferences, saved pages and reading history stay in the browser.

To move a verified build to another machine, run `./tools/dev package:site` after a clean build and checks. Extract the ZIP under `.artifacts/` into an empty folder and serve that folder at the root of a local HTTP server. The package includes the 1.1.0-dev.1 and 1.1.0-dev.0 previews, 1.0.0 and five previews of 1.0.0. It works without a connection to the registry.

## Work on the site

```sh
./tools/dev doctor
./tools/dev check
./tools/dev check:all
```

`check` validates the source, extracted API, translations and examples and builds the static site. `check:all` also exercises the browser UI, downloads, keyboard and touch paths, accessibility checks and incremental rebuilds. Install Chrome first. See [environment](docs/environment.md) for Firefox and WebKit and [native examples](docs/native-examples.md) for the separate simulator workflow.

- [Update the library and preserve old versions](docs/integration.md)
- [Product decisions](docs/project/README.md) · [UI specification](docs/ui-spec.md) · [Review](docs/review.md)
- [Glossary](GLOSSARY.md) · [Workflow](docs/agents/workflow.md) · [GitHub Issues](https://github.com/RunWorldZBL/better-drag-docs/issues)
- [Third-party notices](THIRD_PARTY.md) · [Skills license](.agents/skills/LICENSE)

The [live site](https://runworldzbl.github.io/better-drag-site/) serves the current stable release. The full build includes older versions and downloadable examples. The source is [MIT licensed](LICENSE). Fonts, icons and third-party components keep their own licenses.

[Architecture](docs/architecture.md) · [Verification](docs/verification.md) · [Acceptance tracker](docs/project/traceability.md)

[Report a docs issue](https://github.com/RunWorldZBL/better-drag-docs/issues/new?template=docs.yml) · [Adding examples and reviewing submissions](docs/collections.md)
