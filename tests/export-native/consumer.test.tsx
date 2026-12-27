import type { ComponentRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { act, create } from 'react-test-renderer'
import examples from './examples'
import titles from './titles.json'

function event(id: number, pageX: number, pageY: number) {
  const touch = { identifier: id, pageX, pageY }
  return { nativeEvent: { ...touch, touches: [touch], changedTouches: [touch] } }
}
test.each(Object.entries(examples))(
  'downloaded %s renders and accepts a gesture',
  (id, Example) => {
    let view!: ReturnType<typeof create>
    act(() => {
      view = create(<Example />)
    })
    try {
      const title = titles[id as keyof typeof titles] + (id === 'multi' ? ' A' : '')
      const responders = () =>
        view.root.findAll((n) => n.props.accessibilityLabel === title && n.props.onResponderGrant)
      const binding = () => responders()[0].props
      const layout = view.root.findAll((n) => n.props.onLayout && n.props.style?.height === 320)[0]
      if (layout) {
        expect(responders()).toHaveLength(0)
        act(() => layout.props.onLayout({ nativeEvent: { layout: { width: 0, height: 320 } } }))
        expect(responders()).toHaveLength(0)
        act(() => layout.props.onLayout({ nativeEvent: { layout: { width: 360, height: 320 } } }))
      }
      expect(binding().onStartShouldSetResponder()).toBe(true)
      if (id === 'snap') {
        expect(binding().accessibilityActions).toEqual([
          { name: 'increment' },
          { name: 'decrement' },
        ])
        act(() => {
          binding().onAccessibilityAction({ nativeEvent: { actionName: 'increment' } })
        })
        const offset = StyleSheet.flatten(binding().style).transform[0].translateX
        expect(offset.__getValue?.() ?? offset).toBe(40)
      }
      act(() => binding().onResponderGrant(event(1, 100, 100)))
      if (id === 'transform') {
        act(() => binding().onResponderStart(event(2, 110, 100)))
        act(() => binding().onResponderMove(event(2, 100, 120)))
        const tile = view.root.findAll((n) => n.props.pointerEvents === 'none')[0]
        const changes = Object.assign({}, ...StyleSheet.flatten(tile.props.style).transform)
        expect(changes.scale).toBeCloseTo(2)
        expect(changes.rotate).toBe('90deg')
        act(() => binding().onResponderEnd(event(2, 100, 120)))
      } else {
        act(() => binding().onResponderMove(event(1, 140, 120)))
        if (id === 'controlled') {
          const changes = Object.assign({}, ...StyleSheet.flatten(binding().style).transform)
          expect(changes).toMatchObject({ translateX: 40, translateY: 20 })
        }
      }
      act(() => binding().onResponderRelease(event(1, 140, 120)))
      if (id === 'recognizers') expect(JSON.stringify(view.toJSON())).toContain('pan')
    } finally {
      act(() => view.unmount())
    }
  },
)

test.each(['free', 'controlled', 'inertia', 'snap', 'bounce', 'axis'] as const)(
  'downloaded %s can drag when the initial layout notification is missing',
  (id) => {
    const Example = examples[id]
    const measure = jest.mocked((View.prototype as ComponentRef<typeof View>).measure)
    measure.mockImplementation((report) => report(0, 0, 360, 320, 0, 0))
    let view!: ReturnType<typeof create>
    try {
      act(() => {
        view = create(<Example />)
      })
      const responders = () =>
        view.root.findAll(
          (n) => n.props.accessibilityLabel === titles[id] && n.props.onResponderGrant,
        )
      expect(responders().length).toBeGreaterThan(0)
      const binding = () => responders()[0].props
      act(() => binding().onResponderGrant(event(1, 100, 100)))
      act(() => binding().onResponderMove(event(1, 140, 120)))
      const transform = Object.assign({}, ...StyleSheet.flatten(binding().style).transform)
      const x = transform.translateX
      expect(x.__getValue?.() ?? x).toBe(40)
      act(() => binding().onResponderRelease(event(1, 140, 120)))
    } finally {
      measure.mockReset()
      act(() => view.unmount())
    }
  },
)

test.each([0, 110])('a late mount measurement cannot override a layout width of %s', (width) => {
  const Example = examples.controlled
  const measure = jest.mocked((View.prototype as ComponentRef<typeof View>).measure)
  let finish!: () => void
  measure.mockImplementation((report) => {
    finish = () => report(0, 0, 360, 320, 0, 0)
  })
  let view!: ReturnType<typeof create>
  try {
    act(() => {
      view = create(<Example />)
    })
    const container = view.root.findAll((n) => n.props.onLayout && n.props.style?.height === 320)[0]
    act(() => container.props.onLayout({ nativeEvent: { layout: { width, height: 320 } } }))
    act(() => finish())
    const responders = () =>
      view.root.findAll(
        (n) => n.props.accessibilityLabel === titles.controlled && n.props.onResponderGrant,
      )
    if (width === 0) {
      expect(responders()).toHaveLength(0)
      return
    }
    const binding = () => responders()[0].props
    act(() => binding().onResponderGrant(event(1, 100, 100)))
    act(() => binding().onResponderMove(event(1, 140, 120)))
    expect(Object.assign({}, ...StyleSheet.flatten(binding().style).transform)).toMatchObject({
      translateX: (width - 78) / 2,
      translateY: 20,
    })
    act(() => binding().onResponderRelease(event(1, 140, 120)))
  } finally {
    measure.mockReset()
    act(() => view.unmount())
  }
})
