import assert from 'node:assert/strict'
import { current, startBrowser, versions } from './preview-fixture.mjs'

const { create, visit, close, origin } = await startBrowser()
async function hold(page, pattern) {
  const gate = Promise.withResolvers()
  await page.route(
    pattern,
    async (route) => {
      await gate.promise
      await route.continue()
    },
    { times: 1 },
  )
  return gate.resolve
}

async function stable(page, pattern, trigger, slot, ready) {
  const release = await hold(page, pattern)
  const area = page.locator(slot).first()
  try {
    await trigger()
    const ghost = area.locator('.skeleton').first()
    await ghost.waitFor({ timeout: 1500 })
    const before = await area.boundingBox()
    release()
    await page.locator(ready).first().waitFor()
    await ghost.waitFor({ state: 'hidden' })
    const after = await area.boundingBox()
    for (const key of ['height', 'width', 'x', 'y']) {
      assert.ok(
        Math.abs(before[key] - after[key]) <= 1,
        slot + ' ' + key + ' ' + before[key] + ' → ' + after[key],
      )
    }
  } finally {
    release()
  }
}
// FontFaceSet.ready can resolve before the browser paints its new text metrics.
// Compare painted frames on both sides of the blocked script.
async function painted(page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
}
async function initialFrame(page, route, frame, ready, marker) {
  const release = await hold(page, '**/assets/index-*.js')
  try {
    await page.goto(new URL('v/' + current.version + '/' + route, origin).href, {
      waitUntil: 'commit',
    })
    const placeholder = page.locator(frame + ' .skeleton:visible').first()
    await placeholder.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await painted(page)
    const shimmer = await placeholder.evaluate(
      (el) => getComputedStyle(el, '::after').animationName,
    )
    assert.equal(
      shimmer,
      (await page.evaluate(
        () =>
          matchMedia('(prefers-reduced-motion: reduce)').matches ||
          document.documentElement.dataset.reduce === 'true',
      ))
        ? 'none'
        : 'shimmer',
    )
    const position = () =>
      page
        .locator(marker)
        .first()
        .evaluate((el) => {
          const { width, height, x, y } = el.getBoundingClientRect()
          return [width, height, x, y + scrollY]
        })
    const before = await position()
    // Observe the entire replacement, including any transient jump between the
    // two geometry samples. Ignore font discovery before the skeleton is ready.
    await page.evaluate(() => {
      window.shifts = []
      new PerformanceObserver((entries) => {
        for (const entry of entries.getEntries())
          if (!entry.hadRecentInput) window.shifts.push(entry.value)
      }).observe({ type: 'layout-shift' })
    })
    release()
    await page.locator(ready).first().waitFor()
    await painted(page)
    const after = await position()
    assert.ok(
      before.every((value, i) => Math.abs(value - after[i]) <= 1),
      route + ' ' + before + ' → ' + after,
    )
    const shifts = await page.evaluate(() => window.shifts)
    assert.deepEqual(shifts, [], `${route} shifted during loading: ${shifts}`)
  } finally {
    release()
  }
}
async function interruptNavigation(translate = false) {
  const page = await create()
  await visit(page, 'en/')
  const guide = Promise.withResolvers()
  const locale = Promise.withResolvers()
  // Install both gates up front. Changing interception while a request is
  // paused can cause Chromium to release it before the next click.
  await page.route(/\/(Guide|zh-CN)-[^/]+\.js$/, async (route) => {
    await (route.request().url().includes('/Guide-') ? guide : locale).promise
    await route.continue()
  })
  try {
    await page.locator('header nav a[href*="/guide/"]').click()
    await page.locator('.route-preview .skeleton:visible').first().waitFor()
    assert.equal(await page.locator('main').getAttribute('aria-busy'), 'true')
    assert.ok(await page.locator('.page-footer').evaluate((el) => el.inert))
    if (translate) {
      await page.locator('[data-action=language]').click()
      await page.locator('[data-language=zh-CN]').click()
      await page.locator('.route-preview').waitFor({ state: 'hidden', timeout: 1500 })
      locale.resolve()
      await page.waitForSelector('html[lang=zh-CN]')
    } else {
      await page.locator('header nav a[href*="/examples/"]').click()
      await page.waitForSelector('html[data-ready=examples]')
    }
  } finally {
    locale.resolve()
    guide.resolve()
  }
  await page.waitForLoadState('networkidle')
  assert.equal(await page.locator('.route-preview').count(), 0)
  assert.equal(
    await page.locator('html').getAttribute('data-ready'),
    translate ? 'home' : 'examples',
  )
  assert.ok(await page.locator('main').evaluate((el) => !el.inert))
  await page.close()
}

