import { motionPresets, type WebDragOptions } from 'better-drag'

export type Trial = { label: string; options: WebDragOptions; path: string; help: string }
const presets = '每次从中心向右拖相同距离，再试拖过边界。比较松手与停点。键盘可聚焦手柄按方向键。'
const thresholds =
  '轻点，再试短拖、越过阈值后拖回原处。比较最大偏移、点击和提交。笔从轻压到重压，松手后核对压力范围。'
const interrupts =
  '拖动中或惯性时切后台再恢复。也可按住方向键再按 Esc。核对起点、停点、取消原因和提交次数。'

export const trials: Record<string, Trial> = {
  precise: {
    label: 'Q4 · 精确 precise',
    options: motionPresets.precise,
    path: 'free/?sensitivity=0.5&threshold=1&touchThreshold=1&penThreshold=1',
    help: presets,
  },
  glide: {
    label: 'Q4 · 滑行 glide',
    options: motionPresets.glide,
    path: 'inertia/?maxSpeed=2800',
    help: presets,
  },
  elastic: {
    label: 'Q4 · 回弹 elastic',
    options: motionPresets.elastic,
    path: 'bounce/?inertia=false&damping=26',
    help: presets,
  },
  default: {
    label: 'Q5/21 · 鼠标 3 / 触摸 6 / 笔 2 px',
    options: {},
    path: 'free/',
    help: thresholds,
  },
  zero: {
    label: 'Q21 · 关闭阈值',
    options: { threshold: 0 },
    path: 'free/?threshold=0&touchThreshold=0&penThreshold=0',
    help: thresholds,
  },
  custom: {
    label: 'Q21 · 自定阈值 10 px',
    options: { threshold: 10 },
    path: 'free/?threshold=10&touchThreshold=10&penThreshold=10',
    help: thresholds,
  },
  restore: {
    label: 'Q25 · 取消后复位',
    options: { inertia: true, cancelBehavior: 'restore' },
    path: 'inertia/',
    help: interrupts,
  },
  keep: {
    label: 'Q25 · 取消后保留',
    options: { inertia: true, cancelBehavior: 'keep' },
    path: 'inertia/?cancelBehavior=keep',
    help: interrupts,
  },
  commit: {
    label: 'Q25 · 取消后提交',
    options: { inertia: true, cancelBehavior: 'commit' },
    path: 'inertia/?cancelBehavior=commit',
    help: interrupts,
  },
}
