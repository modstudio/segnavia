import { expect, test } from 'bun:test'
import { deterministicNewId, documentHasId } from './deterministic-id.ts'

test('mints repeatable ids while skipping nested node and block ids', () => {
  const input = {
    id: 'document',
    children: [
      { id: 'document-1' },
      {
        body: {
          html: `<p data-segnavia-id="document-2">Two</p><p data-segnavia-id='document-4'>Four</p><p data-segnavia-id=document-5>Five</p>`,
        },
      },
    ],
  }
  const first = deterministicNewId(input)
  const second = deterministicNewId(input)

  expect([first(), first(), first(), first()]).toEqual(['document-3', 'document-6', 'document-7', 'document-8'])
  expect([second(), second(), second(), second()]).toEqual(['document-3', 'document-6', 'document-7', 'document-8'])
})

test('collects ids once when the helper is created', () => {
  const children: { id: string }[] = []
  const input = { id: 'document', children }
  const newId = deterministicNewId(input)
  input.children.push({ id: 'document-1' })

  expect(newId()).toBe('document-1')
  expect(newId()).toBe('document-2')
})

test('mints an independent sequence for each owner and keeps the root sequence ownerless', () => {
  const newId = deterministicNewId({ id: 'document' })

  expect([newId('s1'), newId(), newId('s1'), newId('s2'), newId()]).toEqual(['s1-1', 'document-1', 's1-2', 's2-1', 'document-2'])
})

test('skips taken ids from every owner sequence', () => {
  const newId = deterministicNewId({ id: 'document', children: [{ id: 's1-1' }, { body: { html: '<p data-segnavia-id="s2-2">Two</p>' } }] })

  expect([newId('s1'), newId('s2'), newId('s2')]).toEqual(['s1-2', 's2-1', 's2-3'])
})

test('skips case-insensitive block ids and plain HTML anchor ids', () => {
  const anchors = deterministicNewId({
    id: 'doc',
    children: [{ body: { html: '<h2>A</h2><h1 id="doc-1">B</h1>' } }],
  })
  const blocks = deterministicNewId({
    id: 'doc',
    children: [{ body: { html: '<p DATA-SEGNAVIA-ID="doc-1">A</p>' } }],
  })
  const other = deterministicNewId({
    id: 'doc',
    children: [{ body: { html: '<p data-id="doc-1">A</p>' } }],
  })

  expect(anchors()).toBe('doc-2')
  expect(blocks()).toBe('doc-2')
  expect(other()).toBe('doc-1')
})

test('refuses inputs without a non-empty document id and names the remedy', () => {
  const inputs = [undefined, null, 'document', [], {}, { id: '' }, { id: 1 }]
  for (const input of inputs) {
    expect(() => deterministicNewId(input)).toThrow(/needs the document's id.*give the document a non-empty id to clear this refusal/)
  }
})

test('recognizes only a non-empty string document id', () => {
  expect(documentHasId({ id: 'document' })).toBeTrue()
  for (const input of [undefined, null, 'document', [], {}, { id: '' }, { id: 1 }]) expect(documentHasId(input)).toBeFalse()
})
