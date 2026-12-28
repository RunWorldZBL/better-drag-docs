const origin = 'https://runworldzbl.github.io'
export const cover = `${origin}/better-drag-site/cover.png`

/** Only real, unparameterized pages in the public build belong in the index. */
export function canonical(path: string) {
  const url = new URL(path, origin)
  if (
    !path.startsWith('/better-drag-site/v/') ||
    url.origin !== origin ||
    url.pathname !== path ||
    !/^\/better-drag-site\/v\/[\w.+-]+\/[a-zA-Z-]+\/(?:[\w.-]+\/)*$/.test(path)
  ) {
    throw new Error('Invalid public documentation path')
  }
  return url.href.replace(
    /^(.*\/v\/[^/]+\/[^/]+)\/(guide|lab)\/$/,
    (_, base: string, key: string) => base + (key === 'guide' ? '/guide/start/' : '/lab/free/'),
  )
}

export function sitemap(paths: Iterable<string>) {
  const links = [...new Set(Array.from(paths, canonical))].sort()
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...links.map((url) => `  <url><loc>${url}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')
}
