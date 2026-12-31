import { expect, test } from 'bun:test'
import { BookItem, Plan, PlanPage } from '@segnavia/format'
import { bookPdfChunks, chunkPapers, offsetChunkDestinations } from './book-pdf-chunks.ts'

const page = (flow: string, sequence: 'front' | 'body', blank = false) =>
  PlanPage.parse({
    flow,
    sequence,
    blank,
    kind: sequence,
    role: blank ? 'blank' : 'body',
    number: 1,
    windows: [],
    notes: [],
    sectionOpening: !blank,
    variables: {},
    parent: 'default',
    face: 'recto',
    side: 'right',
    fingerprint: flow,
  })

const plan = (pages: ReturnType<typeof page>[]) =>
  Plan.parse({
    version: 10,
    fingerprint: 'test',
    breaks: [],
    pages,
    folios: pages.map(() => null),
    folioPrints: pages.map(() => null),
    numberingTotals: pages.map(() => ''),
    total: '',
    documentFolios: pages.map(() => null),
    documentTotal: '',
    recordTotals: {},
    records: {},
  })
const item = (id: string) => BookItem.parse({ id, html: '' })
const part = (id: string, children: ReturnType<typeof item>[]) => BookItem.parse({ id, name: id, children })

test('splits front matter, top-level Parts with their opening blanks, and end matter', () => {
  const book = {
    frontMatter: [item('title')],
    body: [part('one', [item('one-a')]), part('two', [item('two-a')]), part('three', [item('three-a')])],
    endMatter: [item('index')],
  }
  expect(
    bookPdfChunks(
      book,
      plan([
        page('title', 'front'),
        page('title', 'front'),
        page('one', 'body'),
        page('one-a', 'body'),
        page('two', 'body', true),
        page('two', 'body'),
        page('three', 'body'),
        page('index', 'body'),
      ]),
    ),
  ).toEqual([
    { name: 'front matter', first: 1, last: 2 },
    { name: 'body Part 1', first: 3, last: 4 },
    { name: 'body Part 2', first: 5, last: 6 },
    { name: 'body Part 3', first: 7, last: 7 },
    { name: 'end matter', first: 8, last: 8 },
  ])
})

test('keeps a body without top-level Parts as one chunk and offsets destination pages', () => {
  const book = { frontMatter: [], body: [item('a'), item('b')], endMatter: [] }
  expect(bookPdfChunks(book, plan([page('a', 'body'), page('b', 'body')]))).toEqual([{ name: 'body', first: 1, last: 2 }])
  expect(
    offsetChunkDestinations([
      { first: 1, destinations: new Map([['a', { page: 1, x: 2, y: 3 }]]) },
      {
        first: 4,
        destinations: new Map([
          ['a', { page: 1, x: 9, y: 9 }],
          ['b', { page: 2, x: 5, y: 6 }],
        ]),
      },
    ]),
  ).toEqual(
    new Map([
      ['a', { page: 1, x: 2, y: 3 }],
      ['b', { page: 5, x: 5, y: 6 }],
    ]),
  )
})

test("refuses chunks: 'parts' when the plan is empty", () => {
  expect(() => bookPdfChunks({ frontMatter: [], body: [], endMatter: [] }, plan([]))).toThrow(
    "bookPdf chunks: 'parts' needs a Book with planned pages; give the Book pages or omit chunks to clear this refusal.",
  )
})

test('refuses a body Part with no planned page', () => {
  const book = { frontMatter: [], body: [part('one', [item('one-a')]), part('two', [item('two-a')])], endMatter: [] }
  expect(() => bookPdfChunks(book, plan([page('one', 'body')]))).toThrow(
    'The chunk for body Part 2 has no planned page; compute a new plan or remove chunks to clear this refusal.',
  )
})

test('refuses body content before the first top-level Part', () => {
  const book = { frontMatter: [], body: [part('one', [item('one-a')])], endMatter: [] }
  expect(() => bookPdfChunks(book, plan([page('unowned', 'body'), page('one', 'body')]))).toThrow(
    'The first body Part starts on plan page 2, after body page 1; put every body section in a top-level Part or remove chunks to clear this refusal.',
  )
})

test("refuses chunk coverage that does not equal the plan's pages", () => {
  const book = {
    frontMatter: [item('title')],
    body: [part('one', []), part('two', []), part('three', [])],
    endMatter: [],
  }
  expect(() =>
    bookPdfChunks(book, plan([page('title', 'front'), page('one', 'body'), page('three', 'body'), page('two', 'body')])),
  ).toThrow("The Book's 3 chunks cover 5 of 4 planned pages; compute a new plan or remove chunks to clear this refusal.")
})

test('gives each chunk its own composed papers, covering every paper once', () => {
  const book = { frontMatter: [item('title')], body: [part('one', []), part('two', [])], endMatter: [] }
  const chunks = bookPdfChunks(book, plan([page('title', 'front'), page('one', 'body'), page('one', 'body'), page('two', 'body')]))
  expect(chunks.map((chunk) => chunkPapers(chunk, { composed: 4, planned: 4 }))).toEqual([
    { start: 0, end: 1 },
    { start: 1, end: 3 },
    { start: 3, end: 4 },
  ])
})

test('refuses composed papers that do not number the planned pages', () => {
  expect(() => chunkPapers({ first: 1, last: 2 }, { composed: 5, planned: 4 })).toThrow(
    'The composed Book has 5 papers where the plan names 4 pages; keep every composed page in the Book or remove chunks to clear this refusal.',
  )
})
