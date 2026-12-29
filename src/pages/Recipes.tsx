import { useState } from 'react'
import { projects as basic, revision } from '../../vendor/starters/basic.json'
import { projects } from '../../vendor/starters/index.json'
import { libraryRepo, publicPreview, release, useSite, versionRoot } from '../app/context.tsx'
import { stableVersion } from '../app/package-source.ts'
import { recipes } from '../collections/catalog.ts'
import { Stage } from '../collections/Stage.tsx'
import board from '../collections/samples/board.ts?raw'
import nested from '../collections/samples/nested.ts?raw'
import preview from '../collections/samples/preview.ts?raw'
import texts from '../content/collections.json'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import './collections.css'

const sources = { nested, preview, board }

export function Recipes() {
  const { link, route, t } = useSite()
  const copy = texts[route.locale]
  const base = import.meta.env.DEV && !import.meta.env.SSR ? '/vendor/' : versionRoot()
  const [discrete, setDiscrete] = useState(false)
  return (
    <div className="collection-page recipes-page">
      <div className="collection-heading">
        <div>
          <h1>{t('nav.recipes')}</h1>
          <p>{copy.recipesLead}</p>
        </div>
        <a className="button" href={link('showcase')}>
          {t('nav.showcase')} <Icon name="arrow-right-line" />
        </a>
      </div>
      <nav className="recipe-sections" aria-label={t('nav.recipes')}>
        {recipes.map(({ id }, i) => (
          <a key={id} href={`#recipe-${id}`}>
            <span>0{i + 1}</span>
            {t(`demo.${id}`)}
          </a>
        ))}
        <a href="#starters">
          <Icon name="code-s-slash-line" />
          {copy.starters}
        </a>
      </nav>
      {recipes.map((recipe, i) => {
        const { id } = recipe
        const query = recipe.id === 'nested' && discrete ? recipe.alternative : recipe.query
        return (
          <section key={id} id={`recipe-${id}`} className="recipe">
            <div className="collection-copy">
              <span className="collection-kicker">
                <span>0{i + 1}</span> {t(`demo.${id}`)}
              </span>
              <h2>{copy[`${id}Title`]}</h2>
              <p>{copy[`${id}Steps`]}</p>
              {id === 'nested' && (
                <fieldset className="collection-choices" aria-label={t('p.handoff')}>
                  <button type="button" aria-pressed={!discrete} onClick={() => setDiscrete(false)}>
                    {t('opt.continuous')}
                  </button>
                  <button type="button" aria-pressed={discrete} onClick={() => setDiscrete(true)}>
                    {t('opt.discrete')}
                  </button>
                </fieldset>
              )}
              <p className="recipe-note">{copy[`${id}Note`]}</p>
              <div className="button-row collection-ref">
                <a className="text-link" href={link('guide', recipe.guide)}>
                  {t(`guide.${recipe.guide}`)} <Icon name="arrow-right-line" />
                </a>
                <a className="text-link" href={link('api', recipe.api)}>
                  <code>{recipe.api}</code> <Icon name="arrow-right-line" />
                </a>
              </div>
            </div>
            <Stage key={query} id={id} query={query} />
            <details className="recipe-code">
              <summary>
                <Icon name="code-s-slash-line" />
                {t('lab.code')} <code>{id}.ts</code>
                <Icon name="arrow-down-s-line" />
              </summary>
              <Code title="TypeScript" source={sources[id].trimEnd()} />
            </details>
          </section>
        )
      })}
      <section id="starters" className="collection-bottom">
        <div className="collection-copy">
          <h2>{copy.starters}</h2>
          <p>{copy.starterSteps}</p>
          <p>
            {publicPreview
              ? `${t('versions.stable')} · v${stableVersion}`
              : `${t('versions.preview')} · v${release.version}`}
          </p>
          <div className="button-row">
            {publicPreview ? (
              <a
                className="button primary"
                href={`${libraryRepo}/releases/tag/v${stableVersion}`}
                rel="noreferrer"
              >
                TypeScript · React · {copy.downloads} <Icon name="arrow-right-up-line" />
              </a>
            ) : (
              Object.values(basic).map(({ label, filename }) => (
                <a
                  key={filename}
                  className="button small primary"
                  href={`${base}starters/${filename}`}
                  download={filename}
                >
                  <Icon name="download-line" /> {t('common.download')} · {label}
                </a>
              ))
            )}
          </div>
        </div>
        <div className="collection-sources">
          {Object.entries(projects).map(([id, { label, entry }]) => (
            <a key={id} href={`${link('guide', 'frameworks')}#${id}`}>
              <span>{label}</span>
              <code>{entry}</code>
              <Icon name="arrow-right-line" />
            </a>
          ))}
          {Object.entries(basic).map(([name, { label, entry }]) => (
            <a
              key={name}
              href={`${libraryRepo}/tree/${revision}/examples/starters/${name}`}
              rel="noreferrer"
            >
              <span>{label}</span>
              <code>{entry}</code>
              <Icon name="arrow-right-up-line" />
            </a>
          ))}
        </div>
      </section>
    </div>
  )
}
