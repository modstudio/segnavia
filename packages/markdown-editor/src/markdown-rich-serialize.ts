import type { JSONContent } from '@tiptap/core'
import type { MarkdownManager } from '@tiptap/markdown'
import { Node } from '@tiptap/pm/model'
import { scopedRichMarkdownManager, richSchema } from './markdown-rich-extensions.ts'
import { normalizeReferenceLabel, RAW_INLINE_NAME } from './markdown-rich-raw-inline.ts'
import { meaningfulAttributes, withoutRecordedSourceAttrs } from './markdown-rich-source-attrs.ts'
import { richJsonAttrs, type RichJsonAttrs } from './markdown-rich-json.ts'

interface Json {
  type: string
  text?: string | undefined
  attrs?: RichJsonAttrs | undefined
  marks?: Json[] | undefined
  content?: Json[] | undefined
}

interface SemanticRecord {
  type?: unknown
  text?: unknown
  marks?: unknown
  attrs?: unknown
}

export type RichDocumentNode = JSONContent | Node

function recordValue(record: object, name: string): unknown {
  return Object.entries(record).find(([key]) => key === name)?.[1]
}

function isJson(value: unknown): value is Json {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && typeof recordValue(value, 'type') === 'string'
}

function jsonNodes(value: unknown): Json[] {
  return Array.isArray(value) ? value.filter(isJson) : []
}

function isSemanticRecord(value: unknown): value is SemanticRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function asJson(node: RichDocumentNode): Json {
  const json: unknown = node instanceof Node ? node.toJSON() : node
  if (!isJson(json)) throw new Error('Rich Markdown node did not serialize to an object.')
  return json
}

function semantic(value: unknown, attrNodeType?: unknown): unknown {
  if (Array.isArray(value)) {
    const merged: unknown[] = []
    for (const item of value.map((entry) => semantic(entry))) {
      const previous = merged.at(-1)
      if (
        isSemanticRecord(item) &&
        item.type === 'text' &&
        typeof item.text === 'string' &&
        isSemanticRecord(previous) &&
        previous.type === 'text' &&
        typeof previous.text === 'string' &&
        JSON.stringify(previous.marks) === JSON.stringify(item.marks)
      )
        previous.text += item.text
      else merged.push(item)
    }
    return merged
  }
  if (!isSemanticRecord(value)) return value
  const type = value.type
  const attrs = richJsonAttrs(value.attrs)
  if (type === RAW_INLINE_NAME && /^\\(?:\[|\])$/.test(String(attrs.source))) return { type: 'text', text: attrs.display }
  return meaningfulAttributes(
    Object.fromEntries(Object.entries(value).map(([key, item]) => [key, semantic(item, key === 'attrs' ? type : undefined)])),
    {},
    attrNodeType,
  )
}

function sameDocument(markdown: string, nodes: Json[], manager: MarkdownManager): boolean {
  const document: unknown = Node.fromJSON(richSchema(), manager.parse(markdown)).toJSON()
  const parsed = isJson(document) ? document.content ?? [] : []
  return JSON.stringify(semantic(parsed)) === JSON.stringify(semantic(nodes))
}

export function chooseBracketEscapes(
  markdown: string,
  readsSame: (candidate: string) => boolean,
  dangerousOffsets: (candidate: string) => number[],
): { markdown: string; same: boolean } {
  if (!/\\(?:\[|\])/.test(markdown)) return { markdown, same: readsSame(markdown) }
  const all = markdown.replace(/\\(\[|\])/g, '$1')
  if (readsSame(all)) return { markdown: all, same: true }
  let selective = all
  for (const offset of dangerousOffsets(all).sort((left, right) => right - left))
    selective = `${selective.slice(0, offset)}\\${selective.slice(offset)}`
  if (selective !== all && readsSame(selective)) return { markdown: selective, same: true }
  return { markdown, same: readsSame(markdown) }
}

