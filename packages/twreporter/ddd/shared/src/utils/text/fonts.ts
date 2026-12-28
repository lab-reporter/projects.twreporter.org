export const fontUrl = {
  default:
    'https://fonts.googleapis.com/css2?family=Roboto+Slab:wght@400..700&family=Noto+Sans+TC:wght@400..700&display=swap',
  chenYuluoyanThin:
    'https://projects.twreporter.org/twreporter/ddd/shared/fonts/ChenYuluoyan-2.0-Thin.css',
  notoSansMyanmar:
    'https://fonts.googleapis.com/css2?family=Noto+Sans+Myanmar:wght@100..900&display=swap',
} as const

export type FontKey = keyof typeof fontUrl

export type FontLink = {
  kind: 'preconnect' | 'stylesheet'
  href: string
  crossOrigin: string
}

function cssString(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
}

function familiesInFontUrl(href: string) {
  const url = new URL(href)
  const fromQuery = url.searchParams
    .getAll('family')
    .map((family) => family.replace(/:.*/, ''))
  if (fromQuery.length > 0) return fromQuery
  const fileName = url.pathname.slice(url.pathname.lastIndexOf('/') + 1)
  if (!fileName.toLowerCase().endsWith('.css')) return []
  const family = decodeURIComponent(fileName.slice(0, -'.css'.length))
  return family.length > 0 ? [family] : []
}

/** CSS `font-family` list for a font in `fontUrl`, also valid in a canvas `font`. */
export function fontFamily(key: FontKey) {
  return [...familiesInFontUrl(fontUrl[key]), 'Noto Sans TC']
    .map((family) => `"${cssString(family)}"`)
    .concat('sans-serif')
    .join(', ')
}

export function fontLinks(fontUrls: readonly string[]): FontLink[] {
  return [
    {
      kind: 'preconnect',
      href: 'https://fonts.googleapis.com',
      crossOrigin: '',
    },
    {
      kind: 'preconnect',
      href: 'https://fonts.gstatic.com',
      crossOrigin: 'anonymous',
    },
    {
      kind: 'stylesheet',
      href: fontUrl.default,
      crossOrigin: 'anonymous',
    },
    ...fontUrls.map(
      (href) =>
        ({
          kind: 'stylesheet',
          href,
          crossOrigin: 'anonymous',
        }) satisfies FontLink,
    ),
  ]
}
