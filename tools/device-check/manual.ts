// Closed choices keep private device names, addresses and user content out of the file.
export function manual(container: HTMLElement) {
  const reader = ['待测', '读数与焦点符合预期', '读数异常', '焦点异常', '无法操作', '无对应设备']
  const checks: Record<string, string[]> = {
    本轮环境: [
      '未标注',
      'iPhone Safari',
      'Android Chrome',
      '内嵌浏览器',
      '桌面浏览器',
      '模拟器',
      '浏览器自动化',
    ],
    读屏替代操作: ['待测', '替代操作可用', '缺少替代操作'],
    'VoiceOver · 官方网站': reader,
    'TalkBack · 官方网站': reader,
    'VoiceOver · 原生增减': reader,
    'TalkBack · 原生增减': reader,
    分享与下载: ['待测', '参数与停点一致', '参数不同', '停点不同', '无法打开'],
    触控板: ['待测', '拖动与滚动正常', '页面缩放抢占', '滚动异常', '无对应设备'],
    压感笔: ['待测', '轻重与压力变化一致', '未提供或恒定', '压力不一致', '无对应设备'],
  }
  const fields = Object.entries(checks).map(([name, values]) => {
    const label = document.createElement('label')
    const select = document.createElement('select')
    select.autocomplete = 'off'
    for (const value of values) select.add(new Option(value, value))
    label.append(name, select)
    container.append(label)
    return () => `- ${name} · ${select.value}`
  })
  return () => fields.map((line) => line()).join('\n')
}
