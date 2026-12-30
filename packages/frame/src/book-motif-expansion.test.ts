import { expect, test } from 'bun:test'
import { isPart, Page, resolvePreflightProfile } from '@segnavia/format'
import { bookDocument, bookView, parseBookFixture, resolvePageHtml } from '@segnavia/html'
import { prepareBookViewWithoutSources } from './book-motifs.ts'
import {
  bookMotifRefusal,
  expandFrameBookValue as expandFrameBook,
  expandFrameBook as expandFrameBookDocument,
  expandFrameBookView,
  framePageMotifRefusal,
} from './motif-expansion.ts'

const signal = new AbortController().signal
const source = {
  motif: async (key: string) => ({
    key,
    revision: 'one',
    label: key,
    fields: [],
    versions: [{ lang: 'en', html: `<strong class="expanded-${key}">${key}</strong>` }],
    fonts: [],
  }),
}

test('expands motifs in a chapter, designed page and templated region before building the book', async () => {
  const book = parseBookFixture({
    title: 'Motifs',
    mode: 'paginated',
    page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } },
    lang: 'en',
    templates: [{ name: 'feature', html: '<main data-region="body"></main>' }],
    chapters: [
      { title: 'Chapter', html: '<p data-motif="chapter">authored</p>' },
      { kind: 'designed', pages: [{ html: '<section data-motif="designed"></section>' }] },
      { kind: 'templated', template: 'feature', pages: [{ regions: { body: '<div data-motif="region"></div>' } }] },
    ],
  })

  const expanded = await expandFrameBook(book, { source }, signal)
  const html = bookDocument(expanded.book).html
  expect(html).toContain('class="expanded-chapter"')
  expect(html).toContain('class="expanded-designed"')
  expect(html).toContain('class="expanded-region"')
  expect(html).not.toContain('>authored</p>')
})

test('expands and refuses motifs throughout a part subtree', async () => {
  const book = parseBookFixture({
    title: 'Parts',
    mode: 'continuous',
    body: [
      {
        name: 'part',
        title: 'Part',
        html: '<p data-motif="opening"></p>',
        children: [{ title: 'Chapter', html: '<p data-motif="nested"></p>' }],
      },
    ],
  })

  const expanded = await expandFrameBook(book, { source }, signal)
  const part = expanded.book.body[0]
  const child = part && isPart(part) ? part.children[0] : undefined
  expect(part && isPart(part) ? part.html : undefined).toContain('class="expanded-opening"')
  expect(child && 'html' in child ? child.html : undefined).toContain('class="expanded-nested"')

  const reserved = parseBookFixture({
    ...book,
    body: [{ name: 'part', children: [{ title: 'Chapter', html: '<span data-motif="segnavia:folio"></span>' }] }],
  })
  const expected = framePageMotifRefusal(resolvePageHtml(Page.parse({ html: '<span data-motif="segnavia:folio"></span>' })))?.message
  expect(bookMotifRefusal(reserved)?.message).toBe(expected)
  await expect(expandFrameBook(reserved, undefined, signal)).rejects.toThrow(expected)
})

test('matches page missing-source behavior for body and parent-page placements', async () => {
  const bodyBook = parseBookFixture({
    title: 'Body',
    mode: 'continuous',
    chapters: [{ title: 'One', html: '<p data-motif="held"></p>' }],
  })
  const bodyPage = Page.parse({ html: '<p data-motif="held"></p>' })
  expect(bookMotifRefusal(bodyBook)).toBeUndefined()
  expect(framePageMotifRefusal(resolvePageHtml(bodyPage))).toBeUndefined()
  expect((await expandFrameBook(bodyBook, undefined, signal)).book.body[0]).toMatchObject({
    html: expect.stringContaining('<p data-motif="held"'),
  })

  const parent = {
    name: 'held',
    regions: { head: { edge: 'blockStart' as const, html: '<header data-motif="running"></header>' } },
    margin: { blockStart: 1, blockEnd: 1, inlineStart: 1, inlineEnd: 1 },
  }
  const parentBook = parseBookFixture({
    title: 'Parent',
    mode: 'continuous',
    parentPages: [parent],
    chapters: [{ title: 'One', html: '<p></p>' }],
  })
  const parentPage = Page.parse({
    html: '<p></p>',
    print: { paper: 'a4' },
    printedPages: { parents: [parent], parentRules: [{ parent: 'held' }] },
  })
  expect(bookMotifRefusal(parentBook)?.message).toBe(framePageMotifRefusal(resolvePageHtml(parentPage))?.message)
  expect(bookMotifRefusal(parentBook)?.message).toBe(
    'A parent-page motif placement could not establish its motif source; provide motifs.source to clear this refusal.',
  )
})

