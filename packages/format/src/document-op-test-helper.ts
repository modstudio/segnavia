import { includes, isRecord } from './closed-object.ts'
import { Document, type Document as DocumentValue, definitionCollections } from './document.ts'
import { DOCUMENT_NODE_MODEL, type DocumentNodeType, documentEntries, nodeModel, type OperationDocument } from './document-op-model.ts'
import { DOCUMENT_KINDS, DOCUMENT_PROFILES, type DocumentKind } from './document-profile.ts'

export const HEBREW = 'בְּרֵאשִׁ֖ית בָּרָ֣א'

function random(seed: number): { int: (limit: number) => number } {
  let state = (seed ^ 0x9e3779b9) >>> 0
  return {
    int(limit) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state % limit
    },
  }
}

type Sample = (seed: number) => Record<string, unknown>
export const DOCUMENT_NODE_SAMPLES: Record<DocumentNodeType, Sample> = {
  division: (seed) => ({
    type: 'division',
    id: `division-${seed}`,
    name: 'body',
    children: [{ type: 'flow', id: `division-flow-${seed}`, title: 'Flow', html: HEBREW }],
  }),
  part: (seed) => ({
    type: 'part',
    id: `part-${seed}`,
    name: 'part',
    children: [{ type: 'flow', id: `part-flow-${seed}`, title: 'Flow', html: HEBREW }],
  }),
  section: (seed) => ({
    type: 'section',
    id: `section-${seed}`,
    title: 'Section',
    children: [{ type: 'flow', id: `section-flow-${seed}`, html: HEBREW }],
  }),
  flow: (seed) => ({ type: 'flow', id: `flow-${seed}`, title: 'Flow', html: HEBREW }),
  page: (seed) => ({ type: 'page', id: `page-${seed}`, body: { html: HEBREW } }),
  slide: (seed) => ({ type: 'slide', id: `slide-${seed}`, content: { kind: 'html', html: HEBREW }, notes: HEBREW }),
  placed: (seed) => ({ type: 'placed', id: `placed-${seed}`, kind: 'page', address: 'asset' }),
  contents: (seed) => ({ type: 'contents', id: `contents-${seed}`, title: 'Contents' }),
  record: (seed) => ({ type: 'record', id: `record-${seed}`, template: 'body', values: { name: HEBREW } }),
  item: (seed) => ({ type: 'item', id: `item-${seed}`, kind: 'page', address: 'asset', x: 0, y: 0, width: 10 }),
  label: (seed) => ({ type: 'label', id: `label-${seed}`, text: HEBREW, x: 1, y: 2 }),
  boardSection: (seed) => ({
    type: 'boardSection',
    id: `board-section-${seed}`,
    title: 'Section',
    rectangle: { x: 0, y: 0, width: 20, height: 20 },
    items: [],
  }),
  parentPage: (seed) => ({
    type: 'parentPage',
    id: `parent-${seed}`,
    name: 'body',
    geometry: {},
    regions: { side: { edge: 'inlineEnd', html: HEBREW } },
  }),
  template: (seed) => ({ type: 'template', id: `template-${seed}`, name: 'body', html: HEBREW }),
  noteSeries: (seed) => ({ type: 'noteSeries', id: `notes-${seed}`, name: `notes-${seed}`, placement: 'book', numbering: 'book' }),
  variable: (seed) => ({ type: 'variable', id: `variable-${seed}`, name: 'folio', kind: 'folio' }),
  headTemplate: (seed) => ({ type: 'headTemplate', id: `head-template-${seed}`, name: `head-${seed}`, parts: [{ variable: 'folio' }] }),
  condition: (seed) => ({ type: 'condition', id: `condition-${seed}`, name: 'edition' }),
  edition: (seed) => ({ type: 'edition', id: `edition-${seed}`, name: 'teacher', conditions: [] }),
}

function isDocumentNodeType(type: string): type is DocumentNodeType {
  return Object.hasOwn(DOCUMENT_NODE_SAMPLES, type)
}

