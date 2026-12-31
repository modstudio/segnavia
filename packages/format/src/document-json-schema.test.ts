import { describe, expect, test } from 'bun:test'
import { isRecord } from './closed-object.ts'
import { Document } from './document.ts'
import { DocumentJsonSchema } from './document-json-schema.ts'
import { DOCUMENT_KINDS, DOCUMENT_PROFILES, type DocumentKind } from './document-profile.ts'
import { jsonSchemas } from './json-schemas.ts'

type JsonObject = Record<string, unknown>

function object(value: unknown): JsonObject {
  expect(value).toBeObject()
  if (!isRecord(value)) throw new Error('expected a JSON Schema object')
  return value
}

function objects(value: unknown): JsonObject[] {
  if (!Array.isArray(value) || !value.every(isRecord)) throw new Error('expected JSON Schema object branches')
  return value
}

const schema = object(jsonSchemas()['document'])
const definitions = object(schema['$defs'])

function resolve(value: unknown): JsonObject {
  const held = object(value)
  const reference = held['$ref']
  if (typeof reference !== 'string') return held
  return object(definitions[reference.replace('#/$defs/', '')])
}

function branch(kind: DocumentKind): JsonObject {
  const branches = objects(schema['oneOf'])
  const found = branches.find((candidate) => object(object(candidate['properties'])['kind'])['const'] === kind)
  expect(found === undefined).toBe(false)
  return object(found)
}

function properties(value: JsonObject): JsonObject {
  return object(value['properties'])
}

function childNodeBranches(value: JsonObject): JsonObject[] {
  const children = object(properties(value)['children'])
  return objects(resolve(children['items'])['oneOf'])
}

function node(value: JsonObject, type: string): JsonObject {
  const found = childNodeBranches(value).find((candidate) => object(properties(candidate)['type'])['const'] === type)
  expect(found === undefined).toBe(false)
  return object(found)
}

const otherKinds = DOCUMENT_KINDS.filter((kind) => kind !== 'book' && kind !== 'printed' && nodeTypes(branch(kind)).includes('section'))

test('styleSet is available on book parts and sections and printed sections', () => {
  for (const kind of ['book', 'printed'] as const) {
    expect(properties(node(branch(kind), 'section'))['styleSet']).toMatchObject({ type: 'string' })
  }
  expect(properties(node(branch('book'), 'part'))['styleSet']).toMatchObject({ type: 'string' })
  for (const kind of otherKinds) {
    expect(properties(node(branch(kind), 'section'))['styleSet']).toBeUndefined()
  }
})

function nodeTypes(value: JsonObject): string[] {
  return childNodeBranches(value).map((candidate) => {
    const type = object(properties(candidate)['type'])['const']
    if (typeof type !== 'string') throw new Error('expected a string node type')
    return type
  })
}

function rootFields(kind: DocumentKind): string[] {
  const profile = DOCUMENT_PROFILES[kind]
  return ['type', 'id', 'kind', 'children', ...profile.definitions, ...profile.fields]
}

