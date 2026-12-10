import type { JSONContent } from '@tiptap/core'
import type { MarkdownManager } from '@tiptap/markdown'
import { Node } from '@tiptap/pm/model'
import { richMarkdownManager, richSchema, scopedRichMarkdownManager } from './markdown-rich-extensions.ts'
import { isLockedToken, isSilentToken, lockedFenceLabel, lockedNode, type MarkedToken } from './markdown-rich-locked.ts'
import { normalizeReferenceLabel } from './markdown-rich-raw-inline.ts'
import { asJson, type RichDocumentNode, serializeRichNodes } from './markdown-rich-serialize.ts'

export { chooseBracketEscapes } from './markdown-rich-serialize.ts'

interface Json {
  type: string
  text?: string | undefined
  attrs?: Record<string, unknown> | undefined
  marks?: JsonMark[] | undefined
  content?: Json[] | undefined
}
interface JsonMark extends Json {
  type: string
}

export type { RichDocumentNode } from './markdown-rich-serialize.ts'

interface Block {
  raw: string
  sep: string
  nodes: Json[]
  keys: string[]
}
type Split = { editable: string; retained: string } | undefined
interface CachedOriginal {
  original: string
  fencesKey: string
  bodyTransform: DocumentBodyTransform | undefined
  split: Split
  blocks: Block[]
  nodes: Json[]
  keys: string[]
  indicesByFirstKey: Map<string, number[]>
  definitionLabels: Set<string>
}
export interface DocumentBodyTransform {
  split: (source: string) => { editable: string; retained: string }
  join: (editable: string, retained: string) => string
}
export interface RichDocumentOptions {
  bodyTransform?: DocumentBodyTransform | undefined
  lockedFences?: Record<string, string> | undefined
}

let cachedOriginal: CachedOriginal | undefined
const objectKeys = new WeakMap<object, string>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}
interface CanonicalRecord {
  type: string
  text?: string | undefined
  attrs?: Record<string, unknown> | undefined
  marks?: unknown[] | undefined
  content?: unknown[] | undefined
}
function recordValue(record: object, name: string): unknown {
  return Object.entries(record).find(([key]) => key === name)?.[1]
}
function isJson(value: unknown): value is Json {
  return isRecord(value) && typeof recordValue(value, 'type') === 'string'
}
function jsonNodes(value: unknown): Json[] {
  return Array.isArray(value) ? value.filter(isJson) : []
}
function isJsonMark(value: unknown): value is JsonMark {
  return isJson(value)
}
function jsonMarks(value: unknown): JsonMark[] {
  return Array.isArray(value) ? value.filter(isJsonMark) : []
}
function richDocumentNode(value: Json): RichDocumentNode
function richDocumentNode(value: Json): unknown {
  return value
}
function jsonContentNode(value: Json): JSONContent
function jsonContentNode(value: Json): unknown {
  return value
}
function markedTokens(value: unknown): MarkedToken[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): MarkedToken[] => {
    if (!isRecord(item)) return []
    const type = recordValue(item, 'type')
    const raw = recordValue(item, 'raw')
    if (typeof type !== 'string' || typeof raw !== 'string') return []
    const langValue = recordValue(item, 'lang')
    const depthValue = recordValue(item, 'depth')
    const lang = typeof langValue === 'string' ? langValue : undefined
    const depth = typeof depthValue === 'number' ? depthValue : undefined
    return [{ type, raw, lang, depth }]
  })
}
function keptAttrs(attrs: Record<string, unknown>): Record<string, unknown> | undefined {
  const kept = Object.fromEntries(
    Object.entries(attrs).filter(([, value]) => value !== null && value !== undefined && (!Array.isArray(value) || value.length > 0)),
  )
  return Object.keys(kept).length ? kept : undefined
}
function canonical(node: Json): unknown {
  const next: CanonicalRecord = { type: node.type }
  if (typeof node.text === 'string') next.text = node.text
  const attrs = node.attrs ? keptAttrs(Object.fromEntries(Object.entries(node.attrs))) : undefined
  if (attrs) next.attrs = attrs
  const marks = jsonMarks(node.marks)
  const content = jsonNodes(node.content)
  if (marks.length) next.marks = marks.map(canonical)
  if (content.length) next.content = content.map(canonical)
  return next
}
function nodeKey(node: RichDocumentNode): string {
  const cached = objectKeys.get(node)
  if (cached !== undefined) return cached
  const key = JSON.stringify(canonical(asJson(node)))
  objectKeys.set(node, key)
  return key
}
const isEmptyParagraph = (node: RichDocumentNode) => {
  const json = asJson(node)
  return json.type === 'paragraph' && jsonNodes(json.content).length === 0 && !json.text
}
const dropTrailingEmptyParagraph = <T extends RichDocumentNode>(nodes: readonly T[]): readonly T[] => {
  const last = nodes.at(-1)
  return last && isEmptyParagraph(last) ? nodes.slice(0, -1) : nodes
}
function parseBlock(manager: MarkdownManager, token: MarkedToken, raw: string, lockedFences: Record<string, string>): Json[] {
  if (isSilentToken(token)) return []
  if (isLockedToken(token, lockedFences)) {
    const node: unknown = lockedNode(raw, lockedFenceLabel(lockedFences, token.lang))
    return isJson(node) ? [node] : []
  }
  const parsed = manager.parse(raw)
  const json: unknown = Node.fromJSON(richSchema(), parsed).toJSON()
  return isJson(json) ? (json.content ?? []) : []
}

function definitionLabels(tokens: readonly MarkedToken[]): Set<string> {
  const labels = new Set<string>()
  for (const token of tokens) {
    const definition = token.type === 'def' ? /^ {0,3}\[([^\]]+)\]:/.exec(token.raw)?.[1] : undefined
    if (definition !== undefined) labels.add(normalizeReferenceLabel(definition))
  }
  return labels
}

