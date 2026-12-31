import { describe, expect, test } from 'bun:test'
import { Document } from '@segnavia/format'
import { brandSpecimen } from './brand-specimen.ts'

const brand = {
  logo: {
    src: 'https://assets.example/logo.svg',
    alt: 'House',
    versions: { mono: { src: 'data:image/svg+xml,%3Csvg/%3E' }, reversed: { src: 'https://assets.example/reversed.svg' } },
  },
  tokens: {
    colors: { ink: '#112233' },
    fontFamilies: { body: ['Noto Sans'] },
  },
  textStyles: { heading: { kind: 'paragraph' as const, color: { token: 'ink' as const }, fontFamily: { token: 'body' as const } } },
}

function flowHtml(document: Document): string {
  const flow = document.children[0]
  if (flow?.type !== 'flow') throw new Error('expected the specimen to hold one flow')
  return flow.html
}

function pairCaption(text: string, background: string, contrast: string): string {
  return `<bdi dir="ltr" lang="en"><bdi>${text}</bdi> on <bdi>${background}</bdi>: contrast ${contrast}</bdi>`
}

describe('brandSpecimen', () => {
  test.each(['en', 'he'] as const)('returns a parseable continuous %s book without a brand name', (lang) => {
    const specimen = brandSpecimen(brand, { lang })
    expect(Document.parse(specimen)).toEqual(specimen)
    expect(specimen.kind).toBe('book')
    expect(specimen.mode).toBe('continuous')
    expect(specimen.brand).toBeUndefined()
    expect(specimen.settings?.dir).toBe(lang === 'he' ? 'rtl' : 'ltr')
    expect(specimen.style).toEqual(brand)
    const flow = specimen.children[0]
    expect(flow?.type).toBe('flow')
    const html = flow?.type === 'flow' ? flow.html : ''
    expect(html).toContain('var(--segnavia-color-ink)')
    expect(html).toContain('var(--segnavia-family-body)')
    expect(html).toContain('segnavia-style-heading')
    expect(html).toContain('data-motif="segnavia:logo"')
    expect(html).toContain('data-motif-version="mono"')
    expect(html).toContain('data-motif-version="reversed"')
    expect(html).toContain('dir="ltr"')
    expect(html).toContain(`dir="rtl">${HEBREW}`)
    expect(html).not.toContain('pair')
  })

  test.each(['en', 'he'] as const)('shows each color pair with its contrast in a %s book', (lang) => {
    const colors = { ink: '#1a1f38', gray: '#777777', paper: '#ffffff', wash: '#ffffff80' }
    const colorPairs = [
      { text: 'ink', background: 'paper' },
      { text: 'gray', background: 'paper' },
      { text: 'ink', background: 'wash' },
    ]
    const html = flowHtml(brandSpecimen({ tokens: { colors, colorPairs } }, { lang }))
    expect(html).toContain('style="color:var(--segnavia-color-gray);background:var(--segnavia-color-paper)"><p dir="ltr">')
    const captions = [...html.matchAll(/<figcaption>(<bdi dir="ltr" lang="en">.*?)<\/figcaption>/g)].map((match) => match[1])
    expect(captions).toEqual([
      pairCaption('ink', 'paper', '<bdi>16.19</bdi>, passes for body text, passes for large text'),
      // The ratio is 4.478, which rounds down.
      pairCaption('gray', 'paper', '<bdi>4.47</bdi>, fails for body text, passes for large text'),
      pairCaption('ink', 'wash', 'cannot be measured because the background is translucent'),
    ])
  })
})

const HEBREW = 'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃'
