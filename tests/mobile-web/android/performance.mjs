import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { open } from './webview.mjs'

await open(async ({ visitPage, read, tap, center, screenshot }) => {
  const button = '#local button'
  const action = () => read(() => document.querySelector('#local button').innerText.trim())
  const status = () => read(() => document.querySelector('#local [role=status]').innerText.trim())
  await visitPage('en/performance/#local', '#local button:enabled')
  assert.equal(await action(), 'Run test')
  await tap(await center(button))
  assert.equal(await action(), 'Stop test')
  await tap(await center(button))
  assert.equal(await status(), 'Test stopped.')
  assert.ok(await read(() => !document.querySelector('#local progress, #local table')))
  screenshot('local-stopped')
  await tap(await center(button))
  for (let i = 0; i < 150 && (await action()) === 'Stop test'; i++) await wait(100)
  assert.equal(await status(), 'Test complete')
  assert.equal(await action(), 'Run again')
  screenshot('local-complete')
  const rows = await read(() =>
    Array.from(document.querySelectorAll('#local table tr'), (row) =>
      Array.from(row.cells, (c) => c.innerText.trim()),
    ),
  )
  assert.deepEqual(rows[0], ['Metric', 'Pointer Events', 'Better Drag'])
  assert.equal(rows.length, 7)
  for (const column of [1, 2]) {
    const values = rows.slice(1).map((row) => {
      assert.match(row[column], /^\d+(\.\d+)?$/)
      return Number(row[column])
    })
    const [samples, work50, work95, frame50, frame95, error] = values
    assert.equal(samples, 60)
    assert.ok(work95 >= work50 && frame95 >= frame50 && frame50 > 0)
    assert.equal(error, 0)
  }
  console.log(
    'Local test stopped and restarted. Both series contain 60 valid samples with zero position error.',
  )
})
