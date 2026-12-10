import { GridCell } from './board.ts'
import { isRecord } from './closed-object.ts'
import type { Document as DocumentValue } from './document.ts'
import { requireParsedDocument } from './document-fingerprint.ts'
import { type DocumentLocation, DocumentOp } from './document-op.ts'
import { sameValue } from './document-op-equal.ts'
import {
  DOCUMENT_ROOT_FIELDS,
  DOCUMENT_STYLE_FIELDS,
  type OperationDocument as Doc,
  documentContainer,
  documentEntries,
  findDocumentNode,
  type OperationNode as Node,
  nodeModel,
} from './document-op-model.ts'

const entries = documentEntries
const locate = findDocumentNode
const container = (document: Doc, location: DocumentLocation): Node[] =>
  documentContainer(document, location, (reason) => {
    throw new Error(`diffDocuments refused: ${reason}; compare documents with valid operation parents to clear this refusal`)
  })

function isOperationDocument(value: unknown): value is Doc {
  return isRecord(value) && typeof value['id'] === 'string' && typeof value['kind'] === 'string' && Array.isArray(value['children'])
}

function operationDocument(value: unknown): Doc {
  if (!isOperationDocument(value)) {
    throw new Error('diffDocuments refused: a parsed document could not be represented as an operation document')
  }
  return value
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function isOperableNode(value: unknown): value is Extract<DocumentOp, { type: 'insert' }>['node'] {
  return isRecord(value) && typeof value['type'] === 'string'
}

function stripped(node: Node): Node {
  return node.children ? { ...structuredClone(node), children: [] } : structuredClone(node)
}

function insertMissing(working: Doc, target: Doc, known: ReadonlySet<string>, ops: DocumentOp[]): void {
  for (const entry of entries(target)) {
    if (known.has(entry.node.id)) continue
    const node = stripped(entry.node)
    const held = container(working, entry.parent)
    const index = held.length
    const inserted = structuredClone(node)
    if (!isOperableNode(inserted)) throw new Error(`diffDocuments refused: node "${entry.node.id}" cannot be inserted`)
    ops.push({ type: 'insert', parent: entry.parent, index, node: inserted })
    held.push(node)
  }
}

function reconcileOrder(working: Doc, target: Doc, targetIds: ReadonlySet<string>, ops: DocumentOp[]): void {
  const survivors = (location: DocumentLocation) => container(working, location).filter((peer) => targetIds.has(peer.id))
  for (const desired of entries(target)) {
    const current = locate(working, desired.node.id)
    if (!current) throw new Error(`diffDocuments refused: node "${desired.node.id}" could not be placed`)
    if (sameValue(current.parent, desired.parent)) {
      const currentRank = survivors(current.parent).indexOf(current.node)
      if (currentRank === desired.index) continue
    }
    const priorParent = current.parent
    const priorIndex = current.index
    container(working, priorParent).splice(priorIndex, 1)
    const peers = container(working, desired.parent)
    const rank = desired.index
    // Earlier target siblings under this parent are already placed at their ranks, so this is the previous sibling.
    const previous = rank === 0 ? undefined : survivors(desired.parent)[rank - 1]
    const index = previous === undefined ? 0 : peers.indexOf(previous) + 1
    ops.push({
      type: 'move',
      id: desired.node.id,
      parent: desired.parent,
      index,
      priorParent,
      priorIndex,
    })
    peers.splice(index, 0, current.node)
  }
}

function removeMissing(working: Doc, targetIds: ReadonlySet<string>, ops: DocumentOp[]): void {
  const missing = entries(working)
    .filter(({ node }) => !targetIds.has(node.id))
    .sort((left, right) => right.depth - left.depth)
  for (const candidate of missing) {
    const current = locate(working, candidate.node.id)
    if (!current) continue
    const prior = structuredClone(current.node)
    if (!isOperableNode(prior)) throw new Error(`diffDocuments refused: node "${current.node.id}" cannot be removed`)
    ops.push({ type: 'remove', id: current.node.id, prior, parent: current.parent, index: current.index })
    container(working, current.parent).splice(current.index, 1)
  }
}

function change(before: Record<string, unknown>, after: Record<string, unknown>, fields: Iterable<string>) {
  const values: Record<string, unknown> = {}
  const prior: Record<string, unknown> = {}
  const unset: string[] = []
  const priorAbsent: string[] = []
  for (const field of fields) {
    if (sameValue(before[field], after[field])) continue
    if (after[field] === undefined) unset.push(field)
    else values[field] = structuredClone(after[field])
    if (before[field] === undefined) priorAbsent.push(field)
    else prior[field] = structuredClone(before[field])
  }
  return { fields: values, unset, prior, priorAbsent }
}

function hasChange(value: ReturnType<typeof change>): boolean {
  return Object.keys(value.fields).length + value.unset.length > 0
}

function appendContentChanges(old: Node, node: Node, fields: ReadonlySet<string>, ops: DocumentOp[]): void {
  for (const field of fields) {
    if (sameValue(old[field], node[field])) continue
    ops.push({
      type: 'setContent',
      id: node.id,
      field,
      ...(node[field] === undefined ? { unset: true as const } : { content: structuredClone(node[field]) }),
      ...(old[field] === undefined ? { priorAbsent: true as const } : { prior: structuredClone(old[field]) }),
    })
  }
}

function removeBoardMembers(current: string[], desired: readonly string[], section: string, ops: DocumentOp[]): void {
  for (const item of [...current]) {
    if (desired.includes(item)) continue
    const at = current.indexOf(item)
    ops.push({ type: 'setMember', section, item, from: { after: at === 0 ? null : (current[at - 1] ?? null) }, to: null })
    current.splice(at, 1)
  }
}

function placeBoardMembers(current: string[], desired: readonly string[], section: string, ops: DocumentOp[]): void {
  for (let at = 0; at < desired.length; at += 1) {
    const item = desired[at]
    if (item === undefined) continue
    const desiredAfter = at === 0 ? null : (desired[at - 1] ?? null)
    const currentAt = current.indexOf(item)
    const actualAfter = currentAt < 0 ? null : currentAt === 0 ? null : (current[currentAt - 1] ?? null)
    if (currentAt >= 0 && actualAfter === desiredAfter) continue
    ops.push({ type: 'setMember', section, item, from: currentAt < 0 ? null : { after: actualAfter }, to: { after: desiredAfter } })
    if (currentAt >= 0) current.splice(currentAt, 1)
    current.splice(at, 0, item)
  }
}

function appendBoardSectionChanges(old: Node, node: Node, ops: DocumentOp[]): void {
  const current = stringList(old['items'])
  const desired = stringList(node['items'])
  removeBoardMembers(current, desired, node.id, ops)
  placeBoardMembers(current, desired, node.id, ops)
  const from = GridCell.array()
    .nullable()
    .parse(old['cells'] ?? null)
  const to = GridCell.array()
    .nullable()
    .parse(node['cells'] ?? null)
  if (!sameValue(from, to)) ops.push({ type: 'setCells', section: node.id, from: structuredClone(from), to: structuredClone(to) })
}

function setChanges(before: Doc, after: Doc, common: ReadonlySet<string>, ops: DocumentOp[]): void {
  const beforeById = new Map(entries(before).map(({ node }) => [node.id, node]))
  for (const { node } of entries(after)) {
    if (!common.has(node.id)) continue
    const old = beforeById.get(node.id)
    if (old === undefined) throw new Error(`diffDocuments refused: node "${node.id}" is absent from the first document`)
    const model = nodeModel(node.type)
    if (!model || old.type !== node.type)
      throw new Error(`diffDocuments refused: node "${node.id}" changed type; use a new id to clear this refusal`)
    appendContentChanges(old, node, model.content, ops)
    if (node.type === 'boardSection') appendBoardSectionChanges(old, node, ops)
    const held = change(old, node, model.settable)
    if (hasChange(held)) ops.push({ type: 'setFields', id: node.id, ...held })
  }
}

export function diffDocuments(left: DocumentValue, right: DocumentValue): DocumentOp[] {
  const before = operationDocument(structuredClone(requireParsedDocument(left, 'diffDocuments first document')))
  const after = operationDocument(structuredClone(requireParsedDocument(right, 'diffDocuments second document')))
  if (before.kind !== after.kind)
    throw new Error(
      `diffDocuments refused: document kinds ${before.kind} and ${after.kind} differ; compare documents of one kind to clear this refusal`,
    )
  if (before.id !== after.id)
    throw new Error(
      `diffDocuments refused: root ids "${before.id}" and "${after.id}" differ; compare documents that share a root id to clear this refusal`,
    )
  const beforeIds = new Set(entries(before).map(({ node }) => node.id))
  const afterIds = new Set(entries(after).map(({ node }) => node.id))
  const common = new Set([...beforeIds].filter((id) => afterIds.has(id)))
  const ops: DocumentOp[] = []
  const working = structuredClone(before)
  insertMissing(working, after, beforeIds, ops)
  reconcileOrder(working, after, afterIds, ops)
  const root = change(before, after, DOCUMENT_ROOT_FIELDS)
  if (hasChange(root)) ops.push({ type: 'setFields', id: before.id, ...root })
  setChanges(before, after, common, ops)
  removeMissing(working, afterIds, ops)
  const style = change(before.style ?? {}, after.style ?? {}, DOCUMENT_STYLE_FIELDS)
  if (hasChange(style)) ops.push({ type: 'setStyle', ...style })
  return ops
}
