# Better Drag Docs

The independent documentation and examples workspace for Better Drag. The site will use its own accessible UI, versioned examples and ten languages.

[简体中文](README.zh-CN.md) · [Project decisions](docs/project/README.md) · [Architecture](docs/architecture.md) · [Library](https://github.com/RunWorldZBL/better-drag)

## Development setup

This is an engineering baseline. No public website has been released. Use Node.js 24.21.0 and pnpm 10.33.1. With Node available in PATH or the default nvm directory, run from the repository root:

```sh
./tools/dev doctor
./tools/dev install --frozen-lockfile
./tools/dev check
./tools/dev check:all
```

The last command adds a headless browser probe. Install Chrome or set `CHROME_PATH` to a Chromium executable. For Windows and native prerequisites see [Environment](docs/environment.md).

`check` validates the repository and its vendored skills, checks types, runs Node tests and builds a React input fixture. It verifies the language inventory, not translation completeness. Browser checks exercise mouse, emulated touch and keyboard input. No product feature or real-device performance is certified by these probes.

## Contributing

Read the [glossary](GLOSSARY.md), [decisions](docs/adr/) and [workflow](docs/agents/workflow.md). Use [this repository’s Issues](https://github.com/RunWorldZBL/better-drag-docs/issues) for new work. Keep private records out of commits.

[MIT](LICENSE) · [Third-party skills license](.agents/skills/LICENSE)
