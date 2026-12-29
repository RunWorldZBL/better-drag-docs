import { release, useSite } from '../app/context.tsx'
import snippets from '../content/guide/snippets.json'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import { HeroArt } from './Hero.tsx'
import { Previews } from './Previews.tsx'
import './home.css'

export function Home() {
  const { link, t } = useSite()
  return (
    <>
      <div className="hero">
        <div className="hero-copy">
          <a className="version-note" href={`${link('performance')}#bundles`}>
            <span />
            {t('home.core')} · {(release.sizes['./core'].gzip / 1024).toFixed(2)} KiB ·{' '}
            {t('nav.performance')}
            <Icon name="arrow-right-s-line" />
          </a>
          <h1 data-lettering="">Better Drag</h1>
          <p>{t('home.description')}</p>
          <div className="hero-actions">
            <a className="button primary" href={link('guide', 'start')}>
              <span>{t('home.start')}</span>
              <Icon name="arrow-right-line" />
            </a>
            <a className="button" href={link('lab', 'free')}>
              <Icon name="play-circle-line" />
              {t('home.try')}
            </a>
          </div>
        </div>
        <HeroArt />
      </div>
      <section className="home-demos" id="examples">
        <div className="section-heading">
          <h2>{t('home.examples')}</h2>
          <div className="button-row">
            <a href={link('recipes')}>
              {t('nav.recipes')} <Icon name="arrow-right-up-line" />
            </a>
            <a href={link('showcase')}>
              {t('nav.showcase')} <Icon name="arrow-right-up-line" />
            </a>
            <a href={link('examples')}>
              {t('home.all')}
              <Icon name="arrow-right-up-line" />
            </a>
          </div>
        </div>
        <Previews />
      </section>
      <section className="home-start">
        <div>
          <h2>{t('home.one')}</h2>
          <p>{t('home.snippet')}</p>
          <div className="button-row">
            <a href={link('guide', 'start')} className="text-link">
              {t('home.start')} <Icon name="arrow-right-line" />
            </a>
            <a href={link('guide', 'frameworks')} className="text-link">
              {t('guide.frameworks')} <Icon name="arrow-right-line" />
            </a>
            <a href={link('api', 'drag')} className="text-link">
              drag() <Icon name="arrow-right-up-line" />
            </a>
          </div>
        </div>
        <Code title={t('home.code')} {...snippets.web} />
      </section>
      <dl className="home-facts">
        {[
          ['core', `${(release.sizes['./core'].gzip / 1024).toFixed(2)} KiB`],
          ['deps', '0'],
          ['license', 'MIT'],
          ['privacy', t('home.off')],
        ].map(([key, value]) => (
          <div key={key}>
            <dt>{t(`home.${key}`)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="home-privacy">
        <Icon name="shield-check-line" />
        {t('home.privacyNote')}
      </p>
    </>
  )
}
