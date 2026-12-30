import { expect, test } from 'bun:test'
import { fontSources } from './catalog-font-source.ts'
import { googleFontSource, parseFontFaceCss } from './google-fonts.ts'

const css = await Bun.file(new URL('./heebo.css.txt', import.meta.url)).text()
function address(input: string | URL | Request): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}

function message(error: unknown): string {
  if (!(error instanceof Error)) throw new Error('Expected a font refusal')
  return error.message
}

const signal = new AbortController().signal
const families = { body: { family: 'Heebo' } }
const ranges = Array.from(css.matchAll(/unicode-range: ([^;]+)/g), (match) => match[1])

test('reads every recorded subset and its variable weight', () => {
  const faces = parseFontFaceCss(css)
  expect(faces).toHaveLength(5)
  expect(faces.map((face) => face.unicodeRange)).toEqual(ranges)
  expect(ranges[0]).toContain('U+0590-05FF')
  expect(ranges[4]).toContain('U+0000-00FF')
  for (const face of faces) expect(face).toMatchObject({ family: 'Heebo', style: 'normal', weight: [100, 900], format: 'woff2' })
})

test('refuses foreign URLs and one over either stylesheet cap', () => {
  expect(() => parseFontFaceCss(css.replace('fonts.gstatic.com', 'other.example'))).toThrow(/src/)
  const block = css.slice(0, css.indexOf('}') + 1)
  expect(parseFontFaceCss(block.repeat(256))).toHaveLength(256)
  expect(() => parseFontFaceCss(block.repeat(257))).toThrow(/256 blocks/)
  const padded = css.padEnd(256 * 1024)
  expect(parseFontFaceCss(padded)).toHaveLength(5)
  expect(() => parseFontFaceCss(`${padded} `)).toThrow(/256 KiB/)
})

test('an app font receives all subsets from the host once', async () => {
  const calls: string[] = []
  const agents: (string | null)[] = []
  const responses = [css, ...ranges.map(() => 'wOF2')]
  const source = fontSources(
    googleFontSource({
      families: { body: { family: 'Heebo', weights: [[100, 900]], generic: 'serif' } },
      async fetch(input, init) {
        calls.push(address(input))
        agents.push(new Headers(init?.headers).get('User-Agent'))
        return new Response(responses.shift())
      },
    }),
  )
  expect(await source.font('missing', { signal })).toBeUndefined()
  const font = await source.font('body', { signal })
  expect(font?.generic).toBe('serif')
  expect(font?.faces.map((face) => face.unicodeRange)).toEqual(ranges)
  expect(await source.font('body', { signal })).toBe(font)
  expect(new URL(calls.slice(0, 1).join('')).searchParams.get('family')).toBe('Heebo:ital,wght@0,100..900')
  expect(agents[0]).toBe('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36')
  expect(calls.slice(1)).toEqual(parseFontFaceCss(css).map((face) => face.src))
})

test('orders italic and normal combinations and reports stylesheet status', async () => {
  const source = googleFontSource({
    families: { body: { family: 'Open Sans', weights: [700, [500, 600], 400], styles: ['italic', 'normal'] } },
    async fetch(input) {
      const url = new URL(address(input))
      expect(url.origin + url.pathname).toBe('https://fonts.googleapis.com/css2')
      expect(url.searchParams.get('display')).toBe('swap')
      expect(url.searchParams.get('family')).toBe('Open Sans:ital,wght@0,400;0,500..600;0,700;1,400;1,500..600;1,700')
      return new Response(null, { status: 503 })
    },
  })
  const failure: unknown = await source.font('body', { signal }).catch((error: unknown) => error)
  expect(message(failure)).toMatch(/503/)
})

test('bounds the streamed stylesheet and counts every subset against the family limit', async () => {
  let cancelled = false
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(256 * 1024 + 1))
    },
    cancel() {
      cancelled = true
    },
  })
  const oversized = googleFontSource({ families, fetch: async () => new Response(stream) })
  const overflow: unknown = await oversized.font('body', { signal }).catch((error: unknown) => error)
  expect(message(overflow)).toMatch(/256 KiB/)
  expect(cancelled).toBe(true)
  const responses = [css, ...ranges.map(() => 'wOF2')]
  const source = googleFontSource({
    families,
    limits: { bytes: 19 },
    fetch: async () => new Response(responses.shift()),
  })
  const failure: unknown = await source.font('body', { signal }).catch((error: unknown) => error)
  expect(message(failure)).toMatch(/fontSource.bytes/)
})

test('invalid weights and styles name the app font and field', () => {
  expect(() => googleFontSource({ families: { body: { family: 'Heebo', weights: [[100, 900], 400] } } })).toThrow(/body.weights/)
  expect(() => googleFontSource({ families: { body: { family: 'Heebo', styles: ['italic', 'italic'] } } })).toThrow(/body.styles/)
})
