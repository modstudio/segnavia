import { flattenTextStyle, type MergedStyleSheet, TEXT_STYLE_PROPERTIES, type TextStyle } from '@segnavia/format'
import { type ChildNode, type Element, isTag, isText } from 'domhandler'
import { element, headingTextBlock, hiddenHeadingNode, linkChildren, proseBoundaries, text } from './book/dom.ts'
import { textStyleClass } from './style-names.ts'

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
    node.attribs['data-segnavia-line-note'] !== undefined ||
    (node.attribs['class']?.split(/\s+/).includes('segnavia-note-ref') ?? false)
  )
}

function boundary(node: Element): boolean {
  return proseBoundaries.has(node.name) || headingTextBlock(node)
}

function content(nodes: ChildNode[]): string {
  let value = ''
  for (const node of nodes) {
    if (isText(node)) value += node.data
    else if (isTag(node) && !excluded(node)) {
      value += boundary(node) ? '\u200b' : content(node.children)
    }
  }
  return value
}

interface Cursor {
  generated: Set<Element>
  styles: Map<string, TextStyle>
  ranges: Range[]
  index: number
  offset: number
}

const inherited = Object.entries(TEXT_STYLE_PROPERTIES).filter(
  ([key, fact]) => fact.kinds.some((kind) => kind === 'character') && !['border', 'padding', 'shading'].includes(key),
)

function authoredProperties(node: Element, cursor: Cursor, parent: Set<string>): Set<string> {
  if (cursor.generated.has(node)) return parent
  const properties = new Set(parent)
  const inline = node.attribs['style']?.matchAll(/(?:^|;)\s*([\w-]+)\s*:/g) ?? []
  for (const declaration of inline) properties.add(declaration[1]?.toLowerCase() ?? '')
  const classes = node.attribs['class']?.split(/\s+/) ?? []
  for (const name of classes) {
    const style = cursor.styles.get(name)
    if (!style) continue
    for (const [key, fact] of inherited) {
      if (Reflect.get(style, key) !== undefined) properties.add(fact.cssProperty)
    }
  }
  return properties
}

function wrapRange(node: ChildNode, range: Range, cursor: Cursor, authored: Set<string>): Element {
  const name = textStyleClass(range.style)
  const style = cursor.styles.get(name)
  const overrides = inherited
    .filter(([key, fact]) => authored.has(fact.cssProperty) && style && Reflect.get(style, key) !== undefined)
    .map(([, fact]) => fact.cssProperty + ':inherit')
  const span = element('span', { class: name }, [node])
  if (overrides.length) span.attribs['style'] = overrides.join(';')
  cursor.generated.add(span)
  return span
}

function splitText(value: string, cursor: Cursor, authored: Set<string>): ChildNode[] {
  const nodes: ChildNode[] = []
  const start = cursor.offset
  const limit = start + value.length
  while (cursor.offset < limit) {
    const range = cursor.ranges[cursor.index]
    if (range && range.end <= cursor.offset) {
      cursor.index++
      continue
    }
    const active = range && range.start <= cursor.offset ? range : undefined
    const end = Math.min(limit, active?.end ?? range?.start ?? limit)
    const part = text(value.slice(cursor.offset - start, end - start))
    nodes.push(active ? wrapRange(part, active, cursor, authored) : part)
    cursor.offset = end
    if (end === range?.end) cursor.index++
  }
  return nodes
}

function applyRanges(node: Element, cursor: Cursor, authored: Set<string>): void {
  node.children = node.children.flatMap((child): ChildNode[] => {
    if (isText(child)) return splitText(child.data, cursor, authored)
    if (isTag(child) && !excluded(child)) {
      if (boundary(child)) cursor.offset++
      else applyRanges(child, cursor, authoredProperties(child, cursor, authored))
    }
    return [child]
  })
  linkChildren(node)
}

export function characterRules(sheet: MergedStyleSheet): Map<string, TextStyle> {
  const styles = new Map<string, TextStyle>()
  for (const [name, entry] of Object.entries(sheet.textStyles)) {
    const style = flattenTextStyle(entry.value, (parent) => sheet.textStyles[parent]?.value)
    if (style.kind === 'character' || style.nestedStyles?.length || style.digitStyle) styles.set(textStyleClass(name), style)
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
    if (!headingTextBlock(block) || proseBoundaries.has(block.name)) continue
    const classes = block.attribs['class']?.split(/\s+/) ?? []
    const style = classes.map((name) => styles.get(name)).find((entry) => entry?.kind === 'paragraph')
    if (!style || (!style.nestedStyles?.length && !style.digitStyle)) continue
    const value = content(block.children)
    const nested = nestedRanges(value, style.nestedStyles)
    const digits = digitRanges(value, style.digitStyle)
    const generated = new Set<Element>()
    for (const ranges of [nested, digits]) {
      if (ranges.length) applyRanges(block, { ranges, generated, styles, index: 0, offset: 0 }, new Set())
    }
    if (nested.length || digits.length) changed = true
  }
  return changed
}
