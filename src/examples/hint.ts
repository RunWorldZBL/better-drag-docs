import { catalog, type DemoId, type Settings } from './catalog.ts'

export function hint(id: DemoId, settings: Settings, t: (key: string) => string, reduced = false) {
  if (id === 'preview' && settings.compareKeys)
    return t(settings.flushOnRelease ? 'hint.previewPair' : 'hint.previewWait')
  const demo = catalog[id]
  if (
    demo.module !== 'motion' ||
    (!reduced &&
      Object.entries(settings).every(([key, value]) => demo.options[key]?.value === value))
  )
    return t(`hint.${id}`)
  const effects = [
    settings.inertia && !reduced && t('p.inertia'),
    settings.bounce && settings.bounded && !reduced && t('p.bounce'),
    settings.snap && t('p.snap'),
  ].filter(Boolean)
  return [
    t(`opt.${settings.axis}`) + (settings.axis === 'angle' ? ` ${settings.angle}°` : ''),
    settings.mode && t(`opt.${settings.mode}`),
    settings.bounded ? t('p.bounded') : t('lab.unbounded'),
    effects.length ? effects.join(' + ') : t('lab.stopOnRelease'),
    reduced && t('lab.reduced'),
  ]
    .filter(Boolean)
    .join(' · ')
}
