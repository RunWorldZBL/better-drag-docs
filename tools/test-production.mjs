import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import jsqr from 'jsqr'
import { chromium, firefox, webkit } from 'playwright-core'
import { PNG } from 'pngjs'
import { checkCollections } from './collections-check.ts'
import { current, startBrowser, versions } from './preview-fixture.mjs'

const pin = JSON.parse(readFileSync('vendor/artifact.json', 'utf8'))
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
async function iconCheck(page) {
  const empty = await page.locator('i[class^="ri-"]').evaluateAll((icons) =>
    icons
      .filter((el) => {
        const content = getComputedStyle(el, '::before').content
        return content === 'none' || content === '""' || !content
      })
      .map((el) => el.className),
  )
  assert.deepEqual([...new Set(empty)], [], page.url())
  assert.ok(await page.evaluate(() => document.fonts.check('18px remixicon')))
}

async function firstPaint(create, origin) {
  for (const [system, saved, expected, path] of [
    ['dark', null, 'dark', ''],
    ['light', 'dark', 'dark', 'examples/'],
    ['dark', 'light', 'light', 'api/DragOptions/'],
    ['dark', 'system', 'dark', 'lab/free/'],
    ['light', 'dark', 'dark', 'lab/free/?sensitivity=2.5&threshold=12'],
    ['dark', 'system', 'dark', 'examples/?filter=basics&q=photo'],
  ]) {
    const page = await create({ colorScheme: system, reducedMotion: 'no-preference' })
    if (!path) await page.addInitScript(() => localStorage.setItem('better-drag.locale', 'zh-CN'))
    if (saved)
      await page.addInitScript((theme) => {
        localStorage.setItem('better-drag.preferences', JSON.stringify({ theme }))
      }, saved)
    const { promise, resolve } = Promise.withResolvers()
    await page.route('**/*.js', async (route) => {
      await promise
      await route.continue()
    })
    const palette = () =>
      page.evaluate(() => {
        const color = (el) => getComputedStyle(el).backgroundColor
        return [
          getComputedStyle(document.documentElement).colorScheme,
          color(document.documentElement),
          ...Array.from(
            document.querySelectorAll(
              '.api-nav input, .search-box, .range-value, input[type=range]',
            ),
            color,
          ),
        ]
      })
    let initial
    let field
    let title
    try {
      const url = path ? new URL(`v/${pin.version}/en/${path}`, origin).href : origin
      await page.goto(url, { waitUntil: 'commit' })
      await page.waitForSelector(path ? 'main h1' : 'html[lang=zh-CN] main h1')
      initial = await palette()
      if (!path) title = await page.locator('.hero h1').elementHandle()
      if (path) {
        field = await page.locator('main input:not([type=range])').first().elementHandle()
        await field.focus()
        if (path.includes('q=photo')) {
          assert.equal(await field.inputValue(), 'photo')
          await field.fill('')
        }
        if (path.includes('sensitivity=')) {
          assert.equal(
            await page.locator('.param-sensitivity input[type=number]').inputValue(),
            '2.5',
          )
          assert.equal(await page.locator('.param-threshold input[type=range]').inputValue(), '12')
          await field.fill('1')
        }
        if (path === 'examples/') await field.fill('drag')
      }
    } finally {
      resolve()
    }
    await page.waitForSelector('html[data-ready]')
    assert.equal(initial[0], expected, `first paint with ${system} OS and ${saved} preference`)
    assert.deepEqual(await palette(), initial, `stable controls while starting ${path}`)
    if (title) {
      await page.waitForSelector('html[lang=zh-CN]')
      assert.ok(
        await title.evaluate((el) => el.isConnected),
        'the saved locale must not restart the title animation',
      )
    }
    if (field) {
      assert.ok(await field.evaluate((el) => el.isConnected && document.activeElement === el), path)
      if (path === 'examples/') {
        await page.waitForURL(/q=drag/)
        assert.equal(await field.inputValue(), 'drag')
      }
      if (path.includes('q=photo')) {
        await page.waitForFunction(() => !new URLSearchParams(location.search).has('q'))
        assert.equal(new URL(page.url()).searchParams.get('filter'), 'basics')
        assert.equal(await field.inputValue(), '')
      }
      if (path.includes('sensitivity=')) {
        assert.equal(await field.inputValue(), '1')
        await field.press('Enter')
        await page.waitForFunction(() => !new URLSearchParams(location.search).has('sensitivity'))
        assert.equal(new URL(page.url()).searchParams.get('threshold'), '12')
      }
    }
    await page.context().close()
  }
}

