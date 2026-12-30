import type { Document, DocumentShapeValue } from './document.ts'
import { walkDocumentNodes } from './document-node-refinement.ts'

export const openerVariable = { name: 'kavana', kind: 'text', from: 'kavana', pick: 'first' } as const

export function hasOpenerKavana(entry: { opener?: { kavana?: string | undefined } | undefined }): boolean {
  return Boolean(entry.opener?.kavana)
}

// Edition filtering can remove the only value while retaining a head template that uses it.
const retained = Symbol('opener variable')
interface Projection {
  [retained]?: boolean
}

export function retainsOpenerVariable(document: DocumentShapeValue & Projection): boolean {
  return document[retained] === true
}

export function retainOpenerVariable(document: Document, projection: Document): Document {
  if (document.kind !== 'book') return projection
  let present = retainsOpenerVariable(document)
  walkDocumentNodes(document.children, (node) => {
    if (node.type === 'section' && hasOpenerKavana(node)) present = true
  })
  const result: Document & Projection = { ...projection, [retained]: true }
  return present ? result : projection
}
