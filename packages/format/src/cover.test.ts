import { describe, expect, test } from 'bun:test'
import { isRecord } from './closed-object.ts'
import { withCrypto } from './crypto-test-helper.ts'
import {
  COVER_DRAWING_VERSION,
  COVER_SHEET,
  Cover,
  type CoverDigestMaterial,
  type CoverInput,
  coverDigest,
  coverDigestMaterial,
  digestCoverMaterial,
  IMAGE_DRAWING_VERSION,
  jsonSchemas,
  MM_PER_PT,
  type Motif,
  pageDirection,
} from './index.ts'

interface PageDocumentFields {
  html?: string | undefined
  id?: string | undefined
  lang?: string | undefined
  dir?: 'ltr' | 'rtl' | undefined
  scripts?: 'refuse' | 'sandboxed' | undefined
  brand?: string | undefined
  print?:
    | {
        paper: { width: number; height: number; unit: 'mm' | 'pt' }
        orientation?: 'portrait' | 'landscape' | undefined
        bleed?: number | undefined
        safe?: number | undefined
        marks?: boolean | undefined
      }
    | undefined
}

const pageDocument = ({ html = '', id, lang, dir, scripts, brand, print }: PageDocumentFields = {}) => ({
  type: 'document' as const,
  kind: 'page' as const,
  brand,
  settings: { lang, dir, scripts },
  print,
  children: [{ type: 'page' as const, id, body: { html } }],
})

const coverInput = (html = '<h1>Cover</h1>') => ({ page: pageDocument({ html }) })
const cover = (html = '<h1>Cover</h1>') => Cover.parse(coverInput(html))

function recordField(record: Record<string, unknown>, name: string): unknown {
  return Object.entries(record).find(([field]) => field === name)?.[1]
}

function drawingVersions(value: unknown): { cover: number; image: number } {
  if (!isRecord(value)) throw new Error('drawing-inputs.json needs an object root')
  const coverVersion = recordField(value, 'cover')
  const imageVersion = recordField(value, 'image')
  if (typeof coverVersion !== 'number' || typeof imageVersion !== 'number') throw new Error('drawing versions need numbers')
  return { cover: coverVersion, image: imageVersion }
}

function storedCoverHtml(parsed: Cover): string {
  if (!('html' in parsed.page.body)) throw new Error('the cover page body was not stored HTML')
  return parsed.page.body.html
}

function coverSchemaPage(value: unknown) {
  if (!isRecord(value)) throw new Error('the cover JSON Schema needs an object root')
  const properties = recordField(value, 'properties')
  if (!isRecord(properties)) throw new Error('the cover JSON Schema needs properties')
  const page = recordField(properties, 'page')
  if (!isRecord(page)) throw new Error('the cover JSON Schema needs a page')
  const pageProperties = page['properties']
  if (!isRecord(pageProperties)) throw new Error('the cover page JSON Schema needs properties')
  const documentType = pageProperties['type']
  if (!isRecord(documentType)) throw new Error('the cover page JSON Schema needs a document type')
  return { type: page['type'], documentType: documentType['const'], hasKind: isRecord(pageProperties['kind']) }
}

const motif = (key: string, revision = '1'): Motif => ({
  key,
  revision,
  label: key,
  fields: [],
  versions: [{ lang: 'en', html: `<p>${key}</p>` }],
  fonts: [],
})

