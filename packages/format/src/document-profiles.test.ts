import { describe, expect, test } from 'bun:test'
import { Document } from './document.ts'
import { BOARD_SETTING_CASES, firstDocumentChildId } from './document-test-helper.ts'

function ids(prefix = 'id') {
  let value = 0
  return () => `${prefix}-${String(++value)}`
}

test('mints stable ids for every node and definition while preserving supplied ids', () => {
  const newId = ids()
  const input = {
    type: 'document' as const,
    kind: 'book' as const,
    id: 'document-id',
    title: 'Book',
    mode: 'continuous' as const,
    children: [
      {
        type: 'division' as const,
        name: 'body' as const,
        children: [{ type: 'section' as const, title: 'Section', children: [{ type: 'flow' as const, html: '<p>Body</p>' }] }],
      },
    ],
    parentPages: [{ type: 'parentPage' as const, name: 'normal', geometry: {} }],
    templates: [{ type: 'template' as const, name: 'chapter', html: '<p>Template</p>' }],
    noteSeries: [{ type: 'noteSeries' as const, name: 'notes', placement: 'book' as const, numbering: 'book' as const }],
  }
  const parsed = Document.parse(input, { newId })
  expect(parsed.id).toBe('document-id')
  expect(parsed.children[0]?.id).toBe('id-1')
  const division = parsed.children[0]
  expect(firstDocumentChildId(division)).toBe('id-2')
  expect(parsed.parentPages[0]?.id).toBe('id-4')
  expect(parsed.templates[0]?.id).toBe('id-5')
  expect(parsed.noteSeries[0]?.id).toBe('id-6')
  expect(Document.parse(parsed, { newId })).toEqual(parsed)
})

test('refuses duplicate node ids with both nodes and the clearance', () => {
  expect(() =>
    Document.parse(
      {
        type: 'document',
        kind: 'book',
        title: 'Book',
        mode: 'continuous',
        children: [{ type: 'section', id: 'same', title: 'Section', children: [{ type: 'flow', id: 'same', html: '<p>Body</p>' }] }],
      },
      { newId: ids() },
    ),
  ).toThrow(/id "same".*section.*flow.*change or remove one id to clear this refusal/)
})


describe('Document', () => {
  test('refuses nested root fields that each profile does not lower', () => {
    expect(() =>
      Document.parse({
        type: 'document',
        kind: 'deck',
        metadata: { title: 'Deck', authors: ['Dropped'] },
        children: [{ type: 'slide', id: 'one', content: { kind: 'html', html: '' } }],
      }),
    ).toThrow('metadata field authors is not allowed in a deck document')
    expect(() =>
      Document.parse({
        type: 'document',
        kind: 'deck',
        title: 'Deck',
        style: { pageGeometries: {} },
        children: [{ type: 'slide', id: 'one', content: { kind: 'html', html: '' } }],
      }),
    ).toThrow('style field pageGeometries is not allowed in a deck document')
    expect(() =>
      Document.parse({
        type: 'document',
        kind: 'board',
        title: 'Board',
        settings: { dir: 'ltr' },
        style: { tokens: {} },
        children: [],
      }),
    ).toThrow('style field tokens is not allowed in a board document')
    expect(() =>
      Document.parse({
        type: 'document',
        kind: 'printed',
        parentRules: [{ parent: 'body' }],
        parentPages: [{ type: 'parentPage', name: 'body' }],
        children: [{ type: 'page', body: { html: '' }, regions: {} }],
      }),
    ).toThrow('page field regions is not allowed in a printed document')
  })

  test('accepts parent-page regions', () => {
    const value = {
      type: 'document',
      kind: 'book',
      title: 'Regions',
      mode: 'continuous',
      children: [{ type: 'flow', title: 'Body', html: '' }],
      parentPages: [{ type: 'parentPage', name: 'body', regions: { side: { edge: 'inlineEnd', html: '<aside></aside>' } } }],
    }
    expect(Document.parse(value).parentPages[0]?.regions['side']).toEqual({ edge: 'inlineEnd', html: '<aside></aside>' })
  })

  test('accepts a declared book section page geometry and refuses unknown or continuous use', () => {
    const geometry = {
      paper: 'letter' as const,
      orientation: 'landscape' as const,
      margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
    }
    const bookPage = {
      paper: 'letter' as const,
      orientation: 'portrait' as const,
      margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
    }
    const base = {
      type: 'document' as const,
      kind: 'book' as const,
      title: 'Book',
      mode: 'paginated' as const,
      page: bookPage,
      style: { pageGeometries: { wide: geometry } },
      children: [
        { type: 'section' as const, title: 'Wide', pageGeometry: 'wide', children: [{ type: 'flow' as const, html: '<p>Text</p>' }] },
      ],
    }
    expect(Document.parse(base).children[0]).toMatchObject({ pageGeometry: 'wide' })
    expect(() => Document.parse({ ...base, children: [{ ...base.children[0], pageGeometry: 'missing' }] })).toThrow(
      'declare it in style.pageGeometries, or remove pageGeometry',
    )
    expect(() => Document.parse({ ...base, mode: 'continuous' })).toThrow('use paginated layout, or remove pageGeometry')
  })

  test.each(['deck', 'book', 'printed', 'page', 'board'] as const)('accepts a brand name on a %s document', (kind) => {
    const inputs = {
      deck: {
        type: 'document',
        kind,
        title: 'Deck',
        brand: 'publisher',
        children: [{ type: 'slide', content: { kind: 'html', html: '' } }],
      },
      book: {
        type: 'document',
        kind,
        title: 'Book',
        mode: 'continuous',
        brand: 'publisher',
        children: [{ type: 'flow', title: 'Body', html: '' }],
      },
      printed: {
        type: 'document',
        kind,
        brand: 'publisher',
        print: { paper: 'a4' },
        parentRules: [{ parent: 'body' }],
        parentPages: [{ type: 'parentPage', name: 'body' }],
        children: [{ type: 'page', body: { html: '' } }],
      },
      page: { type: 'document', kind, brand: 'publisher', children: [{ type: 'page', body: { html: '' } }] },
      board: { type: 'document', kind, title: 'Board', brand: 'publisher', settings: { dir: 'ltr' }, children: [] },
    } as const
    expect(Document.parse(inputs[kind]).brand).toBe('publisher')
  })

  test('profiles accept only the print shape belonging to each trim', () => {
    const deck = {
      type: 'document',
      kind: 'deck',
      title: 'Deck',
      children: [{ type: 'slide', id: 'one', content: { kind: 'html', html: '' } }],
    } as const
    expect(Document.parse({ ...deck, print: { bleed: 3 } }).print?.bleed).toBe(3)
    expect(() => Document.parse({ ...deck, print: { paper: 'a4' } })).toThrow("a deck's trim is its slide size")
    expect(() => Document.parse({ ...deck, print: { safe: 100 } })).toThrow('safe must leave area inside the trim')
    const book = {
      type: 'document',
      kind: 'book',
      title: 'Book',
      mode: 'continuous',
      page: { paper: 'a4', margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 } },
      children: [{ type: 'flow', html: '<p>Body</p>' }],
    } as const
    expect(() => Document.parse({ ...book, print: { paper: 'a4' } })).toThrow("a book's trim is page.paper")
    expect(() =>
      Document.parse({ type: 'document', kind: 'board', title: 'Board', settings: { dir: 'ltr' }, print: { bleed: 3 }, children: [] }),
    ).toThrow('a board has no printed piece to trim')
  })
})