test('preserves library furniture motifs while expanding host motifs around them', async () => {
  const book = parseBookFixture({
    title: 'Furniture',
    mode: 'continuous',
    parentPages: [
      {
        name: 'held',
        regions: {
          head: {
            edge: 'blockStart',
            html: '<span data-motif="segnavia:head-template" data-motif-name="segnavia:folio"></span><span data-motif="ornament"></span>',
          },
        },
        margin: { blockStart: 1, blockEnd: 1, inlineStart: 1, inlineEnd: 1 },
      },
    ],
    chapters: [{ title: 'One', html: '<p></p>' }],
  })
  const expanded = await expandFrameBook(book, { source }, signal)
  expect(expanded.book.parentPages[0]?.regions.head?.html).toContain('data-motif="segnavia:head-template"')
  expect(expanded.book.parentPages[0]?.regions.head?.html).toContain('class="expanded-ornament"')

  const libraryOnly = parseBookFixture({
    ...book,
    parentPages: [
      {
        ...book.parentPages[0],
        regions: {
          head: { edge: 'blockStart', html: '<span data-motif="segnavia:head-template" data-motif-name="segnavia:folio"></span>' },
        },
      },
    ],
  })
  expect(bookMotifRefusal(libraryOnly)).toBeUndefined()
})

test('expands a logo placed by a host motif in book furniture', async () => {
  const logo = { src: 'data:image/svg+xml,%3Csvg/%3E', alt: 'House' }
  const book = parseBookFixture({
    title: 'Furniture logo',
    mode: 'continuous',
    brand: { logo },
    parentPages: [
      {
        name: 'held',
        regions: { head: { edge: 'blockStart', html: '<header data-motif="masthead"></header>' } },
        margin: { blockStart: 1, blockEnd: 1, inlineStart: 1, inlineEnd: 1 },
      },
    ],
    chapters: [{ title: 'One', html: '<p></p>' }],
  })
  const expanded = await expandFrameBook(
    book,
    {
      source: {
        motif: async (key) => ({
          key,
          revision: 'one',
          label: key,
          fields: [],
          versions: [{ lang: 'en', html: '<span data-motif="segnavia:logo"></span>' }],
          fonts: [],
        }),
      },
    },
    signal,
  )
  expect(expanded.book.parentPages[0]?.regions.head?.html).toContain(
    '<span data-motif="segnavia:logo"><img src="data:image/svg+xml,%3Csvg/%3E" alt="House" dir="ltr"></span>',
  )
})

test('refuses non-head-template library motifs in parent furniture', () => {
  const book = parseBookFixture({
    title: 'Reserved furniture',
    mode: 'continuous',
    parentPages: [
      {
        name: 'held',
        regions: { head: { edge: 'blockStart', html: '<div data-motif="segnavia:folio"></div>' } },
        margin: { blockStart: 1, blockEnd: 1, inlineStart: 1, inlineEnd: 1 },
      },
    ],
    chapters: [{ title: 'One', html: '<p></p>' }],
  })
  expect(bookMotifRefusal(book)?.message).toContain('"segnavia:" is reserved for library motifs; rename the motif key')
})

