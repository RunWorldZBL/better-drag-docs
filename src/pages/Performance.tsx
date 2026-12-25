import type { ReactNode } from 'react'
import report from '../../vendor/performance.json'
import rawUrl from '../../vendor/performance.json?url'
import soak from '../../vendor/soak.json'
import soakUrl from '../../vendor/soak.json?url'
import { release, useSite } from '../app/context.tsx'
import { Code } from '../ui/Code.tsx'
import { Icon } from '../ui/Icon.tsx'
import { SoakTimeline } from './SoakTimeline.tsx'
import './reports.css'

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
  const size = (bytes: number) =>
    (bytes / 1024).toLocaleString(route.locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  return (
    <section id="bundles">
      <h2>{t('perf.size')}</h2>
      <p>{t('perf.sizeHint')}</p>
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
    </section>
  )
}

export function Performance() {
  const { route, link, t } = useSite()
  const number = (value: number) => value.toLocaleString(route.locale, { maximumFractionDigits: 6 })
  const { environment: env, chrome, simulated, compatibility } = report
  const { memory, react } = chrome
  const scenario = (key: string) =>
    (
      ({
        blank: t('perf.base'),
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
      <div className="report-lead">
        <a className="report-kicker" href={link('versions')}>
          v{release.version} · {release.revision.slice(0, 10)} <Icon name="arrow-right-up-line" />
        </a>
        <h1>{t('perf.title')}</h1>
        <p>{t('perf.lead')}</p>
        <div className="report-meta">
          <span>{report.recordedAt.substring(0, 10)} UTC</span>
          <span>
            {env.os} · {env.arch}
          </span>
          <span>{env.viewport.join(' × ')}</span>
          <span>Chrome {chrome.version}</span>
          <span>Node {env.node}</span>
        </div>
      </div>
      <div className="report-grid">
        <nav>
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
          <Bundles />
          <section id="simulation">
            <h2>{t('perf.simulation')}</h2>
            <p>{t('perf.summary')}</p>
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
            <p className="report-aside">{t('perf.limits')}</p>
          </section>
          <section id="actual">
            <h2>{t('perf.actual')}</h2>
            <p>{t('perf.reading')}</p>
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
            <p>{t('perf.resident')}</p>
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
            <p className="report-aside">{t('perf.heapScope')}</p>
            <Code
              language="sh"
              source={
                'node tools/soak.mjs\nCHECK_SOAK_REPORT=1 node --test tests/performance/soak.test.mjs'
              }
            />
            <a className="button small" href={soakUrl} download={`soak-${release.version}.json`}>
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
            <p>{t('perf.simulators')}</p>
            <p>
              <strong>{t('perf.real')}</strong> · {t('perf.na')}
            </p>
          </section>
          <section id="method">
            <h2>{t('perf.command')}</h2>
            <p>
              {t('versions.source')}{' '}
              <a
                className="text-link"
                href={`https://github.com/RunWorldZBL/better-drag/tree/${release.revision}`}
              >
                {release.revision.slice(0, 10)} <Icon name="arrow-right-up-line" />
              </a>
            </p>
            <Code
              language="sh"
              source={
                './tools/dev install --frozen-lockfile\nnode tools/benchmark.mjs\nnode --test tests/performance/report.test.mjs'
              }
            />
            <p>{t('perf.identity')}</p>
            <code className="report-sha">{report.sourceDigest}</code>
            <div className="button-row">
              <a
                className="button small"
                href={rawUrl}
                download={`performance-${release.version}.json`}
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
