import { type Translate, useSite } from '../app/context.tsx'
import { catalog, type DemoId } from '../examples/catalog.ts'
import { exampleLabels } from '../examples/Runtime.tsx'
import './lab-skeleton.css'

function blocks(count: number, shape = '') {
  return [...Array(count).keys()].map((slot) => <span className={`skeleton ${shape}`} key={slot} />)
}

function tools(id: DemoId, t: Translate, paired: boolean) {
  const status: Partial<Record<DemoId, string>> = {
    nested: `${t('tools.panel')} 0  ·  ${t('tools.content')} 0`,
    multi: t('demo.multi'),
    preview: t('tools.idle'),
    ring: `${t('p.progress')}  65%`,
    knob: `${t('p.angle')}  189°`,
    joystick: 'X 0.00  Y 0.00',
    path: 'X 000  Y 000',
  }
  return (
    <div className="bd-tools">
      <div className={id === 'nested' ? 'tool-area tool-nested' : 'tool-area'}>
        {id === 'nested' ? (
          <div className="tool-device skeleton" />
        ) : id === 'multi' ? (
          <div className="tool-pair">{blocks(2, 'lab-tile')}</div>
        ) : id === 'preview' ? (
          <div className="tool-preview">
            <div className={paired ? 'tool-swatches tool-paired' : 'tool-swatches'}>
              {blocks(paired ? 3 : 2, 'tool-sample')}
            </div>
            <span className="skeleton lab-rail" />
          </div>
        ) : id === 'path' ? (
          <div className="lab-waypoints">
            {['68% 0 0 12%', '32% 0 0 31%', '57% 0 0 48%', '27% 0 0 65%', '42% 0 0 85%'].map(
              (inset) => (
                <span className="skeleton" key={inset} style={{ inset }} />
              ),
            )}
          </div>
        ) : (
          <span className="skeleton lab-dial" />
        )}
      </div>
      <div className="tool-status">
        <span className="skeleton lab-line">{status[id]}</span>
      </div>
    </div>
  )
}

function transform(id: DemoId, label: Translate) {
  const touch =
    id === 'transform' ? 'touchMove' : id === 'split' ? 'touchSplit' : id === 'group' ? 'group' : ''
  return (
    <div className="bd-transform">
      <div className="bdx-stage">
        {id === 'split' ? blocks(2) : id === 'group' ? blocks(4) : blocks(1)}
      </div>
      <div className="bdx-bar">
        <span className={`skeleton bdx-hint${touch ? ' bdx-keys' : ''}`}>
          {label(id === 'group' ? 'keyboardAlign' : id)}
        </span>
        {touch && <span className="skeleton bdx-hint bdx-touch">{label(touch)}</span>}
        {id === 'recognizers' && (
          <div className="lab-sequence">
            <span className="skeleton bdx-hint bdx-keys">{label('sequence')}</span>
            <span className="skeleton bdx-hint bdx-touch">{label('touchSequence')}</span>
          </div>
        )}
        <div className="bdx-tools">
          {id === 'resize' ? (
            <span className="skeleton bdx-angle" />
          ) : id === 'split' ? (
            <span className="skeleton bdx-units">{'000 00  /  000 00'}</span>
          ) : id === 'recognizers' ? (
            <span className="skeleton bdx-kbd">{label('keys')}</span>
          ) : (
            blocks(id === 'group' ? 4 : 5, 'bdx-tool')
          )}
        </div>
      </div>
    </div>
  )
}

