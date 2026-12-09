import {
  type AnyExtension,
  type JSONContent,
  type MarkdownParseHelpers,
  type MarkdownRendererHelpers,
  type RenderContext,
  renderNestedMarkdownContent,
} from '@tiptap/core'
import { meaningfulAttributes } from './markdown-rich-source-attrs.ts'
import { richJsonAttr, richJsonAttrs, type RichJsonAttrs } from './markdown-rich-json.ts'

interface Token {
  raw?: string | undefined
  type?: string | undefined
  depth?: number | undefined
  lang?: string | undefined
  text?: string | undefined
  tokens?: Token[] | undefined
  items?: Token[] | undefined
}
type FormAttrs = RichJsonAttrs
interface AttributeContext {
  parent?: (() => Record<string, unknown>) | undefined
}
interface ParseContext {
  parent?: ((token: Token, helpers: MarkdownParseHelpers) => unknown) | undefined
}
interface MarkdownRenderContext {
  parent?: ((node: JSONContent, helpers: MarkdownRendererHelpers, context: RenderContext) => string) | undefined
}

const hidden = (defaultValue: unknown = null) => ({ default: defaultValue, renderHTML: () => ({}) })

function isJsonContent(value: unknown): value is JSONContent {
  return Boolean(value) && !Array.isArray(value) && typeof value === 'object'
}

function withAttrs(value: unknown, attrs: FormAttrs): JSONContent {
  if (!isJsonContent(value)) throw new Error('Markdown parser returned a non-object node.')
  return { ...value, attrs: { ...value.attrs, ...attrs } }
}

function nodeAttrs(node: JSONContent): FormAttrs {
  return richJsonAttrs(node.attrs)
}

function parentAttrs(context: RenderContext): RichJsonAttrs {
  const meta: unknown = context.meta
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return {}
  return richJsonAttrs(Object.entries(meta).find(([key]) => key === 'parentAttrs')?.[1])
}

function sourceFormAttrs(names: readonly string[]) {
  return Object.fromEntries(names.map((name) => [name, hidden()]))
}

function emphasisMarker(token: Token): string | null {
  const first = token.raw?.[0]
  return first === '_' || first === '*' ? first : null
}

