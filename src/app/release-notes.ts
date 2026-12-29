import changes from '../content/versions.json'
import type { Locale } from './context.tsx'

// Select the same changes and migration path for the rendered page and the search index.
export function releaseNotes(locale: Locale, version: string, publicPreview: boolean) {
  const notes = changes[locale]
  const browserPreview = version === '1.1.0-dev.1'
  const preview = version === '1.1.0-dev.0' || browserPreview
  const includesStableHistory = version === '1.0.0' || preview
  const dev4 = version === '1.0.0-dev.4' || includesStableHistory
  const dev3 = version === '1.0.0-dev.3' || dev4
  const dev2 = version === '1.0.0-dev.2' || dev3
  const migration = browserPreview
    ? notes.upgradeFromVue
    : preview
      ? notes.upgradeFromStable
      : includesStableHistory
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
    preview,
    browserPreview,
    includesStableHistory,
    dev4,
    dev3,
    dev2,
    migration: publicPreview ? undefined : migration,
    history: [
      ...(browserPreview ? [notes.browserChanges] : []),
      ...(preview ? [notes.vueChanges] : []),
      ...(includesStableHistory ? [notes.stableChanges] : []),
      ...(dev4 ? [notes.releaseChanges] : []),
      ...(dev3 ? [notes.scaleChanges] : []),
      ...(dev2 ? [notes.motionFixes, notes.gestureFixes, notes.checks] : []),
      notes.features,
    ],
  }
}
