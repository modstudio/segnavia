import { test } from 'bun:test'
import { fingerprintDocument } from './document-fingerprint.ts'
import type { DocumentBatch, DocumentOp } from './document-op.ts'
import type { generatedDocument } from './document-op-test-helper.ts'

const CASES = 200

export function property(name: string, body: (seed: number) => void): void {
  // vacuity-allow: every generated case executes assertions in the supplied property body
  test(name, () => {
    for (let seed = 0; seed < CASES; seed += 1) {
      try {
        body(seed)
      } catch (error) {
        throw new Error(`${name} failed with seed ${String(seed)}`, { cause: error })
      }
    }
  })
}

export function batch(document: ReturnType<typeof generatedDocument>, ops: DocumentOp[]): DocumentBatch {
  return { base: fingerprintDocument(document), ops }
}

export function firstNode(document: ReturnType<typeof generatedDocument>): ReturnType<typeof generatedDocument>['children'][number] {
  const node = document.children[0]
  if (node === undefined) throw new Error('test fixture has no first node')
  return node
}