describe('document JSON Schema', () => {
  test('is one branch per profile kind in profile order', () => {
    const branches = objects(schema['oneOf'])
    expect(branches).toHaveLength(5)
    expect(branches.map((candidate) => object(properties(candidate)['kind'])['const'])).toEqual(Object.keys(DOCUMENT_PROFILES))
  })

  test('selects node types recursively from each profile', () => {
    expect(nodeTypes(branch('deck'))).toEqual(['slide'])
    expect(nodeTypes(branch('board'))).toEqual(['item', 'label', 'boardSection'])

    const bookSection = node(branch('book'), 'section')
    expect(nodeTypes(bookSection)).toEqual([...DOCUMENT_PROFILES.book.children])
    expect(nodeTypes(node(branch('book'), 'division'))).toEqual([...DOCUMENT_PROFILES.book.children])
    expect(nodeTypes(node(branch('book'), 'part'))).toEqual([...DOCUMENT_PROFILES.book.children])
    expect(nodeTypes(bookSection)).toContain('flow')
    expect(nodeTypes(bookSection)).toContain('contents')

    const printedSection = node(branch('printed'), 'section')
    expect(nodeTypes(printedSection)).toContain('flow')
    expect(nodeTypes(printedSection)).not.toContain('contents')
  })

  test('selects section fields from each profile', () => {
    const printed = properties(node(branch('printed'), 'section'))
    expect(printed).toHaveProperty('title')
    expect(printed).toHaveProperty('dir')
    expect(printed).toHaveProperty('lang')
    expect(printed).not.toHaveProperty('contentsLabel')
    expect(printed).not.toHaveProperty('contentsDepth')
    const book = properties(node(branch('book'), 'section'))
    expect(book).toHaveProperty('contentsLabel')
    expect(book).toHaveProperty('contentsDepth')
    expect(book).toHaveProperty('number')
    const bookPart = properties(node(branch('book'), 'part'))
    expect(bookPart).toHaveProperty('numbering')
    expect(bookPart).toHaveProperty('number')
    expect(bookPart).toHaveProperty('contentsLabel')
    expect(bookPart).toHaveProperty('name')
    expect(bookPart).toHaveProperty('conditions')
    expect(node(branch('book'), 'part')['required']).toContain('name')
    expect(properties(node(branch('printed'), 'page'))).not.toHaveProperty('template')

    const noteSeries = properties(resolve(object(properties(branch('book'))['noteSeries'])['items']))
    expect(noteSeries).toHaveProperty('contents')
    expect(noteSeries).toHaveProperty('contentsLabel')
  })

  test('publishes profile required fields and restricted root objects', () => {
    expect(branch('book')['required']).toEqual(['type', 'kind', 'children', 'mode'])
    expect(branch('printed')['required']).toEqual(['type', 'kind', 'children', 'parentPages', 'parentRules'])
    expect(properties(branch('printed'))['parentPages']).toMatchObject({ minItems: 1 })
    for (const kind of DOCUMENT_KINDS) expect(branch(kind)['required']).not.toContain('title')

    expect(Object.keys(properties(resolve(properties(branch('deck'))['metadata'])))).toEqual(['title'])
    const boardSettings = properties(resolve(properties(branch('board'))['settings']))
    expect(Object.keys(boardSettings)).toEqual(['dir'])
    expect(object(boardSettings['dir'])['enum']).not.toContain('auto')
  })

  test('publishes profile child count limits', () => {
    expect(properties(branch('page'))['children']).toMatchObject({ minItems: 1, maxItems: 1 })
    expect(properties(branch('deck'))['children']).toMatchObject({ minItems: 1 })
  })

  test('keeps every branch root field set aligned with its profile', () => {
    for (const kind of DOCUMENT_KINDS) {
      expect(new Set(Object.keys(properties(branch(kind))))).toEqual(new Set(rootFields(kind)))
    }
  })

  test('accepts documents accepted by the parser for every kind', () => {
    const documents = [
      {
        type: 'document',
        kind: 'book',
        metadata: { title: 'Book' },
        mode: 'continuous',
        children: [
          {
            type: 'part',
            name: 'body',
            title: 'Body',
            children: [{ type: 'section', title: 'Chapter', dir: 'rtl', lang: 'he', children: [{ type: 'flow', html: '<p>Body</p>' }] }],
          },
        ],
      },
      {
        type: 'document',
        kind: 'printed',
        parentPages: [{ type: 'parentPage', name: 'body' }],
        parentRules: [{ parent: 'body' }],
        print: { paper: 'a4' },
        children: [{ type: 'page', body: { html: '<p>Body</p>' } }],
      },
      { type: 'document', kind: 'deck', metadata: { title: 'Deck' }, children: [{ type: 'slide', content: { kind: 'html', html: '' } }] },
      { type: 'document', kind: 'page', children: [{ type: 'page', body: { html: '<p>Body</p>' } }] },
      { type: 'document', kind: 'board', metadata: { title: 'Board' }, settings: { dir: 'rtl' }, children: [] },
    ]

    for (const document of documents) {
      expect(Document.safeParse(document).success).toBeTrue()
      expect(DocumentJsonSchema.safeParse(document).success).toBeTrue()
    }
  })
})
