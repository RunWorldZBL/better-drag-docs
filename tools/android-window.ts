import assert from 'node:assert/strict'

export const galleryApp = 'com.betterdragnative'

export function galleryWindow(displays: string) {
  // An ActivityRecord can survive a relaunch. Compare the focused Window
  // instead and never include the system's display dump in test output.
  const focus = displays
    .split(/\r?\n/)
    .filter((line) => line.trimStart().startsWith('mCurrentFocus='))
  const match = /^\s*mCurrentFocus=Window\{([a-f0-9]+) u\d+ ([^}]+)\}/.exec(focus[0] ?? '')
  const token = match?.[1]
  const component = match?.[2]
  assert.ok(
    focus.length === 1 &&
      token &&
      (component === `${galleryApp}/${galleryApp}.MainActivity` ||
        component === `${galleryApp}/.MainActivity`),
    'Android gallery window unavailable. Cannot verify this sample.',
  )
  return token
}

type Frame = {
  window: string
  x: number
  y: number
  width: number
  area: number
  angle: number
}

export function verifyMotion(id: string, before: Frame, after: Frame, dx: number, dy: number) {
  const movedX = after.x - before.x,
    movedY = after.y - before.y
  if (before.window !== after.window) {
    throw new Error(
      `${id}: Android window changed between captures (observed ${movedX}, ${movedY}). Cannot compare positions across windows.`,
    )
  }
  if (id === 'transform') {
    const scale = Math.sqrt(after.area / before.area)
    const rotation = after.angle - before.angle
    console.log(id, 'scale', scale.toFixed(2), 'rotation', rotation.toFixed(1))
    assert.ok(Math.abs(scale - 1.7) < 0.1 && Math.abs(rotation - 28) < 3)
  } else {
    console.log(id, 'movement', movedX, movedY)
    assert.ok(movedX > dx * 0.65, `${id} horizontal movement`)
    if (id === 'axis') assert.ok(Math.abs(movedY) < 3)
    else assert.ok(movedY > dy * 0.6, `${id} vertical movement`)
    if (id === 'snap') {
      const grid = (40 * before.width) / 78
      assert.ok(
        Math.abs(movedX - 2 * grid) < 4 && Math.abs(movedY - grid) < 4,
        'snapped by two columns and one row',
      )
    }
    if (id === 'free' || id === 'controlled')
      assert.ok(Math.abs(movedX - dx) < 10 && Math.abs(movedY - dy) < 10)
  }
}
