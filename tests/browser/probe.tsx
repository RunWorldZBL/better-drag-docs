import { useState } from 'react'
import { createRoot } from 'react-dom/client'

// Test the build and the browser input pipeline without a product implementation.
function InputProbe() {
  const [device, setDevice] = useState('waiting')
  return (
    <>
      <button
        type="button"
        onPointerDown={(event) => setDevice(event.pointerType)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') setDevice('keyboard')
        }}
      >
        Check input
      </button>
      <output>{device}</output>
    </>
  )
}
const root = document.getElementById('probe')
if (!root) throw new Error('Missing probe root')
createRoot(root).render(<InputProbe />)
