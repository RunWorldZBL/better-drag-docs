import type { ReactNode } from 'react'
import comparisonUrl from '../../vendor/comparison.json?url'
import displayUrl from '../../vendor/display.json?url'
import report from '../../vendor/performance.json'
import rawUrl from '../../vendor/performance.json?url'
import releaseCostUrl from '../../vendor/release-cost.json?url'
import scaleUrl from '../../vendor/scale.json?url'
import soak from '../../vendor/soak.json'
import soakUrl from '../../vendor/soak.json?url'
import measures from '../../vendor/summary.json'
import { libraryRepo, release, useSite } from '../app/context.tsx'
import words from '../content/performance.json'
import checks from '../content/simulator-checks.json'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Revision } from '../ui/VersionLinks.tsx'
import { PanLead, PeerComparison, RefreshComparison, VersionComparison } from './Comparison.tsx'
import { LocalPerformance, localTitle } from './LocalPerformance.tsx'
import { SoakTimeline } from './SoakTimeline.tsx'
import './reports.css'

const measured = measures.versions.after
const simulatorChecks: Record<string, string> = checks

function Table({ name, head, rows }: { name: string; head: string[]; rows: ReactNode[][] }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: keep wide data tables scrollable by keyboard.
    <section className="report-table" tabIndex={0} aria-label={name}>
      <table aria-label={name}>
        <thead>
          <tr>
            {head.map((column) => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row[0])}>
              {row.map((value, i) =>
                i === 0 ? (
                  <th key="name" scope="row">
                    {value}
                  </th>
                ) : (
                  <td key={head[i]}>{value}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
function Bundles() {
  const { route, t } = useSite()
  const list = Object.entries(release.sizes).sort((a, b) => a[1].gzip - b[1].gzip)
  const largest = Math.max(...list.map(([, s]) => s.gzip))
  const copy = words[route.locale]
  const label = copy.compare + ' · gzip (B)'
  const entries = [
    ['./core', copy.coreEntry],
    ['./web', 'Web · drag'],
    ['./react', 'React'],
    ['./vue', 'Vue'],
    ['./full', copy.fullEntry],
  ] as const
  const { before } = measures.versions
  const previous: Record<string, number> = measures.previousGzip
  const bytes = (n: number) => n.toLocaleString(route.locale)
  const size = (bytes: number) =>
    (bytes / 1024).toLocaleString(route.locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  return (
    <section id="bundles">
      <h2>{t('perf.size')}</h2>
      <div className="bundle-summary">
        <div className="bundle-install" data-package-bytes={release.packageBytes}>
          <h3>{copy.installSize}</h3>
          <strong>{size(release.packageBytes)} KiB</strong>
          <code>{bytes(release.packageBytes)} B · tar.gz</code>
          <p>{copy.installHint}</p>
        </div>
        <div className="bundle-entries">
          <h3>{copy.entrySize}</h3>
          <dl>
            {entries.map(([key, label]) => (
              <div key={key} data-entry-size={key}>
                <dt>
                  {label}
                  <code>better-drag{key.slice(1)}</code>
                </dt>
                <dd title={`${release.sizes[key].gzip} B`}>{size(release.sizes[key].gzip)} KiB</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <p>{copy.sizeHint}</p>
      <div className="bundle-chart">
        <div className="bundle-columns">
          <span>KiB</span>
          <span>{t('perf.raw')}</span>
          <span>{t('perf.wire')}</span>
        </div>
        {list.map(([name, sizeData]) => (
          <div key={name} data-bundle={name}>
            <code>
              {name === '.' ? 'better-drag' : name.startsWith('./') ? name.substring(2) : name}
            </code>
            <span title={`${sizeData.bytes} B`}>{size(sizeData.bytes)}</span>
            <strong title={`${sizeData.gzip} B`}>{size(sizeData.gzip)}</strong>
            <span className="size-track" aria-hidden="true">
              <i style={{ width: `${(sizeData.gzip / largest) * 100}%` }} />
            </span>
          </div>
        ))}
      </div>
      <details className="compare-method">
        <summary>{label}</summary>
        <Table
          name={label}
          head={[t('perf.metrics'), before.version, release.version, 'Δ (B)']}
          rows={list.map(([name, sizes]) => {
            const old = previous[name]
            const delta = old === undefined ? undefined : sizes.gzip - old
            return [
              name,
              old === undefined ? '—' : bytes(old),
              bytes(sizes.gzip),
              delta === undefined ? '—' : (delta > 0 ? '+' : '') + bytes(delta),
            ]
          })}
        />
      </details>
    </section>
  )
}

export function Performance() {
  const { route, link, t } = useSite()
  const labels = words[route.locale]
  const number = (value: number) => value.toLocaleString(route.locale, { maximumFractionDigits: 6 })
  const { environment: env, chrome, simulated, compatibility } = report
  const { memory, react } = chrome
  const scenario = (key: string) =>
    (
      ({
        blank: labels.control,
        native: 'Pointer Events',
        drag: 'drag()',
        many: 'drag() × 1,000',
        react: 'useDrag()',
      }) as Record<string, string>
    )[key] ?? key
  const metric = (key: string, val: string | number) => (
    <div key={key}>
      <dt>{t(key)}</dt>
      <dd>{typeof val === 'number' ? number(val) : val}</dd>
    </div>
  )
  return (
    <article className="report-page">
      <div className="report-lead compare-title">
        <div>
          <a className="report-kicker" href={link('versions')}>
            v{release.version} · {release.revision.slice(0, 10)} <Icon name="arrow-right-up-line" />
          </a>
          <h1>{t('perf.title')}</h1>
          <p>{labels.lead}</p>
          <div className="report-meta">
            <span>{report.recordedAt.substring(0, 10)} UTC</span>
            <span>
              {env.os} · {env.arch}
            </span>

            <span>Chrome {chrome.version}</span>
            <span>Node {env.node}</span>
          </div>
        </div>
        <PanLead />
      </div>
      <div className="report-grid">
        <nav>
          <a href="#compare">{labels.compare}</a>
          <a href="#display">{labels.device}</a>
          <a href="#peers">{labels.peers}</a>
          <a href="#local">{localTitle(route.locale)}</a>
          {[
            ['bundles', 'perf.size'],
            ['simulation', 'perf.simulation'],
            ['actual', 'perf.actual'],
            ['memory', 'perf.lifecycle'],
            ['soak', 'perf.soak'],
            ['browser', 'perf.browser'],
            ['method', 'perf.command'],
          ].map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {t(label ?? '')}
            </a>
          ))}
        </nav>
        <div className="report-main">
          <VersionComparison />
          <RefreshComparison />
          <PeerComparison />
          <LocalPerformance />
          <Bundles />
          <section id="simulation">
            <h2>{t('perf.simulation')}</h2>
            <p>{labels.summary}</p>
            <Table
              name={t('perf.simulation')}
              head={[t('perf.frequency'), t('perf.samples'), t('perf.moves'), t('perf.error')]}
              rows={simulated.map((row) => [
                `${row.hz} Hz`,
                number(row.samples),
                number(row.movesPerSecond),
                `${number(row.maxErrorPx)} px`,
              ])}
            />
            <p className="report-aside">{labels.limits}</p>
          </section>
          <section id="actual">
            <h2>{t('perf.actual')}</h2>
            <strong>
              {labels.scope} · {env.viewport.join(' × ')}
            </strong>
            <p>{labels.reading}</p>
            <Table
              name={t('perf.actual')}
              head={[
                t('perf.metrics'),
                t('perf.bound'),
                t('perf.samples'),
                t('perf.latency'),
                t('perf.work'),
              ]}
              rows={[...chrome.mouse, react].map((row) => [
                scenario(row.scenario),
                row.scenario === 'blank' ? '—' : number(row.count),
                number(row.trustedSamples),
                `${number(row.timeToBubbleMs.p95)} ms`,
                `${number(row.captureToBubbleMs.p95)} ms`,
              ])}
            />
            <Table
              name={t('perf.display')}
              head={[t('perf.metrics'), t('perf.samples'), t('perf.display'), 'rAF · P95']}
              rows={chrome.frames.map((row) => [
                scenario(row.scenario),
                number(row.intervals),
                `${number(row.hz)} Hz`,
                `${number(row.intervalMs.p95)} ms`,
              ])}
            />
          </section>
          <section id="memory">
            <h2>{t('perf.lifecycle')}</h2>
            <dl className="report-stats">
              {metric('perf.cycles', memory.cycles)}
              {metric('perf.memory', `${number(memory.heapDeltaBytes)} B`)}
              {metric('perf.listeners', memory.listenerDelta)}
              {metric('perf.nodes', memory.nodeDelta)}
              {metric('perf.react', `${react.additionalRenders} / ${react.updates}`)}
            </dl>
          </section>
          <section id="soak">
            <h2>{t('perf.soak')}</h2>
            <p>{labels.resident}</p>
            <div className="report-meta">
              <span>{soak.startedAt.substring(0, 10)} UTC</span>
              <span>
                {soak.environment.os} · {soak.environment.arch}
              </span>
              <span>Chrome {soak.environment.chrome}</span>
              <span>
                {soak.environment.viewport.width} × {soak.environment.viewport.height}
              </span>
            </div>
            <dl className="report-stats">
              {metric('perf.elapsed', `${number(soak.elapsedMs / 1000)} s`)}
              {metric('perf.cycles', soak.cycles)}
              {metric('perf.drags', soak.trustedDrags.library)}
              {metric('perf.interrupted', soak.interrupted)}
            </dl>
            <SoakTimeline />
            <Table
              name={t('perf.soak')}
              head={[
                t('perf.metrics'),
                t('perf.memory'),
                t('perf.peakGrowth'),
                t('perf.listeners'),
                t('perf.nodes'),
              ]}
              rows={(['library', 'control'] as const).map((surface) => {
                const stats = soak.summary[surface]
                return [
                  surface === 'control' ? t('perf.base') : 'Better Drag',
                  `${number(stats.heapDeltaBytes)} B`,
                  `${number(stats.peakHeapGrowthBytes)} B`,
                  number(stats.listenerDelta),
                  number(stats.nodeDelta),
                ]
              })}
            />
            <h3>{t('perf.disposal')}</h3>
            <dl className="report-stats">
              {metric('perf.listeners', soak.summary.library.disposedListenerDelta)}
              {metric('perf.nodes', soak.summary.library.disposedNodeDelta)}
            </dl>
            <p className="report-aside">{labels.heapScope}</p>
            <Code
              language="sh"
              source={
                'node tools/soak.ts\nCHECK_SOAK_REPORT=1 node --test tests/performance/soak.test.ts'
              }
            />
            <a className="button small" href={soakUrl} download={`soak-${measured.version}.json`}>
              <Icon name="download-line" />
              {t('common.download')} · {t('perf.soak')} JSON
            </a>
          </section>
          <section id="browser">
            <h2>{t('perf.browser')}</h2>
            <Table
              name={t('perf.browser')}
              head={[t('perf.metrics'), t('perf.mouse'), 'Esc', '→', t('perf.touch')]}
              rows={compatibility.map((item) => [
                `${item.engine} ${item.version ?? ''}`,
                ...[
                  item.mouseErrorPx === 0,
                  item.escapeRestore,
                  item.keyboardStepPx === 10,
                  item.emulatedTouchTap,
                ].map((ok) => (ok ? t('perf.pass') : t('perf.na'))),
              ])}
            />
            <h3>{t('perf.native')}</h3>
            <p>
              <code>{release.version}</code> ·{' '}
              {simulatorChecks[release.version] === release.sha256
                ? labels.simulators
                : t('perf.na')}
            </p>
            <p>
              <strong>{t('perf.real')}</strong> · {t('perf.na')}
            </p>
          </section>
          <section id="method">
            <h2>{t('perf.command')}</h2>
            <p>
              {t('versions.source')} <Revision view="tree" />
            </p>
            <Code
              language="sh"
              source={
                './tools/dev install --frozen-lockfile\nnode tools/benchmark.ts\nnode --test tests/performance/report.test.ts'
              }
            />
            <h3>{labels.details}</h3>
            <p>{labels.notes}</p>
            <div className="compare-sources">
              <strong>{labels.revisions}</strong>
              {(['before', 'after'] as const).map((key) => {
                const source = measures.versions[key]
                return (
                  <span key={key} data-measured-source={key}>
                    {source.version} ·{' '}
                    <a
                      className="text-link"
                      href={`${libraryRepo}/commit/${source.revision}`}
                      rel="noreferrer"
                    >
                      <code>{source.revision.slice(0, 10)}</code>
                      <Icon name="arrow-right-up-line" />
                    </a>
                  </span>
                )
              })}
            </div>
            <div className="button-row" data-reports="">
              {(
                [
                  ['scale', scaleUrl, labels.compare],
                  ['release-cost', releaseCostUrl, labels.releaseTime],
                  ['display', displayUrl, labels.device],
                  ['comparison', comparisonUrl, labels.peers],
                ] as const
              ).map(([name, url, title]) => (
                <a
                  key={name}
                  className="button small"
                  href={url}
                  download={`${name}-${measured.version}.json`}
                  aria-label={`${labels.data} · ${title} · JSON`}
                >
                  <Icon name="download-line" /> {title} · JSON
                </a>
              ))}
            </div>
            <details className="compare-method">
              <summary>{labels.reproduce}</summary>
              <Code
                language="sh"
                source={[
                  `test "$(git rev-parse HEAD)" = "${measured.revision}"`,
                  'git diff --quiet HEAD -- packages publish.json pnpm-lock.yaml',
                  './tools/dev install --frozen-lockfile',
                  `git worktree add --detach ../bd-baseline ${measures.versions.before.revision}`,
                  './tools/dev exec node tools/performance/release-run.mjs ../bd-baseline . releases-local.json',
                  './tools/dev exec node tools/performance/scale-run.mjs --baseline ../bd-baseline --output scale-local.json',
                  './tools/dev exec npm ci --prefix tests/comparisons --ignore-scripts --no-audit --no-fund',
                  './tools/dev exec node tests/comparisons/run.mjs --baseline ../bd-baseline --output comparison-local.json',
                ].join(' &&\n')}
              />
              <p>macOS · {labels.selectMode}</p>
              <Code
                language="sh"
                source={[
                  `test "$(git rev-parse HEAD)" = "${measured.revision}"`,
                  'git diff --quiet HEAD -- packages publish.json pnpm-lock.yaml',
                  'mkdir -p .artifacts',
                  'xcrun swiftc -O tools/performance/Screen.swift -o .artifacts/display-probe',
                  'HZ=120',
                  './tools/dev exec node tools/performance/panel-run.mjs --hz "$HZ" --baseline ../bd-baseline --output "display-$HZ.json"',
                ].join(' &&\n')}
              />
            </details>
            <p>{t('perf.identity')}</p>
            <code className="report-sha">{report.sourceDigest}</code>
            <div className="button-row">
              <a
                className="button small"
                href={rawUrl}
                download={`performance-${measured.version}.json`}
              >
                <Icon name="download-line" />
                {t('common.download')} JSON
              </a>
              <a className="button small" href={link('inspector')}>
                {t('nav.inspector')} <Icon name="arrow-right-line" />
              </a>
            </div>
          </section>
        </div>
      </div>
    </article>
  )
}
