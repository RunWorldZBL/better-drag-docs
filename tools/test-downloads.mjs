import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strFromU8, unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import ts from 'typescript'
import { build, createServer } from 'vite'
import { getDemo, ids } from '../src/examples/catalog.ts'
import { checkNative } from './native-types.mjs'
import './prepare-examples.mjs'

async function checkFonts(page) {
  await page.evaluate(() => document.fonts.ready)
  // A matching font-family or document.fonts.check alone can hide OS fallback.
  const session = await page.context().newCDPSession(page)
  await session.send('DOM.enable')
  await session.send('CSS.enable')
  const { root } = await session.send('DOM.getDocument', { depth: -1 })
  const rendered = new Set()
  async function inspect(node) {
    const children = node.children ?? []
    const text = children.find((child) => child.nodeType === 3 && child.nodeValue.trim())
    if (text) {
      const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId: node.nodeId })
      for (const font of fonts) rendered.add(font.postScriptName)
      assert.deepEqual(
        fonts.filter((font) => !font.isCustomFont),
        [],
        `${text.nodeValue} must use bundled fonts at ${page.url()}`,
      )
    }
    await Promise.all(children.filter((child) => child.nodeType === 1).map(inspect))
  }
  const html = root.children.find((node) => node.nodeName === 'HTML')
  const body = html.children.find((node) => node.nodeName === 'BODY')
  await inspect(body.children.find((node) => node.nodeName === 'MAIN'))
  await session.detach()
  assert.ok(rendered.size > 0, 'Rendered text expected')
  return [...rendered]
}

// Exercise the bundled TTF itself, including the name used by iOS. Native
// registration and platform rendering still need the corresponding app build.
async function checkNativeFont(font, name, title) {
  const page = await browser.newPage()
  try {
    await page.setContent('<!doctype html><main></main>')
    await page.evaluate(
      async ({ name, title, data }) => {
        const face = new FontFace(name, `url(data:font/ttf;base64,${data})`)
        document.fonts.add(await face.load())
        const label = document.querySelector('main')
        label.style.fontFamily = name
        label.textContent = `${title}  A B X Y 0 … tap · end · 3 px/s`
      },
      { name, title, data: font.toString('base64') },
    )
    assert.deepEqual(await checkFonts(page), [name], title)
  } finally {
    await page.close()
  }
}

