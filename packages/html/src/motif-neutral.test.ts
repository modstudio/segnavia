import { describe, expect, test } from 'bun:test'
import type { Motif, MotifPlacement, MotifSource } from '@segnavia/format'
import { expandMotifs, motifPlacementRefusals } from './motifs.ts'

const signal = new AbortController().signal
const englishVersion = { lang: 'en', html: '<p>English</p>' }
const neutralVersion = { lang: 'zxx', html: '<span>◇</span>' }

function source(motifs: Record<string, Motif>, data?: MotifSource['data']): MotifSource {
  return { motif: (key) => Promise.resolve(motifs[key]), ...(data ? { data } : {}) }
}

function options(motifs: Record<string, Motif>, data?: MotifSource['data']) {
  return { source: source(motifs, data), scripts: 'refuse' as const, prefix: 'live', signal }
}

const neutral: Motif = {
  key: 'neutral',
  revision: '1',
  label: 'Neutral',
  fields: [],
  versions: [neutralVersion],
  fonts: [],
}

describe('neutral motif versions', () => {
  test.each([
    ['en', '<html lang="en"><body><div data-motif="neutral"></div></body></html>'],
    ['he', '<html lang="he"><body><div data-motif="neutral"></div></body></html>'],
    ['yi', '<html lang="yi"><body><div data-motif="neutral"></div></body></html>'],
    ['zxx', '<html><body><div data-motif="neutral"></div></body></html>'],
  ])('places without stamping a language or derived direction on a %s page', async (lang, html) => {
    const motifOptions = options({ neutral })
    const result = await expandMotifs(html, motifOptions)
    expect(result.placed).toEqual([{ key: 'neutral', revision: '1', version: 0, lang, fields: {} }])
    expect(result.html).toContain('data-motif="neutral"><span>◇</span>')
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })

  test('prefers a language version and otherwise falls back to neutral', async () => {
    const bilingual: Motif = { ...neutral, key: 'bilingual', versions: [englishVersion, neutralVersion] }
    const cases = [
      ['<html lang="en"><div data-motif="bilingual"></div></html>', 0, 'en'],
      ['<html lang="fr"><div data-motif="bilingual"></div></html>', 1, 'fr'],
      ['<html><div data-motif="bilingual"></div></html>', 1, 'zxx'],
      ['<html lang="en"><div data-motif="bilingual" data-motif-lang="fr"></div></html>', 1, 'fr'],
    ] as const
    const motifOptions = options({ bilingual })
    for (const [html, version, lang] of cases) {
      const result = await expandMotifs(html, motifOptions)
      expect(result.placed[0]).toMatchObject({ version, lang })
      expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
    }
  })

  test('keeps the single-language fallback but refuses an unsupported language', async () => {
    const english: Motif = { ...neutral, key: 'english', versions: [englishVersion] }
    const motifOptions = options({ english })
    const withoutLanguage = '<div data-motif="english"></div>'
    expect((await expandMotifs(withoutLanguage, motifOptions)).placed[0]).toMatchObject({ version: 0, lang: 'en' })
    expect(await motifPlacementRefusals(withoutLanguage, motifOptions)).toEqual([])
    const french = '<html lang="fr"><div data-motif="english"></div></html>'
    let failure: unknown
    try {
      await expandMotifs(french, motifOptions)
    } catch (error) {
      failure = error
    }
    expect(String(failure)).toContain('no version matches language "fr"')
    const refusals = await motifPlacementRefusals(french, motifOptions)
    expect(refusals).toHaveLength(1)
    expect(refusals[0]).toContain('no version matches language "fr"')
  })

  test('passes the surrounding language to nested motifs and host data', async () => {
    const calls: MotifPlacement[] = []
    const inner: Motif = {
      ...neutral,
      key: 'inner',
      versions: [englishVersion, { lang: 'he', html: '<p>עברית</p>' }],
    }
    const outer: Motif = {
      ...neutral,
      key: 'outer',
      versions: [{ lang: 'zxx', html: '<span data-live-value="label"></span><div data-motif="inner"></div>' }],
    }
    const data = (placement: MotifPlacement) => {
      calls.push(placement)
      return Promise.resolve({ label: 'סמל' })
    }
    const html = '<html lang="he"><body><main data-motif="outer"></main></body></html>'
    const motifOptions = options({ outer, inner }, data)
    const result = await expandMotifs(html, motifOptions)
    expect(calls).toEqual([{ key: 'outer', revision: '1', lang: 'he', fields: {} }])
    expect(result.placed.map(({ key, version, lang }) => ({ key, version, lang }))).toEqual([
      { key: 'outer', version: 0, lang: 'he' },
      { key: 'inner', version: 1, lang: 'he' },
    ])
    expect(result.html).toContain('data-motif="outer"><span dir="auto">סמל</span><div data-motif="inner" lang="he"')
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })

  test('does not pass zxx to a nested motif when no language was supplied', async () => {
    const inner: Motif = { ...neutral, key: 'inner', versions: [englishVersion] }
    const outer: Motif = {
      ...neutral,
      key: 'outer',
      versions: [{ lang: 'zxx', html: '<div data-motif="inner"></div>' }],
    }
    const html = '<main data-motif="outer"></main>'
    const motifOptions = options({ outer, inner })
    const result = await expandMotifs(html, motifOptions)
    expect(result.placed.map(({ key, lang }) => ({ key, lang }))).toEqual([
      { key: 'outer', lang: 'zxx' },
      { key: 'inner', lang: 'en' },
    ])
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })

  test('uses a placement language on a neutral version element and for host data', async () => {
    const calls: MotifPlacement[] = []
    const data = (placement: MotifPlacement) => {
      calls.push(placement)
      return Promise.resolve({ label: 'סמל' })
    }
    const bound: Motif = {
      ...neutral,
      versions: [{ lang: 'zxx', html: '<span data-live-value="label"></span>' }],
    }
    const html = '<html lang="en"><main data-motif="neutral" data-motif-lang="he"></main></html>'
    const motifOptions = options({ neutral: bound }, data)
    const result = await expandMotifs(html, motifOptions)
    expect(calls).toEqual([{ key: 'neutral', revision: '1', lang: 'he', fields: {} }])
    expect(result.html).toContain('data-motif="neutral" data-motif-lang="he" lang="he" dir="rtl"')
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })

  test('keeps the placement direction instead of deriving one from its language', async () => {
    const html = '<html lang="en"><main data-motif="neutral" data-motif-lang="he" dir="ltr"></main></html>'
    const motifOptions = options({ neutral })
    expect((await expandMotifs(html, motifOptions)).html).toContain('data-motif-lang="he" dir="ltr" lang="he"')
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })

  test('keeps root language and direction when the root is the placement', async () => {
    const html = '<html lang="he" dir="rtl" data-motif="neutral"></html>'
    const motifOptions = options({ neutral })
    expect((await expandMotifs(html, motifOptions)).html).toContain('<html lang="he" dir="rtl" data-motif="neutral">')
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })

  test('does not use a neutral placement language as a reading language', async () => {
    const html = '<html lang="en"><main data-motif="neutral" data-motif-lang="zxx"></main></html>'
    const motifOptions = options({ neutral })
    const result = await expandMotifs(html, motifOptions)
    expect(result.placed[0]).toMatchObject({ lang: 'zxx' })
    expect(result.html).toContain('data-motif-lang="zxx"><span>◇</span>')
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })

  test.each([
    { name: 'empty on a language page', placementLang: '', pageLang: ' lang="en"', expectedLang: 'en', serializedValue: '' },
    {
      name: 'whitespace on a language page',
      placementLang: '  ',
      pageLang: ' lang="en"',
      expectedLang: 'en',
      serializedValue: '="  "',
    },
    { name: 'empty on a page without language', placementLang: '', pageLang: '', expectedLang: 'zxx', serializedValue: '' },
    {
      name: 'whitespace on a page without language',
      placementLang: '  ',
      pageLang: '',
      expectedLang: 'zxx',
      serializedValue: '="  "',
    },
  ])('treats an $name placement language as absent', async ({ placementLang, pageLang, expectedLang, serializedValue }) => {
    const html = `<html${pageLang}><main data-motif="neutral" data-motif-lang="${placementLang}"></main></html>`
    const motifOptions = options({ neutral })
    const result = await expandMotifs(html, motifOptions)
    expect(result.placed[0]).toMatchObject({ lang: expectedLang })
    expect(result.html).toContain(`data-motif-lang${serializedValue}><span>◇</span>`)
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })

  test('keeps an explicitly declared version direction', async () => {
    const directed: Motif = { ...neutral, versions: [{ lang: 'zxx', dir: 'ltr', html: '<span>◇</span>' }] }
    const html = '<html lang="he"><div data-motif="neutral"></div></html>'
    const motifOptions = options({ neutral: directed })
    expect((await expandMotifs(html, motifOptions)).html).toContain('data-motif="neutral" dir="ltr"')
    expect(await motifPlacementRefusals(html, motifOptions)).toEqual([])
  })
})
