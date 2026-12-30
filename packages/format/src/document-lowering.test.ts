import { describe, expect, test } from 'bun:test'
import { ZodError } from 'zod'
import { Book, bookSectionOpensFacts } from './book.ts'
import { Deck } from './deck.ts'
import { Document } from './document.ts'
import { documentBookDivisions } from './document-book-items.ts'
import { bookFromDocument, deckFromDocument, pageFromDocument, printedFromDocument } from './document-lowering.ts'
import type { DocumentNode } from './document-nodes.ts'
import { expectDefined } from './expect-defined.test-helper.ts'
import { Page } from './page.ts'

const hebrewPageFixture = {
  html: '<h1 style="font-family:sans-serif">שלום</h1><p>A page set right to left.</p>',
  size: { width: 600, height: 'auto' as const },
  dir: 'rtl' as const,
  lang: 'he',
}
const printedPagesFixture = {
  html: '<style>body{font:14px sans-serif}</style><p>עברית-1 flowing body</p><p class="forced">עברית-2 flowing body</p>',
  lang: 'he',
  dir: 'rtl' as const,
  print: { paper: 'letter' as const },
  printedPages: {
    parents: [
      {
        name: 'body',
        margin: { blockStart: 18, blockEnd: 18, inlineStart: 22, inlineEnd: 12 },
        regions: { foot: { edge: 'blockEnd', html: '<footer data-motif="printed-foot"></footer>' } },
      },
      {
        name: 'first',
        basedOn: 'body',
        margin: { blockStart: 30, blockEnd: 18, inlineStart: 22, inlineEnd: 12 },
        regions: { head: { edge: 'blockStart', html: '<header data-motif="printed-head"></header>' } },
      },
    ],
    parentRules: [{ when: { position: 'documentFirst' }, parent: 'first' }, { parent: 'body' }],
  },
}

function continueRefusalAt(children: unknown[], index: number, field: string, divided: boolean): boolean {
  const documentChildren = divided ? [{ type: 'division', name: 'body', children }] : children
  try {
    Document.parse({ type: 'document', kind: 'book', title: 'Book', mode: 'continuous', children: documentChildren })
    throw new Error('the continue policy should refuse this document')
  } catch (error) {
    if (!(error instanceof ZodError)) throw error
    const prefix = divided ? ['children', 0, 'children'] : ['children']
    return error.issues.some((issue) => issue.path.join('.') === [...prefix, index, field].join('.'))
  }
}

