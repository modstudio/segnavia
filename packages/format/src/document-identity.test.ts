import { expect, test } from 'bun:test'
import { withCrypto } from './crypto-test-helper.ts'
import { Document } from './document.ts'
import { DocumentIdRefusedError, defaultNewId } from './document-identity.ts'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function sequentialRandomValues() {
  let next = 0
  return <T extends ArrayBufferView | null>(array: T): T => {
    if (array instanceof Uint8Array) for (let index = 0; index < array.length; index += 1) array[index] = next++
    return array
  }
}

test('uses randomUUID when the secure-context source is present', async () => {
  let calls = 0
  const crypto = {
    randomUUID: () => {
      calls += 1
      return '00000000-0000-4000-8000-000000000001' as const
    },
  }
  expect(await withCrypto(crypto, defaultNewId)).toBe('00000000-0000-4000-8000-000000000001')
  expect(calls).toBe(1)
})

test('builds distinct version 4 UUIDs with getRandomValues outside a secure context', async () => {
  const crypto = { getRandomValues: sequentialRandomValues() }
  const [first, second] = await withCrypto(crypto, () => [defaultNewId(), defaultNewId()])
  expect(first).toMatch(UUID_V4)
  expect(second).toMatch(UUID_V4)
  expect(second).not.toBe(first)
})

test('parses missing document ids without randomUUID', async () => {
  const original = globalThis.crypto
  const crypto = { getRandomValues: original.getRandomValues.bind(original) }
  const parsed = await withCrypto(crypto, () =>
    Document.parse({ type: 'document', kind: 'page', children: [{ type: 'page', body: { html: '<p>Body</p>' } }] }),
  )
  expect(parsed.id).toMatch(UUID_V4)
  expect(parsed.children[0]?.id).toMatch(UUID_V4)
})

test('names the newId remedy when no cryptographic id source exists', async () => {
  expect(async () => {
    await withCrypto(undefined, defaultNewId)
  }).toThrow(/crypto\.randomUUID.*crypto\.getRandomValues.*pass newId to clear this refusal/)
})

function caught(work: () => unknown): unknown {
  try {
    work()
  } catch (error) {
    return error
  }
  throw new Error('expected work to throw')
}

test('duplicate and unminted ids are structured refusals', () => {
  const duplicate = caught(() =>
    Document.parse(
      {
        type: 'document',
        kind: 'book',
        id: 'document',
        title: 'Book',
        mode: 'continuous',
        children: [{ type: 'section', id: 'same', title: 'Section', children: [{ type: 'flow', id: 'same', html: '' }] }],
      },
      { newId: () => 'minted' },
    ),
  )
  expect(duplicate instanceof DocumentIdRefusedError).toBe(true)
  expect(duplicate).toMatchObject({ code: 'duplicate-id', subject: 'same' })

  const unminted = caught(() =>
    Document.parse({ type: 'document', kind: 'page', children: [{ type: 'page', body: { html: '' } }] }, { newId: () => '' }),
  )
  expect(unminted instanceof DocumentIdRefusedError).toBe(true)
  expect(unminted).toMatchObject({ code: 'unminted-id', subject: 'document at document' })
})
