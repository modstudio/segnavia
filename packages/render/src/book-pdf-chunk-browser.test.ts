import { expect, test } from 'bun:test'
import { parseBookFixture } from '@segnavia/html'
import { refuseUnsupportedChunks } from './book-pdf-chunk-browser.ts'

function book(mode: 'continuous' | 'paginated' = 'paginated') {
  return parseBookFixture({
    title: 'Book',
    mode,
    page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } },
    chapters: [{ id: 'one', title: 'One', html: '<p>Text</p>' }],
  })
}

test('accepts supported chunks and refuses continuous, watermark, and press combinations by name', () => {
  expect(() => {
    refuseUnsupportedChunks(book(), { chunks: 'parts' })
  }).not.toThrow()
  expect(() => {
    refuseUnsupportedChunks(book('continuous'), { chunks: 'parts' })
  }).toThrow('bookPdf options.chunks needs a paginated book; set mode to paginated or remove chunks to clear this refusal')
  expect(() => {
    refuseUnsupportedChunks(book(), { chunks: 'parts', watermark: { text: 'Draft' } })
  }).toThrow('bookPdf options.chunks does not take a watermark; remove watermark or chunks to clear this refusal')
  expect(() => {
    refuseUnsupportedChunks({ ...book(), print: { bleed: 3, safe: 0, marks: false, markColor: 'black' } }, { chunks: 'parts' })
  }).toThrow('bookPdf options.chunks does not take a press layout; remove book.print or chunks to clear this refusal')
})
