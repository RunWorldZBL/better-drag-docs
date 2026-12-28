import { type ComponentType, useLayoutEffect, useState } from 'react'
import { Icon } from '../ui/Icon.tsx'
import { type Page, type Route, useSite } from './context.tsx'
import { loadLocale } from './locales.ts'

type View = { component: ComponentType; has?: (id: string) => boolean }
const pages: Record<Page, () => Promise<View>> = {
  home: async () => ({ component: (await import('../pages/Home.tsx')).Home }),
  examples: async () => ({ component: (await import('../pages/Examples.tsx')).ExamplesPage }),
  recipes: async () => ({ component: (await import('../pages/Recipes.tsx')).Recipes }),
  showcase: async () => ({ component: (await import('../pages/Showcase.tsx')).Showcase }),
  inspector: async () => ({ component: (await import('../pages/Inspector.tsx')).Inspector }),
  performance: async () => ({ component: (await import('../pages/Performance.tsx')).Performance }),
  versions: async () => ({ component: (await import('../pages/Versions.tsx')).Versions }),
  lab: async () => {
    const { Lab, hasDemo } = await import('../pages/Lab.tsx')
    return { component: Lab, has: hasDemo }
  },
  guide: async () => {
    const { GuidePage, hasTopic } = await import('../pages/Guide.tsx')
    return { component: GuidePage, has: hasTopic }
  },
  api: async () => {
    const { Reference, hasSymbol } = await import('../pages/Reference.tsx')
    return { component: Reference, has: hasSymbol }
  },
}
const cached = new Map<Page, View>()
async function loadContent(route: Route) {
  switch (route.page) {
    case 'guide':
      return (await import('./data.ts')).loadArticle(route.locale)
    case 'examples':
      return (await import('../examples/Runtime.tsx')).loadRuntime()
    case 'recipes':
    case 'showcase': {
      const [{ loadRuntime }, { collectionModules }] = await Promise.all([
        import('../examples/Runtime.tsx'),
        import('../collections/catalog.ts'),
      ])
      return Promise.all(
        Array.from(collectionModules(route.page).values(), (name) => loadRuntime(name)),
      )
    }
    case 'lab':
      return Promise.all([
        import('../examples/Runtime.tsx').then(({ loadRuntime }) => loadRuntime(route.id)),
        import('../export/sources.ts').then(({ loadSource }) => loadSource(route.id)),
      ])
    case 'api':
      return (await import('./reference.ts')).loadReference(route.locale, route.id)
  }
}
export async function loadRoute(route: Route) {
  const [view] = await Promise.all([
    cached.get(route.page) ?? pages[route.page](),
    loadLocale(route.locale),
    loadContent(route),
  ])
  cached.set(route.page, view)
  return route
}

export function Content() {
  const { route, t, link, openSearch } = useSite()
  const page = cached.get(route.page)
  const unavailable = !page || route.missing || !!(route.id && !page.has?.(route.id))
  const [invalid, setInvalid] = useState<Route | null>(null)
  useLayoutEffect(() => {
    setInvalid(
      !unavailable && route.hash && !document.getElementById(route.hash.slice(1)) ? route : null,
    )
  }, [route, unavailable])
  if (!page || unavailable)
    return (
      <section data-missing className="missing-page">
        <h1>404</h1>
        <p>{t('versions.unavailable')}</p>
        <div className="button-row">
          <a className="button primary" href={link('guide', 'start')}>
            {t('nav.guide')} <Icon name="arrow-right-line" />
          </a>
          <button type="button" className="button" onClick={openSearch}>
            <Icon name="search-line" />
            {t('nav.search')}
          </button>
        </div>
      </section>
    )
  return (
    <>
      {invalid === route ? (
        <section role="status" id="missing-section" data-missing-anchor className="missing-section">
          <p>{t('versions.missingAnchor')}</p>
          <div className="button-row">
            <a className="button small" href={link(route.page, route.id, route.query)}>
              {t(`nav.${route.page}`)} <Icon name="arrow-down-line" />
            </a>
            <button type="button" className="button small" onClick={openSearch}>
              <Icon name="search-line" />
              {t('nav.search')}
            </button>
          </div>
        </section>
      ) : null}
      <page.component />
    </>
  )
}
