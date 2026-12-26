// The static inputs and the interactive playground accept the same URL values.
export function linkedNumber(raw: string | null, min: number, max: number, step: number) {
  if (!raw || raw.length >= 64) return
  const n = Number(raw)
  const ticks = (n - min) / step
  if (n >= min && n <= max && Math.abs(ticks - Math.round(ticks)) < 1e-6) return n
}
