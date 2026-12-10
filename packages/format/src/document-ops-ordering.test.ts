import { describe, expect, test } from 'bun:test'
import { Document } from './document.ts'
import { applyOps } from './document-apply.ts'
import { diffDocuments } from './document-diff.ts'
import { fingerprintDocument } from './document-fingerprint.ts'
import { inverseBatch, invertOps } from './document-invert.ts'
import { DocumentBatch, DocumentOp, type DocumentOp as DocumentOpValue } from './document-op.ts'
import { DOCUMENT_NODE_MODEL } from './document-op-model.ts'
import {
  generatedCandidateDocuments,
  generatedDocument,
  generatedDocumentOfKind,
  randomEdit,
  sampledNodeTypes,
} from './document-op-test-helper.ts'
import { batch, firstNode, PROPERTY_CASES } from './document-ops-property-test-helper.ts'
import { rebaseOps } from './document-rebase.ts'
import { expectDefined } from './expect-defined.test-helper.ts'
import { jsonSchemas } from './json-schemas.ts'
import { reflectCall } from './reflect-call-test-helper.ts'

const HEBREW = 'בְּרֵאשִׁ֖ית בָּרָ֣א'

describe('document diff insertion ordering', () => {
  const book = (id: string, children: unknown[]) =>
    Document.parse({ type: 'document', id, kind: 'book', title: 'Book', mode: 'continuous', children })
  const flow = { type: 'flow', id: 'n1', html: HEBREW }
  const section = { type: 'section', id: 'sb', title: 'Section', children: [flow] }

  test('inserts a new part and its descendants without aliasing the emitted nodes', () => {
    const existing = { type: 'flow', id: 'existing', title: 'Existing', html: HEBREW }
    const before = book('book', [existing])
    const after = book('book', [existing, { type: 'part', id: 'pb', name: 'part', children: [section] }])
    expect(applyOps(before, batch(before, diffDocuments(before, after)))).toEqual(after)
  })

  test('moves an existing subtree under a newly inserted parent', () => {
    const before = book('book', [{ type: 'part', id: 'pa', name: 'old', children: [section] }])
    const after = book('book', [{ type: 'part', id: 'pb', name: 'new', children: [section] }])
    expect(applyOps(before, batch(before, diffDocuments(before, after)))).toEqual(after)
  })
})

describe('document diff sibling removal ordering', () => {
  const positions: Record<string, number> = { a: 0, b: 100, c: 200 }
  const item = (id: string) => ({
    type: 'item' as const,
    id,
    kind: 'media' as const,
    address: `asset-${id}`,
    x: positions[id],
    y: 0,
    width: 100,
  })
  const board = (ids: string[]) =>
    Document.parse({
      type: 'document',
      id: 'board-1',
      kind: 'board',
      title: 'Board',
      settings: { dir: 'ltr' },
      children: ids.map(item),
    })

  test('removing the first of three siblings emits no moves', () => {
    const before = board(['a', 'b', 'c'])
    const after = board(['b', 'c'])
    const ops = diffDocuments(before, after)
    expect(ops).toMatchObject([{ type: 'remove', id: 'a' }])
    expect(ops).toHaveLength(1)
    expect(applyOps(before, batch(before, ops))).toEqual(after)
  })

  test('removing the middle of three siblings emits no moves', () => {
    const before = board(['a', 'b', 'c'])
    const after = board(['a', 'c'])
    const ops = diffDocuments(before, after)
    expect(ops).toMatchObject([{ type: 'remove', id: 'b' }])
    expect(ops).toHaveLength(1)
    expect(applyOps(before, batch(before, ops))).toEqual(after)
  })

  test('removing a sibling while reordering the survivors emits one move', () => {
    const before = board(['a', 'b', 'c'])
    const after = board(['c', 'a'])
    const ops = diffDocuments(before, after)
    expect(ops).toMatchObject([
      { type: 'move', id: 'c' },
      { type: 'remove', id: 'b' },
    ])
    expect(ops).toHaveLength(2)
    expect(applyOps(before, batch(before, ops))).toEqual(after)
  })
})

test('the schema-derived candidate generator covers every currently parseable modeled type', () => {
  const candidates = generatedCandidateDocuments(73)
  const covered = new Set(candidates.flatMap((document) => [...sampledNodeTypes(document)]))
  for (const type of Object.keys(DOCUMENT_NODE_MODEL)) {
    const sampleParses = candidates.some((document) => sampledNodeTypes(document).has(type))
    expect({ type, covered: covered.has(type), sampleParses }).toEqual({ type, covered: sampleParses, sampleParses })
  }
  expect(covered).toEqual(
    new Set([
      'division',
      'part',
      'section',
      'flow',
      'page',
      'slide',
      'placed',
      'contents',
      'item',
      'label',
      'boardSection',
      'parentPage',
      'template',
      'noteSeries',
      'variable',
      'condition',
      'edition',
    ]),
  )
})

