import { expect, test } from 'bun:test'
import { bookDocument } from './book-document.ts'
import { parseBookFixture } from './book-test-fixture.ts'

test('selects galley flows after building whole-book Contents and references', () => {
  const book = parseBookFixture({
    title: 'Selected flows',
    mode: 'paginated',
    page: { paper: 'a5', margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 } },
    frontMatter: [{ kind: 'contents' }],
    chapters: [
      { title: 'One', html: '<p>First</p>' },
      { title: 'Two', html: '<p>Second</p>' },
    ],
  })
  const result = bookDocument(book, {
    flowIds: new Set(['section-2']),
    pageNumbers: { 'section-2': '1', 'section-3': '2' },
  })

  expect(result.html).not.toContain('data-segnavia-flow="section-1"')
  expect(result.html).toContain('data-segnavia-flow="section-2"')
  expect(result.headings.map((heading) => heading.sectionId)).toEqual(['section-2', 'section-3'])
})