async function interact(page, id) {
  if (id === 'free') {
    const grip = page.locator('.motion-handle')
    const box = await grip.boundingBox()
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 70, y + 26, { steps: 8 })
    await page.mouse.up()
    const end = await grip.boundingBox()
    assert.ok(end.x > box.x + 25)
    assert.ok(
      Math.abs((end.y - box.y) / (end.x - box.x) - Math.tan(Math.PI / 6)) < 0.01,
      'custom axis',
    )
  } else if (id === 'tree') {
    const branches = page.locator('.bd-sort-branch')
    const first = await branches.first().textContent()
    await branches.first().focus()
    for (const key of ['Space', 'End', 'Space']) await page.keyboard.press(key)
    assert.equal(await branches.nth(3).textContent(), first)
  } else if (id === 'orbit') {
    const canvas = page.locator('.bd-studio-view canvas')
    const image = () => canvas.evaluate((canvas) => canvas.toDataURL())
    const before = await image()
    await page.locator('.bd-studio-view').press('ArrowRight')
    assert.notEqual(await image(), before)
  } else if (id === 'ring') {
    const ring = page.locator('.tool-ring')
    const label = await ring.getAttribute('aria-label')
    const value = Number(await ring.getAttribute('aria-valuenow'))
    await ring.press('ArrowRight')
    assert.equal(await ring.getAttribute('aria-label'), label)
    assert.equal(Number(await ring.getAttribute('aria-valuenow')), value + 1)
    assert.equal(await ring.getAttribute('aria-valuetext'), `${String(value + 1)}%`)
    assert.equal(await ring.locator('.tool-face').innerText(), `${String(value + 1)}%`)
  } else if (id === 'transform') {
    const readout = page.locator('.bdx-readout')
    const before = await readout.textContent()
    await page.locator('.bdx-tool').first().click()
    assert.notEqual(await readout.textContent(), before)
  }
}
function typecheck(paths, native) {
  const { options, errors } = ts.convertCompilerOptionsFromJson(
    {
      strict: true,
      noEmit: true,
      jsx: 'react-jsx',
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      lib: native ? ['ES2022'] : ['ES2022', 'DOM', 'DOM.Iterable'],
      types: ['react'],
      customConditions: native ? ['react-native'] : [],
      resolveJsonModule: true,
    },
    process.cwd(),
  )
  const program = ts.createProgram(paths, options)
  assert.deepEqual(errors, [])
  if (native) return checkNative(program)
  const diagnostics = ts.getPreEmitDiagnostics(program)
  assert.equal(
    diagnostics.length,
    0,
    ts.formatDiagnostics(diagnostics, {
      getCurrentDirectory: process.cwd,
      getCanonicalFileName: (path) => path,
      getNewLine: () => '\n',
    }),
  )
}
async function rebuild(dir, list, filename, variants) {
  // Install the downloaded artifact in the fixtures' common parent. Tooling
  // (Vite, Vue, React and type definitions) comes from the workspace's pinned install.
  await writeFile(join(dir, 'package.json'), '{"name":"verify-better-drag-archive","private":true}')
  execFileSync(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    [
      'install',
      '--prefix',
      dir,
      '--cache',
      join(dir, '..', 'npm-local'),
      '--no-save',
      '--package-lock=false',
      '--no-audit',
      '--no-fund',
      '--ignore-scripts',
      '--offline',
      `./free-js/${filename}`,
    ],
    {
      cwd: dir,
      // Exercise npm defaults independently of the parent pnpm process.
      env: Object.fromEntries(
        Object.entries(process.env).filter(([key]) => !/^npm_config_/i.test(key)),
      ),
    },
  )
  const modules = join(dir, 'node_modules')
  assert.deepEqual(
    (await readdir(modules)).filter((entry) => !entry.startsWith('.')),
    ['better-drag'],
  )
  const extracted = join(modules, 'better-drag')
  for (const entry of await readdir(extracted, { recursive: true })) {
    if (!entry.endsWith('.js') && !entry.endsWith('.d.ts')) continue
    const current = await readFile(join('node_modules/better-drag', entry))
    assert.ok(
      current.equals(await readFile(join(extracted, entry))),
      `${entry} differs between preview and downloaded package`,
    )
  }
  const web = [],
    native = [...variants]
  for (const { id, format } of list) {
    const target = join(dir, `${id}-${format}`)
    if (format === 'native') {
      native.push(join(target, 'App.tsx'))
      continue
    }
    if (format !== 'js') {
      const ext = format === 'react' ? 'tsx' : 'ts'
      web.push(join(target, `src/main.${ext}`), join(target, `full.${ext}`))
      if (getDemo(id).module === 'motion') web.push(join(target, `short.${ext}`))
    }
    const { output } = await build({
      root: join(target, 'src'),
      configFile: false,
      logLevel: 'error',
      build: { write: false, minify: false },
    })
    const chunks = output.filter((o) => o.type === 'chunk')
    assert.ok(
      chunks.some((chunk) =>
        Object.keys(chunk.modules).some((path) =>
          path.startsWith(join(dir, 'node_modules', 'better-drag')),
        ),
      ),
      `${target} builds the extracted tgz`,
    )
    const bundledModules = chunks.flatMap((chunk) => Object.keys(chunk.modules))
    assert.equal(
      bundledModules.some((path) => path.includes('/@vue/runtime-core/')),
      format === 'vue',
      `${target} should only bundle the Vue runtime for Vue examples`,
    )
    if (['free', 'ring', 'transform', 'tree', 'orbit'].includes(id)) {
      const page = await browser.newPage()
      page.on('pageerror', (e) => errors.push(e.message))
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url())
        const entry = output.find((o) => o.fileName === url.pathname.slice(1))
        if (!entry || url.origin !== 'http://localhost') return route.abort()
        const type =
          entry.type === 'chunk'
            ? 'text/javascript'
            : entry.fileName.endsWith('.css')
              ? 'text/css'
              : 'text/html'
        return route.fulfill({ body: entry.code ?? entry.source, contentType: type })
      })
      await page.goto('http://localhost/index.html')
      await page.waitForSelector('#app *', { timeout: 2000 })
      await checkFonts(page)
      await interact(page, id)
      assert.deepEqual(errors, [])
      await page.close()
    }
  }
  typecheck(native, true)
  typecheck(web, false)
}

