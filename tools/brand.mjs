import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  mkdirSync('docs/brand', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 640 },
    colorScheme: 'light',
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('[data-shape=grip]')
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({
    content: `
 .main-header,.page-footer,.home-demos,.home-facts,.hero-actions,.version-note,.hero-readout{display:none}
 .hero{box-sizing:border-box;height:640px;padding:0 56px 0 82px;gap:10px;grid-template-columns:525px 1fr}
 .hero-copy{padding:0}.hero-copy h1{font-size:108px;line-height:1;letter-spacing:-.074em;margin-block:24px 26px}
 .hero-copy p{font-size:25px;line-height:1.48;max-width:455px;letter-spacing:-.027em}
 .cover-overline{display:flex;align-items:center;gap:14px;color:#314bde;font:16px var(--mono);letter-spacing:-.03em}
 .cover-overline .brand-square{width:38px;height:38px;border-radius:11px}
 .cover-overline .grip-dots{width:42%}
 `,
  })
  await page.evaluate(() => {
    const label = document.createElement('div')
    label.className = 'cover-overline'
    label.append(
      document.querySelector('.brand-square').cloneNode(true),
      document.createTextNode('Web  /  React  /  React Native'),
    )
    document.querySelector('.hero-copy').prepend(label)
    document.querySelector('.hero-copy p').textContent =
      'Headless drag, drop and multi-touch gestures in TypeScript.'
  })
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  )
  await page.screenshot({ path: 'docs/brand/cover.png', animations: 'disabled' })
  await page.evaluate(() => {
    const mark = document.querySelector('.brand-square').cloneNode(true)
    document.body.replaceChildren(mark)
  })
  await page.addStyleTag({
    content: `html,body{background:transparent!important}body{display:grid;place-items:center;height:100vh;min-width:0}.brand-square{width:80vw;height:80vw;aspect-ratio:1;border-radius:24%;box-shadow:inset 0 -4vw 1vw #1425ae42;background:linear-gradient(145deg,#5870ff,#2544ea)}.brand-square .grip-dots{width:39%;height:58%;gap:13% 24%}`,
  })
  for (const [width, file] of [
    [512, 'logo'],
    [64, 'icon'],
  ]) {
    await page.setViewportSize({ width, height: width })
    await page.screenshot({ path: `docs/brand/${file}.png`, omitBackground: true })
  }
} finally {
  await browser.close()
  await server.close()
}
