import { expect, test } from 'bun:test'
import { bookFromDocument, Document, resolveSectionStyles, StyleSheet } from './index.ts'

const brand = StyleSheet.parse({
  textStyles: {
    base: { kind: 'paragraph', color: '#111', fontWeight: 400 },
    body: { kind: 'paragraph', basedOn: 'base', fontWeight: 700 },
  },
})
const section = { type: 'section', title: 'Body', children: [{ type: 'flow', html: '<p>Text</p>' }] }
const input = {
  type: 'document',
  kind: 'book',
  mode: 'continuous',
  title: 'Book',
  brand: 'house',
  style: { textStyles: { caption: { kind: 'paragraph', color: '#333' } } },
  styleSets: { red: { base: { color: '#f00', fontWeight: 900 } }, blue: { base: { color: '#00f' } } },
  children: [{ type: 'part', name: 'one', styleSet: 'red', children: [section, { ...section, title: 'Next', styleSet: 'blue' }] }],
}

function sections(document: Document) {
  const part = document.children[0]
  if (part?.type !== 'part') throw new Error('expected a part')
  const [first, second] = part.children
  if (first?.type !== 'section' || second?.type !== 'section') throw new Error('expected sections')
  return { part, first, second }
}

function firstSection(document: Document) {
  const node = document.children[0]
  if (node?.type !== 'section') throw new Error('expected a section')
  return node
}

test('a part supplies the section view until a child selects another set', () => {
  const document = Document.parse(input)
  const { part, first, second } = sections(document)
  const red = resolveSectionStyles(document, first, brand)
  expect(red.textStyles['body']?.value).toMatchObject({ color: '#f00', fontWeight: 700 })
  expect(red.textStyles['caption']?.value.color).toBe('#333')
  expect(resolveSectionStyles(document, second, brand).textStyles['body']?.value.color).toBe('#00f')
  expect(resolveSectionStyles(document, part, brand).textStyles['base']?.value.fontWeight).toBe(900)
  expect(brand.textStyles?.['base']?.color).toBe('#111')
  expect(bookFromDocument(document, brand).body[0]).toMatchObject({ styleSet: 'red', children: [{}, { styleSet: 'blue' }] })
})

test('refuses unknown sets, unknown text styles and a different kind with remedies', () => {
  expect(() => Document.parse({ ...input, children: [{ ...section, styleSet: 'missing' }] })).toThrow('remove styleSet')
  const unknown = Document.parse({ ...input, styleSets: { red: { missing: {} }, blue: {} } })
  expect(() => bookFromDocument(unknown, brand)).toThrow('remove the override')
  const inherited = Document.parse({ ...input, styleSets: { red: { constructor: {} }, blue: {} } })
  expect(() => bookFromDocument(inherited, brand)).toThrow('remove the override')
  const wrongKind = Document.parse({ ...input, styleSets: { red: { base: { kind: 'character' } }, blue: {} } })
  expect(() => bookFromDocument(wrongKind, brand)).toThrow('omit kind')
})

test('a style set can replace a structured property and must supply its required fields', () => {
  const style = {
    textStyles: {
      base: { kind: 'paragraph', border: { color: '#111', width: { value: 1, unit: 'pt' }, radius: { value: 2, unit: 'pt' } } },
    },
  }
  const border = { color: '#fff', width: { value: 3, unit: 'pt' as const } }
  const document = Document.parse({
    ...input,
    brand: undefined,
    style,
    children: [{ ...section, styleSet: 'red' }],
    styleSets: { red: { base: { border } } },
  })
  expect(resolveSectionStyles(document, firstSection(document)).textStyles['base']?.value.border).toEqual(border)
  expect(() => Document.parse({ ...document, styleSets: { red: { base: { border: { color: '#fff' } } } } })).toThrow()
})