describe('Document lowering', () => {
  test('keeps continue when lowering a flowing book section', () => {
    const document = Document.parse({
      type: 'document',
      kind: 'book',
      title: 'Book',
      mode: 'continuous',
      children: [
        { type: 'section', id: 'one', title: 'One', children: [{ type: 'flow', html: '<p>One</p>' }] },
        { type: 'section', id: 'two', title: 'Two', opens: 'continue', children: [{ type: 'flow', html: '<p>Two</p>' }] },
      ],
    })
    expect(bookFromDocument(document).body[1]).toMatchObject({ id: 'two', opens: 'continue' })
    expect(bookSectionOpensFacts(documentBookDivisions(document))).toEqual(bookSectionOpensFacts(bookFromDocument(document)))
  })

  test('projects parts and multiple flow children through the same book opens facts', () => {
    const children: DocumentNode[] = [
      {
        type: 'part',
        id: 'part',
        name: 'part',
        title: 'Part',
        contents: true,
        children: [{ type: 'section', id: 'inside', title: 'Inside', children: [{ type: 'flow', html: '<p>Inside</p>' }] }],
      },
      {
        type: 'section',
        id: 'many',
        title: 'Many',
        children: [
          { type: 'flow', html: '<p>First</p>' },
          { type: 'flow', html: '<p>Second</p>' },
        ],
      },
      { type: 'section', id: 'after', title: 'After', opens: 'continue', children: [{ type: 'flow', html: '<p>After</p>' }] },
    ]
    const document = { children }
    const divisions = documentBookDivisions(document)
    const book = Book.parse({ title: 'Book', mode: 'continuous', ...divisions })
    expect(bookSectionOpensFacts(divisions)).toEqual(bookSectionOpensFacts(book))
    expect(bookSectionOpensFacts(book).map(({ id, flowing, sequence }) => ({ id, flowing, sequence }))).toEqual([
      { id: 'part', flowing: false, sequence: 'body' },
      { id: 'inside', flowing: true, sequence: 'body.0.children' },
      { id: 'many', flowing: true, sequence: 'body' },
      { id: 'after', flowing: true, sequence: 'body' },
    ])
  })

  test('reports every continue refusal at its source node with and without divisions', () => {
    const flow = (id: string, fields: Record<string, unknown> = {}) => ({
      type: 'section' as const,
      id,
      title: id,
      ...fields,
      children: [{ type: 'flow' as const, html: `<p>${id}</p>` }],
    })
    const cases = [
      { children: [flow('first', { opens: 'continue' })], index: 0, field: 'opens' },
      {
        children: [
          { type: 'section' as const, id: 'fixed', title: 'fixed', children: [{ type: 'page' as const, body: { html: '<p>fixed</p>' } }] },
          flow('after-fixed', { opens: 'continue' }),
        ],
        index: 1,
        field: 'opens',
      },
      { children: [flow('one'), flow('numbered', { opens: 'continue', numbering: { counted: false } })], index: 1, field: 'numbering' },
      {
        children: [flow('one'), flow('dressed', { opens: 'continue', parentRules: [{ parent: 'chapter' }] })],
        index: 1,
        field: 'parentRules',
      },
    ]
    const paths: boolean[] = []
    for (const divided of [false, true]) {
      for (const held of cases) {
        paths.push(continueRefusalAt(held.children, held.index, held.field, divided))
      }
    }
    expect(paths).toEqual(Array.from({ length: 8 }, () => true))
  })

  test('carries section contents text into a book entry', () => {
    const document = Document.parse({
      type: 'document',
      kind: 'book',
      title: 'Book',
      mode: 'continuous',
      children: [
        {
          type: 'section',
          id: 'chapter',
          title: 'Chapter',
          contentsLabel: 'Short label',
          subtitle: 'A subtitle',
          children: [{ type: 'flow', html: '<p>Text</p>' }],
        },
      ],
    })
    expect(bookFromDocument(document).body).toEqual([
      { id: 'chapter', title: 'Chapter', contentsLabel: 'Short label', subtitle: 'A subtitle', html: '<p>Text</p>' },
    ])
  })

  test('refuses empty section contents text with the remedy', () => {
    for (const field of ['contentsLabel', 'subtitle'] as const) {
      expect(() =>
        Document.parse({
          type: 'document',
          kind: 'book',
          title: 'Book',
          mode: 'continuous',
          children: [{ type: 'section', title: 'Chapter', [field]: '', children: [{ type: 'flow', html: '<p>Text</p>' }] }],
        }),
      ).toThrow(`${field} cannot be empty; omit ${field} or give it text to clear this refusal`)
    }
  })

  test('carries a resolved brand without replacing the document brand name', () => {
    const document = Document.parse({
      type: 'document',
      kind: 'page',
      brand: 'house',
      children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
    })
    const brand = { tokens: { colors: { ink: '#112233' } } }
    expect(pageFromDocument(document, brand)).toMatchObject({ brand, brandName: 'house' })
    expect(document.brand).toBe('house')
  })

  test('lowers the demo deck to its current parsed value', () => {
    const expected = Deck.parse({
      title: 'PDF backgrounds refuse',
      scripts: 'refuse',
      slides: [
        {
          id: 'root-background',
          content: { kind: 'html', html: '<style>html{background:rgb(60,60,60)}</style><h1>Root background</h1>' },
          notes: 'Root background notes.',
        },
        { id: 'image', content: { kind: 'image', src: 'fixture.png', alt: 'The captured class list' }, notes: 'Image slide notes.' },
      ],
    })
    const document = Document.parse({
      type: 'document',
      kind: 'deck',
      title: expected.title,
      settings: { scripts: expected.scripts },
      children: expected.slides.map(({ id, ...slide }) => ({ type: 'slide' as const, id, ...slide })),
    })
    expect(deckFromDocument(document)).toEqual(expected)
  })

  test('lowers the Hebrew demo page to its current parsed value', () => {
    const expected = Page.parse(hebrewPageFixture)
    const document = Document.parse(
      {
        type: 'document',
        kind: 'page',
        settings: { scripts: expected.scripts, dir: expected.dir, lang: expected.lang },
        size: expected.size,
        children: [{ type: 'page', body: expected.body }],
      },
      {
        newId: (() => {
          let id = 0
          return () => `page-${String(++id)}`
        })(),
      },
    )
    expect(pageFromDocument(document)).toEqual({ ...expected, id: 'page-2' })
  })

  test('lowers the printed-parent demo page to its current parsed value', () => {
    const expected = Page.parse(printedPagesFixture)
    expectDefined(expected.printedPages)
    const document = Document.parse(
      {
        type: 'document',
        kind: 'printed',
        settings: { scripts: expected.scripts, dir: expected.dir, lang: expected.lang },
        size: expected.size,
        print: expected.print,
        parentRules: expected.printedPages.parentRules,
        numbering: expected.printedPages.numbering,
        fragmentation: expected.printedPages.fragmentation,
        parentPages: expected.printedPages.parents.map(({ margin, ...parent }) => ({
          type: 'parentPage' as const,
          ...parent,
          geometry: { margin },
        })),
        children: [{ type: 'page', body: expected.body }],
      },
      {
        newId: (() => {
          let id = 0
          return () => `printed-${String(++id)}`
        })(),
      },
    )
    expect(printedFromDocument(document)).toEqual({
      ...expected,
      id: 'printed-2',
      printedPages: { ...expected.printedPages, numbering: undefined },
    })
  })
})

