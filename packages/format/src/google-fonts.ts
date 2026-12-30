import { z } from 'zod'
import { type FontSourceLimits, fontSources } from './catalog-font-source.ts'
import { closedObject, renderIssuePath } from './closed-object.ts'
import type { CatalogFontFace } from './font-catalog.ts'
import { APP_FONT_NAME, FONT_GENERICS, FontDeclarationWeight, type FontSource, type FontWeight } from './fonts.ts'
import { type FontFetch, responseBytes, urlFontSource } from './url-font-source.ts'

// Request modern Chromium's variable WOFF2 response from the css2 endpoint.
export const GOOGLE_FONTS_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'
const CSS_LIMIT = 256 * 1024
const BLOCK_LIMIT = 256

function stylesheetLimit(): RangeError {
  return new RangeError('Google Fonts stylesheet exceeds 256 KiB. Request fewer styles or weights.')
}

function face(block: string): CatalogFontFace & { family: string } {
  const fields = new Map<string, string>()
  for (const declaration of block.split(';')) {
    const colon = declaration.indexOf(':')
    if (colon >= 0) fields.set(declaration.slice(0, colon).trim().toLowerCase(), declaration.slice(colon + 1).trim())
  }
  const family = fields.get('font-family')?.replace(/^(['"])(.*)\1$/, '$2')
  const style = fields.get('font-style') ?? 'normal'
  const parts = (fields.get('font-weight') ?? '400').split(/\s+/).map(Number)
  const weight = FontDeclarationWeight.parse(parts.length === 1 ? parts[0] : parts)
  const src = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/i.exec(fields.get('src') ?? '')
  const url = src?.[1] ?? src?.[2] ?? src?.[3]
  if (!url?.startsWith('https://fonts.gstatic.com/') || new URL(url).origin !== 'https://fonts.gstatic.com')
    throw new Error('Google Fonts src must use https://fonts.gstatic.com/. Check the stylesheet.')
  if (!family || (style !== 'normal' && style !== 'italic')) throw new Error('Invalid Google Fonts family or style. Check the stylesheet.')
  return { family, style, weight, src: url, format: 'woff2', unicodeRange: fields.get('unicode-range') }
}

export function parseFontFaceCss(css: string): (CatalogFontFace & { family: string })[] {
  if (new TextEncoder().encode(css).length > CSS_LIMIT) throw stylesheetLimit()
  const faces: ReturnType<typeof face>[] = []
  for (const match of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@font-face\s*\{([^{}]*)\}/gi)) {
    if (faces.length >= BLOCK_LIMIT) throw new RangeError('Google Fonts stylesheet exceeds 256 blocks. Request fewer styles or weights.')
    faces.push(face(match[1] ?? ''))
  }
  return faces
}

function bounds(weight: FontWeight): [number, number] {
  return typeof weight === 'number' ? [weight, weight] : weight
}

const Family = closedObject({
  family: z
    .string()
    .trim()
    .min(1)
    .regex(/^[^:;@,&]+$/),
  weights: z
    .array(FontDeclarationWeight)
    .min(1)
    .default([400])
    .refine((weights) => {
      const sorted = weights.map(bounds).sort((a, b) => a[0] - b[0])
      return sorted.every(([min], index) => index === 0 || min > (sorted[index - 1]?.[1] ?? 0))
    }, 'use distinct weights and non-touching ranges'),
  styles: z
    .array(z.enum(['normal', 'italic']))
    .min(1)
    .default(['normal']),
  generic: z.enum(FONT_GENERICS).optional(),
})
const Families = z.record(z.string().regex(APP_FONT_NAME), Family)

export interface GoogleFontSourceOptions {
  families: z.input<typeof Families>
  css?: string | URL
  fetch?: FontFetch
  limits?: FontSourceLimits
}

function cssUrl(endpoint: string | URL, entry: z.output<typeof Family>): URL {
  const url = new URL(endpoint)
  const weights = entry.weights
    .map(bounds)
    .sort((a, b) => a[0] - b[0])
    .map(([min, max]) => (min === max ? String(min) : `${String(min)}..${String(max)}`))
  const axes = [...new Set(entry.styles)]
    .sort()
    .reverse()
    .flatMap((style) => weights.map((weight) => `${style === 'italic' ? '1' : '0'},${weight}`))
  url.searchParams.set('family', `${entry.family}:ital,wght@${axes.join(';')}`)
  url.searchParams.set('display', 'swap')
  return url
}

async function stylesheet(url: URL, fetchCss: FontFetch, signal: AbortSignal) {
  const controller = new AbortController()
  const response = await fetchCss(url, {
    signal: AbortSignal.any([signal, controller.signal]),
    headers: { 'User-Agent': GOOGLE_FONTS_USER_AGENT },
  })
  if (!response.ok)
    throw new Error(`Google Fonts stylesheet returned status ${String(response.status)}. Check the family and css endpoint.`)
  const bytes = await responseBytes(response, CSS_LIMIT, () => {
    controller.abort()
    return stylesheetLimit()
  })
  return parseFontFaceCss(new TextDecoder().decode(bytes))
}

function familySource(name: string, entry: z.output<typeof Family>, options: GoogleFontSourceOptions): FontSource {
  const url = cssUrl(options.css ?? 'https://fonts.googleapis.com/css2', entry)
  const fetchFont = options.fetch ?? globalThis.fetch
  let source: FontSource | undefined
  return {
    async font(requested, { signal }) {
      if (requested !== name) return undefined
      if (!source) {
        const faces = await stylesheet(url, fetchFont, signal)
        if (faces.some((face) => face.family !== entry.family))
          throw new Error(`Google Fonts returned a different family for ${name}. Check the stylesheet.`)
        source ??= urlFontSource(
          {
            [name]: {
              family: entry.family,
              generic: entry.generic,
              faces: faces.map(({ src, format, style, weight, unicodeRange }) => ({ src, format, style, weight, unicodeRange })),
            },
          },
          {
            limits: options.limits,
            fetch: (input, init) => fetchFont(input, { ...init, redirect: 'error' }),
          },
        )
      }
      return source.font(name, { signal })
    },
  }
}

export function googleFontSource(options: GoogleFontSourceOptions): FontSource {
  const result = Families.safeParse(options.families)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new Error(
      `Google Fonts families.${renderIssuePath(issue?.path ?? [])}: ${issue?.message ?? 'invalid configuration'}. Correct the family configuration.`,
    )
  }
  return fontSources(...Object.entries(result.data).map(([name, entry]) => familySource(name, entry, options)))
}
