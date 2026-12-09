import { describe, expect, test } from 'bun:test'
import { identifiedBookInput } from './book-test-helper.ts'
import { Book } from './index.ts'

const chapter = { title: 'Chapter', html: '<p>Text</p>' }
const page = { paper: 'a5' as const, margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 } }
const input = (overrides: Record<string, unknown> = {}) =>
  identifiedBookInput({ title: 'Book', mode: 'continuous', chapters: [chapter], ...overrides })

describe('book note series', () => {
  test('resolves declared series and refuses invalid declarations', () => {
    const book = Book.parse(
      input({
        mode: 'paginated',
        page,
        notes: [{ name: 'sources', placement: 'part', numbering: 'book', title: 'Sources' }],
      }),
    )
    expect(book.notes.map(({ name, placement, numbering, marker }) => ({ name, placement, numbering, marker }))).toEqual([
      { name: 'footnote', placement: 'page', numbering: 'chapter', marker: 'symbols' },
      { name: 'endnote', placement: 'book', numbering: 'book', marker: 'arabic' },
      { name: 'sources', placement: 'part', numbering: 'book', marker: 'roman-lower' },
    ])
    expect(Book.safeParse(input({ notes: [{ name: 'bad name', placement: 'book', numbering: 'book' }] })).success).toBe(false)
    expect(
      Book.safeParse(
        input({
          notes: [
            { name: 'sources', placement: 'book', numbering: 'book' },
            { name: 'sources', placement: 'part', numbering: 'part' },
          ],
        }),
      ).error?.issues[0],
    ).toMatchObject({ path: ['notes', 1, 'name'] })
  })

  test('refuses collected series in continuous mode and accepts several page series in paginated mode', () => {
    const collected = Book.safeParse(input({ notes: [{ name: 'sources', placement: 'chapter', numbering: 'chapter' }] }))
    expect(collected.error?.issues.some(({ message }) => message.includes('note series sources uses chapter placement'))).toBe(true)
    const pageSeries = Book.parse(
      input({
        mode: 'paginated',
        page,
        notes: [{ name: 'sources', placement: 'page', numbering: 'book' }],
      }),
    )
    expect(pageSeries.notes.filter(({ placement }) => placement === 'page').map(({ name }) => name)).toEqual(['footnote', 'sources'])
  })
})
