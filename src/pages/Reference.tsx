import { useState } from 'react'
import { usePrerenderedView, useSite } from '../app/context.tsx'
import {
  describe,
  exportName,
  groupOf,
  groups,
  kinds,
  notesFor,
  relatedDemo,
  type SymbolRecord,
  symbolMap,
  symbols,
} from '../app/reference.ts'
import { optionExample } from '../examples/option-map.ts'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import { PageTitle, Reading } from '../ui/Reading.tsx'
import { useInitialInput } from '../ui/useInitialInput.ts'

export const hasSymbol = (id: string) => symbolMap.has(id)
function Signature({ text, current }: { text: string; current: string }) {
  const { link } = useSite()
  return (
    <code>
      {Array.from(text.matchAll(/[A-Za-z_$][\w$]*|[^A-Za-z_$]+/g), (match) => {
        const part = match[0]
        return symbolMap.has(part) && part !== current ? (
          <a key={match.index} href={link('api', part)}>
            {part}
          </a>
        ) : (
          part
        )
      })}
    </code>
  )
}
function SideNav({ active }: { active: string }) {
  const { route, t, link } = useSite()
  const [search, set] = useState('')
  const field = useInitialInput((el) => set(el.value))
  const current = symbolMap.get(active)
  const matches = (s: SymbolRecord) =>
    [
      exportName(s),
      s.entry,
      ...s.members.map((m) => m.name),
      describe(s.name, route.locale, s.description),
    ].some((word) => word.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <nav className="doc-links api-nav">
      <a href={link('api')} aria-current={!current ? 'page' : undefined}>
        <Icon name="braces-line" />
        {t('ref.title')}
      </a>
      <input
        ref={field}
        type="search"
        aria-label={t('ref.search')}
        placeholder={t('ref.search')}
        value={search}
        onChange={(e) => set(e.target.value)}
      />
      {groups.map((group) => {
        const items = symbols.filter((s) => groupOf(s) === group && matches(s))
        if (!items.length) return null
        return (
          <details
            key={group}
            open={!!search || (current ? groupOf(current) === group : group === 'core')}
          >
            <summary>
              {group}
              <small>{items.length}</small>
            </summary>
            {kinds.flatMap((kind) =>
              items
                .filter((s) => s.kind === kind)
                .map((s) => (
                  <a
                    href={link('api', s.name)}
                    aria-current={active === s.name ? 'page' : undefined}
                    key={s.name}
                  >
                    {exportName(s)}
                  </a>
                )),
            )}
          </details>
        )
      })}
      {!symbols.some(matches) ? <p>{t('common.empty')}</p> : null}
    </nav>
  )
}
function Overview() {
  const { t, link } = useSite()
  return (
    <>
      <PageTitle title={t('ref.title')} summary={t('ref.overview')} section={t('nav.api')} />
      {groups.map((group) => (
        <section className="module-summary" key={group} id={`module-${group}`}>
          <h2>
            <code>better-drag/{group}</code>
          </h2>
          {kinds.map((kind) => {
            const rows = symbols.filter((s) => s.kind === kind && groupOf(s) === group)
            return rows.length ? (
              <div key={kind}>
                <h3>{t(`ref.${kind}`)}</h3>
                <div className="button-row">
                  {rows.map((item) => (
                    <a key={item.name} href={link('api', item.name)}>
                      <code>{exportName(item)}</code>
                    </a>
                  ))}
                </div>
              </div>
            ) : null
          })}
        </section>
      ))}
    </>
  )
}
function MemberExample({ source, label }: { source: string; label: string }) {
  const { t } = useSite()
  const prerendered = usePrerenderedView()
  const [open, setOpen] = useState(false)
  return (
    <details className="member-code" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {t('ref.example')}
        <Icon name="arrow-down-s-line" />
      </summary>
      {open || prerendered ? <Code source={source} title={label} /> : null}
    </details>
  )
}
function Detail({ item }: { item: SymbolRecord }) {
  const { route, t, link } = useSite()
  const notes = notesFor(route.locale)
  const note = notes[item.name]
  const name = exportName(item)
  const group = groupOf(item)
  const frameworks: Record<string, string> = {
    react: 'React',
    'react-native': 'React Native',
    vue: 'Vue 3',
  }
  const platform =
    frameworks[group] ??
    (item.entry.endsWith('/model') || ['core', 'async', 'devtools'].includes(group)
      ? t('ref.portable')
      : t('ref.browser'))
  const demo = relatedDemo(item)
  const entry = item.entry === 'better-drag/web' ? 'better-drag' : item.entry
  const type = item.kind === 'type' || item.kind === 'interface'
  return (
    <>
      <PageTitle
        title={name}
        section={`${t(`ref.${item.kind}`)} · ${platform}`}
        summary={describe(item.name, route.locale, item.description)}
        code
      />
      <div className="button-row">
        <a className="button small" href={link('api')}>
          <Icon name="arrow-left-line" />
          {t('ref.back')}
        </a>
        <a
          className="button small"
          href={
            group === 'react-native'
              ? link('guide', 'native')
              : group === 'devtools'
                ? link('inspector')
                : link('lab', demo)
          }
        >
          <Icon name="play-circle-line" />
          {group === 'react-native' ? t('guide.native') : t('common.run')}
        </a>
        {group === 'vue' && (
          <a className="button small" href={`${link('guide', 'frameworks')}#vue`}>
            <Icon name="code-s-slash-line" />
            {t('guide.frameworks')} · Vue 3
          </a>
        )}
      </div>
      <Code
        title={t('ref.entry')}
        source={`import ${type ? 'type ' : ''}{ ${name} } from '${entry}'`}
      />
      <h2 id="signature">{t('ref.signature')}</h2>
      <div className="signature">
        <Signature text={item.definition} current={name} />
      </div>
      {item.parent.length ? (
        <p className="inherit">
          {t('ref.inherit')} <Signature text={item.parent.join(', ')} current={name} />
        </p>
      ) : null}
      {note?.default !== undefined || note?.range ? (
        <dl className="ref-defaults">
          {note.default !== undefined ? (
            <div>
              <dt>{t('common.defaultValue')}</dt>
              <dd>
                <code>{note.default}</code>
              </dd>
            </div>
          ) : null}
          {note.range ? (
            <div>
              <dt>{t('ref.range')}</dt>
              <dd>
                <code>{note.range}</code>
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {note?.example ? <Code source={note.example} title={t('ref.example')} /> : null}
      {item.members.length ? <h2 id="members">{t('ref.members')}</h2> : null}
      {item.members.map((member) => {
        const key = `${item.name}.${member.name}`
        const extra = notes[key]
        const demo = optionExample(key)
        const timing = /^on[A-Z]/.test(member.name)
          ? t('ref.events')
          : member.method
            ? t('ref.method')
            : member.optional
              ? t('common.optional')
              : t('common.required')
        return (
          <section className="ref-field" key={key} id={key}>
            <div className="field-name">
              <h3>
                <a href={`#${key}`}>
                  <code>{member.name}</code>
                </a>
              </h3>
              <small>{timing}</small>
            </div>
            <p>{describe(key, route.locale, member.description)}</p>
            <div className="signature">
              <Signature text={member.signature} current={name} />
            </div>
            {extra ? (
              <dl>
                {extra.default !== undefined ? (
                  <div>
                    <dt>{t('common.default')}</dt>
                    <dd>
                      <code>{extra.default}</code>
                    </dd>
                  </div>
                ) : null}
                {extra.range ? (
                  <div>
                    <dt>{t('ref.range')}</dt>
                    <dd>
                      <code>{extra.range}</code>
                    </dd>
                  </div>
                ) : null}
                {extra.concise ? (
                  <div>
                    <dt>{t('ref.example')}</dt>
                    <dd>
                      <code>{extra.concise}</code>
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
            {demo ? (
              <a
                className="text-link try-field"
                data-try-option={key}
                href={link('lab', demo.id, demo.query)}
              >
                <Icon name="play-circle-line" />
                {t('common.run')} · {t(`demo.${demo.id}`)}
              </a>
            ) : null}
            {extra ? <MemberExample source={extra.example} label={key} /> : null}
          </section>
        )
      })}
      {item.via.length > 1 ? (
        <p className="inherit">
          {t('ref.via')}{' '}
          {item.via
            .filter((v) => v !== entry)
            .map((v) => (
              <code key={v}>{v} </code>
            ))}
        </p>
      ) : null}
    </>
  )
}
export function Reference() {
  const { t, route } = useSite()
  const item = symbolMap.get(route.id)
  const links = item
    ? item.members.map((m) => ({ text: m.name, href: `#${item.name}.${m.name}` }))
    : groups.map((group) => ({ text: group, href: `#module-${group}` }))
  const toc = (
    <nav className="toc-links">
      <strong>{t('common.toc')}</strong>
      {item ? (
        <a href="#signature" aria-current={route.hash === '#signature' ? 'location' : undefined}>
          {t('ref.signature')}
        </a>
      ) : null}
      {links.map(({ text, href }) => (
        <a href={href} key={href} aria-current={route.hash === href ? 'location' : undefined}>
          <code>{text}</code>
        </a>
      ))}
    </nav>
  )
  return (
    <Reading nav={<SideNav active={route.id} />} contents={toc} activeId={route.id}>
      {item ? <Detail item={item} /> : <Overview />}
    </Reading>
  )
}
