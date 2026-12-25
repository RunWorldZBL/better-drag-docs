export function Icon({ name }: { name: string }) {
  return <i className={`ri-${name}`} aria-hidden="true" />
}
export function Grip() {
  return (
    <span className="grip-dots" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}
export function Brand() {
  return (
    <span className="brand">
      <span className="brand-square">
        <Grip />
      </span>
      Better Drag
    </span>
  )
}