describe('Cover', () => {
  test('publishes drawing versions for cover, page and slide pictures', async () => {
    const drawingInputRecord: unknown = await Bun.file(new URL('../../../drawing-inputs.json', import.meta.url)).json()
    const versions = drawingVersions(drawingInputRecord)
    expect(COVER_DRAWING_VERSION).toBe(versions.cover)
    expect(IMAGE_DRAWING_VERSION).toBe(versions.image)
  })

  test('refuses a named page brand with the cover-specific remedy', () => {
    expect(() => Cover.parse({ page: pageDocument({ brand: 'house' }) })).toThrow(
      /cover page brand.*house.*remove the brand from the cover page/,
    )
  })

  test('fills the cover sheet and print defaults when print is absent', () => {
    expect(cover().page.print).toEqual({
      paper: { width: 160, height: 100, unit: 'mm' },
      orientation: 'landscape',
      bleed: 0,
      safe: 0,
      marks: false,
      markColor: 'black',
    })
  })

  test.each([
    { width: 160, height: 100, unit: 'mm' as const },
    { width: 160 / MM_PER_PT, height: 100 / MM_PER_PT, unit: 'pt' as const },
  ])('accepts an explicit cover sheet in $unit', (paper) => {
    expect(() => Cover.parse({ page: pageDocument({ print: { paper, orientation: 'landscape' } }) })).not.toThrow()
  })

  test('accepts a non-default portrait sheet', () => {
    expect(Cover.parse({ page: pageDocument({ print: { paper: { width: 100, height: 150, unit: 'mm' } } }) }).page.print.paper).toEqual({
      width: 100,
      height: 150,
      unit: 'mm',
    })
  })

  test('refuses print artifacts and sandboxed scripts with remedies', () => {
    expect(() => Cover.parse({ page: pageDocument({ print: { paper: { width: 160, height: 100, unit: 'mm' }, bleed: 2 } }) })).toThrow(
      'page.print.bleed must be 0; remove bleed',
    )
    expect(() => Cover.parse({ page: pageDocument({ scripts: 'sandboxed' }) })).toThrow("page.scripts must be 'refuse'; refuse scripts")
    expect(() => Cover.parse({ page: pageDocument({ print: { paper: { width: 160, height: 100, unit: 'mm' }, safe: 5 } }) })).toThrow(
      'page.print.safe must be 0; remove the safe area',
    )
    expect(() => Cover.parse({ page: pageDocument({ print: { paper: { width: 160, height: 100, unit: 'mm' }, marks: true } }) })).toThrow(
      'page.print.marks must be false; remove marks',
    )
  })

  test('keeps a Hebrew page unchanged apart from its filled print setting', () => {
    const parsed = Cover.parse({ page: pageDocument({ html: '<p>שלום</p>', lang: 'he', dir: 'rtl' }) })
    expect(parsed.page).toMatchObject({ body: { html: '<p>שלום</p>' }, lang: 'he', dir: 'rtl' })
  })

  test('resolves a Hebrew page Document without an explicit direction right to left', () => {
    const parsed = Cover.parse({ page: pageDocument({ html: '<p>שלום</p>', lang: 'he' }) })
    expect(pageDirection({ ...parsed.page, html: storedCoverHtml(parsed) })).toBe('rtl')
  })

  test('refuses a markdown page body with the stored HTML remedy', () => {
    expect(() =>
      Cover.parse({
        page: {
          type: 'document',
          kind: 'page',
          children: [{ type: 'page', body: { markdown: '# Cover' } }],
        },
      }),
    ).toThrow(
      'a cover page body must be stored HTML in body.html; pass the Document through @segnavia/html parseDocument first, or give ' +
        'the page an html body, to clear this refusal',
    )
  })

  test('refuses the legacy Page input and names the Document shape', () => {
    expect(() => Cover.parse({ page: { html: '<p>Legacy</p>' } })).toThrow('document')
  })

  test('refuses a non-page Document by naming kind page', () => {
    expect(() =>
      Cover.parse({
        page: {
          type: 'document',
          kind: 'printed',
          print: { paper: 'letter' },
          parentPages: [{ type: 'parentPage', name: 'body' }],
          parentRules: [{ parent: 'body' }],
          children: [{ type: 'page', body: { html: '' } }],
        },
      }),
    ).toThrow('use kind page to clear this refusal')
  })

  test('publishes the page Document input in the cover JSON Schema', () => {
    expect(coverSchemaPage(jsonSchemas()['cover'])).toEqual({
      type: 'object',
      documentType: 'document',
      hasKind: true,
    })
  })
})

