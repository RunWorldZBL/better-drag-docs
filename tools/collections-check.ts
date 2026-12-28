import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'

export async function checkCollections(
  page: Page,
  visit: (page: Page, path: string) => Promise<void>,
) {
  await visit(page, 'zh-CN/recipes/')
  const nested = page.locator('[data-stage="nested"]')
  const title = nested.locator('.tool-sheet-title')
  const read = async () =>
    (await nested.locator('.tool-status').innerText()).match(/\d+/g)?.map(Number)
  const drag = async (distance: number) => {
    const box = await title.boundingBox()
    assert.ok(box)
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - distance, { steps: 10 })
    await page.mouse.up()
  }
  await nested.scrollIntoViewIfNeeded()
  await drag(130)
  assert.deepEqual(await read(), [90, 40])
  const expand = nested.locator('[data-enlarge]')
  await expand.click()
  const dialogue = page.locator('dialog.collection-focus[open]')
  await dialogue.waitFor()
  assert.deepEqual(await read(), [90, 40])
  assert.equal(await page.locator('main [data-runtime=nested]').count(), 1)
  await page.keyboard.press('Escape')
  await dialogue.waitFor({ state: 'hidden' })
  await title.waitFor()
  assert.deepEqual(await read(), [90, 40])
  await page.locator('.collection-choices button').last().click()
  await nested.scrollIntoViewIfNeeded()
  await drag(130)
  assert.deepEqual(await read(), [90, 0])
  await drag(25)
  assert.deepEqual(await read(), [90, 25])
  assert.match((await nested.locator('a').first().getAttribute('href')) ?? '', /handoff=discrete/)
  await nested.locator('button[aria-label="分享"]').click()
  await page.locator('dialog.share img.share-image').waitFor()
  assert.match(
    await page.locator('dialog.share .share-url').innerText(),
    /\/lab\/nested\/\?handoff=discrete$/,
  )
  await page.keyboard.press('Escape')
  await page.locator('dialog.share').waitFor({ state: 'hidden' })
  await page.locator('#recipe-board summary').click()
  assert.match(await page.locator('#recipe-board pre').innerText(), /touchHandle/)
  await visit(page, 'en/showcase/?demo=photo')
  await page.locator('[data-runtime=photo]').waitFor()
  await page.locator('.showcase-list a[href$="demo=orbit"]').click()
  await page.locator('[data-runtime=orbit]').waitFor()
  assert.equal(await page.locator('main [data-runtime]').count(), 1)
  await page.goBack()
  await page.locator('[data-runtime=photo]').waitFor()
  await page.locator('button[aria-label="Share"]').click()
  await page.locator('dialog.share img.share-image').waitFor()
  assert.match(
    await page.locator('dialog.share .share-url').innerText(),
    /\/showcase\/\?demo=photo$/,
  )
  await page.keyboard.press('Escape')
  await page.locator('dialog.share').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#community a[href*="template=showcase.yml"]').count(), 1)
  const exposure = page.getByRole('slider', { name: 'Exposure' })
  await exposure.press('Home')
  await page.locator('button[aria-label="Share"]').click()
  const shared = new URL(await page.locator('dialog.share .share-url').innerText())
  assert.equal(shared.searchParams.get('exposure'), '-2')
  await page.goto(shared.href)
  await page.waitForSelector('html[data-ready=showcase]')
  await exposure.waitFor()
  assert.equal(await exposure.getAttribute('aria-valuenow'), '-2')
  await page.setViewportSize({ width: 1420, height: 900 })
  await page.locator('.header-version').click()
  const previous = page.locator('dialog [data-version="1.0.0-dev.4"]')
  assert.match((await previous.getAttribute('href')) ?? '', /\/v\/1\.0\.0-dev\.4\/en\/examples\/$/)
  assert.match(await previous.innerText(), /Examples/)
  await page.keyboard.press('Escape')
  await page.locator('.search-trigger').click()
  await page.locator('dialog.search input').fill('latest preview')
  const recipe = page.locator('dialog.search a[href$="recipes/#recipe-preview"]')
  await recipe.click()
  await page.locator('#recipe-preview .tool-area').waitFor()
  assert.equal(new URL(page.url()).hash, '#recipe-preview')
}