function titleQuote(raw: string | undefined): string | null {
  if (!raw) return null
  const match = /\s(["'(])(?=[\s\S]*(?:"|'|\))\)$)/g
  let quote: string | null = null
  for (const hit of raw.matchAll(match)) quote = hit[1] ?? null
  return quote
}

function safeTitleQuote(value: unknown, quote: unknown): string {
  if (typeof value !== 'string' || !value) return ''
  if (quote === "'" && !value.includes("'")) return "'"
  if (quote === '(' && !value.includes(')')) return '('
  return '"'
}

function fenceCloseRegex(fence: string, flags = ''): RegExp {
  const character = fence.startsWith('~') ? '~' : '`'
  return new RegExp(`^ {0,3}${character}{${String(fence.length)}},}[ \\t]*$`, flags)
}

function fenceAttrs(token: Token): FormAttrs {
  const lines = (token.raw ?? '').replace(/\n$/, '').split('\n')
  const opening = /^ {0,3}(`{3,}|~{3,})([^\n]*)/.exec(lines[0] ?? '')
  if (!opening) return {}
  const fence = opening[1] ?? ''
  const suffix = opening[2] ?? ''
  const language = token.lang ?? ''
  const at = language ? suffix.indexOf(language) : -1
  const infoBefore = at >= 0 ? suffix.slice(0, at) : suffix
  const infoAfter = at >= 0 ? suffix.slice(at + language.length) : ''
  const closing = fenceCloseRegex(fence).test(lines.at(-1) ?? '') ? (lines.at(-1)?.trim() ?? fence) : fence
  return { sourceFence: fence, sourceClosingFence: closing, sourceInfoBefore: infoBefore, sourceInfoAfter: infoAfter }
}

function fenceIsSafe(content: string, fence: string): boolean {
  const character = fence[0]
  if ((character !== '`' && character !== '~') || fence.length < 3) return false
  return !fenceCloseRegex(fence, 'm').test(content)
}

function longestFenceRun(content: string, character: string): number {
  let longest = 0
  const pattern = new RegExp(`^ {0,3}(${character === '~' ? '~' : '`'}+)`, 'gm')
  for (const match of content.matchAll(pattern)) longest = Math.max(longest, match[1]?.length ?? 0)
  return longest
}

function safeFallbackFence(content: string, recorded: string): string {
  const firstCharacter = recorded.startsWith('~') ? '~' : '`'
  for (const character of [firstCharacter, firstCharacter === '~' ? '`' : '~']) {
    const fence = character.repeat(Math.max(3, longestFenceRun(content, character) + 1))
    if (fenceIsSafe(content, fence)) return fence
  }
  throw new Error('Unable to choose a safe Markdown code fence.')
}

// Row signatures retain empty arrays because they describe the exact table-cell content shape.
const stable = (value: unknown) => meaningfulAttributes(value, { keepEmptyArrays: true, omitDefaultTableSpans: true })
const rowSignature = (row: JSONContent) => JSON.stringify(stable(row))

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
    if (JSON.stringify(stable(old.content?.[index])) === JSON.stringify(stable(row.content?.[index]))) continue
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
  const columns = delimiter
    .replace(/^\s*\|/, '')
    .replace(/\|\s*$/, '')
    .split('|').length
  return { rows: [lines[0] ?? '', ...lines.slice(2)], delimiter, columns }
}

function extendInlineForm(extension: AnyExtension): AnyExtension {
  if (extension.name !== 'italic' && extension.name !== 'bold') return extension
  const attrName = extension.name === 'italic' ? 'sourceEmphasisDelimiter' : 'sourceStrongDelimiter'
  return extension.extend({
    addAttributes(this: AttributeContext) {
      return { ...this.parent?.(), ...sourceFormAttrs([attrName]) }
    },
    parseMarkdown(this: ParseContext, token: Token, helpers: MarkdownParseHelpers): JSONContent {
      const parsed: unknown = this.parent?.(token, helpers)
      return withAttrs(parsed, { [attrName]: emphasisMarker(token) })
    },
    renderMarkdown(node: JSONContent, helpers: MarkdownRendererHelpers) {
      const count = extension.name === 'bold' ? 2 : 1
      const recorded = richJsonAttr(nodeAttrs(node), attrName)
      const marker = recorded === '_' || recorded === '*' ? recorded.repeat(count) : '*'.repeat(count)
      return `${marker}${helpers.renderChildren(node)}${marker}`
    },
  })
}

function extendHeading(extension: AnyExtension): AnyExtension {
  if (extension.name !== 'heading') return extension
  return extension.extend({
    addAttributes(this: AttributeContext) {
      return { ...this.parent?.(), ...sourceFormAttrs(['sourceHeadingStyle', 'sourceSetextUnderline']) }
    },
    parseMarkdown(this: ParseContext, token: Token, helpers: MarkdownParseHelpers): JSONContent {
      const parsed: unknown = this.parent?.(token, helpers)
      const lines = token.raw?.replace(/\n$/, '').split('\n') ?? []
      const underline = lines.length > 1 && /^ {0,3}(?:=+|-+)[ \t]*$/.test(lines.at(-1) ?? '') ? lines.at(-1) : null
      return withAttrs(parsed, { sourceHeadingStyle: underline ? 'setext' : 'atx', sourceSetextUnderline: underline })
    },
    renderMarkdown(node: JSONContent, helpers: MarkdownRendererHelpers) {
      const content = helpers.renderChildren(node.content ?? [])
      const attrs = nodeAttrs(node)
      if (attrs.sourceHeadingStyle === 'setext' && typeof attrs.sourceSetextUnderline === 'string') {
        return `${content}\n${attrs.sourceSetextUnderline}`
      }
      const level = typeof attrs.level === 'number' ? attrs.level : 1
      return `${'#'.repeat(level)} ${content}`
    },
  })
}

function extendHardBreak(extension: AnyExtension): AnyExtension {
  if (extension.name !== 'hardBreak') return extension
  return extension.extend({
    addAttributes(this: AttributeContext) {
      return { ...this.parent?.(), ...sourceFormAttrs(['sourceHardBreak']) }
    },
    parseMarkdown(token: Token) {
      return { type: 'hardBreak', attrs: { sourceHardBreak: token.raw?.slice(0, -1) ?? null } }
    },
    renderMarkdown(node: JSONContent) {
      const form = nodeAttrs(node).sourceHardBreak
      return `${form === '\\' || (typeof form === 'string' && /^ {2,}$/.test(form)) ? form : '  '}\n`
    },
  })
}

function extendCodeBlock(extension: AnyExtension): AnyExtension {
  if (extension.name !== 'codeBlock') return extension
  return extension.extend({
    addAttributes(this: AttributeContext) {
      return {
        ...this.parent?.(),
        ...sourceFormAttrs(['sourceFence', 'sourceClosingFence', 'sourceInfoBefore', 'sourceInfoAfter']),
      }
    },
    parseMarkdown(this: ParseContext, token: Token, helpers: MarkdownParseHelpers): JSONContent {
      return withAttrs(this.parent?.(token, helpers), fenceAttrs(token))
    },
    renderMarkdown(node: JSONContent, helpers: MarkdownRendererHelpers) {
      const content = helpers.renderChildren(node.content ?? [])
      const attrs = nodeAttrs(node)
      const recorded = typeof attrs.sourceFence === 'string' ? attrs.sourceFence : ''
      const fence = fenceIsSafe(content, recorded) ? recorded : safeFallbackFence(content, recorded)
      const closing = fence === recorded && typeof attrs.sourceClosingFence === 'string' ? attrs.sourceClosingFence : fence
      const language = typeof attrs.language === 'string' ? attrs.language : ''
      const before = fence === recorded && typeof attrs.sourceInfoBefore === 'string' ? attrs.sourceInfoBefore : ''
      const after = fence === recorded && typeof attrs.sourceInfoAfter === 'string' ? attrs.sourceInfoAfter : ''
      return `${fence}${language ? `${before}${language}${after}` : ''}\n${content}\n${closing}`
    },
  })
}

function extendLink(extension: AnyExtension): AnyExtension {
  if (extension.name !== 'link') return extension
  return extension.extend({
    addAttributes(this: AttributeContext) {
      return { ...this.parent?.(), ...sourceFormAttrs(['sourceTitleQuote']) }
    },
    parseMarkdown(this: ParseContext, token: Token, helpers: MarkdownParseHelpers): JSONContent {
      return withAttrs(this.parent?.(token, helpers), { sourceTitleQuote: titleQuote(token.raw) })
    },
    renderMarkdown(node: JSONContent, helpers: MarkdownRendererHelpers) {
      const attrs = nodeAttrs(node)
      const href = attrs.href ?? ''
      const title = attrs.title
      const content = helpers.renderChildren(node)
      if (typeof title !== 'string' || !title) return `[${content}](${href})`
      const quote = safeTitleQuote(title, attrs.sourceTitleQuote)
      const close = quote === '(' ? ')' : quote
      return `[${content}](${href} ${quote}${title}${close})`
    },
  })
}

function orderedMarker(attrs: FormAttrs | undefined, index: number): string {
  const orderedDelimiter = attrs?.sourceOrderedDelimiter === ')' ? ')' : '.'
  const written = attrs?.sourceNumber
  const start = typeof attrs?.start === 'number' ? attrs.start : 1
  const number =
    attrs?.sourceKeepWrittenNumbers && typeof written === 'string' && /^\d{1,9}$/.test(written) ? written : String(start + index)
  return `${number}${orderedDelimiter} `
}

function extendListItem(extension: AnyExtension): AnyExtension {
  if (extension.name !== 'listItem') return extension
  return extension.extend({
    addAttributes(this: AttributeContext) {
      return { ...this.parent?.(), ...sourceFormAttrs(['sourceNumber']) }
    },
    parseMarkdown(this: ParseContext, token: Token, helpers: MarkdownParseHelpers): JSONContent {
      const parsed: unknown = this.parent?.(token, helpers)
      return withAttrs(parsed, { sourceNumber: /^\s*(\d+)[.)]/.exec(token.raw ?? '')?.[1] ?? null })
    },
    renderMarkdown(node: JSONContent, helpers: MarkdownRendererHelpers, context: RenderContext) {
      return renderNestedMarkdownContent(
        node,
        helpers,
        () => {
          if (context.parentType === 'bulletList')
            return `${parentAttrs(context).sourceBulletMarker ?? '-'} `
          if (context.parentType === 'orderedList')
            return orderedMarker({ ...parentAttrs(context), ...nodeAttrs(node) }, context.index)
          return '- '
        },
        context,
        { alignNestedToPrefix: context.parentType === 'orderedList' },
      )
    },
  })
}

export function sourceFormStarterExtensions(extensions: AnyExtension[]): AnyExtension[] {
  return extensions.map((extension) => {
    const inline = extendInlineForm(extension)
    const heading = extendHeading(inline)
    const hardBreak = extendHardBreak(heading)
    const codeBlock = extendCodeBlock(hardBreak)
    const link = extendLink(codeBlock)
    return extendListItem(link)
  })
}

export function sourceListAttrs(raw: string, ordered = false): FormAttrs {
  const marker = /^\s*([-+*]|\d+([.)]))/.exec(raw)
  if (!ordered) return { sourceBulletMarker: marker?.[1] && /^[-+*]$/.test(marker[1]) ? marker[1] : null }
  const first = /^(\s*)(\d+)[.)](?:\s|$)/.exec(raw)
  const sourceOrderedNumbers = raw
    .split('\n')
    .map((line) => /^(\s*)(\d+)[.)](?:\s|$)/.exec(line))
    .filter((match) => match?.[1] === first?.[1])
    .map((match) => match?.[2])
  return { sourceOrderedDelimiter: marker?.[2] ?? null, sourceOrderedNumbers }
}