const server = await createServer({
  configFile: false,
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  plugins: [
    {
      name: 'download-test',
      configureServer(server) {
        server.middlewares.use('/check', (_req, res) => {
          res.setHeader('Content-Type', 'text/html')
          res.end('<!doctype html><title>Download test</title>')
        })
      },
    },
  ],
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
const dir = await mkdtemp(resolve('.artifacts/examples/check-'))
try {
  await server.listen()
  const page = await browser.newPage()
  await page.goto(`${server.resolvedUrls.local[0]}check`)
  const fontRequests = new Set()
  const downloadOnly = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (/\/(readme|snapshot|archive)\.ts$|\.iife\.js$|\.tgz$|\/archive\.json$/.test(pathname))
      downloadOnly.push(pathname)
    if (pathname.includes('/fonts/export/')) fontRequests.add(pathname.split('/').at(-1))
  })
  await page.evaluate(async () => {
    const { formats } = await import('/src/export/index.ts')
    formats('nested')
  })
  assert.deepEqual(downloadOnly, [], 'Reading available formats should not load ZIP resources')
  assert.equal(fontRequests.size, 0, 'No download fonts before the first export')
  const list = await page.evaluate(async (ids) => {
    const { formats, archive } = await import('/src/export/index.ts')
    // A direct export must work in a blank page before any guide or demo has loaded.
    if (!(await archive('nested', {}, 'js', 'en')).size) throw Error('Empty standalone download')
    const { loadSource } = await import('/src/export/sources.ts')
    await Promise.all(ids.map(loadSource))
    return ids.flatMap((id) => formats(id).map((format) => ({ id, format })))
  }, ids)
  assert.deepEqual([...fontRequests].sort(), ['en-license.txt', 'en-tools.css'])
  assert.equal(list.length, 117)
  assert.deepEqual(
    list.filter(({ format }) => format === 'vue').map(({ id }) => id),
    ids,
  )
  const manifest = JSON.parse(await readFile('vendor/artifact.json', 'utf8'))
  const tgz = await readFile(`vendor/${manifest.sha256.slice(0, 16)}/${manifest.filename}`)
  const { locales } = JSON.parse(await readFile('config/locales.json', 'utf8'))
  const languages = Object.keys(locales)
  const variantIds = [
    ['free', { bounded: false }],
    ['axis', { axis: 'dynamic', switchThreshold: 12 }],
    ['bounce', { bounded: true, friction: 4, maxSpeed: 3000, restitution: 0.2, touchThreshold: 9 }],
    ['multi', { secondPointer: 'cancel' }],
    ['recognizers', { mode: 'exclusive' }],
    ['controlled', { mode: 'events' }],
    ['transform', { rotation: false }],
  ]
  const variants = await page.evaluate(async (pairs) => {
    const { sample } = await import('/src/export/index.ts')
    return pairs.map(([id, values]) => sample(id, values, 'native', 'en').source)
  }, variantIds)
  await mkdir(dir, { recursive: true })
  for (const [index, source] of variants.entries())
    await writeFile(join(dir, `native-${index}.tsx`), source)
  const saved = await page.evaluate(
    async ({ languages, list }) => {
      const { sample } = await import('/src/export/index.ts')
      let count = 0
      for (const locale of languages)
        for (const { id, format } of list) {
          const result = sample(id, { axis: '</script>', mode: 'alert(0)' }, format, locale)
          if (
            !result.source ||
            result.source.includes('</script>') ||
            result.full?.includes('alert(0)')
          )
            throw Error(`${id} validation`)
          count++
        }
      return count
    },
    { languages, list },
  )
  assert.equal(saved, languages.length * list.length)
  const readmes = { native: new Set(), web: new Set() }

  for (const [i, { id, format }] of list.entries()) {
    const locale = languages[i % languages.length]
    const result = await page.evaluate(
      async ({ id, format, locale }) => {
        const { sample, archive } = await import('/src/export/index.ts')
        const settings = {
          axis: 'angle',
          angle: 30,
          mode: id === 'recognizers' ? 'sequence' : 'controlled',
          grid: 28,
          columns: 4,
          secondPointer: 'takeover',
          maxScale: 4.5,
          inject: '</script>',
        }
        const snippet = sample(id, settings, format, locale)
        const zip = await archive(id, settings, format, locale)
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onerror = reject
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(zip)
        })
        return { data, snippet }
      },
      { id, format, locale },
    )
    assert.ok(!result.snippet.source.includes('</script>'))
    const files = unzipSync(Buffer.from(result.data, 'base64'))
    assert.ok(Buffer.from(files[manifest.filename]).equals(tgz))
    const readme = strFromU8(files['README.md'])
    assert.match(strFromU8(files['LICENSE.txt']), /SIL OPEN FONT LICENSE/i)
    assert.ok(readme.includes(manifest.sha256))
    readmes[format === 'native' ? 'native' : 'web'].add(readme.split('\n')[2])
    assert.equal(
      JSON.parse(strFromU8(files['package.json'])).dependencies['better-drag'],
      `file:./${manifest.filename}`,
    )
    const target = join(dir, `${id}-${format}`)
    for (const [path, content] of Object.entries(files)) {
      assert.match(path, /^(src\/)?[\w-][\w.+-]*$/)
      if (path !== manifest.filename && !path.endsWith('.ttf'))
        assert.doesNotMatch(strFromU8(content), /\/Users\/|C:\\Users\\|\/home\/\w+\//)
      await mkdir(resolve(target, path, '..'), { recursive: true })
      await writeFile(join(target, path), content)
    }
    if (format === 'native') {
      const name = `BetterDrag-${locale.replaceAll('-', '')}`
      const font = Buffer.from(files[`${name}.ttf`])
      assert.equal(font.readUInt32BE(0), 0x00010000)
      await checkNativeFont(font, name, readme.split('\n')[0].slice(2))
      assert.ok(result.snippet.source.includes(name))
      assert.ok(readme.includes(`${name}.ttf`))
      assert.match(readme, /android\/app\/src\/main\/assets\/fonts\//)
      assert.match(readme, /UIAppFonts/)
      assert.equal(strFromU8(files['App.tsx']), result.snippet.source)
      assert.equal(files['index.html'], undefined)
      continue
    }
    assert.ok(strFromU8(files['index.html']).includes(`<html lang="${locale}">`))
    const fonts = strFromU8(files['src/fonts.css'])
    assert.match(fonts, /data:font\/woff2;base64,/)
    assert.doesNotMatch(fonts, /(?:https?:\/\/|@import|local\()/i)
    assert.ok(strFromU8(files['index.html']).includes(fonts))
    const { full, source, language } = result.snippet
    assert.ok(full.includes("from 'better-drag"))
    assert.ok(!full.includes("from './demo.js'"))
    if (format === 'vue') {
      const pkg = JSON.parse(strFromU8(files['package.json']))
      assert.match(pkg.dependencies.vue, /^3\./)
      assert.equal(pkg.dependencies.react, undefined)
      assert.match(strFromU8(files['LICENSE.txt']), /Evan\) You/)
      assert.match(full, /from 'vue'/)
      assert.match(source, /from 'better-drag\/vue'/)
      for (const entry of [full, strFromU8(files['src/main.ts'])]) {
        assert.match(entry, /import { useDragEffect } from 'better-drag\/vue'/)
        assert.match(entry, /useDragEffect\(host, start\)/)
      }
      if (getDemo(id).module !== 'motion') assert.equal(strFromU8(files['src/main.ts']), source)
      assert.equal(language, 'ts')
    } else assert.equal(language, format === 'react' ? 'tsx' : format)
    await writeFile(join(target, `full.${language}`), full)
    await writeFile(join(target, `short.${language}`), source)
    const offline = await browser.newPage({ viewport: { width: 375, height: 730 } })
    await offline.context().setOffline(true)
    offline.on('pageerror', (e) => errors.push(`${id} ${format} ${e.message}`))
    offline.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url())
    })
    await offline.goto(pathToFileURL(join(target, 'index.html')).href)
    await offline.waitForSelector('#app *', { timeout: 2000 })
    assert.deepEqual(
      await offline
        .locator('[aria-description]')
        .evaluateAll((nodes) =>
          nodes
            .map((el) => el.getAttribute('aria-description'))
            .filter((value) => /^[a-z]+\.[a-zA-Z]+$/.test(value ?? '')),
        ),
      [],
      `${id} has translated instructions`,
    )
    if (id === 'free') {
      assert.match(
        await offline.locator('body > p, header p, main p').first().innerText({ timeout: 1000 }),
        /30°/,
      )
      assert.match(strFromU8(files['src/index.html']), /30°/)
    }
    await checkFonts(offline)
    await interact(offline, id)
    assert.equal(
      await offline.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `${id} fits mobile`,
    )
    if (format === 'vue') {
      const mounted = offline.locator('#app[data-v-app] > div > *')
      assert.ok(await mounted.count(), id)
      await offline.evaluate(() =>
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
      )
      assert.ok(await mounted.count(), 'Retained for back/forward navigation')
      const children = await offline.locator('#app > div').evaluate((host) => {
        window.dispatchEvent(new PageTransitionEvent('pagehide'))
        return host.childElementCount
      })
      assert.equal(children, 0, `${id} must dispose the demo inside the detached Vue host`)
      assert.equal(await offline.locator('#app *').count(), 0, id)
    }
    assert.deepEqual(errors, [])
    await offline.close()
  }
  assert.equal(readmes.web.size, languages.length)
  assert.ok(readmes.native.size >= 5)
  const valid = await page.evaluate(async () => {
    Object.defineProperty(crypto, 'subtle', { value: undefined, configurable: true })
    const { archive } = await import('/src/export/index.ts')
    return (await archive('free', { axis: 'y', inertia: true }, 'js', 'en')).size
  })
  assert.ok(valid > 0)
  await page.route('**/*.tgz', (route) => route.fulfill({ body: Buffer.from([31, 139, 0]) }))
  for (const webCrypto of [false, true]) {
    assert.equal(
      await page.evaluate(async (webCrypto) => {
        if (webCrypto) Reflect.deleteProperty(crypto, 'subtle')
        const { archive } = await import('/src/export/index.ts')
        try {
          await archive('free', {}, 'js', 'en')
        } catch (error) {
          return error.message
        }
        return 'unexpected success'
      }, webCrypto),
      'Package checksum mismatch',
    )
  }
  await rebuild(
    dir,
    list,
    manifest.filename,
    variants.map((_, i) => join(dir, `native-${i}.tsx`)),
  )
  console.log(`Verified all ${list.length} downloadable projects.`)
} finally {
  await browser.close()
  await server.close()
  await rm(dir, { recursive: true, force: true })
}