async function finishNavigation() {
  const page = await create()
  await page.addInitScript(() => localStorage.setItem('better-drag.side-width', '310'))
  await visit(page, 'zh-CN/')
  const release = await hold(page, '**/Guide-*.js')
  try {
    await page.locator('header nav a[href*="/guide/"]').click()
    const pane = page.locator('.route-preview .reading-pane')
    await pane.waitFor()
    const before = await pane.boundingBox()
    release()
    await page.waitForSelector('html[data-ready=guide]')
    await page.waitForSelector('html:not([data-page-motion])')
    const after = await page.locator('main .reading-pane').boundingBox()
    for (const key of ['x', 'y', 'width']) {
      assert.ok(Math.abs(before[key] - after[key]) <= 1, 'guide pane changed ' + key)
    }
    assert.equal(await page.locator('.route-preview, main[inert], .page-footer[inert]').count(), 0)
    // The second visit is cached. Even a single frame of skeleton would flash.
    await page.evaluate(() => {
      window.previews = 0
      new MutationObserver((entries) => {
        for (const entry of entries)
          for (const node of entry.addedNodes)
            if (node instanceof Element && node.matches('.route-preview')) window.previews++
      }).observe(document.body, { childList: true, subtree: true })
    })
    await page.goBack()
    await page.waitForSelector('html[data-ready=home]')
    await page.goForward()
    await page.waitForSelector('html[data-ready=guide]')
    assert.equal(await page.evaluate(() => window.previews), 0)
  } finally {
    release()
    await page.close()
  }
}

async function loadingWithMotionDisabled() {
  const page = await create({ colorScheme: 'dark', reducedMotion: 'no-preference' })
  await page.addInitScript(() =>
    localStorage.setItem('better-drag.preferences', JSON.stringify({ reduce: true })),
  )
  await visit(page, 'de/')
  const release = await hold(page, '**/Examples-*.js')
  try {
    await page.locator('header nav a[href*="/examples/"]').click()
    const first = page.locator('.route-preview .example-art').first()
    await first.waitFor()
    const before = await first.boundingBox()
    assert.equal(
      await first
        .locator('.skeleton')
        .first()
        .evaluate((el) => getComputedStyle(el, '::after').animationName),
      'none',
    )
    release()
    await page.locator('main .example-art [data-runtime]').first().waitFor()
    assert.deepEqual(await page.locator('main .example-art').first().boundingBox(), before)
    assert.equal(
      await page
        .locator('main .example-art .load-in')
        .first()
        .evaluate((el) => getComputedStyle(el).animationName),
      'none',
    )
    const input = page.locator('dialog.search input[type=search]')
    await stable(
      page,
      '**/search/de.json',
      async () => {
        await page.locator('.search-trigger').click()
        await input.fill('DragOptions')
      },
      '.search-scroll',
      '[data-result]',
    )
    assert.equal(await input.inputValue(), 'DragOptions')
    assert.ok(await input.evaluate((el) => document.activeElement === el))
  } finally {
    release()
    await page.close()
  }
}

async function initialBenchmarkChoice() {
  const page = await create()
  const release = await hold(page, '**/assets/index-*.js')
  try {
    await page.goto(new URL(`v/${current.version}/en/performance/#local`, origin).href, {
      waitUntil: 'commit',
    })
    const field = page.locator('#local select')
    await field.focus()
    await field.selectOption('1000')
    assert.ok(await field.evaluate((el) => document.activeElement === el))
    release()
    await page.waitForSelector('html[data-ready=performance]')
    await painted(page)
    assert.equal(await field.inputValue(), '1000')
    assert.ok(await field.evaluate((el) => document.activeElement === el))
  } finally {
    release()
    await page.close()
  }
}