describe('cover digest', () => {
  test('refuses without crypto.subtle and names the secure-context remedy', async () => {
    const material = coverDigestMaterial(cover(), { stamp: 'renderer' })
    const randomUUID = globalThis.crypto.randomUUID.bind(globalThis.crypto)
    expect(async () => {
      await withCrypto({ randomUUID }, () => digestCoverMaterial(material))
    }).toThrow('SHA-256 needs crypto.subtle, which a browser exposes only in a secure context; call coverDigest on a server or over https.')
  })

  test('an input has the digest of its parsed cover material', async () => {
    const input = coverInput()
    const parsed = Cover.parse(input)
    const options = { stamp: 'renderer' }
    const digest = await digestCoverMaterial(coverDigestMaterial(parsed, options))
    expect(await coverDigest(input, options)).toBe(digest)
  })

  test('refuses an invalid input through the returned promise', async () => {
    const invalid: CoverInput = { page: { type: 'document', kind: 'printed', children: [] } }
    const digest = coverDigest(invalid, { stamp: 'renderer' })
    expect(digest instanceof Promise).toBe(true)
    const failure: unknown = await digest.catch((error: unknown) => error)
    expect(failure).toHaveProperty('message', expect.stringContaining('page'))
  })

  test('is stable across key and unordered input order', async () => {
    const first = { name: 'Named', page: pageDocument({ html: 'same', lang: 'en' }), id: 'cover' }
    const second = { id: 'cover', page: pageDocument({ lang: 'en', html: 'same' }), name: 'Named' }
    expect(await coverDigest(first, { stamp: 'renderer', fonts: ['z', 'a'], motifs: [motif('z'), motif('a')] })).toBe(
      await coverDigest(second, { stamp: 'renderer', fonts: ['a', 'z'], motifs: [motif('a'), motif('z')] }),
    )
  })

  test('is stable across motif revision order', async () => {
    const input = coverInput()
    const older = { ...motif('a', '1'), label: 'z' }
    const newer = { ...motif('a', '2'), label: 'a' }
    const digest = await coverDigest(input, { stamp: 'renderer', motifs: [newer, older] })
    expect(digest).toBe(await coverDigest(input, { stamp: 'renderer', motifs: [older, newer] }))
    expect(digest).toBe('7ec0176be75b9bdbda5f3db60c2a175c7a3e3ecbe711fda96136a9800d75f713')
  })

  test('is stable across canonical motif order', async () => {
    const input = coverInput()
    const first = motif('a')
    const second = { ...motif('a'), label: 'different' }
    expect(await coverDigest(input, { stamp: 'renderer', motifs: [second, first] })).toBe(
      await coverDigest(input, { stamp: 'renderer', motifs: [first, second] }),
    )
  })

  test('changes with page HTML, fonts, motifs and renderer stamp', async () => {
    const base = await coverDigest(coverInput(), { stamp: 'renderer', fonts: ['font-a'], motifs: [motif('a')] })
    expect(await coverDigest(coverInput('<h1>Changed</h1>'), { stamp: 'renderer', fonts: ['font-a'], motifs: [motif('a')] })).not.toBe(base)
    expect(await coverDigest(coverInput(), { stamp: 'renderer', fonts: ['font-b'], motifs: [motif('a')] })).not.toBe(base)
    expect(await coverDigest(coverInput(), { stamp: 'renderer', fonts: ['font-a'], motifs: [motif('b')] })).not.toBe(base)
    expect(await coverDigest(coverInput(), { stamp: 'new-renderer', fonts: ['font-a'], motifs: [motif('a')] })).not.toBe(base)
  })

  test('changes with the sheet and drawing version', async () => {
    const material: CoverDigestMaterial = {
      page: cover().page,
      sheet: COVER_SHEET,
      drawingVersion: COVER_DRAWING_VERSION,
      stamp: 'renderer',
      fonts: [],
      motifs: [],
    }
    const base = await digestCoverMaterial(material)
    expect(await digestCoverMaterial({ ...material, sheet: { width: 80, height: 50 } })).not.toBe(base)
    expect(await digestCoverMaterial({ ...material, drawingVersion: COVER_DRAWING_VERSION + 1 })).not.toBe(base)
  })

  test('a non-default sheet changes the digest', async () => {
    const portrait = { page: pageDocument({ html: '<h1>Cover</h1>', print: { paper: { width: 100, height: 150, unit: 'mm' } } }) }
    expect(await coverDigest(portrait, { stamp: 'renderer' })).not.toBe(await coverDigest(coverInput(), { stamp: 'renderer' }))
  })

  test('ignores cover identity and page id', async () => {
    const first = { id: 'cover-a', name: 'Alpha', page: pageDocument({ id: 'page-a', html: 'same' }) }
    const second = { id: 'cover-b', name: 'Beta', page: pageDocument({ id: 'page-b', html: 'same' }) }
    expect(await coverDigest(first, { stamp: 'renderer' })).toBe(await coverDigest(second, { stamp: 'renderer' }))
  })
})
