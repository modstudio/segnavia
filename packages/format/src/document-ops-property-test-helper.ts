import { fingerprintDocument } from './document-fingerprint.ts'
import type { DocumentBatch, DocumentOp } from './document-op.ts'
import type { generatedDocument } from './document-op-test-helper.ts'
import { expectDefined } from './expect-defined.test-helper.ts'

export const PROPERTY_CASES = Array.from({ length: 200 }, (_, seed) => seed)

export function batch(document: ReturnType<typeof generatedDocument>, ops: DocumentOp[]): DocumentBatch {
  return { base: fingerprintDocument(document), ops }
}

export function firstNode(document: ReturnType<typeof generatedDocument>): ReturnType<typeof generatedDocument>['children'][number] {
  const node = document.children[0]
  expectDefined(node)
  return node
}
