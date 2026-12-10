import { includes, isRecord, withoutFields } from './closed-object.ts'
import { Document, type Document as DocumentValue, definitionCollections } from './document.ts'
import { bookStructureEdit } from './document-op-book-edit-test-helper.ts'
import {
  DOCUMENT_NODE_MODEL,
  type DocumentEntry,
  type DocumentNodeType,
  documentContainer,
  documentEntries,
  nodeModel,
  type OperationDocument,
  type OperationNode,
} from './document-op-model.ts'
import { DOCUMENT_KINDS, DOCUMENT_PROFILES, type DocumentKind } from './document-profile.ts'
import { baseDocument, DOCUMENT_NODE_SAMPLES, HEBREW } from './document-sample-test-helper.ts'

export { DOCUMENT_NODE_SAMPLES, HEBREW } from './document-sample-test-helper.ts'

function random(seed: number): { int: (limit: number) => number } {
  let state = (seed ^ 0x9e3779b9) >>> 0
  return {
    int(limit) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state % limit
    },
  }
}

function isDocumentNodeType(type: string): type is DocumentNodeType {
  return Object.hasOwn(DOCUMENT_NODE_SAMPLES, type)
}

function childForKind(type: DocumentNodeType, kind: DocumentKind, seed: number): Record<string, unknown> {
  const sample = DOCUMENT_NODE_SAMPLES[type](seed)
  if (kind === 'book' && type === 'page') return { type: 'section', id: `page-section-${String(seed)}`, title: 'Pages', children: [sample] }
  return sample
}

function setDefinitionSample(
  candidate: Record<string, unknown>,
  collection: Exclude<NonNullable<ReturnType<typeof nodeModel>>['collection'], undefined>,
  type: DocumentNodeType,
  seed: number,
): void {
  candidate[collection] = [DOCUMENT_NODE_SAMPLES[type](seed)]
  if (collection !== 'conditions') return
  candidate['editions'] = [{ type: 'edition', id: `condition-edition-${String(seed)}`, name: 'default', conditions: ['edition'] }]
  candidate['defaultEdition'] = 'default'
}

function candidateDocument(type: DocumentNodeType, kind: DocumentKind, seed: number): Record<string, unknown> | undefined {
  const profile = DOCUMENT_PROFILES[kind]
  const candidate = baseDocument(kind, seed)
  const collection = nodeModel(type)?.collection
  if (collection !== undefined && includes(profile.definitions, collection)) {
    setDefinitionSample(candidate, collection, type, seed)
    return candidate
  }
  if (!includes(profile.children, type)) return undefined
  candidate['children'] =
    kind === 'book' && type === 'contents'
      ? [
          { type: 'division', name: 'front', children: [DOCUMENT_NODE_SAMPLES.contents(seed)] },
          { type: 'division', name: 'body', children: [DOCUMENT_NODE_SAMPLES.flow(seed + 1)] },
        ]
      : [childForKind(type, kind, seed)]
  return candidate
}

export function generatedCandidateDocuments(seed: number): DocumentValue[] {
  const candidates = Object.keys(DOCUMENT_NODE_MODEL).flatMap((type) => {
    if (!isDocumentNodeType(type)) return []
    return DOCUMENT_KINDS.flatMap((kind) => {
      const candidate = candidateDocument(type, kind, seed)
      return candidate === undefined ? [] : [candidate]
    })
  })
  return candidates.flatMap((candidate) => {
    const result = Document.safeParse(candidate)
    return result.success ? [result.data] : []
  })
}

export function generatedDocument(seed: number): DocumentValue {
  const candidates = generatedCandidateDocuments(seed)
  const kinds: DocumentKind[] = ['book', 'deck', 'page', 'printed', 'board']
  const kind = kinds[seed % kinds.length]
  const matching = candidates.filter((candidate) => candidate.kind === kind)
  const selected = matching[random(seed).int(matching.length)]
  if (selected === undefined) throw new Error(`no generated ${String(kind)} document is available`)
  return selected
}

export function generatedDocumentOfKind(kind: DocumentKind, seed: number): DocumentValue {
  return Document.parse(baseDocument(kind, seed))
}

function operationDocument(document: DocumentValue): OperationDocument {
  const isOperationNode = (node: unknown): node is OperationNode =>
    isRecord(node) && typeof node['id'] === 'string' && typeof node['type'] === 'string'
  const input: unknown = document
  if (
    !isRecord(input) ||
    typeof input['id'] !== 'string' ||
    typeof input['kind'] !== 'string' ||
    !Array.isArray(input['children']) ||
    !input['children'].every(isOperationNode)
  ) {
    throw new Error('a generated document is not operable')
  }
  return { ...input, id: input['id'], kind: input['kind'], children: input['children'] }
}

function nodeEntries(document: DocumentValue): DocumentEntry[] {
  return documentEntries(operationDocument(document))
}

function nodes(document: DocumentValue): OperationNode[] {
  return nodeEntries(document).map(({ node }) => node)
}

function nodeWithoutField(node: OperationNode, field: string): OperationNode {
  return { ...withoutFields(node, [field]), id: node.id, type: node.type }
}

function replaceEntry(document: OperationDocument, entry: DocumentEntry, node: OperationNode): void {
  const container = documentContainer(document, entry.parent, (reason) => {
    throw new Error(reason)
  })
  container[entry.index] = node
}

