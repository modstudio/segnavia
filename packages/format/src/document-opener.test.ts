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