if (pin.version === '1.1.0-dev.1')
  assert.deepEqual(
    versions.map((entry) => entry.version),
    [
      '1.1.0-dev.1',
      '1.1.0-dev.0',
      '1.0.0',
      '1.0.0-dev.4',
      '1.0.0-dev.3',
      '1.0.0-dev.2',
      '1.0.0-dev.1',
      '1.0.0-dev.0',
    ],
  )
const preview = /^1\.0\.0-dev\.(\d+)$/.exec(pin.version)
if (preview) {
  const index = Number(preview[1])
  assert.deepEqual(
    versions.map((entry) => entry.version),
    Array.from({ length: index + 1 }, (_, i) => `1.0.0-dev.${index - i}`),
  )
}
// Walk adjacent versions in both directions, then jump directly between the endpoints.
const roundTrip = [...versions.slice(1), ...versions.slice(0, -1).reverse()]
if (versions.length > 2) roundTrip.push(versions.at(-1), current)

async function checkExampleDownload(page, target) {
  const download = page.waitForEvent('download')
  await page.locator('[data-download=js]').click()
  const file = await download
  const files = unzipSync(readFileSync(await file.path()))
  const name = `better-drag-${target.version}.tgz`
  assert.equal(
    JSON.parse(strFromU8(files['package.json'])).dependencies['better-drag'],
    `file:./${name}`,
  )
  assert.equal(sha(files[name]), target.sha256)
  assert.match(strFromU8(files['src/main.js']), /axis["']?\s*:\s*['"]y['"]/)
}

async function searchOpening(create, visit) {
  const page = await create({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    localStorage.setItem('better-drag.saved', JSON.stringify(['lab/axis', 'lab/free', 'lab/board']))
    localStorage.setItem('better-drag.recent', JSON.stringify(['guide/start', 'api/DragOptions']))
  })
  await page.bringToFront()
  await visit(page, 'en/')
  // Observe the actual painted state independently of the display's frame callbacks.
  // Keep the same action deadline and report which condition failed on headless runs.
  const introduction = () => {
    const hero = document.querySelector('.hero')
    return {
      visible: document.visibilityState,
      painted: !!hero?.querySelector('[data-shape="flower"][aria-busy="false"]'),
      running: hero
        ?.getAnimations({ subtree: true })
        .filter((animation) => animation.playState === 'running')
        .map((animation) => animation.animationName ?? animation.transitionProperty),
    }
  }
  try {
    await page.waitForFunction(
      () => {
        const hero = document.querySelector('.hero')
        return (
          hero?.querySelector('[data-shape="flower"][aria-busy="false"]') &&
          !hero
            .getAnimations({ subtree: true })
            .some((animation) => animation.playState === 'running')
        )
      },
      undefined,
      { polling: 50 },
    )
  } catch (error) {
    console.error('Search opening before click', await page.evaluate(introduction))
    throw error
  }
  const gate = Promise.withResolvers()
  await page.route(
    '**/search/en.json',
    async (route) => {
      await gate.promise
      await route.continue()
    },
    { times: 1 },
  )
  const field = page.locator('dialog.search input')
  const position = () => field.evaluate((el) => el.offsetTop + el.closest('dialog').offsetTop)
  const height = () => page.locator('dialog.search').evaluate((el) => el.offsetHeight)
  let top, initialHeight
  try {
    await page.locator('.search-trigger').click()
    assert.ok(await field.evaluate((el) => el.matches(':focus')))
    assert.equal(await page.locator('.search-scroll').getAttribute('aria-busy'), 'true')
    top = await position()
    initialHeight = await height()
  } finally {
    gate.resolve()
  }
  await page.locator('[data-saved] li').first().waitFor()
  assert.equal(await position(), top, 'the input stays in place as saved pages arrive')
  assert.equal(await height(), initialHeight, 'the dialog reserves space for the list')
  await field.fill('drag')
  await page.locator('[data-result]').first().waitFor()
  assert.equal(await position(), top, 'the input stays in place when results replace saved pages')
  await page.context().close()
}

async function languageEntry(create, origin) {
  const page = await create({ locale: 'zh-HK', reducedMotion: 'reduce' })
  // Simulate the old English landing page on an existing visitor's device.
  await page.addInitScript(() => {
    if (localStorage.getItem('better-drag.locale') === null)
      localStorage.setItem('better-drag.locale', 'en')
  })
  const visit = async (path, locale) => {
    await page.goto(new URL(path, origin).href)
    await page.waitForSelector('html[data-ready]')
    await page.bringToFront()
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.locator('html').getAttribute('lang'), locale, path)
  }
  await visit('?ref=docs#examples', 'zh-TW')
  assert.ok(page.url().endsWith('?ref=docs#examples'))
  const choose = async (selector, lang) => {
    try {
      await page.locator('[data-action=language]').click()
      await page.locator(selector).click()
      await page.waitForSelector(`html[lang="${lang}"]`)
    } catch (error) {
      const state = await page.evaluate(() => ({
        path: location.pathname,
        language: document.documentElement.lang,
        visibility: document.visibilityState,
        button: document.querySelector('[data-action=language]')?.getBoundingClientRect().toJSON(),
        animations: document.getAnimations().map((a) => a.playState),
      }))
      throw new Error(`Selecting ${lang}: ${JSON.stringify(state)}`, { cause: error })
    }
  }
  // An older archived translation still writes its language on every visit.
  await page.evaluate(() => localStorage.setItem('better-drag.locale', 'ja'))
  await visit('', 'zh-TW')
  await choose('[data-language=en]', 'en')
  await visit(`v/${pin.version}/ja/lab/free/?axis=x`, 'ja')
  await visit('index.html', 'en')
  await visit(`v/${pin.version}/fr/lab/free/?axis=x`, 'fr')
  await choose('[data-language-auto]', 'zh-TW')
  assert.ok(page.url().endsWith('/zh-TW/lab/free/?axis=x'))
  await visit(`v/${pin.version}/`, 'zh-TW')
  await page.context().close()

  const blocked = await create({ locale: 'ja-JP' })
  await blocked.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw Error('Unavailable')
      },
    })
  })
  await blocked.goto(origin)
  await blocked.waitForSelector('html[data-ready][lang=ja]')
  await blocked.context().close()
}