function mutateContent(value: unknown): unknown {
  if (typeof value === 'string') return `${value}${HEBREW}`
  if (Array.isArray(value)) {
    if (value.length === 0) throw new Error(`cannot edit content shape ${JSON.stringify(value)}`)
    const copy = structuredClone(value)
    copy[0] = mutateContent(copy[0])
    return copy
  }
  if (isRecord(value)) {
    const copy = structuredClone(value)
    const key = Object.keys(copy).find(
      (candidate) => !['kind', 'type', 'id', 'edge'].includes(candidate) && typeof copy[candidate] === 'string',
    )
    if (key) {
      copy[key] = `${String(copy[key])}${HEBREW}`
      return copy
    }
    const nested = Object.keys(copy).find((candidate) => copy[candidate] && typeof copy[candidate] === 'object')
    if (nested) {
      copy[nested] = mutateContent(copy[nested])
      return copy
    }
  }
  throw new Error(`cannot edit content shape ${JSON.stringify(value)}`)
}

function contentEdit(edited: DocumentValue, seed: number, remove: boolean): boolean {
  const document = operationDocument(edited)
  const choices = documentEntries(document).flatMap((entry) =>
    [...(nodeModel(entry.node.type)?.content ?? [])].flatMap((field) => (entry.node[field] === undefined ? [] : [{ entry, field }])),
  )
  for (let offset = 0; offset < choices.length; offset += 1) {
    const held = choices[(seed + offset) % choices.length]
    if (!held) continue
    if (!remove) {
      held.entry.node[held.field] = mutateContent(held.entry.node[held.field])
      return true
    }
    replaceEntry(document, held.entry, nodeWithoutField(held.entry.node, held.field))
    if (Document.safeParse(edited).success) return true
    replaceEntry(document, held.entry, held.entry.node)
  }
  return false
}

function structuralFieldEdit(document: OperationDocument, entry: DocumentEntry, field: string, remove: boolean): boolean {
  const prior = entry.node[field]
  if (typeof prior !== 'string') return false
  replaceEntry(document, entry, remove ? nodeWithoutField(entry.node, field) : { ...entry.node, [field]: `${prior}${HEBREW}` })
  if (Document.safeParse(document).success) return true
  replaceEntry(document, entry, entry.node)
  return false
}

function structuralEdit(edited: DocumentValue, seed: number, remove: boolean): boolean {
  const document = operationDocument(edited)
  for (const entry of documentEntries(document)) {
    for (const field of nodeModel(entry.node.type)?.settable ?? []) {
      if (structuralFieldEdit(document, entry, field, remove)) return true
    }
  }
  const title = edited.title
  if (remove && title === undefined) return false
  if (remove) delete edited.title
  else edited.title = `${title ?? ''}${HEBREW}${String(seed)}`
  if (Document.safeParse(edited).success) return true
  edited.title = title
  return false
}

function styleEdit(edited: DocumentValue, remove: boolean): boolean {
  if (edited.kind === 'book') {
    if (remove) edited.style = undefined
    else edited.style = { ...edited.style, css: `${edited.style?.css ?? ''}${HEBREW}` }
    return true
  }
  if (edited.kind === 'page' || edited.kind === 'printed') {
    if (edited.style) edited.style = undefined
    else edited.style = { fonts: {} }
    return true
  }
  return false
}

function definitionEdit(edited: DocumentValue, seed: number): boolean {
  if (edited.kind !== 'book') return false
  if (seed % 2 === 0) {
    const sample = generatedDocumentOfKind('book', seed + 40_000).noteSeries[0]
    if (sample === undefined) return false
    const id = `notes-${String(seed + 40_000)}`
    edited.noteSeries.push({ ...sample, id, name: id })
  } else {
    if (edited.noteSeries.length === 0) return false
    edited.noteSeries.pop()
  }
  return true
}

export function randomEdit(document: DocumentValue, seed: number): DocumentValue {
  const edited = Document.parse(structuredClone(document))
  const remove = Math.floor(seed / 9) % 2 === 1
  const action = seed % 9
  const changed =
    (action === 0 && contentEdit(edited, seed, remove)) ||
    (action === 1 && structuralEdit(edited, seed, remove)) ||
    (action === 2 && styleEdit(edited, remove)) ||
    (action === 3 && bookStructureEdit(edited, 'insert', seed, (sampleSeed) => generatedDocumentOfKind('book', sampleSeed))) ||
    (action === 4 && bookStructureEdit(edited, 'remove', seed, (sampleSeed) => generatedDocumentOfKind('book', sampleSeed))) ||
    (action === 5 && bookStructureEdit(edited, 'within', seed, (sampleSeed) => generatedDocumentOfKind('book', sampleSeed))) ||
    (action === 6 && bookStructureEdit(edited, 'across', seed, (sampleSeed) => generatedDocumentOfKind('book', sampleSeed))) ||
    (action === 7 && definitionEdit(edited, seed)) ||
    (action === 8 && contentEdit(edited, seed, false))
  if (!changed && !contentEdit(edited, seed, false) && !structuralEdit(edited, seed, false))
    throw new Error(`seed ${String(seed)} produced no valid edit`)
  return Document.parse(edited)
}

export function sampledNodeTypes(document: DocumentValue): Set<string> {
  return new Set(nodes(document).map((node) => node.type))
}

export const sampledCollections = definitionCollections
