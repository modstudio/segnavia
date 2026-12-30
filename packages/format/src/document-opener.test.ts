import { expect, test } from 'bun:test'
import { Document } from './document.ts'
import { bookFromDocument } from './document-lowering.ts'

const section = {
  type: 'section',
  title: 'Kadesh',
  opener: { artwork: { src: '' }, height: '40mm', kavana: 'Intention', description: ' ' },
  children: [{ type: 'flow', html: '<p>Text</p>' }],
}
const input = { type: 'document', kind: 'book', title: 'Book', mode: 'continuous', children: [section] }

test('a section opener supplies its own head variable and permits missing art', () => {
  const book = bookFromDocument(
    Document.parse({
      ...input,
      headTemplates: [{ type: 'headTemplate', name: 'head', parts: [{ variable: 'kavana' }] }],
    }),
  )
  expect(book.body[0]).toMatchObject({ opener: { artwork: { src: '' }, height: '40mm', kavana: 'Intention' } })
  expect(book.variables).toContainEqual({ name: 'kavana', kind: 'text', from: 'kavana', pick: 'first' })
})

test('an opener needs its own non-blank title, a flow and a free kavana name', () => {
  for (const title of [undefined, '  ']) {
    expect(() => Document.parse({ ...input, children: [{ ...section, title }] })).toThrow(/opener needs a section title/)
  }
  expect(() => Document.parse({ ...input, children: [{ ...section, children: [{ type: 'page', body: { html: 'Page' } }] }] })).toThrow(
    /flowing book section/,
  )
  expect(() => Document.parse({ ...input, variables: [{ type: 'variable', name: 'kavana', kind: 'text', from: 'content' }] })).toThrow(
    /opener.kavana/,
  )
  expect(() => Document.parse({ ...input, children: [{ ...section, opener: { height: '50%' } }] })).toThrow(/absolute CSS length/)
})

test('book opener styles require paragraph styles from the document or resolved brand', () => {
  const settings = { openerStyles: { title: 'heading', kavana: 'intent', description: 'caption' } }
  const style = { textStyles: { heading: { kind: 'paragraph' }, intent: { kind: 'paragraph' } } }
  const source = { ...input, settings, style }
  expect(() => Document.parse(source)).toThrow(/description.*unknown text style.*caption/)
  const document = Document.parse({ ...source, brand: 'house' })
  expect(bookFromDocument(document).openerStyles).toEqual(settings.openerStyles)
  expect(() => bookFromDocument(document, {})).toThrow(/description.*unknown text style.*caption/)
  expect(() => bookFromDocument(document, { textStyles: { caption: { kind: 'character' } } })).toThrow(
    /description.*character style.*caption/,
  )
  const book = bookFromDocument(document, { textStyles: { caption: { kind: 'paragraph' } } })
  expect(book.openerStyles).toEqual(settings.openerStyles)
})