async function offlineVersions(create, visit) {
  const page = await create()
  try {
    await page.route('**/versions.json', (route) => route.abort())
    await visit(page, 'en/versions/')
    await page.locator('.version-list[aria-busy=false]').waitFor()
    assert.deepEqual(
      await page
        .locator('[data-version]')
        .evaluateAll((links) => links.map((a) => a.dataset.version)),
      versions.map((item) => item.version),
      'Preserve the current release and newest archives first without the network index',
    )
  } finally {
    await page.context().close()
  }
}

async function checkVersionFallback(create, visit) {
  // A fragment-only goto reuses the current document and has no HTTP response.
  // Open each deep link in its own context so visit can verify the real request.
  const fresh = () => create({ locale: 'en-US', reducedMotion: 'reduce' })
  const prior = versions.slice(1).find((item) => item.version === '1.0.0-dev.3')
  if (prior) {
    for (const section of ['compare', 'local', 'display', 'peers']) {
      const page = await fresh()
      try {
        const path = `zh-CN/performance/#${section}`
        await visit(page, path)
        for (const target of [prior, current]) {
          await page.locator('.header-version').click()
          const link = page.locator(`dialog [data-version="${target.version}"]`)
          assert.doesNotMatch(await link.innerText(), /此版本没有该章节/)
          await link.click()
          await page.waitForURL((url) => url.href.endsWith(`/v/${target.version}/${path}`))
          await page.locator('html[data-ready]').waitFor()
          await page.locator(`#${section}`).waitFor()
          assert.equal(await page.locator('[data-missing-anchor]').count(), 0)
        }
      } finally {
        await page.context().close()
      }
    }
    for (const section of ['changes', 'migration']) {
      const page = await fresh()
      try {
        await visit(page, `zh-CN/versions/#${section}`)
        await page.locator(`#${section}`).waitFor()
        await page.locator('.header-version').click()
        for (const target of versions) {
          const link = page.locator(`dialog [data-version="${target.version}"]`)
          const href = await link.getAttribute('href')
          if (
            target === current ||
            target.version === '1.1.0-dev.0' ||
            target.version === '1.0.0' ||
            target.version === '1.0.0-dev.4'
          ) {
            assert.ok(href.endsWith(`/v/${target.version}/zh-CN/versions/#${section}`))
            assert.doesNotMatch(await link.innerText(), /此版本没有该章节/)
          } else {
            assert.ok(href.endsWith(`/v/${target.version}/zh-CN/versions/`))
            assert.match(await link.innerText(), /此版本没有该章节.*版本历史/s)
          }
        }
        await page.locator(`dialog [data-version="${prior.version}"]`).click()
        await page.waitForURL(`**/v/${prior.version}/zh-CN/versions/`)
        await page.locator('html[data-ready]').waitFor()
        await page.locator('.version-list').waitFor()
        assert.equal(await page.locator('[data-missing-anchor]').count(), 0)
      } finally {
        await page.context().close()
      }
    }
  }
  const page = await fresh()
  try {
    await visit(page, 'zh-CN/performance/#compare')
    await page.locator('.header-version').click()
    const older = versions.filter((item) => /^1\.0\.0-dev\.[012]$/.test(item.version))
    for (const item of older) {
      const old = page.locator(`dialog [data-version="${item.version}"]`)
      await old.waitFor()
      assert.ok((await old.getAttribute('href')).endsWith('/zh-CN/performance/#actual'))
      assert.match(await old.innerText(), /此版本没有该章节.*浏览器实测/s)
    }
    await page.locator(`dialog [data-version="${older[0].version}"]`).click()
    await page.waitForURL('**/zh-CN/performance/#actual')
    await page.locator('#actual').waitFor()
    assert.equal(await page.locator('#compare').count(), 0)
  } finally {
    await page.context().close()
  }
}