test('checks condition styles against the resolved brand and document', () => {
  const document = Document.parse({
    type: 'document',
    kind: 'page',
    conditions: [{ type: 'condition', name: 'teacher', style: 'mark' }],
    editions: [{ type: 'edition', name: 'marked', conditions: [], marked: ['teacher'] }],
    defaultEdition: 'marked',
    children: [{ type: 'page', body: { html: '<p>Text</p>' } }],
  })
  expect(() => pageFromDocument(document)).toThrow(/teacher.*mark.*declare/)
  expect(pageFromDocument(document, { textStyles: { mark: { kind: 'character' } } }).brand).toMatchObject({
    textStyles: { mark: { kind: 'character' } },
  })
})

test('defers a branded book’s condition style until the brand is available', () => {
  const document = Document.parse({
    type: 'document',
    kind: 'book',
    title: 'Book',
    mode: 'continuous',
    brand: 'house',
    conditions: [{ type: 'condition', name: 'teacher', style: 'mark' }],
    editions: [{ type: 'edition', name: 'marked', conditions: [], marked: ['teacher'] }],
    defaultEdition: 'marked',
    children: [{ type: 'section', id: 'one', title: 'One', children: [{ type: 'flow', html: '<p>One</p>' }] }],
  })
  expect(bookFromDocument(document).brandName).toBe('house')
  expect(() => bookFromDocument(document, {})).toThrow(/teacher.*mark.*declare/)
  const brand = { textStyles: { mark: { kind: 'character' as const } } }
  expect(bookFromDocument(document, brand).brand).toMatchObject(brand)
})

test('direction rule colors resolve against both sheets when lowering a document', () => {
  const document = Document.parse({
    type: 'document',
    kind: 'page',
    brand: 'house',
    style: { tokens: { colors: { ink: '#123456' } } },
    directionLayout: {
      ruleAbove: { color: { token: 'nope' }, width: { value: 3, unit: 'pt' } },
      ruleBelow: { color: { token: 'ink' }, width: { value: 3, unit: 'pt' } },
    },
    children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
  })
  expect(() => pageFromDocument(document, {})).toThrow(
    'directionLayout.ruleAbove.color.token could not be resolved: "nope" is unknown in tokens.colors; ' +
      'add tokens.colors.nope or use a literal value to clear this refusal',
  )
  expect(pageFromDocument(document, { tokens: { colors: { nope: '#cc0000' } } }).brandName).toBe('house')
})

test('refuses a negative direction rule size', () => {
  const rule = (width: number, offset: number) => ({
    type: 'document',
    kind: 'page',
    directionLayout: { ruleAbove: { color: '#000', width: { value: width, unit: 'pt' }, offset: { value: offset, unit: 'pt' } } },
    children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
  })
  expect(Document.safeParse(rule(1, 0)).success).toBe(true)
  expect(Document.safeParse(rule(-1, 0)).success).toBe(false)
  expect(Document.safeParse(rule(1, -1)).success).toBe(false)
})
