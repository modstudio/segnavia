import { expect, test } from 'bun:test'
import { BookItem, Plan, PlanPage } from '@segnavia/format'
import { bookPdfChunks, offsetChunkDestinations } from './book-pdf-chunks.ts'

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
    version: 9,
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
      { first: 4, destinations: new Map([['b', { page: 2, x: 5, y: 6 }]]) },
    ]),
  ).toEqual(
    new Map([
      ['a', { page: 1, x: 2, y: 3 }],
      ['b', { page: 5, x: 5, y: 6 }],
    ]),
  )
})
