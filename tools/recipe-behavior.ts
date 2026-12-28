import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'

export async function recipeCancellation(page: Page) {
  const src = '/src/collections/samples/preview.ts'
  await page.evaluate(async (path) => {
    const { preview } = (await import(
      path
    )) as typeof import('../src/collections/samples/preview.ts')
    const thumb = document.createElement('button')
    thumb.dataset.recipeThumb = 'true'
    thumb.style.cssText = 'position:fixed;top:160px;left:35px;width:90px;height:36px;z-index:100'
    document.body.append(thumb)
    const stop = preview(
      thumb,
      async (x) => String(x),
      (key, value) => {
        thumb.dataset[key] = value
      },
    )
    thumb.addEventListener('cleanup-example', stop, { once: true })
  }, src)
  const handle = page.locator('[data-recipe-thumb]')
  const box = await handle.boundingBox()
  assert.ok(box)
  try {
    await page.mouse.move(box.x + 20, box.y + 15)
    await page.mouse.down()
    await page.mouse.move(box.x + 90, box.y + 15, { steps: 6 })
    const applied = (x: string) =>
      page.waitForFunction(
        (value) => {
          const node = document.querySelector<HTMLElement>('[data-recipe-thumb]')
          return node?.dataset.A === value && node?.dataset.B === value
        },
        x,
        { timeout: 2500 },
      )
    await applied('70')
    await page.keyboard.press('Escape')
    await applied('0')
  } finally {
    await page.mouse.up()
    await handle.evaluate((el) => {
      el.dispatchEvent(new Event('cleanup-example'))
      el.remove()
    })
  }
}

export async function checkCollectionNavigation(page: Page) {
  await page.locator('[data-stage="nested"] [data-enlarge]').click()
  await page.locator('dialog.collection-focus[open]').waitFor()
  await page.keyboard.press('Control+k')
  await page.locator('dialog.search input').fill('latest preview')
  await page.locator('dialog.search a[href$="recipes/#recipe-preview"]').click()
  await page.waitForURL('**/recipes/#recipe-preview')
  await page.locator('dialog[open]').waitFor({ state: 'hidden' })
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).overflowY), 'hidden')
  await page.locator('.recipe-sections a[href="#recipe-board"]').click()
  const board = page.locator('#recipe-board')
  await page.waitForURL('**/recipes/#recipe-board')
  await board.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
  const before = await board.evaluate((el) => el.getBoundingClientRect().top)
  await page.locator('[data-action=language]').click()
  await page.locator('[data-language=zh-CN]').click()
  await page.waitForURL('**/zh-CN/recipes/#recipe-board')
  await page.waitForFunction((top) => {
    const el = document.getElementById('recipe-board')
    return el && Math.abs(el.getBoundingClientRect().top - top) < 4
  }, before)
}
