import { bytesToHex } from './bytes-to-hex.ts'
import type { DivisionNode, DocumentNode, PartNode, RecordNode, SectionNode } from './document-nodes.ts'
import { Refusal } from './refusal.ts'

export class DocumentIdRefusedError extends Refusal {
  override name = 'DocumentIdRefusedError'

  constructor(code: 'duplicate-id' | 'unminted-id', subject: string, message: string) {
    super(code, message, { subject })
  }
}

export type NewId = (owner?: string) => string

export interface DocumentParseOptions {
  newId?: NewId | undefined
}

export const defaultNewId = (): string => {
  const runtimeCrypto: unknown = Reflect.get(globalThis, 'crypto')
  if (runtimeCrypto !== null && typeof runtimeCrypto === 'object') {
    const randomUUID: unknown = Reflect.get(runtimeCrypto, 'randomUUID')
    if (typeof randomUUID === 'function') return globalThis.crypto.randomUUID()
    const getRandomValues: unknown = Reflect.get(runtimeCrypto, 'getRandomValues')
    if (typeof getRandomValues === 'function') {
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
      bytes[6] = 0x40 | ((bytes[6] ?? 0) & 0x0f)
      bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f)
      const hex = bytesToHex(bytes)
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    }
  }
  throw new Error('crypto.randomUUID and crypto.getRandomValues are unavailable; pass newId to clear this refusal')
}

type IdentifiedLeaf =
  Exclude<DocumentNode, DivisionNode | PartNode | RecordNode | SectionNode> extends infer N
    ? N extends DocumentNode
      ? Omit<N, 'id'> & { id: string }
      : never
    : never

interface IdentifiedDivisionNode extends Omit<DivisionNode, 'id' | 'children'> {
  id: string
  children: IdentifiedNode[]
}

interface IdentifiedPartNode extends Omit<PartNode, 'id' | 'children'> {
  id: string
  children: IdentifiedNode[]
}

interface IdentifiedSectionNode extends Omit<SectionNode, 'id' | 'children'> {
  id: string
  children: IdentifiedNode[]
}

type IdentifiedRecordNode = Omit<RecordNode, 'id' | 'children'> & { id: string; children?: IdentifiedNode[] }

export type IdentifiedNode = IdentifiedLeaf | IdentifiedDivisionNode | IdentifiedPartNode | IdentifiedSectionNode | IdentifiedRecordNode

interface DefinitionNode {
  type: string
  id?: string | undefined
  name?: string | undefined
}

interface IdentifiableNode {
  type: string
  id?: string | undefined
  name?: string | undefined
}

interface DocumentIdentityInput {
  type: 'document'
  id?: string | undefined
  children: DocumentNode[]
  parentPages: DefinitionNode[]
  templates: DefinitionNode[]
  noteSeries: DefinitionNode[]
  variables: DefinitionNode[]
  headTemplates: DefinitionNode[]
  conditions: DefinitionNode[]
  editions: DefinitionNode[]
}

export type IdentifiedDocument<
  T extends {
    id?: string | undefined
    children: DocumentNode[]
    parentPages: DefinitionNode[]
    templates: DefinitionNode[]
    noteSeries: DefinitionNode[]
    variables: DefinitionNode[]
    headTemplates: DefinitionNode[]
    conditions: DefinitionNode[]
    editions: DefinitionNode[]
  },
> = Omit<T, 'id' | 'children' | 'parentPages' | 'templates' | 'noteSeries' | 'variables' | 'headTemplates' | 'conditions' | 'editions'> & {
  id: string
  children: IdentifiedNode[]
  parentPages: (T['parentPages'][number] & { id: string })[]
  templates: (T['templates'][number] & { id: string })[]
  noteSeries: (T['noteSeries'][number] & { id: string })[]
  variables: (T['variables'][number] & { id: string })[]
  headTemplates: (T['headTemplates'][number] & { id: string })[]
  conditions: (T['conditions'][number] & { id: string })[]
  editions: (T['editions'][number] & { id: string })[]
}

function describe(node: { type: string; name?: string | undefined }, path: string): string {
  return `${node.type}${node.name ? ` "${node.name}"` : ''} at ${path}`
}

function isIdentifiedWithoutChildren(node: DocumentNode & { id: string }): node is IdentifiedNode {
  return !('children' in node) || node.children === undefined
}

export function identifyDocument<T extends DocumentIdentityInput>(document: T, options: DocumentParseOptions = {}): IdentifiedDocument<T> {
  const newId = options.newId ?? defaultNewId
  const seen = new Map<string, string>()
  const claim = <N extends IdentifiableNode>(node: N, path: string): N & { id: string } => {
    const id = node.id ?? newId()
    if (!id) {
      const subject = describe(node, path)
      throw new DocumentIdRefusedError(
        'unminted-id',
        subject,
        `${subject} could not mint an id; return a non-empty id from newId to clear this refusal`,
      )
    }
    const first = seen.get(id)
    if (first) {
      throw new DocumentIdRefusedError(
        'duplicate-id',
        id,
        `id "${id}" is shared by ${first} and ${describe(node, path)}; change or remove one id to clear this refusal`,
      )
    }
    seen.set(id, describe(node, path))
    return { ...node, id }
  }
  const nodes = (values: DocumentNode[], path: string): IdentifiedNode[] =>
    values.map((value, index) => {
      const identified = claim(value, `${path}[${String(index)}]`)
      if ('children' in identified && identified.children !== undefined) {
        return { ...identified, children: nodes(identified.children, `${path}[${String(index)}].children`) }
      }
      if (!isIdentifiedWithoutChildren(identified)) throw new Error('an identified leaf unexpectedly has children')
      return identified
    })
  const definitions = <N extends DefinitionNode>(values: N[], path: string): (N & { id: string })[] =>
    values.map((value, index) => claim(value, `${path}[${String(index)}]`))
  const root = claim(document, 'document')
  return {
    ...root,
    children: nodes(document.children, 'children'),
    parentPages: definitions(document.parentPages, 'parentPages'),
    templates: definitions(document.templates, 'templates'),
    noteSeries: definitions(document.noteSeries, 'noteSeries'),
    variables: definitions(document.variables, 'variables'),
    headTemplates: definitions(document.headTemplates, 'headTemplates'),
    conditions: definitions(document.conditions, 'conditions'),
    editions: definitions(document.editions, 'editions'),
  }
}
