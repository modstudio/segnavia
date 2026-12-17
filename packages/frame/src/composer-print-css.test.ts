import { expect, test } from 'bun:test'
import { Book, Page } from '@segnavia/format'
import { bookView, resolvePrintedPageHtml } from '@segnavia/html'
import { bookViewDocument } from './book-document.ts'
import { printedPageValueDocument } from './printed-page-document.ts'

const authorCss = '.report-page{break-before:page}'
const composedViewPrintCss =
  '@media print{:where([data-segnavia-text] *){break-before:auto!important;break-after:auto!important;break-inside:auto!important}}'

test('composed book and printed-page documents cancel author forced breaks before author CSS', () => {
  const book = Book.parse({
    title: 'Book',
    mode: 'paginated',
    page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 12, inlineEnd: 12 } },
    style: { css: authorCss },
    chapters: [{ id: 'chapter', title: 'Chapter', html: '<p>Body</p>' }],
  })
  const printed = Page.parse({
    html: '<p>Body</p>',
    style: { css: authorCss },
    print: { paper: 'a4' },
    printedPages: {
      parents: [{ name: 'body', margin: { blockStart: 12, blockEnd: 12, inlineStart: 12, inlineEnd: 12 } }],
      parentRules: [{ parent: 'body' }],
    },
  })
  const documents = [
    bookViewDocument(bookView(book), { nonce: 'held' }),
    printedPageValueDocument(resolvePrintedPageHtml(printed), { nonce: 'held' }),
  ]

  for (const html of documents) {
    expect(html).toContain(composedViewPrintCss)
    expect(html.indexOf(composedViewPrintCss)).toBeLessThan(html.indexOf(authorCss))
  }
})
