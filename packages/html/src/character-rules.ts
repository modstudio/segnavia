import { flattenTextStyle, type MergedStyleSheet, type TextStyle } from '@segnavia/format'
import { type ChildNode, type Element, isTag, isText } from 'domhandler'
import { element, headingTextBlock, hiddenHeadingNode, linkChildren, text } from './book/dom.ts'
import { languageAttribute, textStyleClass } from './style-names.ts'

interface Range {
  start: number
  end: number
  style: string
}

function wordRange(value: string, cursor: number, limit: number) {
  let first: number | undefined
  let end = cursor
  let count = 0
  for (const word of value.slice(cursor).matchAll(/[^\s\u200b]+/gu)) {
    if (!/[\p{L}\p{N}]/u.test(word[0])) continue
    first ??= cursor + word.index
    end = cursor + word.index + word[0].length
    count++
    if (count === limit) break
  }
  return first === undefined ? undefined : { start: first, end }
}

function nestedRanges(value: string, rules: TextStyle['nestedStyles']): Range[] {
  const ranges: Range[] = []
  let cursor = 0
  for (const rule of rules ?? []) {
    const start = value.slice(cursor).search(/[^\s\u200b]/u)
    if (start < 0) break
    cursor += start
    if ('through' in rule) {
      const delimiter = value.indexOf(rule.through, cursor)
      if (delimiter < 0) break
      const end = delimiter + rule.through.length
      ranges.push({ start: cursor, end, style: rule.style })
      cursor = end
      continue
    }
    const words = wordRange(value, cursor, rule.words)
    if (!words) break
    ranges.push({ ...words, style: rule.style })
    cursor = words.end
  }
  return ranges
}

function excluded(node: Element): boolean {
  return (
    hiddenHeadingNode(node) ||
    headingTextBlock(node) ||
    node.attribs['data-segnavia-line-note'] !== undefined ||
    (node.attribs['class']?.split(/\s+/).includes('segnavia-note-ref') ?? false)
  )
}

function content(nodes: ChildNode[]): string {
  let value = ''
  for (const node of nodes) {
    if (isText(node)) value += node.data
    else if (isTag(node) && !excluded(node)) {
      value += node.name === 'br' || node.name === 'wbr' ? '\u200b' : content(node.children)
    }
  }
  return value
}

interface Piece {
  range: Range | undefined
  nodes: ChildNode[]
}

function append(pieces: Piece[], range: Range | undefined, node: ChildNode): void {
  const previous = pieces.at(-1)
  if (previous && previous.range === range) previous.nodes.push(node)
  else pieces.push({ range, nodes: [node] })
}

function wrap(pieces: Piece[], generated: Set<Element>): ChildNode[] {
  return pieces.flatMap(({ range, nodes }) => {
    if (!range) return nodes
    const span = element('span', { class: textStyleClass(range.style) }, nodes)
    generated.add(span)
    return [span]
  })
}

interface Cursor {
  generated: Set<Element>
  ranges: Range[]
  index: number
  offset: number
}

function splitText(value: string, pieces: Piece[], cursor: Cursor): void {
  const start = cursor.offset
  const limit = start + value.length
  while (cursor.offset < limit) {
    const range = cursor.ranges[cursor.index]
    const active = range && range.start <= cursor.offset ? range : undefined
    const end = Math.min(limit, active?.end ?? range?.start ?? limit)
    append(pieces, active, text(value.slice(cursor.offset - start, end - start)))
    cursor.offset = end
    if (end === range?.end) cursor.index++
  }
}

function splitInline(node: Element, pieces: Piece[], cursor: Cursor): void {
  const children = split(node.children, cursor)
  const only = children[0]
  const outer = node.attribs[languageAttribute] !== undefined || cursor.generated.has(node)
  if (only && children.length === 1 && !outer) {
    append(pieces, only.range, node)
    return
  }
  if (outer || node.attribs['id'] !== undefined || node.name === 'a') {
    node.children = wrap(children, cursor.generated)
    append(pieces, undefined, node)
    return
  }
  for (const child of children) {
    append(pieces, child.range, element(node.name, { ...node.attribs }, child.nodes))
  }
}

function split(nodes: ChildNode[], cursor: Cursor): Piece[] {
  const pieces: Piece[] = []
  for (const node of nodes) {
    if (isText(node)) splitText(node.data, pieces, cursor)
    else if (isTag(node) && !excluded(node) && node.children.length) splitInline(node, pieces, cursor)
    else {
      const range = cursor.ranges[cursor.index]
      const inside = range && range.start < cursor.offset && cursor.offset < range.end
      if (isTag(node) && (node.name === 'br' || node.name === 'wbr')) cursor.offset++
      append(pieces, inside ? range : undefined, node)
    }
  }
  return pieces
}

function applyRanges(block: Element, ranges: Range[], generated: Set<Element>): void {
  if (!ranges.length) return
  block.children = wrap(split(block.children, { ranges, index: 0, offset: 0, generated }), generated)
  linkChildren(block)
}

export function characterRules(sheet: MergedStyleSheet): Map<string, TextStyle> {
  const styles = new Map<string, TextStyle>()
  for (const [name, entry] of Object.entries(sheet.textStyles)) {
    const style = flattenTextStyle(entry.value, (parent) => sheet.textStyles[parent]?.value)
    if (style.nestedStyles?.length || style.digitStyle !== undefined) styles.set(textStyleClass(name), style)
  }
  return styles
}

function digitRanges(value: string, style: string | undefined): Range[] {
  if (!style) return []
  return Array.from(value.matchAll(/\p{Nd}+/gu), (run) => ({ start: run.index, end: run.index + run[0].length, style }))
}

export function applyCharacterRules(nodes: Element[], styles: Map<string, TextStyle>): boolean {
  let changed = false
  for (const block of nodes) {
    if (!headingTextBlock(block)) continue
    const classes = block.attribs['class']?.split(/\s+/) ?? []
    const style = classes.map((name) => styles.get(name)).find(Boolean)
    if (!style) continue
    const value = content(block.children)
    const nested = nestedRanges(value, style.nestedStyles)
    const digits = digitRanges(value, style.digitStyle)
    const generated = new Set<Element>()
    applyRanges(block, nested, generated)
    applyRanges(block, digits, generated)
    if (nested.length || digits.length) changed = true
  }
  return changed
}
