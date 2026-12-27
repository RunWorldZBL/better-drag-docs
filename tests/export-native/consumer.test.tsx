import { StyleSheet } from 'react-native'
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
