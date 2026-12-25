import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

export async function verifyTiles(result) {
  const directory = `${result}.shots`
  execFileSync('xcrun', [
    'xcresulttool',
    'export',
    'attachments',
    '--path',
    result,
    '--output-path',
    directory,
  ])
  const tests = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'))
  const files = tests.flatMap((t) => t.attachments)
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    async function measure(token) {
      const file = files.find((f) => f.suggestedHumanReadableName.startsWith(`${token}_`))
      assert.ok(file, `Missing screenshot ${token}`)
      return await page.evaluate(
        async (source) => {
          const img = new Image()
          img.src = source
          await img.decode()
          const canvas = document.createElement('canvas')
          canvas.width = img.width
          canvas.height = img.height
          const ctx = canvas.getContext('2d')
          ctx.drawImage(img, 0, 0)
          const pixels = ctx.getImageData(0, 0, img.width, img.height).data
          const selection = []
          let sumX = 0,
            sumY = 0
          for (let i = 4 * img.width * Math.floor(img.height * 0.3); i < pixels.length; i += 4) {
            if (
              Math.abs(pixels[i] - 56) > 12 ||
              Math.abs(pixels[i + 1] - 88) > 12 ||
              Math.abs(pixels[i + 2] - 250) > 12
            )
              continue
            const x = (i / 4) % img.width,
              y = Math.floor(i / 4 / img.width)
            selection.push(i / 4)
            sumX += x
            sumY += y
          }
          if (selection.length < 1000) throw Error('No tile on the downloaded transform surface')
          const cx = sumX / selection.length,
            cy = sumY / selection.length
          let real = 0,
            imag = 0
          for (const k of selection) {
            const x = (k % img.width) - cx,
              y = Math.floor(k / img.width) - cy
            real += x ** 4 - 6 * x * x * y * y + y ** 4
            imag += 4 * x * y * (x * x - y * y)
          }
          return { area: selection.length, angle: (Math.atan2(-imag, -real) * 45) / Math.PI }
        },
        `data:image/png;base64,${readFileSync(join(directory, file.exportedFileName)).toString('base64')}`,
      )
    }
    const before = await measure('transform-before')
    const pinch = await measure('transform-pinch')
    const rotated = await measure('transform-rotate')
    const scale = Math.sqrt(pinch.area / before.area)
    const turn = ((rotated.angle - pinch.angle + 135) % 90) - 45
    console.log('Download transform', JSON.stringify({ before, pinch, rotated, scale, turn }))
    assert.ok(scale > 1.15, 'Two-finger pinch must enlarge the blue tile')
    assert.ok(Math.abs(turn) > 8, 'Two-finger rotation must change the visible orientation')
  } finally {
    await browser.close()
  }
}
