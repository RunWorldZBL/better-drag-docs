import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { articleInput, referenceInput } from '../tools/incremental.ts'

test('the same article key changes with a used snippet or neighboring title, not unrelated prose', () => {
  const make = (other = 'unread', next = 'Motion', one = 'drag()', two = 'unused') =>
    articleInput(
      'start',
      {
        start: { title: 'Start', sections: [{ text: ['Try'], code: 'one' }] },
        move: { title: next, sections: [{ text: [other] }] },
      },
      { one, two },
    )
  assert.deepEqual(make(), make('edit', undefined, undefined, 'other'))
  assert.notDeepEqual(make(), make(undefined, 'Drag freely'))
  assert.notDeepEqual(make(), make(undefined, undefined, 'bind()'))
})
test('a symbol depends on its own member signatures, shared examples and matching translation', () => {
  const record = { name: 'drag', members: [{ name: 'x', signature: 'x?: number' }] }
  const notes = {
    drag: { text: ['move', '移動'], example: 'drag(node)' },
    'drag.x': { text: ['X axis', '水平'], example: 'x: 5' },
    pinch: { text: ['zoom', '縮放'], example: 'scale()' },
  }
  const before = referenceInput(record, notes, 1)
  notes.pinch.example = 'scale(2)'
  notes['drag.x'].text[0] = 'Horizontal'
  assert.deepEqual(before, referenceInput(record, notes, 1))
  notes['drag.x'].text[1] = '左右'
  assert.notDeepEqual(before, referenceInput(record, notes, 1))
  const after = referenceInput(record, notes, 1)
  notes.drag.example = 'drag(item)'
  assert.notDeepEqual(after, referenceInput(record, notes, 1))
})