test('publishes document operation JSON Schemas', () => {
  expect(jsonSchemas()['documentOp']).toHaveProperty('anyOf')
  expect(jsonSchemas()['documentBatch']).toMatchObject({ type: 'object', required: ['base', 'ops'] })
})

describe('board document operations', () => {
  test('applies and inverts member and cell changes', () => {
    const before = generatedDocumentOfKind('board', 81)
    const section = before.children.find((node) => node.type === 'boardSection')
    const item = before.children.find((node) => node.type === 'item')
    expectDefined(section)
    expectDefined(item)
    const ops: DocumentOp[] = [
      { type: 'setMember', section: section.id, item: item.id, from: null, to: { after: null } },
      { type: 'setCells', section: section.id, from: null, to: [{ id: item.id, row: 0, column: 0 }] },
    ]
    const after = applyOps(before, batch(before, ops))
    expect(applyOps(after, batch(after, invertOps(ops)))).toEqual(before)
  })

  test('a missing member anchor names its section and item', () => {
    const before = generatedDocumentOfKind('board', 82)
    const section = before.children.find((node) => node.type === 'boardSection')
    const item = before.children.find((node) => node.type === 'item')
    expectDefined(section)
    expectDefined(item)
    const op: DocumentOp = { type: 'setMember', section: section.id, item: item.id, from: null, to: { after: 'missing-anchor' } }
    expect(() => applyOps(before, batch(before, [op]))).toThrow(new RegExp(`section "${section.id}" item "${item.id}".*missing-anchor`))
  })

  test('diffs board membership and cells without setting their fields wholesale', () => {
    const before = generatedDocumentOfKind('board', 83)
    const section = before.children.find((node) => node.type === 'boardSection')
    const item = before.children.find((node) => node.type === 'item')
    expectDefined(section)
    expectDefined(item)
    const children = structuredClone(before.children)
    const updatedSection = children.find((node) => node.type === 'boardSection')
    expectDefined(updatedSection)
    updatedSection.items = [item.id]
    updatedSection.cells = [{ id: item.id, row: 0, column: 0 }]
    const after = Document.parse({
      ...structuredClone(before),
      children,
    })
    const ops = diffDocuments(before, after)
    expect(ops.map((op) => op.type)).toEqual(['setMember', 'setCells'])
    expect(applyOps(before, batch(before, ops))).toEqual(after)
  })

  test('removes membership before its item so the inverse can rebase', () => {
    const empty = generatedDocumentOfKind('board', 84)
    const section = empty.children.find((node) => node.type === 'boardSection')
    const item = empty.children.find((node) => node.type === 'item')
    expectDefined(section)
    expectDefined(item)
    const beforeChildren = structuredClone(empty.children)
    const beforeSection = beforeChildren.find((node) => node.type === 'boardSection')
    expectDefined(beforeSection)
    beforeSection.items = [item.id]
    const before = Document.parse({
      ...structuredClone(empty),
      children: beforeChildren,
    })
    const afterChildren = structuredClone(before.children)
    const itemIndex = afterChildren.findIndex((node) => node.id === item.id)
    expect(itemIndex).toBeGreaterThanOrEqual(0)
    afterChildren.splice(itemIndex, 1)
    const afterSection = afterChildren.find((node) => node.type === 'boardSection')
    expectDefined(afterSection)
    afterSection.items = []
    const after = Document.parse({
      ...structuredClone(before),
      children: afterChildren,
    })
    const ops = diffDocuments(before, after)
    expect(ops.findIndex((op) => op.type === 'setMember')).toBeLessThan(ops.findIndex((op) => op.type === 'remove'))
    expect(rebaseOps(after, invertOps(ops))).toMatchObject({ document: before, conflicts: [] })
  })
})

test('fingerprints canonical parsed JSON independently of object key order', () => {
  const document = generatedDocument(2)
  const reordered = Document.parse(Object.fromEntries(Object.entries(document).reverse()))
  expect(fingerprintDocument(reordered)).toBe(fingerprintDocument(document))
  expect(fingerprintDocument(document)).toMatch(/^fnv1a64:[0-9a-f]{16}$/)
})