function blocks(markdown: string, labels: ReadonlySet<string>, lockedFences: Record<string, string> = {}): Block[] {
  const out: Block[] = []
  const manager = scopedRichMarkdownManager(labels)
  const tokens = markedTokens(manager.instance.lexer(markdown))
  let at = 0
  let prevEnd = 0
  for (const token of tokens) {
    const start = at
    at += token.raw.length
    if (token.type === 'space') continue
    const raw = token.raw.replace(/\n+$/, '')
    const nodes = parseBlock(manager, token, raw, lockedFences)
    out.push({ raw, sep: markdown.slice(prevEnd, start), nodes, keys: nodes.map((node) => nodeKey(richDocumentNode(node))) })
    prevEnd = start + raw.length
  }
  return out
}

function fencesKey(lockedFences: Record<string, string> | undefined): string {
  return JSON.stringify(Object.entries(lockedFences ?? {}).sort(([left], [right]) => left.localeCompare(right)))
}

function originalEntry(original: string, options: RichDocumentOptions): CachedOriginal {
  const nextFencesKey = fencesKey(options.lockedFences)
  if (
    cachedOriginal?.original === original &&
    cachedOriginal.fencesKey === nextFencesKey &&
    cachedOriginal.bodyTransform === options.bodyTransform
  )
    return cachedOriginal
  const split = options.bodyTransform?.split(original)
  const editable = split?.editable ?? original
  const initialTokens = markedTokens(richMarkdownManager().instance.lexer(editable))
  const labels = definitionLabels(initialTokens)
  const editableBlocks = blocks(editable, labels, options.lockedFences)
  const nodes = editableBlocks.flatMap((block) => block.nodes)
  const keys = editableBlocks.flatMap((block) => block.keys)
  const indicesByFirstKey = new Map<string, number[]>()
  for (const [index, block] of editableBlocks.entries()) {
    const first = block.keys[0]
    if (first === undefined) continue
    const indices = indicesByFirstKey.get(first) ?? []
    indices.push(index)
    indicesByFirstKey.set(first, indices)
  }
  cachedOriginal = {
    original,
    fencesKey: nextFencesKey,
    bodyTransform: options.bodyTransform,
    split,
    blocks: editableBlocks,
    nodes,
    keys,
    indicesByFirstKey,
    definitionLabels: labels,
  }
  return cachedOriginal
}

function firstAtOrAfter(indices: readonly number[], minimum: number): number {
  let low = 0
  let high = indices.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if ((indices[middle] ?? Number.POSITIVE_INFINITY) < minimum) low = middle + 1
    else high = middle
  }
  return indices[low] ?? -1
}

function matchingBlockIndex(entry: CachedOriginal, keys: readonly string[], keyIndex: number, blockIndex: number): number {
  const currentKey = keys[keyIndex]
  if (currentKey === undefined) return -1
  const candidates = entry.indicesByFirstKey.get(currentKey) ?? []
  let hit = firstAtOrAfter(candidates, blockIndex)
  let block = entry.blocks[hit]
  while (hit >= 0 && !block?.keys.every((key, offset) => keys[keyIndex + offset] === key)) {
    hit = firstAtOrAfter(candidates, hit + 1)
    block = entry.blocks[hit]
  }
  return hit
}

function stitch(entry: CachedOriginal, edited: readonly RichDocumentNode[], keys: readonly string[]): string {
  const bs = entry.blocks
  let out = ''
  let last = -1
  let blockIndex = 0
  let keyIndex = 0
  const pending: RichDocumentNode[] = []
  const emitNew = () => {
    if (!pending.length) return
    out += (out ? '\n\n' : (bs[blockIndex]?.sep ?? '')) + serializeRichNodes(pending.splice(0), entry.definitionLabels)
    last = -1
  }
  const emitOld = (hit: number) => {
    const block = bs[hit]
    if (!block) throw new Error(`Cannot stitch missing rich Markdown block ${String(hit)}.`)
    out += out ? (last === hit - 1 ? block.sep : '\n\n') : block.sep
    out += block.raw
    last = hit
  }
  const emitReplacement = (end: number) => {
    let firstEditable = blockIndex
    while (firstEditable < end && bs[firstEditable]?.nodes.length === 0) {
      emitOld(firstEditable)
      firstEditable++
    }
    emitNew()
    for (let index = firstEditable; index < end; index++) if (bs[index]?.nodes.length === 0) emitOld(index)
  }
  while (keyIndex < keys.length) {
    const hit = matchingBlockIndex(entry, keys, keyIndex, blockIndex)
    if (hit < 0) {
      const node = edited[keyIndex++]
      if (node) pending.push(node)
      continue
    }
    emitReplacement(hit)
    emitOld(hit)
    keyIndex += bs[hit]?.nodes.length ?? 0
    blockIndex = hit + 1
  }
  emitReplacement(bs.length)
  return `${out.replace(/\n+$/, '')}\n`
}

export function parseRichDocument(markdown: string, options: RichDocumentOptions = {}): JSONContent[] {
  return [...dropTrailingEmptyParagraph(originalEntry(markdown, options).nodes.map(jsonContentNode))]
}
export function saveRichDocument(original: string, edited: readonly RichDocumentNode[], options: RichDocumentOptions = {}): string {
  const prepared = dropTrailingEmptyParagraph(edited)
  const entry = originalEntry(original, options)
  const keys = prepared.map(nodeKey)
  if (entry.keys.length === keys.length && entry.keys.every((key, index) => key === keys[index])) return original
  const saved = stitch(entry, prepared, keys)
  return entry.split && options.bodyTransform ? options.bodyTransform.join(saved, entry.split.retained) : saved
}
