import { BR, CN, DE, ES, FR, GB, JP, KR, RU, US } from 'country-flag-icons/react/3x2'
import type { ReactElement } from 'react'
import type { Locale } from '../app/context.tsx'

// English has one translation and one link, shared by both visual cues.
const flags: Record<Locale, ReactElement> = {
  en: (
    <>
      <US />
      <GB />
    </>
  ),
  'zh-CN': <CN />,
  'zh-TW': <CN />,
  ja: <JP />,
  ko: <KR />,
  de: <DE />,
  fr: <FR />,
  es: <ES />,
  'pt-BR': <BR />,
  ru: <RU />,
}

export function LanguageFlags({ locale }: { locale: Locale }) {
  return (
    <span className="language-flags" aria-hidden="true">
      {flags[locale]}
    </span>
  )
}
