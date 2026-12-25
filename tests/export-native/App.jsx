import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import examples from './examples'

export default function Gallery() {
  const [selected, select] = useState('free')
  const Example = examples[selected]
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', paddingTop: 48 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Object.keys(examples).map((id) => (
          <Pressable
            key={id}
            testID={`select-${id}`}
            accessibilityRole="button"
            accessibilityLabel={`Select ${id}`}
            style={{ width: '33%', paddingVertical: 12, alignItems: 'center' }}
            onPress={() => select(id)}
          >
            <Text style={{ color: '#111' }}>{id}</Text>
          </Pressable>
        ))}
      </View>
      <Example key={selected} />
    </View>
  )
}
