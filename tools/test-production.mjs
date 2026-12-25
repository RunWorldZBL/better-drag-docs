import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import jsqr from 'jsqr'
import { chromium, firefox, webkit } from 'playwright-core'
import { PNG } from 'pngjs'
import { current, startBrowser, versions } from './preview-fixture.mjs'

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

async function walk(engine) {
  const { create, visit, close, version } = await startBrowser(engine)
  try {
    const page = await create({ reducedMotion: 'reduce' })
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
      await visit(page, 'ja/versions/', pin)
      await page.locator(`[data-version="${current.version}"]`).waitFor()
      assert.equal(await page.locator('[data-version]').count(), versions.length)
      const download = page.waitForEvent('download')
      await page.locator('[download$=".tgz"]').click()
      const file = await download
      assert.equal(file.suggestedFilename(), `better-drag-${pin.version}.tgz`)
      assert.equal(sha(readFileSync(await file.path())), pin.sha256)
      await iconCheck(page)
    }
    if (versions.length > 1) {
      for (const path of [
        'zh-CN/lab/free/?axis=y&inertia=true',
        'ko/api/DragOptions/#DragOptions.axis',
      ]) {
        await visit(page, path)
        for (const item of [versions[1], current]) {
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
          } else await page.waitForSelector('[id="DragOptions.axis"]')
        }
      }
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
