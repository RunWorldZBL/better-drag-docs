import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { languages, regions } from './font-text.mjs'
import { startBrowser } from './preview-fixture.mjs'

// A matching CSS stack or document.fonts.check is not evidence of rendered glyphs.
// Ask Chromium for the face that actually painted each representative text node.
const { close, create, visit, version } = await startBrowser()
const snapshots = '.artifacts/typography/screens'
mkdirSync(snapshots, { recursive: true })
async function inspect(page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  return async (selector, family) => {
    await page.locator(selector).first().waitFor({ state: 'attached' })
    await page.evaluate(() => document.fonts.ready)
    const { root } = await cdp.send('DOM.getDocument')
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector })
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    const target = page.url() + ' ' + selector
    assert.ok(fonts.length, target)
    assert.deepEqual(
      fonts.filter((f) => !f.isCustomFont),
      [],
      target,
    )
    if (family)
      assert.ok(
        fonts.some((f) => f.familyName === family),
        target + ' needs ' + family,
      )
  }
}
try {
  for (const locale of languages) {
    const page = await create({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    const check = await inspect(page)
    const fonts = new Set()
    page.on('request', (request) => {
      if (request.resourceType() === 'font' && request.url().startsWith('http'))
        fonts.add(request.url().split('/').at(-1))
    })
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        const heading = document.querySelector('.hero h1')
        if (!heading) return
        observer.disconnect()
        window.initialHeading = heading
      })
      observer.observe(document, { childList: true, subtree: true })
    })
    await visit(page, locale + '/')
    assert.ok(
      await page.evaluate(() => window.initialHeading === document.querySelector('.hero h1')),
      'keep the pre-rendered title through startup',
    )
    const region = regions[locale]
    await check('.hero h1', 'BD Display')
    await check(
      '.hero-copy p',
      region ? 'BD ' + region : locale === 'ru' ? 'BD Cyrillic' : 'BD Sans',
    )
    await check('.hero-copy .primary')
    await check('.home-demos h2')
    await check('pre code', 'BD Mono')
    const regional = [...fonts].filter((file) => file.startsWith('cjk-'))
    assert.equal(regional.length, region ? 2 : 0, locale + ' ' + regional)
    assert.ok(
      regional.every(
        (file) => file.startsWith(`cjk-${region}-shell-`) || file.startsWith(`cjk-${region}-home-`),
      ),
    )
    assert.ok(![...fonts].some((file) => /^(menu|article)-|\.ttf$/.test(file)))
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    )
    await page.screenshot({
      path: `${snapshots}/${process.platform}-${locale}.png`,
      animations: 'disabled',
    })
    console.log(locale, fonts.size, 'font files', regional)
    await page.context().close()
  }
  // Starting a run should never trigger network activity, even for text only visible in results.
  for (const [locale, region] of Object.entries(regions)) {
    const page = await create({ reducedMotion: 'reduce' })
    const check = await inspect(page)
    await visit(page, `${locale}/performance/#local`)
    await page.waitForLoadState('networkidle')
    const requests = []
    page.on('request', (r) => requests.push(r.url()))
    await page.context().setOffline(true)
    await page.locator('#local button').click()
    await page.locator('#local table').waitFor({ timeout: 10000 })
    await check('#local tbody tr:nth-child(2) th', 'BD ' + region)
    assert.deepEqual(requests, [], locale)
    await page.context().close()
  }
  const page = await create({ reducedMotion: 'reduce' })
  const check = await inspect(page)
  await visit(page, 'en/')
  for (const [locale, region] of Object.entries(regions)) {
    await page.locator('[data-action=language]').click()
    const selector = `[data-language="${locale}"]`
    const name = page.locator(selector)
    assert.ok(
      (await name.evaluate((el) => getComputedStyle(el).fontFamily)).includes('BD Menu ' + region),
    )
    // The CSS alias points to a smaller file with the same embedded family.
    await check(selector, 'BD ' + region)
    await page.locator(selector).click()
    await page.waitForSelector(`html[lang="${locale}"]`)
    await page.waitForFunction(
      (r) => getComputedStyle(document.body).fontFamily.includes('BD ' + r),
      region,
    )
    await check('.hero-copy p', 'BD ' + region)
  }
  await visit(page, 'zh-CN/guide/start/')
  await check('.page-title h1', 'BD SC')
  await visit(page, 'zh-CN/api/DragOptions/')
  await check('[id="DragOptions.axis"] p', 'BD SC')
  await visit(page, 'zh-CN/lab/board/?gripOnly=true')
  await check('.bd-sort-title', 'BD SC')
  assert.equal(await page.locator('.bd-sort-board-grip svg').count(), 6)
  await visit(page, 'zh-CN/lab/transform/')
  await check('.bdx-readout', 'BD Mono')
  assert.equal(await page.locator('.bdx-tool svg').count(), 5)
  await page.screenshot({
    path: `${snapshots}/${process.platform}-transform.png`,
    animations: 'disabled',
  })
  console.log(
    'Rendered fonts, menu, navigation, guide, API and controls passed',
    process.platform,
    version,
  )
} finally {
  await close()
}
