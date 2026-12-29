import {
  type Direction,
  flattenTextStyle,
  mergeStyleSheets,
  resolveDirection,
  type StyleSheet,
  scriptDirection,
  scriptOfLanguage,
  type TextStyle,
} from '@segnavia/format'
import { type ChildNode, type Element, isTag, isText } from 'domhandler'
import { element, headingTextBlock, linkChildren, text } from './book/dom.ts'
import { type Language, languageEntries, phraseLabels } from './language-phrases.ts'
import { elements, parse, serialize } from './sanitize.ts'
import { languageAttribute, languageAttributeKey, textStyleClass } from './style-names.ts'

interface Source {
  style?: StyleSheet | undefined
  brand?: StyleSheet | undefined
  lang?: string | undefined
  dir?: Direction | undefined
}

interface Paragraph {
  name: string
  entries: Language[]
  paired: boolean
}

const boundaries = new Set(
  'br wbr img svg math audio video canvas iframe object embed input select textarea button picture script style template title'.split(' '),
)

const formatting = new Set('b strong i em u s sub sup small mark span'.split(' '))

function canSplit(node: Element): boolean {
  if (!formatting.has(node.name)) return false
  const attributes = Object.keys(node.attribs)
  if (attributes.some((name) => name !== 'class' && name !== 'style')) return false
  return (node.attribs['class']?.length ?? 0) + (node.attribs['style']?.length ?? 0) < 256
}

function languageDirection(lang: string): Direction {
  const script = scriptOfLanguage(lang)
  return script ? scriptDirection(script) : resolveDirection(undefined, lang, '')
}

function label(node: Element, language: Language, style: string): void {
  node.attribs[languageAttribute] = languageAttributeKey(style, language.tag)
}

function labelAuthored(node: Element, paragraph: Paragraph): void {
  const { lang, dir } = node.attribs
  if (lang !== undefined) {
    node.attribs['dir'] = dir ?? languageDirection(lang)
    const script = scriptOfLanguage(lang)
    const language = paragraph.entries.find((entry) => entry.script === script)
    if (language) label(node, language, paragraph.name)
  }
  for (const child of node.children) {
    if (isTag(child) && !headingTextBlock(child)) labelAuthored(child, paragraph)
  }
}

function collect(nodes: ChildNode[], chars: string[]): void {
  for (const node of nodes) {
    if (isText(node)) {
      for (const char of node.data) chars.push(char)
    } else if (isTag(node) && canSplit(node)) {
      collect(node.children, chars)
    } else if (isTag(node)) {
      chars.push('')
    }
  }
}

type Phrase = ReturnType<typeof phraseLabels>[number]
interface Piece {
  phrase: Phrase
  nodes: ChildNode[]
}

function append(pieces: Piece[], phrase: Phrase, node: ChildNode): void {
  const last = pieces.at(-1)
  if (last && last.phrase === phrase) last.nodes.push(node)
  else pieces.push({ phrase, nodes: [node] })
}

interface Cursor {
  labels: ReturnType<typeof phraseLabels>
  position: number
}

function splitText(value: string, pieces: Piece[], cursor: Cursor): void {
  let buffer = ''
  let phrase = cursor.labels[cursor.position]
  for (const char of value) {
    const current = cursor.labels[cursor.position++]
    if (current !== phrase) {
      append(pieces, phrase, text(buffer))
      buffer = ''
      phrase = current
    }
    buffer += char
  }
  if (buffer) append(pieces, phrase, text(buffer))
}

function splitInline(node: Element, pieces: Piece[], cursor: Cursor): void {
  const children = splitNodes(node.children, cursor)
  if (!children.length) {
    append(pieces, cursor.labels[cursor.position], node)
    return
  }
  for (const child of children) {
    append(pieces, child.phrase, element(node.name, { ...node.attribs }, child.nodes))
  }
}

function splitNodes(nodes: ChildNode[], cursor: Cursor): Piece[] {
  const pieces: Piece[] = []
  for (const node of nodes) {
    if (isText(node)) splitText(node.data, pieces, cursor)
    else if (isTag(node) && canSplit(node)) splitInline(node, pieces, cursor)
    else if (isTag(node)) {
      cursor.position++
      append(pieces, undefined, node)
    } else append(pieces, cursor.labels[cursor.position], node)
  }
  return pieces
}

function applyParagraph(block: Element, paragraph: Paragraph, direction: Direction): void {
  const { lang, dir } = block.attribs
  if (dir?.toLowerCase() !== 'ltr' && dir?.toLowerCase() !== 'rtl') {
    block.attribs['dir'] = lang ? languageDirection(lang) : direction
  }
  const base = lang && scriptOfLanguage(lang)
  const entries = paragraph.entries.filter((entry) => entry.script !== base)
  segment(block, paragraph, entries)
}

function prepareChildren(block: Element, paragraph: Paragraph, entries: Language[]): void {
  for (const node of block.children) {
    if (!isTag(node) || headingTextBlock(node) || boundaries.has(node.name)) continue
    if (node.attribs['lang'] !== undefined) labelAuthored(node, paragraph)
    else if (!canSplit(node)) segment(node, paragraph, entries)
    else prepareChildren(node, paragraph, entries)
  }
}

function segment(block: Element, paragraph: Paragraph, entries: Language[]): void {
  prepareChildren(block, paragraph, entries)
  const chars: string[] = []
  collect(block.children, chars)
  const labels = phraseLabels(chars, entries, paragraph.paired)
  if (!labels.some(Boolean)) return
  const pieces = splitNodes(block.children, { labels, position: 0 })
  block.children = pieces.flatMap(({ phrase, nodes }) => {
    if (!phrase) return nodes
    const language = phrase.language
    const span = element('span', { lang: language.tag, dir: scriptDirection(language.script) }, nodes)
    label(span, language, paragraph.name)
    return [span]
  })
  linkChildren(block)
}

function paragraphs(source: Source): Map<string, Paragraph> {
  const result = new Map<string, Paragraph>()
  const merged = mergeStyleSheets(source.brand, source.style ?? {})
  if (!merged.ok) return result
  const styles = merged.sheet.textStyles
  for (const [name, entry] of Object.entries(styles)) {
    const style: TextStyle = flattenTextStyle(entry.value, (parent) => styles[parent]?.value)
    if (style.kind !== 'paragraph' || !style.languages) continue
    const entries = languageEntries(style)
    if (entries.length) result.set(textStyleClass(name), { name, entries, paired: style.surroundingMarks === 'phrase' })
  }
  return result
}

/** Derive phrase spans on a fresh tree, leaving the authored HTML and style sheets intact. */
export function applyLanguageStyles(html: string, source: Source): string {
  if (!html.includes(textStyleClass(''))) return html
  const styles = paragraphs(source)
  if (!styles.size) return html
  const document = parse(html)
  const nodes = elements(document.children)
  const root = nodes.find((node) => node.name === 'html')
  const rootDir = root?.attribs['dir']?.toLowerCase()
  const direction =
    rootDir === 'rtl' || rootDir === 'ltr' ? rootDir : (source.dir ?? languageDirection(root?.attribs['lang'] ?? source.lang ?? ''))
  let changed = false
  for (const block of nodes) {
    if (!headingTextBlock(block)) continue
    const classes = block.attribs['class']?.split(/\s+/) ?? []
    const paragraph = classes.map((name) => styles.get(name)).find(Boolean)
    if (!paragraph) continue
    applyParagraph(block, paragraph, direction)
    changed = true
  }
  return changed ? serialize(document) : html
}