function base(kind: DocumentKind, seed: number): Record<string, unknown> {
  const common = { type: 'document', id: kind === 'page' ? `page-document-${seed}` : `${kind}-${seed}`, kind }
  if (kind === 'book')
    return {
      ...common,
      title: 'Book',
      mode: 'paginated',
      page: { paper: 'a5', margin: { blockStart: 12, blockEnd: 12, inlineStart: 12, inlineEnd: 12 } },
      style: { css: 'body{}' },
      children: [
        {
          type: 'part',
          id: `part-a-${seed}`,
          name: 'a',
          title: 'Part',
          html: HEBREW,
          children: [
            { type: 'section', id: `section-a-${seed}`, title: 'A', children: [{ type: 'flow', id: `flow-a-${seed}`, html: HEBREW }] },
          ],
        },
        {
          type: 'part',
          id: `part-b-${seed}`,
          name: 'b',
          children: [
            { type: 'section', id: `section-b-${seed}`, title: 'B', children: [{ type: 'flow', id: `flow-b-${seed}`, html: HEBREW }] },
          ],
        },
      ],
      parentPages: [
        {
          type: 'parentPage',
          id: `base-parent-${seed}`,
          name: 'body',
          geometry: {},
          regions: { head: { edge: 'blockStart', html: HEBREW } },
        },
      ],
      templates: [
        {
          type: 'template',
          id: `base-template-${seed}`,
          name: 'body',
          html: HEBREW,
          slots: [{ key: 'name', label: 'Name', type: 'text' }],
        },
      ],
      noteSeries: [{ type: 'noteSeries', id: `base-notes-${seed}`, name: 'notes', placement: 'book', numbering: 'book' }],
    }
  if (kind === 'deck')
    return { ...common, title: 'Deck', children: [DOCUMENT_NODE_SAMPLES.slide(seed), DOCUMENT_NODE_SAMPLES.slide(seed + 10_000)] }
  if (kind === 'page') return { ...common, style: { fonts: {} }, children: [DOCUMENT_NODE_SAMPLES.page(seed)] }
  if (kind === 'printed')
    return {
      ...common,
      print: { paper: 'a4' },
      parentRules: [{ parent: 'body' }],
      style: { fonts: {} },
      parentPages: [
        {
          type: 'parentPage',
          id: `printed-parent-${seed}`,
          name: 'body',
          geometry: {},
          regions: { foot: { edge: 'blockEnd', html: HEBREW } },
        },
      ],
      children: [DOCUMENT_NODE_SAMPLES.page(seed)],
    }
  return {
    ...common,
    title: 'Board',
    settings: { dir: 'rtl' },
    children: [
      DOCUMENT_NODE_SAMPLES.item(seed),
      DOCUMENT_NODE_SAMPLES.label(seed),
      DOCUMENT_NODE_SAMPLES.label(seed + 10_000),
      DOCUMENT_NODE_SAMPLES.boardSection(seed),
    ],
  }
}

function childForKind(type: DocumentNodeType, kind: DocumentKind, seed: number): Record<string, unknown> {
  const sample = DOCUMENT_NODE_SAMPLES[type](seed)
  if (kind === 'book' && type === 'page') return { type: 'section', id: `page-section-${seed}`, title: 'Pages', children: [sample] }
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
  candidate['editions'] = [{ type: 'edition', id: `condition-edition-${seed}`, name: 'default', conditions: ['edition'] }]
  candidate['defaultEdition'] = 'default'
}

function candidateDocument(type: DocumentNodeType, kind: DocumentKind, seed: number): Record<string, unknown> | undefined {
  const profile = DOCUMENT_PROFILES[kind]
  const candidate = base(kind, seed)
  const collection = nodeModel(type)?.collection
  if (collection !== undefined && includes(profile.definitions, collection)) {
    setDefinitionSample(candidate, collection, type, seed)
    return candidate
  }
  if (collection !== undefined || !includes(profile.children, type)) return undefined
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
  return Document.parse(base(kind, seed))
}