test('refuses library motifs in chapter and designed-page bodies without a source like a page does', async () => {
  for (const chapter of [
    { title: 'Chapter', html: '<span data-motif="segnavia:folio"></span>' },
    { kind: 'designed' as const, pages: [{ html: '<span data-motif="segnavia:folio"></span>' }] },
  ]) {
    const html = '<span data-motif="segnavia:folio"></span>'
    const book = parseBookFixture({
      title: 'Reserved',
      mode: chapter.kind === 'designed' ? 'paginated' : 'continuous',
      ...(chapter.kind === 'designed'
        ? { page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } } }
        : {}),
      chapters: [chapter],
    })
    const expected = framePageMotifRefusal(resolvePageHtml(Page.parse({ html })))?.message
    expect(bookMotifRefusal(book)?.message).toBe(expected)
    await expect(expandFrameBook(book, undefined, signal)).rejects.toThrow(expected)
  }
})

test('returns motif font references from a book expansion', async () => {
  const book = parseBookFixture({
    title: 'Motif font',
    mode: 'continuous',
    chapters: [{ title: 'Chapter', html: '<span data-motif="letter"></span>' }],
  })
  const expanded = await expandFrameBook(
    book,
    {
      source: {
        motif: async (key) => ({
          key,
          revision: 'one',
          label: key,
          fields: [],
          versions: [{ lang: 'en', html: '<strong>Letter</strong>' }],
          fonts: [{ app: 'ornament' }],
        }),
      },
    },
    signal,
  )
  expect(expanded.fonts).toEqual([{ app: 'ornament' }])
})

test('expands a book from its selected document edition', async () => {
  const input = {
    type: 'document' as const,
    kind: 'book' as const,
    title: 'Editions',
    mode: 'continuous' as const,
    conditions: [{ type: 'condition' as const, name: 'teacher' }],
    editions: [
      { type: 'edition' as const, name: 'student', conditions: [] },
      { type: 'edition' as const, name: 'teacher', conditions: ['teacher'] },
    ],
    defaultEdition: 'student',
    children: [
      {
        type: 'section' as const,
        title: 'Questions',
        children: [{ type: 'flow' as const, html: '<p>Question<span data-segnavia-condition="teacher"> Answer</span></p>' }],
      },
    ],
  }

  const student = await expandFrameBookDocument(input, undefined, signal)
  const teacher = await expandFrameBookDocument(input, undefined, signal, undefined, 'screen', undefined, undefined, undefined, 'teacher')
  expect(JSON.stringify(student.book)).not.toContain('Answer')
  expect(JSON.stringify(teacher.book)).toContain('Answer')
})

test('opener artwork preflight flags absent and empty sources only when enabled', async () => {
  const book = parseBookFixture({
    title: 'Book',
    mode: 'continuous',
    chapters: [{}, { artwork: { src: ' ' } }, { artwork: { src: 'art.png' } }].map((opener, index) => ({
      title: String(index),
      html: '<p>Text</p>',
      opener,
    })),
  })
  const expand = (profile?: ReturnType<typeof resolvePreflightProfile>) =>
    expandFrameBook(book, undefined, signal, undefined, 'print', undefined, undefined, profile)
  const profile = resolvePreflightProfile()
  expect(profile['opener-artwork']).toBe('error')
  expect((await expand(profile)).preflight?.map((entry) => entry.check)).toEqual(['opener-artwork', 'opener-artwork'])
  expect((await expand(resolvePreflightProfile({ 'opener-artwork': 'off' }))).preflight).toEqual([])
  expect((await expand()).preflight).toEqual([])
})

test('paginated views report missing opener artwork once with or without sources', async () => {
  const view = bookView(
    parseBookFixture({
      title: 'Book',
      mode: 'paginated',
      page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } },
      chapters: [{ title: 'One', html: '<p>Text</p>', opener: {} }],
    }),
  )
  const profile = resolvePreflightProfile({ 'opener-artwork': 'warning' })
  const entries = prepareBookViewWithoutSources(view, profile).preflight
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({ check: 'opener-artwork', subject: 'section-1' })
  expect((await expandFrameBookView(view, undefined, signal, undefined, undefined, undefined, profile)).preflight).toEqual(entries)
  expect(prepareBookViewWithoutSources(view, resolvePreflightProfile({ 'opener-artwork': 'off' })).preflight).toEqual([])
})