function sort(id: DemoId, label: Translate) {
  const keys = label('keys')
  return (
    <div className="bd-sort bd-sort-frame">
      <div className={`bd-sort-${id}`}>
        {id === 'board' ? (
          ['library', 'edition'].map((title) => (
            <div className="bd-sort-column" key={title}>
              <div className="bd-sort-heading">
                <span className="skeleton">{label(title)}</span>
                <span className="skeleton bd-sort-count">
                  {title === 'library' ? '04' : '02 / 04'}
                </span>
              </div>
              <div className="bd-sort-list">
                {blocks(title === 'library' ? 4 : 2, 'bd-sort-card')}
              </div>
            </div>
          ))
        ) : id === 'virtual' ? (
          <>
            <div className="bd-sort-heading">
              <span className="skeleton">{label('library')}</span>
            </div>
            <div className="bd-sort-window">{blocks(6)}</div>
          </>
        ) : id === 'drop' ? (
          <>
            <span className="skeleton" />
            <div className="bd-sort-targets">{blocks(2)}</div>
          </>
        ) : id === 'files' ? (
          <div className="bd-sort-inbox">{blocks(3)}</div>
        ) : (
          blocks(6)
        )}
      </div>
      <div className="bd-sort-foot">
        <span className="skeleton">
          {id === 'board' && (
            <span className="lab-grip bd-sort-scroll-tip">{`${label('scroll')} `}</span>
          )}
          {id === 'tree' ? (
            <>
              <span className="bd-sort-touch">{label('treeTouch')}</span>
              <span className="bd-sort-keyboard">{label('tree')}</span>
            </>
          ) : (
            label(id)
          )}
          {id === 'board' && <span className="bd-sort-keyboard">{` ${label('columns')}`}</span>}
        </span>
        {id !== 'files' && (
          <kbd className="skeleton bd-sort-keys">
            {id === 'drop' ? keys.replace('↑ ↓', 'Ctrl + ← / →') : keys}
          </kbd>
        )}
      </div>
    </div>
  )
}

function studio(id: DemoId, label: Translate) {
  return (
    <div className={`bd-studio bd-studio-${id}`}>
      <div className="skeleton bd-studio-view" />
      {id === 'photo' ? (
        ['exposure', 'warmth'].map((field) => (
          <div className="bd-studio-adjust" key={field}>
            <span className="skeleton">{label(field)}</span>
            <span className="skeleton bd-studio-ruler" />
            <span className="skeleton bd-studio-value">000</span>
          </div>
        ))
      ) : id === 'timeline' ? (
        <>
          <div className="bd-studio-transport">
            <span className="skeleton lab-circle" />
            <span className="skeleton">00:00 / 00:00</span>
            <span className="skeleton bd-studio-duration">{label('duration')} 00:00</span>
          </div>
          <div className="skeleton bd-studio-track" />
        </>
      ) : (
        <div className="bd-studio-orbit-controls">
          <span className="skeleton bd-studio-hint">{label('rotate')}</span>
          <span className="skeleton bd-studio-hint bd-studio-touch">{label('touchRotate')}</span>
          <span className="skeleton lab-circle" />
          <span className="skeleton bd-studio-zoom">000</span>
          <span className="skeleton lab-circle" />
          <span className="skeleton lab-home">{label('reset')}</span>
        </div>
      )}
    </div>
  )
}

// The pre-render links this demo's own stylesheet. Keep translated hints in flow
// so the same flex wrapping and container queries apply before and after hydration.
export function LabSkeleton({ id, paired = false }: { id: DemoId; paired?: boolean }) {
  const { route, t } = useSite()
  const family = catalog[id].module
  const labels = exampleLabels(family, route.locale)
  const label = (key: string) => labels?.[`${family}.${key}`] ?? ''
  return (
    <div className="lab-skeleton" data-shape={id} inert aria-hidden="true">
      {family === 'motion' && (
        <div className="bd-motion">
          <span className="skeleton lab-handle" />
          <span className="skeleton motion-xy">{'X 0   Y 0'}</span>
        </div>
      )}
      {family === 'tools' && tools(id, t, paired)}
      {family === 'transform' && transform(id, label)}
      {family === 'sort' && sort(id, label)}
      {family === 'studio' && studio(id, label)}
    </div>
  )
}
