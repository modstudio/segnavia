import { describe, expect, test } from 'bun:test'
import { ZodError } from 'zod'
import { Board } from './board.ts'
import { Book, bookSectionOpensFacts } from './book.ts'
import { identifiedBookInput } from './book-test-helper.ts'
import { Deck } from './deck.ts'
import { Document } from './document.ts'
import { documentBookDivisions } from './document-book-items.ts'
import {
  boardFromDocument,
  bookFromDocument,
  deckFromDocument,
  documentFromBoard,
  pageFromDocument,
  printedFromDocument,
} from './document-lowering.ts'
import { bookItemNumbering, expectFlowingBookItem } from './document-lowering-test-helper.ts'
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
const hebrewBookFixture = {
  title: 'ספר ההפלגה',
  mode: 'paginated' as const,
  page: { paper: 'a5' as const, margin: { blockStart: 16, blockEnd: 16, inlineStart: 18, inlineEnd: 12 } },
  dir: 'rtl' as const,
  lang: 'he',
  numbering: { frontMatter: 'arabic' as const, body: 'hebrew' as const, printed: { frontMatter: true, body: true } },
  parentPages: [
    {
      name: 'sefer',
      margin: { blockStart: 16, blockEnd: 16, inlineStart: 18, inlineEnd: 12 },
      regions: { head: { edge: 'blockStart', html: '<header>ספר ההפלגה</header>' } },
    },
  ],
  notes: [{ name: 'commentary', placement: 'book' as const, numbering: 'book' as const, marker: 'arabic' as const, title: 'פירוש' }],
  contents: { pageNumbers: true, depth: 2 },
  frontMatter: [
    { title: 'שער', contents: false, html: '<h1>ספר ההפלגה</h1>' },
    { kind: 'contents' as const, title: 'תוכן' },
  ],
  chapters: [
    { title: 'התחלה', html: '<h1>התחלה</h1><p>הספינה יצאה אל הים<span data-note="footnote">הערת שוליים על ההפלגה.</span>.</p>' },
    { title: 'החוף הרחוק', html: '<h1 id="far-shore">החוף הרחוק</h1><p>בקצה המסע נמצא חוף חדש.</p>' },
  ],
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
  test('lowers the Hebrew sefer demo shape to its current parsed value', () => {
    const expected = Book.parse(identifiedBookInput(hebrewBookFixture))
    const frontFlow = expected.frontMatter[0]
    expectFlowingBookItem(frontFlow)
    const document = Document.parse({
      type: 'document',
      kind: 'book',
      metadata: { title: expected.title },
      mode: expected.mode,
      limits: { pages: 120 },
      page: expected.page,
      numbering: expected.numbering,
      settings: { scripts: expected.scripts, dir: expected.dir, lang: expected.lang },
      style: expected.style,
      parentPages: expected.parentPages.map(({ margin, ...parent }) => ({ type: 'parentPage' as const, ...parent, geometry: { margin } })),
      noteSeries: expected.notes.map(({ name, placement, numbering, marker, title }) => ({
        type: 'noteSeries' as const,
        name,
        placement,
        numbering,
        marker,
        title,
      })),
      children: [
        {
          type: 'division',
          name: 'front',
          children: [
            {
              type: 'section',
              id: frontFlow.id,
              title: frontFlow.title,
              contents: false,
              children: [{ type: 'flow', html: frontFlow.html }],
            },
            {
              type: 'contents',
              id: expected.frontMatter[1]?.id,
              title: expected.frontMatter[1]?.title,
              pageNumbers: expected.contents.pageNumbers,
              contentsDepth: expected.contents.depth,
            },
          ],
        },
        {
          type: 'division',
          name: 'body',
          children: expected.body.map((chapter) => {
            expectFlowingBookItem(chapter)
            return {
              type: 'section' as const,
              id: chapter.id,
              title: chapter.title,
              children: [{ type: 'flow' as const, html: chapter.html }],
            }
          }),
        },
      ],
    })
    expect(bookFromDocument(document)).toEqual({ ...expected, limits: { pages: 120 } })
  })

  test('carries section numbering into the lowered book section', () => {
    const document = Document.parse({
      type: 'document',
      kind: 'book',
      title: 'Book',
      mode: 'paginated',
      page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 12, inlineEnd: 12 } },
      children: [
        { type: 'division', name: 'front', children: [{ type: 'contents', id: 'contents', numbering: { restart: 2 } }] },
        {
          type: 'division',
          name: 'body',
          children: [
            { type: 'section', title: 'Cover', numbering: { counted: false }, children: [{ type: 'flow', html: '<p>Cover</p>' }] },
            { type: 'section', title: 'Text', numbering: { restart: 4 }, children: [{ type: 'flow', html: '<p>Text</p>' }] },
          ],
        },
      ],
    })
    expect(bookFromDocument(document).frontMatter[0]).toMatchObject({ kind: 'contents', numbering: { restart: 2 } })
    expect(bookFromDocument(document).body.map(bookItemNumbering)).toEqual([{ counted: false }, { restart: 4 }])
  })

  test('round-trips board edits through a Document with a root title', () => {
    const expected = Board.parse({
      title: 'Board demo',
      direction: 'ltr',
      items: [{ id: 'deck-small', kind: 'deck', address: 'deck', x: 0, y: 0, width: 220 }],
      labels: [{ id: 'label', text: 'Local assets', x: -160, y: -105 }],
      sections: [{ id: 'section', title: 'One deck', rectangle: { x: -24, y: -56, width: 300, height: 236 }, items: ['deck-small'] }],
    })
    const document = Document.parse({
      type: 'document',
      kind: 'board',
      title: expected.title,
      settings: { dir: expected.direction },
      children: [
        ...expected.labels.map(({ id, ...label }) => ({ type: 'label' as const, id, ...label })),
        ...expected.items.map(({ id, ...item }) => ({ type: 'item' as const, id, ...item })),
        ...expected.sections.map(({ id, ...section }) => ({ type: 'boardSection' as const, id, ...section })),
      ],
    })
    expect(boardFromDocument(document)).toEqual(expected)
    expect(documentFromBoard(boardFromDocument(document), document)).toEqual(document)
    expect(boardFromDocument(documentFromBoard(expected, document))).toEqual(expected)

    const edited = Board.parse({ ...expected, title: 'Edited board', direction: 'rtl' })
    const changed = documentFromBoard(edited, document)
    expect(changed.title).toBe('Edited board')
    expect(changed.settings?.dir).toBe('rtl')
    expect(boardFromDocument(changed)).toEqual(edited)
  })

  test('round-trips board edits through a Document with a metadata title', () => {
    const document = Document.parse({
      type: 'document',
      kind: 'board',
      metadata: { title: 'Board demo' },
      settings: { dir: 'ltr' },
      children: [{ type: 'item', id: 'page', kind: 'page', address: 'page', x: 0, y: 0, width: 220 }],
    })
    const edited = Board.parse({ ...boardFromDocument(document), title: 'Edited board', direction: 'rtl' })
    const changed = documentFromBoard(edited, document)
    expect(changed.title).toBeUndefined()
    expect(changed.metadata).toEqual({ title: 'Edited board' })
    expect(changed.settings?.dir).toBe('rtl')
    expect(boardFromDocument(changed)).toEqual(edited)
  })
})