function nodes(document: DocumentValue) {
  const isOperationDocument = (value: unknown): value is OperationDocument => {
    if (!isRecord(value) || typeof value['id'] !== 'string' || typeof value['kind'] !== 'string') return false
    const children = value['children']
    return (
      Array.isArray(children) &&
      children.every((node) => isRecord(node) && typeof node['id'] === 'string' && typeof node['type'] === 'string')
    )
  }
  const input: unknown = document
  if (!isOperationDocument(input)) throw new Error('a generated document is not operable')
  return documentEntries(input).map(({ node }) => node)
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
      copy[key] = `${copy[key]}${HEBREW}`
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
  const choices = nodes(edited).flatMap((node) =>
    [...(nodeModel(node.type)?.content ?? [])].flatMap((field) => (node[field] === undefined ? [] : [{ node, field }])),
  )
  for (let offset = 0; offset < choices.length; offset += 1) {
    const held = choices[(seed + offset) % choices.length]
    if (!held) continue
    if (!remove) {
      held.node[held.field] = mutateContent(held.node[held.field])
      return true
    }
    const prior = held.node[held.field]
    delete held.node[held.field]
    if (Document.safeParse(edited).success) return true
    held.node[held.field] = prior
  }
  return false
}

function structuralEdit(edited: DocumentValue, seed: number, remove: boolean): boolean {
  for (const node of nodes(edited)) {
    for (const field of nodeModel(node.type)?.settable ?? []) {
      if (node[field] === undefined || typeof node[field] !== 'string') continue
      const prior = node[field]
      if (remove) delete node[field]
      else node[field] = `${prior}${HEBREW}`
      if (Document.safeParse(edited).success) return true
      node[field] = prior
    }
  }
  const title = edited.title
  if (remove && title === undefined) return false
  if (remove) delete edited.title
  else edited.title = `${title ?? ''}${HEBREW}${seed}`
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

type IdentifiedNodes = DocumentValue['children']

function insertBookStructure(held: IdentifiedNodes, seed: number): boolean {
  const sample = generatedDocumentOfKind('book', seed + 20_000).children[0]
  if (sample?.type !== 'part') return false
  held.push({ ...sample, id: `part-${String(seed + 20_000)}`, name: 'part', children: [] })
  return true
}

function removeBookStructure(held: IdentifiedNodes): boolean {
  if (held.length < 2) return false
  const index = held.findIndex((node) => 'children' in node && Array.isArray(node.children) && node.children.length > 0)
  if (index >= 0) held.splice(index, 1)
  return index >= 0
}

function reorderBookStructure(held: IdentifiedNodes): boolean {
  if (held.length <= 1) return false
  const first = held[0]
  const second = held[1]
  if (first === undefined || second === undefined) return false
  held.splice(0, 2, second, first)
  return true
}

function moveAcrossBookStructure(held: IdentifiedNodes, seed: number): boolean {
  const source = held.find((node) => node.type === 'part')
  if (!source || !('children' in source) || source.children.length < 2) return false
  const parent = generatedDocumentOfKind('book', seed + 30_000).children.find((node) => node.type === 'part')
  if (parent === undefined || !('children' in parent)) return false
  const child = source.children.shift()
  if (child === undefined) return false
  held.push({ ...parent, id: `part-${String(seed + 30_000)}`, name: 'part', children: [child] })
  return true
}

function bookStructureEdit(edited: DocumentValue, mode: 'insert' | 'remove' | 'within' | 'across', seed: number): boolean {
  if (edited.kind !== 'book') return false
  const root = edited.children
  const firstRoot = root[0]
  const held = firstRoot?.type === 'division' && root.every((node) => node.type === 'division') ? firstRoot.children : root
  if (mode === 'insert') return insertBookStructure(held, seed)
  if (mode === 'remove') return removeBookStructure(held)
  if (mode === 'within') return reorderBookStructure(held)
  return moveAcrossBookStructure(held, seed)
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
    (action === 3 && bookStructureEdit(edited, 'insert', seed)) ||
    (action === 4 && bookStructureEdit(edited, 'remove', seed)) ||
    (action === 5 && bookStructureEdit(edited, 'within', seed)) ||
    (action === 6 && bookStructureEdit(edited, 'across', seed)) ||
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