function dangerousBracketOffsets(markdown: string, manager: MarkdownManager): number[] {
  const sources: string[] = []
  const seen = new Set<object>()
  const pending: unknown[] = [manager.instance.lexer(markdown)]
  while (pending.length) {
    const value = pending.pop()
    if (!value || typeof value !== 'object' || seen.has(value)) continue
    seen.add(value)
    if (Array.isArray(value)) {
      pending.push(...Array.from<unknown>(value).reverse())
      continue
    }
    const token = Object.fromEntries(Object.entries(value))
    const source = dangerousSource(token)
    if (source) sources.push(source)
    else
      pending.push(
        ...Object.entries(token)
          .filter(([key]) => key !== 'raw' && key !== 'text' && key !== 'source')
          .map(([, child]): unknown => child)
          .reverse(),
      )
  }
  const offsets: number[] = []
  let cursor = 0
  for (const source of sources) {
    const at = markdown.indexOf(source, cursor)
    const bracket = source.indexOf('[')
    if (at < 0 || bracket < 0) continue
    offsets.push(at + bracket)
    cursor = at + source.length
  }
  return offsets
}

function dangerousSource(token: Record<string, unknown>): string | undefined {
  const rawValue = recordValue(token, 'raw')
  const raw = typeof rawValue === 'string' ? rawValue : ''
  const type = recordValue(token, 'type')
  const sourceValue = recordValue(token, 'source')
  const source = typeof sourceValue === 'string' ? sourceValue : raw
  return (type === 'link' || type === 'image' || type === RAW_INLINE_NAME) && source.includes('[') ? raw || source : undefined
}

interface ProtectionMarkers {
  marker: string
  open: string
  close: string
  textOpen: string
  textClose: string
}

function protectedNode(node: Json, markers: ProtectionMarkers): Json {
  const { marker, open, close, textOpen, textClose } = markers
  const text =
    node.type === 'text' && typeof node.text === 'string' && !jsonNodes(node.marks).some((mark) => mark.type === 'link')
      ? node.text.replaceAll('[', textOpen).replaceAll(']', textClose)
      : node.text
  const attrs =
    node.type === RAW_INLINE_NAME && typeof node.attrs?.source === 'string'
      ? { ...node.attrs, source: node.attrs.source.replaceAll('&', marker).replaceAll('\\[', open).replaceAll('\\]', close) }
      : node.attrs
  return {
    ...node,
    text,
    attrs,
    content: node.content?.map((child) => protectedNode(child, markers)),
  }
}

function jsonContent(value: Json): JSONContent
function jsonContent(value: Json): unknown {
  return value
}

export function serializeRichNodes(nodes: readonly RichDocumentNode[], labels: ReadonlySet<string>): string {
  const json = nodes.map(asJson)
  let marker = '\uE000raw-inline-amp\uE001'
  const source = JSON.stringify(json)
  while (source.includes(marker)) marker += '-'
  const open = `${marker}open`
  const close = `${marker}close`
  let code = 0xe100
  while (source.includes(String.fromCodePoint(code)) || source.includes(String.fromCodePoint(code + 1))) code += 2
  const textOpen = String.fromCodePoint(code)
  const textClose = String.fromCodePoint(code + 1)
  const markers = { marker, open, close, textOpen, textClose }
  const restore = (value: string) => value.replaceAll(open, '\\[').replaceAll(close, '\\]').replaceAll(marker, '&')
  const manager = scopedRichMarkdownManager(labels)
  const render = (content: Json[]) =>
    manager
      .serialize({
        type: 'doc',
        content: content.map((node) => jsonContent(protectedNode(node, markers))),
      })
      .replace(/^\n+|\n+$/g, '')
      .replace(/&amp;(?![a-zA-Z][a-zA-Z0-9]*;)/g, '&')
      .replaceAll(textOpen, '\\[')
      .replaceAll(textClose, '\\]')
  const meaningful = (candidate: string) =>
    chooseBracketEscapes(
      candidate,
      (value) => sameDocument(restore(value), json, manager),
      (value) => dangerousBracketOffsets(value, manager),
    )
  let result = meaningful(render(json))
  if (!result.same)
    result = meaningful(render(json.map((node) => asJson(withoutRecordedSourceAttrs(jsonContent(node))))))
  return restore(result.markdown)
}

export function referenceLabel(value: string): string {
  return normalizeReferenceLabel(value)
}
