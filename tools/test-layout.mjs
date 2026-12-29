import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { AxeBuilder } from '@axe-core/playwright'
import { startBrowser } from './preview-fixture.mjs'

const { create, visit, close } = await startBrowser()
const report = '.artifacts/layout'
mkdirSync(report, { recursive: true })
const issues = []
const scenarios = new Set()
const locales = Object.keys(JSON.parse(readFileSync('config/locales.json', 'utf8')).locales)
const routes = [
  '',
  'guide/start/',
  'guide/frameworks/',
  'api/DragOptions/',
  'examples/',
  'recipes/',
  'showcase/',
  'lab/free/',
  'inspector/',
  'performance/',
  'versions/',
]
const quick = process.argv.includes('--quick')
async function additionalLabs(page, locale, width, auditAll) {
  for (const [id, query, ready] of [
    [
      'preview',
      '?compareKeys=true&flushOnRelease=true&debounce=500&latency=120',
      '[data-preview-key=B]',
    ],
    ['board', '?gripOnly=true', '.bd-sort-board-grip'],
  ]) {
    await visit(page, `${locale}/lab/${id}/${query}`)
    await page.locator(ready).first().waitFor()
    const label = `${locale}-${width}-${id}`
    await layout(page, label, auditAll)
    if (auditAll) await audit(page, label)
    if (id !== 'preview') continue
    await page.locator('[data-tab=options]').click()
    await page.locator('[data-setting=concurrency] [data-meaning]').waitFor()
    await layout(page, label + '-options')
    if (auditAll) await audit(page, label + '-options')
    if (width <= 390) {
      const links = await page
        .locator('.setting-list a')
        .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().height))
      assert.ok(links.length >= 6 && links.every((px) => px >= 44), label + ' ' + links.join(','))
    }
  }
}
async function layout(page, label, shot = false) {
  await page.evaluate(async () => {
    await document.fonts.ready
    // Measure controls after their entry transitions. Infinite demo animations keep running.
    const transitions = document.getAnimations().filter((animation) => {
      const end = animation.effect?.getComputedTiming().endTime
      return animation.playState === 'running' && typeof end === 'number' && end <= 600
    })
    await Promise.allSettled(transitions.map((animation) => animation.finished))
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  scenarios.add(label)
  const result = await page.evaluate(() => {
    const width = Math.min(document.body.clientWidth, document.documentElement.clientWidth)
    const overflow = document.documentElement.scrollWidth - width
    const errors = []
    if (overflow > 1) {
      const nodes = Array.from(document.querySelectorAll('body *'))
        .filter((el) => {
          const rect = el.getBoundingClientRect()
          return rect.right > width + 1 && rect.width > 0
        })
        .slice(0, 5)
      errors.push({ overflow, nodes: nodes.map((el) => `${el.nodeName}.${String(el.className)}`) })
    }
    const missing = [
      ...new Set(
        Array.from(document.querySelectorAll('i[class^="ri-"]'))
          .filter((el) => ['none', '""'].includes(getComputedStyle(el, '::before').content))
          .map((el) => el.className),
      ),
    ]
    if (missing.length) errors.push({ missing })
    const languages = document.querySelector('.sample-tools .choices')
    if (languages) {
      const container = languages.getBoundingClientRect()
      for (const button of languages.querySelectorAll('button')) {
        const { left, right } = button.getBoundingClientRect()
        if (left < container.left - 1 || right > container.right + 1)
          errors.push({ clippedFormat: button.textContent, left, right })
      }
    }
    const dialog = document.querySelector('dialog[open]')
    if (dialog && dialog.scrollWidth - dialog.clientWidth > 1)
      errors.push({ dialog: dialog.scrollWidth - dialog.clientWidth })
    for (const el of document.querySelectorAll('.main-header a,.main-header button')) {
      const rect = el.getBoundingClientRect()
      if (!rect.width || dialog) continue
      const center = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      )
      if (!center?.closest('button,a')?.isSameNode(el))
        errors.push({ hidden: el.outerHTML.slice(0, 96) })
    }
    return errors
  })
  if (result.length) issues.push({ label, layout: result })
  if (shot || result.length)
    await page.screenshot({ path: `${report}/${label}.png`, animations: 'disabled' })
}
async function audit(page, label) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  for (const rule of violations) {
    issues.push({
      label,
      id: rule.id,
      nodes: rule.nodes
        .slice(0, 6)
        .map((n) => ({ target: n.target, reason: n.failureSummary?.slice(0, 225) })),
    })
  }
}
try {
  const page = await create()
  for (const [width, height, locale, theme] of [
    [1440, 900, 'en', 'light'],
    [390, 844, 'zh-CN', 'dark'],
  ]) {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: theme })
    await additionalLabs(page, locale, width, true)
    for (const path of routes) {
      const label = [locale, width, path.replaceAll('/', '-') || 'home'].join('-')
      await visit(page, `${locale}/${path}`)
      if (path === 'lab/free/') await page.locator('.lab-stage .motion-handle').waitFor()
      await layout(page, label, true)
      await audit(page, label)
      if (path === 'lab/free/' && width < 500) {
        await page.locator('[data-action=adjust]').click()
        await layout(page, `${label}adjust`, true)
        await audit(page, `${label}adjust`)
        await page.keyboard.press('Escape')
      }
      if (!path) {
        for (const [selector, panel] of [
          ['[data-action=language]', 'language'],
          ['.search-trigger', 'search'],
          ['[data-pref]', 'preferences'],
        ]) {
          await page.locator(selector).click()
          const popup = page.locator(panel === 'language' ? '.language-list' : 'dialog[open]')
          await popup.waitFor()
          if (panel === 'search') await page.locator('dialog input[type=search]').waitFor()
          if (panel === 'preferences')
            await page.locator('dialog input[type=range]').first().waitFor()
          await layout(page, `${label}-${panel}`, true)
          await audit(page, `${label}-${panel}`)
          await page.keyboard.press('Escape')
          await popup.waitFor({ state: 'hidden' })
        }
      }
    }
  }
  if (!quick) {
    for (const lang of locales) {
      await page.setViewportSize({ width: 320, height: 600 })
      await additionalLabs(page, lang, 320, false)
      for (const path of routes) {
        const label = [lang, 320, path.replaceAll('/', '-') || 'home'].join('-')
        await visit(page, `${lang}/${path}`)
        await layout(page, label)
      }
    }
    for (const [width, height] of [
      [1920, 1080],
      [1024, 548],
      [720, 450],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height })
      await page.emulateMedia({
        colorScheme: 'light',
        forcedColors: width === 720 ? 'active' : 'none',
        reducedMotion: 'reduce',
      })
      await visit(page, 'en/')
      await page.evaluate(() =>
        localStorage.setItem(
          'better-drag.preferences',
          JSON.stringify({
            scale: 130,
            density: 'compact',
            layout: 'side',
            accent: '#d5fdff',
            contrast: true,
          }),
        ),
      )
      for (const path of [
        '',
        'guide/movement/',
        'guide/frameworks/',
        'api/WebGestureOptions/',
        'performance/',
        'lab/free/',
        'versions/',
      ]) {
        const label = `large-${width}-${path.replaceAll('/', '-') || 'home'}`
        await visit(page, `de/${path}`)
        await layout(page, label, true)
      }
    }
  }
} finally {
  writeFileSync(`${report}/issues.json`, `${JSON.stringify(issues, null, 2)}\n`)
  console.log(scenarios.size, 'layouts checked', issues.length, 'issues')
  if (issues.length) console.error(JSON.stringify(issues, null, 2))
  await close()
}
assert.equal(issues.length, 0, `See ${report}/issues.json`)
