import { expect, test } from 'bun:test'
import type { Book, Plan, PlanPage } from '@segnavia/format'
import { bookPdfChunks, offsetChunkDestinations } from './book-pdf-chunks.ts'

const page = (flow: string, sequence: 'front' | 'body', blank = false): PlanPage =>
  ({ flow, sequence, blank, kind: sequence, role: blank ? 'blank' : 'body' }) as PlanPage

const plan = (pages: PlanPage[]): Plan => ({ pages }) as Plan
const item = (id: string) => ({ id, html: '', contents: true })
const part = (id: string, children: ReturnType<typeof item>[]) => ({ id, name: id, children, contents: true })

test('splits front matter, top-level Parts with their opening blanks, and end matter', () => {
  const book = {
    frontMatter: [item('title')],
    body: [part('one', [item('one-a')]), part('two', [item('two-a')]), part('three', [item('three-a')])],
    endMatter: [item('index')],
  } as unknown as Book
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
  const book = { frontMatter: [], body: [item('a'), item('b')], endMatter: [] } as unknown as Book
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
