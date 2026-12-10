import { expect, test } from 'bun:test'
import { Book } from './book.ts'
import { identifiedBookInput } from './book-test-helper.ts'

const input = (overrides: Record<string, unknown> = {}) =>
  identifiedBookInput({ title: 'Book', mode: 'continuous', chapters: [{ title: 'Chapter', html: '<p>Text</p>' }], ...overrides })

function bookError(value: unknown) {
  const result = Book.safeParse(value)
  expect(result.success).toBeFalse()
  if (result.success) throw new Error('expected the book to be refused')
  return result.error
}

function addUnknownToThirdNote(note: (typeof parsed.notes)[number], index: number) {
  return index === 2 ? { ...note, unknown: true } : note
}

const parsed = Book.parse(
  input({
    chapters: undefined,
    body: [{ id: 'chapter', title: 'Chapter', html: '<p>Text</p>', contents: true }],
    notes: [
      { name: 'footnote', placement: 'page', numbering: 'chapter', marker: 'symbols', title: 'Footnotes' },
      { name: 'endnote', placement: 'book', numbering: 'book', marker: 'arabic', title: 'Notes' },
      { name: 'sources', placement: 'book', numbering: 'book', marker: 'roman-lower', title: 'Sources' },
    ],
  }),
)

test('Book parses its resolved note-series output idempotently', () => {
  expect(Book.parse(parsed)).toEqual(parsed)
})

test('Book refuses an unknown key on an authored note series', () => {
  const error = bookError(input({ notes: [{ name: 'sources', placement: 'book', numbering: 'book', unknown: true }] }))
  expect(error.issues[0]?.message).toContain('unknown key "unknown"')
  expect(error.issues[0]?.path).toEqual(['notes', 0])
})

test('Book refuses an unknown key on a resolved note series', () => {
  const error = bookError({
    ...parsed,
    notes: parsed.notes.map(addUnknownToThirdNote),
  })
  expect(error.issues[0]?.message).toContain('unknown key "unknown"')
  expect(error.issues[0]?.path).toEqual(['notes', 2])
})

test('Book treats a partial resolved presentation as authored input', () => {
  const error = bookError(input({ notes: [{ name: 'sources', idStem: 'x' }] }))
  expect(error.issues.some((issue) => issue.message.includes('unknown key "idStem"'))).toBeTrue()
  expect(error.issues.every((issue) => !issue.message.includes('blockClass'))).toBeTrue()
})

test('Book keeps the note placement refusal wording', () => {
  const error = bookError(input({ notes: [{ name: 'sources', placement: 'sideways' }] }))
  const placementIssue = error.issues.find((issue) => issue.path.at(-1) === 'placement')
  expect(placementIssue === undefined).toBe(false)
  expect(placementIssue?.message.startsWith('notes[')).toBeFalse()
})
