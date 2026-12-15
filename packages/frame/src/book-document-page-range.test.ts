import { expect, test } from 'bun:test'
import { parseBookFixture } from '@segnavia/html'
import { bookValueDocument as bookDocument } from './book-document.ts'

test('refuses a page range without its saved plan', () => {
  const book = parseBookFixture({
    title: 'Book',
    mode: 'paginated',
    page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } },
    chapters: [{ id: 'chapter-a', title: 'One', html: '<p>Text</p>' }],
  })
  expect(() => bookDocument(book, { nonce: 'held', only: { first: 1, last: 2 } })).toThrow(
    'A paginated book page range needs a plan; pass the saved plan or remove the page range to clear this refusal.',
  )
})