export const listSourceAttributes = {
  sourceBulletMarker: hidden(),
  sourceOrderedDelimiter: hidden(),
  sourceOrderedNumbers: hidden(),
}

export function taskItemSourceExtension(extension: AnyExtension): AnyExtension {
  return extension.extend({
    renderMarkdown(node: JSONContent, helpers: MarkdownRendererHelpers, context) {
      const checked = nodeAttrs(node).checked ? 'x' : ' '
      const marker = parentAttrs(context).sourceBulletMarker ?? '-'
      return renderNestedMarkdownContent(node, helpers, `${marker} [${checked}] `)
    },
  })
}

export function tableSourceExtension(extension: AnyExtension): AnyExtension {
  if (extension.name !== 'table') return extension
  return extension.extend({
    addAttributes(this: AttributeContext) {
      return { ...this.parent?.(), ...sourceFormAttrs(['sourceDelimiter', 'sourceColumns']) }
    },
    parseMarkdown(this: ParseContext, token: Token, helpers: MarkdownParseHelpers): JSONContent {
      const parsed = this.parent?.(token, helpers)
      if (!isJsonContent(parsed)) throw new Error('Markdown table parser returned a non-object node.')
      const source = tableLines(token.raw ?? '')
      const content = parsed.content?.map((row, index) => ({
        ...row,
        attrs: { ...row.attrs, sourceRow: source.rows[index] ?? null, sourceSignature: rowSignature(row) },
      }))
      return { ...parsed, attrs: { ...parsed.attrs, sourceDelimiter: source.delimiter, sourceColumns: source.columns }, content }
    },
    renderMarkdown(this: MarkdownRenderContext, node: JSONContent, helpers: MarkdownRendererHelpers, context: RenderContext) {
      const normalized = this.parent?.(node, helpers, context) ?? ''
      const lines = normalized.trim().split('\n')
      const rows = node.content ?? []
      const bodyLines = [lines[0] ?? '', ...lines.slice(2)]
      for (const [index, row] of rows.entries()) {
        const attrs = nodeAttrs(row)
        if (typeof attrs.sourceRow === 'string' && attrs.sourceSignature === rowSignature(row))
          bodyLines[index] = attrs.sourceRow
        else if (typeof attrs.sourceRow === 'string' && typeof attrs.sourceSignature === 'string') {
          bodyLines[index] = changedRow(attrs.sourceRow, bodyLines[index] ?? '', attrs.sourceSignature, row)
        }
      }
      const columns = rows[0]?.content?.length ?? 0
      const delimiter =
        nodeAttrs(node).sourceColumns === columns && typeof nodeAttrs(node).sourceDelimiter === 'string'
          ? nodeAttrs(node).sourceDelimiter
          : (lines[1] ?? '')
      return [bodyLines[0] ?? '', delimiter, ...bodyLines.slice(1)].join('\n')
    },
  })
}

export const tableRowSourceAttributes = {
  sourceRow: hidden(),
  sourceSignature: hidden(),
}
