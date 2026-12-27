import changes from '../content/versions.json'
import type { Locale } from './context.tsx'

// Select the same changes and migration path for the rendered page and the search index.
export function releaseNotes(locale: Locale, version: string, publicPreview: boolean) {
  const notes = changes[locale]
  const stable = version === '1.0.0'
  const dev4 = version === '1.0.0-dev.4' || stable
  const dev3 = version === '1.0.0-dev.3' || dev4
  const dev2 = version === '1.0.0-dev.2' || dev3
  const migration = stable
    ? notes.upgradeFromDev4
    : dev4
      ? notes.upgradeFromDev3
      : dev3
        ? notes.upgradeFromDev2
        : dev2
          ? notes.upgradeFromDev1
          : notes.upgrade
  return {
    notes,
    stable,
    dev4,
    dev3,
    dev2,
    migration: publicPreview ? undefined : migration,
    history: [
      ...(stable ? [notes.stableChanges] : []),
      ...(dev4 ? [notes.releaseChanges] : []),
      ...(dev3 ? [notes.scaleChanges] : []),
      ...(dev2 ? [notes.motionFixes, notes.gestureFixes, notes.checks] : []),
      notes.features,
    ],
  }
}
