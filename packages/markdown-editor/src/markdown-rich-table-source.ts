import {
  type AnyExtension,
  type JSONContent,
  type MarkdownParseHelpers,
  type MarkdownRendererHelpers,
  type RenderContext,
} from '@tiptap/core'
import { meaningfulAttributes } from './markdown-rich-source-attrs.ts'
import { richJsonAttrs } from './markdown-rich-json.ts'

interface Token {
  raw?: string | undefined
}
interface AttributeContext {
  parent?: (() => Record<string, unknown>) | undefined
}
interface ParseContext {
  parent?: ((token: Token, helpers: MarkdownParseHelpers) => unknown) | undefined
}
interface MarkdownRenderContext {
  parent?: ((node: JSONContent, helpers: MarkdownRendererHelpers, context: RenderContext) => string) | undefined
}

const hidden = () => ({ default: null, renderHTML: () => ({}) })
const stable = (value: unknown) => meaningfulAttributes(value, { keepEmptyArrays: true, omitDefaultTableSpans: true })
const rowSignature = (row: JSONContent) => JSON.stringify(stable(row))

function isJsonContent(value: unknown): value is JSONContent {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function rowCells(line: string): { start: number; end: number }[] {
  const pipes: number[] = []
  for (let index = 0; index < line.length; index++) {
    if (line[index] !== '|') continue
    let escapes = 0
    for (let before = index - 1; before >= 0 && line[before] === '\\'; before--) escapes++
    if (escapes % 2 === 0) pipes.push(index)
  }
  const bounds = [-1, ...pipes, line.length]
  const cells = bounds.slice(0, -1).map((left, index) => ({ start: left + 1, end: bounds[index + 1] ?? line.length }))
  if (cells[0] && !line.slice(cells[0].start, cells[0].end).trim()) cells.shift()
  const last = cells.at(-1)
  if (last && !line.slice(last.start, last.end).trim()) cells.pop()
  return cells
}

function changedRow(source: string, normalized: string, signature: string, row: JSONContent): string {
  let old: JSONContent
  try {
    const parsed: unknown = JSON.parse(signature)
    if (!isJsonContent(parsed)) return normalized
    old = parsed
  } catch {
    return normalized
  }
  const sourceCells = rowCells(source)
  const normalizedCells = rowCells(normalized)
  if (sourceCells.length !== row.content?.length || normalizedCells.length !== row.content.length) return normalized
  let output = source
  for (let index = sourceCells.length - 1; index >= 0; index--) {
    if (JSON.stringify(stable(old.content?.[index])) === JSON.stringify(stable(row.content[index]))) continue
    const target = sourceCells[index]
    const replacement = normalizedCells[index]
    if (!target || !replacement) return normalized
    const original = source.slice(target.start, target.end)
    const leading = /^\s*/.exec(original)?.[0] ?? ''
    const trailing = /\s*$/.exec(original)?.[0] ?? ''
    const content = normalized.slice(replacement.start, replacement.end).trim()
    output = `${output.slice(0, target.start)}${leading}${content}${trailing}${output.slice(target.end)}`
  }
  return output
}

function tableLines(raw: string): { rows: string[]; delimiter: string; columns: number } {
  const lines = raw.replace(/\n$/, '').split('\n')
  const delimiter = lines[1] ?? ''
  const columns = delimiter.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').length
  return { rows: [lines[0] ?? '', ...lines.slice(2)], delimiter, columns }
}

export function tableSourceExtension(extension: AnyExtension): AnyExtension {
  if (extension.name !== 'table') return extension
  return extension.extend({
    addAttributes(this: AttributeContext) {
      return { ...this.parent?.(), sourceDelimiter: hidden(), sourceColumns: hidden() }
    },
    parseMarkdown(this: ParseContext, token: Token, helpers: MarkdownParseHelpers): JSONContent {
      const parsed = this.parent?.(token, helpers)
      if (!isJsonContent(parsed)) throw new Error('Markdown table parser returned a non-object node.')
      const source = tableLines(token.raw ?? '')
      const content = parsed.content?.map((row, index) => ({
        ...row,
        attrs: { ...row.attrs, sourceRow: source.rows[index] ?? null, sourceSignature: rowSignature(row) },
      }))
      return {
        ...parsed,
        attrs: { ...parsed.attrs, sourceDelimiter: source.delimiter, sourceColumns: source.columns },
        ...(content === undefined ? {} : { content }),
      }
    },
    renderMarkdown(this: MarkdownRenderContext, node: JSONContent, helpers: MarkdownRendererHelpers, context: RenderContext) {
      const normalized = this.parent?.(node, helpers, context) ?? ''
      const lines = normalized.trim().split('\n')
      const rows = node.content ?? []
      const bodyLines = [lines[0] ?? '', ...lines.slice(2)]
      for (const [index, row] of rows.entries()) {
        const attrs = richJsonAttrs(row.attrs)
        if (typeof attrs.sourceRow === 'string' && attrs.sourceSignature === rowSignature(row)) bodyLines[index] = attrs.sourceRow
        else if (typeof attrs.sourceRow === 'string' && typeof attrs.sourceSignature === 'string')
          bodyLines[index] = changedRow(attrs.sourceRow, bodyLines[index] ?? '', attrs.sourceSignature, row)
      }
      const columns = rows[0]?.content?.length ?? 0
      const attrs = richJsonAttrs(node.attrs)
      const delimiter =
        attrs.sourceColumns === columns && typeof attrs.sourceDelimiter === 'string' ? attrs.sourceDelimiter : (lines[1] ?? '')
      return [bodyLines[0] ?? '', delimiter, ...bodyLines.slice(1)].join('\n')
    },
  })
}

export const tableRowSourceAttributes = {
  sourceRow: hidden(),
  sourceSignature: hidden(),
}
