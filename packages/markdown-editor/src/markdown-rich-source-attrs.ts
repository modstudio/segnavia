import type { JSONContent } from '@tiptap/core'
import { RAW_INLINE_NAME } from './markdown-rich-raw-inline.ts'

interface MeaningfulOptions {
  keepEmptyArrays?: boolean | undefined
  omitDefaultTableSpans?: boolean | undefined
}

function recordValue(value: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value))
}

function namedValue(record: Record<string, unknown>, name: string): unknown {
  return Object.entries(record).find(([key]) => key === name)?.[1]
}

function omitMeaningless(key: string, item: unknown, nodeType: unknown, options: MeaningfulOptions): boolean {
  if (key === 'dir' || isRecordedSourceAttr(key, nodeType) || item === null || item === undefined) return true
  if (!options.keepEmptyArrays && Array.isArray(item) && item.length === 0) return true
  return Boolean(options.omitDefaultTableSpans && (key === 'colspan' || key === 'rowspan') && item === 1)
}

export function isRecordedSourceAttr(key: string, nodeType: unknown): boolean {
  return key.startsWith('source') && !(nodeType === RAW_INLINE_NAME && key === 'source')
}

export function meaningfulAttributes(value: unknown, options: MeaningfulOptions = {}, attrNodeType?: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => meaningfulAttributes(item, options))
  if (!value || typeof value !== 'object') return value
  const record = recordValue(value)
  const nodeType = namedValue(record, 'type') ?? attrNodeType
  const out: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(record)) {
    if (omitMeaningless(key, item, nodeType, options)) continue
    const next = meaningfulAttributes(item, options, key === 'attrs' ? nodeType : undefined)
    if (next && typeof next === 'object' && !Array.isArray(next) && Object.keys(next).length === 0) continue
    out[key] = next
  }
  return out
}

export function withoutRecordedSourceAttrs(value: JSONContent): JSONContent {
  const attrs = value.attrs
    ? Object.fromEntries(Object.entries(value.attrs).filter(([key]) => !isRecordedSourceAttr(key, value.type)))
    : value.attrs
  const marks = value.marks?.map((mark) => {
    const markAttrs = mark.attrs
      ? Object.fromEntries(Object.entries(mark.attrs).filter(([key]) => !isRecordedSourceAttr(key, mark.type)))
      : mark.attrs
    return { ...mark, ...(markAttrs === undefined ? {} : { attrs: markAttrs }) }
  })
  const content = value.content?.map(withoutRecordedSourceAttrs)
  return {
    ...value,
    ...(attrs === undefined ? {} : { attrs }),
    ...(marks === undefined ? {} : { marks }),
    ...(content === undefined ? {} : { content }),
  }
}
