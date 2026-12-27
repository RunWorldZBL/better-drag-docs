// The scale clock resolves tenths of a millisecond. Avoid a percentage based
// on one timer tick and never claim 100% improvement from a rounded zero.
export function change(before: number, after: number) {
  const unit = before <= 0.1 || after === 0 ? 'ms' : 'percent'
  const distance = unit === 'ms' ? Math.abs(after - before) : Math.abs(1 - after / before)
  const direction = after === before ? 'flat' : after < before ? 'faster' : 'slower'
  return { distance, unit, direction } as const
}