async function interruptedBenchmark() {
  const page = await create({ reducedMotion: 'reduce' })
  await visit(page, 'en/performance/#local')
  const release = await hold(page, '**/Versions-*.js')
  try {
    const replay = await page.evaluateHandle(() => {
      const counts = { total: 0, covered: 0 }
      const main = document.querySelector('main')
      window.addEventListener(
        'pointermove',
        (event) => {
          if (event.isTrusted) return
          counts.total++
          if (main.inert) counts.covered++
        },
        true,
      )
      return counts
    })
    const start = page.locator('#local button')
    await start.click()
    await page.locator('#local progress').waitFor()
    await page.locator('.report-kicker').click()
    await page.locator('main[inert]').waitFor()
    await painted(page)
    const before = await replay.jsonValue()
    assert.ok(before.total > 0)
    assert.equal(before.covered, 0, 'No synthetic moves behind the destination preview')
    await page.locator('[data-action=language]').click()
    await page.locator('[data-language=zh-CN]').click()
    await page.waitForSelector('html[lang=zh-CN]')
    release()
    await page.waitForLoadState('networkidle')
    assert.deepEqual(await replay.jsonValue(), before, 'Returning does not restart the test')
    assert.equal(await page.locator('#local progress, #local table').count(), 0)
    await start.click()
    await page.locator('#local table').waitFor({ timeout: 10000 })
  } finally {
    release()
    await page.close()
  }
}

try {
  await initialBenchmarkChoice()
  await interruptedBenchmark()
  await interruptNavigation()
  await interruptNavigation(true)
  await finishNavigation()
  await loadingWithMotionDisabled()
  for (const width of [1440, 390]) {
    const page = await create({
      viewport: { width, height: width === 390 ? 844 : 900 },
      colorScheme: width === 390 ? 'dark' : 'light',
      reducedMotion: 'reduce',
    })
    const cold = await create({
      viewport: { width, height: width === 390 ? 844 : 900 },
      colorScheme: width === 390 ? 'dark' : 'light',
      reducedMotion: width === 390 ? 'reduce' : 'no-preference',
    })
    await initialFrame(cold, 'zh-CN/', '.flower', '.flower[aria-busy=false]', '.flower')
    await initialFrame(
      cold,
      'zh-CN/examples/',
      '.example-art',
      '.example-art [data-runtime]',
      '.example-info',
    )
    await initialFrame(
      cold,
      'zh-CN/lab/free/',
      '.lab-stage',
      '.lab-stage [data-runtime]',
      '.preview-foot',
    )
    await initialFrame(
      cold,
      'zh-CN/lab/board/?gripOnly=true',
      '.lab-stage',
      '.lab-stage .bd-sort-board-grip',
      width === 390 ? '.preview-foot' : '.lab-sidebar a[aria-current]',
    )
    await initialFrame(
      cold,
      'zh-CN/lab/grid/?columns=2',
      '.lab-stage',
      '.lab-stage [data-runtime]',
      '.preview-foot',
    )
    await cold.close()
    await visit(page, 'zh-CN/lab/free/')
    await stable(
      page,
      '**/Preferences-*.js',
      () => page.locator('[data-pref]').click(),
      '.drawer .preferences',
      '.drawer .preferences:not([inert])',
    )
    await page.keyboard.press('Escape')
    await stable(
      page,
      '**/search/zh-CN.json',
      () => page.locator('.search-trigger').click(),
      '.search-scroll',
      'dialog.search [data-page]',
    )
    await page.keyboard.press('Escape')
    await stable(
      page,
      '**/browser-*.js',
      () => page.locator('[data-action=share]').click(),
      '.share-body',
      '.share-image',
    )
    await page.keyboard.press('Escape')
    await stable(
      page,
      '**/reference/zh-CN.json',
      () => page.locator('[data-tab=options]').click(),
      '[data-setting=friction]',
      '[data-setting=friction] [data-meaning]',
    )
    await page.locator('[data-tab=code]').click()
    if (versions.length > 1)
      await stable(
        page,
        '**/versions.json',
        () => visit(page, 'zh-CN/versions/'),
        '.version-list',
        `[data-version="${versions[1]?.version}"]`,
      )
    await page.close()
    console.log('Stable loading states at', width, 'px')
  }
} finally {
  await close()
}
