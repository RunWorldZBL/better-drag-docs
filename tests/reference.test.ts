import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('public declarations give each symbol one canonical home, preserving overloads, defaults and event timing', () => {
  const api = JSON.parse(readFileSync('src/generated/api.json', 'utf8')) as {
    name: string
    entry: string
    definition: string
    description: string
    members: { name: string; description: string }[]
  }[]
  assert.equal(new Set(api.map((s) => s.name)).size, api.length)
  const get = (name: string) => api.find((s) => s.name === name)
  assert.equal(get('drag')?.entry, 'better-drag/web')
  assert.match(get('drag')?.definition ?? '', /Iterable<HTMLElement>/)
  assert.match(
    get('DragOptions')?.members.find((s) => s.name === 'onRelease')?.description ?? '',
    /remaining motion/,
  )
  assert.equal(get('bind'), undefined)
  for (const name of [
    'snapPoint',
    'useDrag',
    'Draggable',
    'NativeGestureView',
    'drag',
    'gesturePreset',
    'sortable',
    'applyAction',
    'createPreviewQueue',
    'motionPresets',
    'Constraint',
    'DropInfo',
    'ResizeOptions',
  ])
    assert.ok(get(name), name)
})

import { slug, symbolId } from '../src/app/slugs.ts'

test('symbol routes round-trip even on a case-insensitive static host', () => {
  const api = JSON.parse(readFileSync('src/generated/api.json', 'utf8')) as Array<{ name: string }>
  const paths = api.map(({ name }) => {
    const path = slug('api', name)
    assert.equal(symbolId('api', path), name)
    return path?.toLowerCase()
  })
  assert.equal(new Set(paths).size, api.length)
})

test('Vue and React useDrag have separate routes and retain the actual public declarations', () => {
  const api = JSON.parse(readFileSync('src/generated/api.json', 'utf8')) as {
    name: string
    exportName?: string
    entry: string
    definition: string
  }[]
  const vue = api.filter((s) => s.entry === 'better-drag/vue')
  assert.deepEqual(vue.map((s) => s.exportName ?? s.name).sort(), [
    'DragOptionsSource',
    'useDrag',
    'useDragEffect',
    'vDrag',
  ])
  assert.equal(api.find((s) => s.name === 'useDrag')?.entry, 'better-drag/react')
  const signature = (name: string) => vue.find((s) => s.name === name)?.definition ?? ''
  assert.match(
    signature('vue-useDrag'),
    /function useDrag\(target: Readonly<Ref<HTMLElement \| null \| undefined>>, options\?: DragOptionsSource\): Readonly<Ref<DragController \| null>>/,
  )
  assert.match(
    signature('useDragEffect'),
    /setup: \(element: HTMLElement\) => \(\) => void\): void/,
  )
  assert.match(signature('vDrag'), /ObjectDirective<HTMLElement, WebDragOptions \| undefined>/)
  assert.match(
    signature('DragOptionsSource'),
    /WebDragOptions \| Readonly<Ref<WebDragOptions>> \| \(\(\) => WebDragOptions\)/,
  )
})
