import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { newestReleaseFirst } from '../src/app/version.ts'

export const versions = JSON.parse(readFileSync('dist/versions.json', 'utf8')).sort(
  newestReleaseFirst,
)
export const current = versions[0]
export async function startBrowser(engine = chromium) {
  const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } })
  const origin = server.resolvedUrls.local[0]
  const errors = []
  let browser
  const home = mkdtempSync(resolve('.artifacts/profile-'))
  // Precreate these in the scratch home. macOS can protect its own Documents
  // directory from deletion if the browser asks it to create one first.
  for (const dir of ['Downloads', 'Documents']) mkdirSync(resolve(home, dir))
  for (const dir of ['Application Support', 'Caches'])
    mkdirSync(resolve(home, 'Library', dir, 'Firefox/Profiles'), { recursive: true })
  const cleanup = async () => {
    await server.close()
    // The OS can still be creating a profile directory just after a browser exits.
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
  try {
    browser = await engine.launch(
      engine === chromium
        ? process.env.CHROME_PATH
          ? { executablePath: process.env.CHROME_PATH }
          : { channel: 'chrome' }
        : { env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home } },
    )
  } catch (error) {
    await cleanup()
    throw error
  }
  async function create(options = {}) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options })
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', (error) => errors.push([page.url(), error.message]))
    page.on('response', (response) => {
      if (response.status() >= 400) errors.push([response.status(), response.url()])
    })
    page.on('request', (r) => {
      if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(origin).origin)
        errors.push(['external request', r.url()])
    })
    return page
  }
  async function visit(page, path, version = current) {
    const url = path === '/' ? origin : new URL(`v/${version.version}/${path}`, origin).href
    const res = await page.goto(url)
    assert.equal(res.status(), 200, url)
    await page.waitForSelector('html[data-ready]')
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.locator('main [data-missing]').count(), 0, url)
  }
  async function close() {
    try {
      await browser.close()
    } finally {
      await cleanup()
    }
    assert.deepEqual(errors, [])
  }
  return { create, visit, close, origin, version: browser.version() }
}
