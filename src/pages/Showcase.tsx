import { libraryRepo, release, usePrerenderedView, useSite } from '../app/context.tsx'
import { showcases, spotlight } from '../collections/catalog.ts'
import { projects } from '../collections/projects.ts'
import { Stage } from '../collections/Stage.tsx'
import texts from '../content/collections.json'
import { Icon } from '../ui/Icon.tsx'
import './collections.css'

export function Showcase() {
  const { link, route, t } = useSite()
  const copy = texts[route.locale]
  const query = usePrerenderedView() ? '' : route.query
  const active = spotlight(query)
  return (
    <div className="collection-page showcase-page">
      <div className="collection-heading">
        <div>
          <h1>{t('nav.showcase')}</h1>
          <p>{copy.showcaseLead}</p>
        </div>
        <a className="button" href={link('recipes')}>
          {t('nav.recipes')} <Icon name="arrow-right-line" />
        </a>
      </div>
      <section className="showroom" aria-label={copy.official}>
        <div className="collection-copy">
          <span className="collection-kicker">
            {copy.official} <code>v{release.version}</code>
          </span>
          <h2>{t(`demo.${active}`)}</h2>
          <p>{t(`hint.${active}`)}</p>
          <nav className="showcase-list" aria-label={copy.official}>
            {showcases.map((id, i) => (
              <a
                key={id}
                href={link('showcase', '', `?demo=${id}`)}
                aria-current={active === id ? 'true' : undefined}
              >
                <span>0{i + 1}</span>
                {t(`demo.${id}`)}
                <Icon name="arrow-right-line" />
              </a>
            ))}
          </nav>
        </div>
        <Stage key={query} id={active} query={query} sharePage />
      </section>
      <section id="community" className="collection-bottom">
        <div className="collection-copy">
          <h2>{copy.community}</h2>
          {projects.length === 0 && <p>{copy.waiting}</p>}
          <p>{copy.permission}</p>
        </div>
        <div className="button-row collection-contact">
          <a
            className="button primary"
            href={libraryRepo + '/issues/new?template=showcase.yml'}
            rel="noreferrer"
          >
            {copy.submit} <Icon name="arrow-right-up-line" />
          </a>
          <a
            className="text-link"
            href={libraryRepo + '/discussions/categories/q-a'}
            rel="noreferrer"
          >
            {copy.feedback} <Icon name="arrow-right-up-line" />
          </a>
        </div>
      </section>
      {projects.map((project) => (
        <article key={project.url} className="collection-copy community-project">
          <h3>
            <a className="text-link" href={project.url} rel="noreferrer">
              {project.name} <Icon name="arrow-right-up-line" />
            </a>
          </h3>
          <p>{project.description[route.locale]}</p>
          <span>
            {project.credit && `${project.credit} · `}Better Drag v{project.version}
          </span>
        </article>
      ))}
    </div>
  )
}