async function walk(engine) {
  const { create, visit, close, version, origin } = await startBrowser(engine)
  try {
    if (engine === chromium) await offlineVersions(create, visit)
    await firstPaint(create, origin)
    await languageEntry(create, origin)
    await searchOpening(create, visit)
    const collections = await create({
      locale: 'zh-CN',
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    })
    await checkCollections(collections, visit)
    await visit(collections, 'zh-CN/guide/frameworks/')
    await collections.locator('.framework-list a[href="#vue"]').click()
    await collections.waitForURL('**/guide/frameworks/#vue')
    await collections.locator('#vue summary').click()
    assert.match(await collections.locator('#vue pre').innerText(), /useDrag, vDrag/)
    assert.equal(await collections.locator('#vue a[href$="/api/useDrag/"]').count(), 0)
    assert.equal(await collections.locator('.guide-section a[download]').count(), 4)
    const api = collections.locator('#vue a[href$="/api/vue-useDrag/"]')
    await api.click()
    await collections.waitForURL('**/api/vue-useDrag/')
    assert.match(await collections.locator('main').innerText(), /better-drag\/vue/)
    await collections.locator('.doc-version').click()
    assert.match(
      await collections.locator('dialog [data-version="1.1.0-dev.1"]').innerText(),
      /开发预览/,
    )
    const stableApi = collections.locator('dialog [data-version="1.0.0"]')
    assert.match(await stableApi.innerText(), /最新正式版/)
    assert.equal(await stableApi.getAttribute('href'), '/v/1.0.0/zh-CN/api/')
    await stableApi.click()
    await collections.waitForURL('**/v/1.0.0/zh-CN/api/')
    await collections.waitForSelector('html[data-ready]')
    await collections.locator('.doc-version').click()
    const previewApi = collections.locator('dialog [data-version="1.1.0-dev.1"]')
    assert.doesNotMatch(await previewApi.innerText(), /最新正式版/)
    assert.match(await stableApi.innerText(), /最新正式版/)
    await previewApi.click()
    await collections.waitForURL('**/v/1.1.0-dev.1/zh-CN/api/')
    await collections.close()
    const page = await create({ locale: 'en-US', reducedMotion: 'reduce' })
    await visit(page, '/')
    const grip = page.locator('[data-shape=grip]')
    const x = (await grip.boundingBox()).x
    await grip.press('ArrowRight')
    assert.ok((await grip.boundingBox()).x > x)
    await iconCheck(page)
    await page.locator('[data-reset=hero]').click()
    await page.locator('[data-action=language]').click()
    await page.locator('[data-language=zh-CN]').click()
    await page.waitForSelector('html[lang=zh-CN]')
    await page.keyboard.press('Control+k')
    const query = page.locator('dialog input[type=search]')
    await query.fill('DragOptions.axis')
    await page.locator('[data-result="api/DragOptions"]').first().waitFor()
    await query.press('Enter')
    await page.waitForSelector('[id="DragOptions.axis"]')
    assert.match(page.url(), /zh-CN\/api\/DragOptions\/#DragOptions.axis$/)
    assert.ok(
      await page
        .locator('[id="DragOptions.axis"] p')
        .innerText()
        .then((t) => /\p{Script=Han}/u.test(t)),
    )
    await iconCheck(page)
    await page.locator('[id="DragOptions.axis"] summary').click()
    await page.locator('[id="DragOptions.axis"] pre').waitFor()
    await visit(page, 'en/examples/')
    await iconCheck(page)
    assert.equal(await page.locator('[data-example-link]').count(), 27)
    await page.locator('[data-example-link=free]').click()
    await page.locator('.lab-stage .motion-handle').waitFor()
    await page.locator('.param-axis button').filter({ hasText: 'Horizontal' }).first().click()
    await page.waitForURL(/axis=x/)
    await page.locator('.lab-stage .motion-handle').press('ArrowRight')
    assert.match(await page.locator('.motion-xy').innerText(), /X 10\s+Y 0/)
    await page.locator('[data-action=share]').click()
    const image = page.locator('.share-image')
    await image.waitFor()
    const png = PNG.sync.read(
      Buffer.from((await image.getAttribute('src')).split(',')[1], 'base64'),
    )
    const result = jsqr(new Uint8ClampedArray(png.data), png.width, png.height)
    assert.equal(result?.data, page.url())
    await page.keyboard.press('Escape')
    await iconCheck(page)
    for (const pin of versions) {
      const split = pin.version === '1.1.0-dev.1'
      const vue = split || pin.version === '1.1.0-dev.0'
      const stable = pin.version === '1.0.0' || vue
      await visit(page, 'ja/versions/', pin)
      await page.locator(`[data-version="${current.version}"]`).waitFor()
      await page.waitForFunction(
        (count) => document.querySelectorAll('[data-version]').length === count,
        versions.length,
      )
      assert.equal(await page.locator('[data-version]').count(), versions.length)
      const notes = page.locator('.report-main')
      const migration = await notes.locator('section').last().locator('p').innerText()
      const links = await notes
        .locator('a[href*="/lab/"]')
        .evaluateAll((list) => list.map((a) => a.pathname))
      const labs = `/v/${pin.version}/ja/lab/`
      if (pin.version === '1.0.0-dev.0') {
        assert.doesNotMatch(migration, /touchHandle|whenIdle|attach/)
        assert.deepEqual(links, [])
      } else if (pin.version === '1.0.0-dev.1') {
        assert.match(migration, /dev\.0.*touchHandle.*whenIdle/, 'dev.1 migration')
        assert.deepEqual(links, [`${labs}board/`, `${labs}preview/`])
      } else if (pin.version === '1.0.0-dev.2') {
        assert.match(migration, /dev\.1.*attach.*idle/)
        for (const id of ['axis', 'bounce', 'transform', 'nested', 'board', 'preview'])
          assert.ok(links.includes(`${labs}${id}/`), id)
        for (const term of ['lock', 'cancel("")', 'MIT', 'CDN'])
          assert.ok((await notes.innerText()).includes(term), term)
      }
      if (stable || pin.version === '1.0.0-dev.3' || pin.version === '1.0.0-dev.4') {
        if (stable || pin.version === '1.0.0-dev.4') {
          assert.match(
            migration,
            vue ? /better-drag\/vue/ : stable ? /dev\.4.*npm/s : /dev\.3.*window/s,
          )
          if (split) {
            assert.match(migration, /SHA256SUMS/)
            assert.equal(await notes.locator('#migration [data-browser-downloads] a').count(), 6)
          }
          const history = await notes.locator('h3').allTextContents()
          assert.deepEqual(history, [
            ...(split ? ['v1.1.0-dev.1'] : []),
            ...(vue ? ['v1.1.0-dev.0'] : []),
            ...(stable ? ['v1.0.0'] : []),
            'v1.0.0-dev.4',
            'v1.0.0-dev.3',
            'v1.0.0-dev.2',
            'v1.0.0-dev.1',
          ])
          const changes = await notes.innerText()
          for (const name of ['gestures()', 'pointerup', 'pointercancel', 'pointerId'])
            assert.ok(changes.includes(name))
        } else {
          assert.match(migration, /dev\.2/)
          for (const name of ['window', 'pointermove', 'gestures()', 'accept'])
            assert.ok(migration.includes(name))
          assert.ok(!(await notes.innerText()).includes('pointercancel'))
        }
        for (const id of ['axis', 'bounce', 'transform', 'nested', 'board', 'preview'])
          assert.ok(links.includes(`${labs}${id}/`), id)
        await notes.locator('a[href$="/performance/#compare"]').waitFor()
      }
      const download = page.waitForEvent('download')
      await page.locator('[download$=".tgz"]').click()
      const file = await download
      assert.equal(file.suggestedFilename(), `better-drag-${pin.version}.tgz`)
      assert.equal(sha(readFileSync(await file.path())), pin.sha256)
      await iconCheck(page)
    }
    if (engine === chromium) {
      const { locales } = JSON.parse(readFileSync('config/locales.json', 'utf8'))
      const fields = [
        'motionFixes',
        'gestureFixes',
        'checks',
        'features',
        'scaleChanges',
        ...(current.version === '1.1.0-dev.1'
          ? ['browserChanges', 'vueChanges', 'stableChanges', 'releaseChanges', 'upgradeFromVue']
          : current.version === '1.1.0-dev.0'
            ? ['vueChanges', 'stableChanges', 'releaseChanges', 'upgradeFromStable']
            : current.version === '1.0.0'
              ? ['stableChanges', 'releaseChanges', 'upgradeFromDev4']
              : current.version === '1.0.0-dev.4'
                ? ['releaseChanges', 'upgradeFromDev3']
                : ['upgradeFromDev2']),
      ]
      for (const locale of Object.keys(locales)) {
        await visit(page, `${locale}/versions/`)
        const words = JSON.parse(readFileSync('src/content/versions.json', 'utf8'))[locale]
        const text = await page.locator('.report-main').textContent()
        for (const field of fields) {
          assert.ok(
            words[field]?.trim() && text.includes(words[field]),
            `${locale} versions.${field}`,
          )
        }
      }
    }
    if (versions.length > 1) {
      await checkVersionFallback(create, visit)
      const downloaded = new Set()
      for (const path of [
        'zh-CN/lab/free/?axis=y&inertia=true',
        'ko/api/DragOptions/#DragOptions.axis',
      ]) {
        await visit(page, path)
        for (const item of roundTrip) {
          await page.locator(path.includes('/api/') ? '.doc-version' : '.header-version').click()
          await page.locator(`dialog [data-version="${item.version}"]`).click()
          await page.waitForURL((url) => url.href.endsWith(`/v/${item.version}/${path}`))
          await page.waitForSelector('html[data-ready]')
          if (path.includes('/lab/')) {
            assert.ok(
              (await page.locator('.param-axis button').nth(2).getAttribute('aria-pressed')) ===
                'true',
            )
            await page.locator('.lab-stage .motion-handle').press('ArrowDown')
            assert.match(await page.locator('.motion-xy').innerText(), /X 0\s+Y 10/)
            if (!downloaded.has(item.version)) {
              await checkExampleDownload(page, item)
              downloaded.add(item.version)
            }
          } else await page.waitForSelector('[id="DragOptions.axis"]')
        }
      }
    }
    const original = versions.find((entry) => entry.version === '1.0.0-dev.0')
    const second = versions.find((entry) => entry.version === '1.0.0-dev.1')
    if (original && second) {
      const path = 'zh-CN/api/DraggableOptions/#DraggableOptions.touchHandle'
      await visit(page, path, second)
      const grip = page.locator('[id="DraggableOptions.touchHandle"]')
      await grip.waitFor()
      for (const target of [original, second]) {
        await page.locator('.doc-version').click()
        await page.locator(`dialog [data-version="${target.version}"]`).click()
        await page.waitForURL((url) => url.href.endsWith(`/v/${target.version}/${path}`))
        await page.waitForSelector('html[data-ready]')
        const notice = page.locator('[data-missing-anchor]')
        if (target === original) {
          await notice.waitFor()
          assert.equal(await grip.count(), 0)
          assert.match(await notice.innerText(), /[\u4e00-\u9fa5]/u)
          assert.ok(
            (await notice.locator('a').getAttribute('href')).endsWith(
              '/zh-CN/api/DraggableOptions/',
            ),
          )
          assert.equal(await notice.getByRole('button').count(), 1)
        } else {
          await grip.waitFor()
          assert.equal(await notice.count(), 0)
          await grip.locator('[data-try-option]').click()
          await page.locator('.lab-stage .bd-sort-board-grip').first().waitFor()
          assert.equal(new URL(page.url()).searchParams.get('gripOnly'), 'true')
        }
      }
      for (const pin of versions) {
        await visit(page, 'en/api/PreviewQueue/#PreviewQueue.flush', pin)
        const signature = await page.locator('[id="PreviewQueue.flush"] .signature').innerText()
        assert.match(signature, pin === original ? /flush\(\)/ : /flush\(key\?: string\)/)
      }
    }
    await visit(page, 'zh-CN/api/PreviewQueue/#PreviewQueue.whenIdle')
    await page.locator('[id="PreviewQueue.whenIdle"] [data-try-option]').click()
    await page.locator('[data-preview-key=B]').waitFor()
    const comparison = new URL(page.url()).searchParams
    assert.equal(comparison.get('compareKeys'), 'true')
    assert.equal(comparison.get('flushOnRelease'), 'true')
    if (original && current.version !== original.version) {
      for (const target of roundTrip) {
        await page.locator('.header-version').click()
        await page.locator(`dialog [data-version="${target.version}"]`).click()
        await page.waitForURL((url) => url.pathname === `/v/${target.version}/zh-CN/lab/preview/`)
        await page.locator('.tool-thumb').waitFor()
        assert.equal(new URL(page.url()).searchParams.toString(), comparison.toString())
        assert.equal(
          await page.locator('[data-preview-key=B]').count(),
          target === original ? 0 : 1,
        )
      }
    }
    await page.locator('.tool-thumb').press('End')
    await page.waitForFunction(() =>
      ['A', 'B'].every((key) => {
        const el = document.querySelector('[data-preview-key=' + key + ']')
        return el?.getAttribute('aria-busy') === 'false' && el.textContent.includes('360°')
      }),
    )
    await visit(page, 'zh-CN/performance/#soak')
    const measured = JSON.parse(readFileSync('vendor/scale.json', 'utf8')).sources.after.version
    for (const [name, digest] of [
      ['performance', pin.measurement],
      ['soak', pin.soak],
      ...Object.entries(pin.comparisons),
    ]) {
      assert.match(digest, /^[a-f0-9]{64}$/)
      const download = page.waitForEvent('download')
      await page.locator(`a[download="${name}-${measured}.json"]`).click()
      const file = await download
      assert.equal(file.suggestedFilename(), `${name}-${measured}.json`)
      assert.equal(sha(readFileSync(await file.path())), digest)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    const timeline = page.locator('#soak input[type=range]')
    assert.equal(await timeline.getAttribute('max'), '24')
    await timeline.press('Home')
    assert.match(await timeline.getAttribute('aria-valuetext'), /^0 min, Better Drag 0 KiB/)
    await timeline.press('End')
    const { samples } = JSON.parse(readFileSync('vendor/soak.json', 'utf8'))
    const last = samples.at(-1)
    const format = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
    const base = JSON.parse(readFileSync('src/locales/zh-CN.json', 'utf8'))['perf.base']
    const end = (key) => format.format((last[key].heapBytes - samples[0][key].heapBytes) / 1024)
    assert.equal(
      await timeline.getAttribute('aria-valuetext'),
      `${format.format(last.elapsedMs / 60000)} min, Better Drag ${end('library')} KiB, ${base} ${end('control')} KiB`,
    )
    for (const [width, scale] of [
      [390, 100],
      [320, 130],
      [1280, 130],
    ]) {
      if (scale === 130 && width === 320) {
        // Choose the preference at the previous width, while the toolbar
        // shortcut is visible. Verify persistence after the narrow reload.
        await page.locator('[data-pref]').click()
        await page.getByRole('button', { name: '130%', exact: true }).click()
        await page.keyboard.press('Escape')
        await page.waitForFunction(
          () => JSON.parse(localStorage.getItem('better-drag.preferences'))?.scale === 130,
        )
      }
      await page.setViewportSize({ width, height: 844 })
      if (scale === 130 && width === 320) {
        await page.reload()
        await page.waitForSelector('html[data-ready]')
        await page.evaluate(() => document.fonts.ready)
      }
      assert.equal(
        await page.evaluate(() =>
          Number(document.documentElement.style.getPropertyValue('--font-scale')),
        ),
        scale / 100,
      )
      await timeline.press('Home')
      const clearance = await timeline.evaluate((slider) => {
        const figure = slider.closest('figure')
        const before = figure.querySelector('.soak-plot span + span').getBoundingClientRect()
        const after = figure.querySelector('.soak-scale').getBoundingClientRect()
        const box = slider.getBoundingClientRect()
        const style = getComputedStyle(slider)
        const reach = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
        return Math.min(box.top - before.bottom, after.top - box.bottom) - reach
      })
      assert.ok(clearance >= 1, `Focus outline enters a chart label by ${-clearance}px`)
    }
    if (engine === chromium) {
      const failed = await create()
      await failed.addInitScript(() =>
        Object.defineProperty(crypto, 'subtle', { value: undefined }),
      )
      await visit(failed, 'en/lab/free/')
      const downloads = []
      failed.on('download', (file) => downloads.push(file.suggestedFilename()))
      await failed.route(
        '**/*.tgz',
        (route) => route.fulfill({ body: Buffer.from([31, 139, 0]) }),
        { times: 1 },
      )
      await failed.locator('[data-download=js]').click()
      assert.match(
        await failed.locator('.sample-preview [role=alert]').innerText(),
        /package.*try again/i,
      )
      assert.deepEqual(downloads, [])
      const retried = failed.waitForEvent('download')
      await failed.locator('[data-download=js]').click()
      assert.ok((await retried).suggestedFilename().endsWith('.zip'))
      assert.equal(await failed.locator('.sample-preview [role=alert]').count(), 0)
      await failed.close()
      const help = await create({ hasTouch: true, viewport: { width: 390, height: 844 } })
      await help.route('**/reference/en.json', (route) => route.abort(), { times: 1 })
      await visit(help, 'en/lab/free/')
      await help.locator('[data-tab=options]').click()
      await help.locator('[data-setting=angle] [data-meaning]').waitFor()
      const retryHelp = help.locator('[data-retry-help]')
      await retryHelp.waitFor()
      assert.ok((await retryHelp.boundingBox()).height >= 44)
      await retryHelp.press('Enter')
      await help.locator('[data-setting=friction] [data-meaning]').waitFor()
      assert.equal(await retryHelp.count(), 0)
      assert.equal(await help.locator('.setting-list > p:focus').count(), 1)
      await visit(help, 'en/versions/')
      const targets = await help
        .locator('.report-main a')
        .evaluateAll((els) =>
          els.map((a) => ({ text: a.innerText, height: a.getBoundingClientRect().height })),
        )
      assert.ok(targets.length >= 10)
      assert.deepEqual(
        targets.filter((item) => item.height < 44),
        [],
      )
      await help.close()
      const offline = await create()
      await offline.route('**/search/en.json', (route) => route.abort(), { times: 1 })
      await visit(offline, 'en/guide/start/')
      await offline.locator('.search-trigger').click()
      await offline.getByText('Retry', { exact: true }).click()
      await offline.locator('dialog input[type=search]').fill('tuodong')
      await offline.keyboard.press('Escape')
      await offline.keyboard.press('Escape')
      await offline.locator('dialog').waitFor({ state: 'hidden' })
    }
    console.log(
      'Production website',
      engine.name(),
      version,
      'passed with',
      versions.length,
      'version(s)',
    )
  } finally {
    await close()
  }
}
await walk(chromium)
for (const engine of [firefox, webkit]) {
  if (existsSync(engine.executablePath()) || process.env.REQUIRE_ALL_BROWSERS === '1')
    await walk(engine)
  else console.log('Not installed. Skipping', engine.name())
}
