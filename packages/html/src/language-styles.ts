import {
  DELIVERY_ATTRIBUTE,
  DELIVERY_LABEL_ATTRIBUTE,
  type Direction,
  type Document,
  flattenTextStyle,
  type MergedStyleSheet,
  mergeStyleSheets,
  resolveDirection,
  type StyleSheet,
  scriptDirection,
  scriptOfLanguage,
  type TextStyle,
} from '@segnavia/format'
import { type ChildNode, type Element, isTag, isText } from 'domhandler'
import { element, headingTextBlock, linkChildren, replace, text } from './book/dom.ts'
import { directionMarker, ruleStyle } from './directions.ts'
import { type Language, languageEntries, phraseLabels } from './language-phrases.ts'
import { elements, parse, serialize } from './sanitize.ts'
import { languageAttribute, languageAttributeKey, textStyleClass } from './style-names.ts'

import { joinTextBoxes, textBoxes } from './text-boxes.ts'

interface Source {
  settings?: Document['settings'] | undefined
  deliveries?: Document['deliveries']
  style?: StyleSheet | undefined
  brand?: StyleSheet | undefined
  lang?: string | undefined
  dir?: Direction | undefined
}

interface LanguageEntries {
  kind: TextStyle['kind']
  name: string
  entries: Language[]
  paired: boolean
}

const boundaries = new Set(
  'br wbr img svg math audio video canvas iframe object embed input select textarea button picture script style template title'.split(' '),
)

const formatting = new Set('b strong i em u s sub sup small mark span'.split(' '))

interface LanguageScope {
  style: LanguageEntries
  isBlock: boolean
}

type Scopes = Map<Element, LanguageScope>

function canSplit(node: Element, scopes: Scopes): boolean {
  if (scopes.has(node)) return false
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

function labelAuthored(node: Element, style: LanguageEntries, scopes: Scopes): void {
  const { lang, dir } = node.attribs
  if (lang !== undefined) {
    node.attribs['dir'] = dir ?? languageDirection(lang)
    const script = scriptOfLanguage(lang)
    const language = style.entries.find((entry) => entry.script === script)
    if (language) label(node, language, style.name)
  }
  for (const child of node.children) {
    if (!isTag(child)) continue
    const scope = scopes.get(child)
    if (scope?.isBlock ?? headingTextBlock(child)) continue
    labelAuthored(child, scope?.style ?? style, scopes)
  }
}

function collect(nodes: ChildNode[], chars: string[], scopes: Scopes): void {
  for (const node of nodes) {
    if (isText(node)) {
      for (const char of node.data) chars.push(char)
    } else if (isTag(node) && canSplit(node, scopes)) {
      collect(node.children, chars, scopes)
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
  scopes: Scopes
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
    else if (isTag(node) && canSplit(node, cursor.scopes)) splitInline(node, pieces, cursor)
    else if (isTag(node)) {
      cursor.position++
      append(pieces, undefined, node)
    } else append(pieces, cursor.labels[cursor.position], node)
  }
  return pieces
}

function applyBlockDirection(block: Element, direction: Direction): void {
  const { lang, dir } = block.attribs
  if (dir?.toLowerCase() !== 'ltr' && dir?.toLowerCase() !== 'rtl') {
    block.attribs['dir'] = lang ? languageDirection(lang) : direction
  }
}

function applyLanguageStyle(
  scope: Element,
  { style, isBlock }: LanguageScope,
  { direction, documentLang }: { direction: Direction; documentLang: string | undefined },
  scopes: Scopes,
): void {
  if (style.kind === 'character') {
    if (insideAuthoredLanguage(scope)) return
    if (scope.attribs['lang'] !== undefined) {
      labelAuthored(scope, style, scopes)
      return
    }
  }
  if (isBlock) applyBlockDirection(scope, direction)
  const lang = isBlock ? scope.attribs['lang'] : (nearestLanguage(scope) ?? documentLang)
  const base = lang && scriptOfLanguage(lang)
  const entries = style.entries.filter((entry) => entry.script !== base)
  segment(scope, style, entries, scopes)
}

function prepareChildren(scope: Element, style: LanguageEntries, entries: Language[], scopes: Scopes): void {
  for (const node of scope.children) {
    if (!isTag(node) || scopes.has(node) || headingTextBlock(node) || boundaries.has(node.name)) continue
    if (node.attribs['lang'] !== undefined) labelAuthored(node, style, scopes)
    else if (!canSplit(node, scopes)) segment(node, style, entries, scopes)
    else prepareChildren(node, style, entries, scopes)
  }
}

function segment(scope: Element, style: LanguageEntries, entries: Language[], scopes: Scopes): void {
  prepareChildren(scope, style, entries, scopes)
  const chars: string[] = []
  collect(scope.children, chars, scopes)
  const labels = phraseLabels(chars, entries, style.paired)
  if (!labels.some(Boolean)) return
  const pieces = splitNodes(scope.children, { labels, position: 0, scopes })
  scope.children = pieces.flatMap(({ phrase, nodes }) => {
    if (!phrase) return nodes
    const language = phrase.language
    const span = element('span', { lang: language.tag, dir: scriptDirection(language.script) }, nodes)
    label(span, language, style.name)
    return [span]
  })
  linkChildren(scope)
}

function languageStyles(sheet: MergedStyleSheet): Map<string, LanguageEntries> {
  const result = new Map<string, LanguageEntries>()
  const styles = sheet.textStyles
  for (const [name, entry] of Object.entries(styles)) {
    const style: TextStyle = flattenTextStyle(entry.value, (parent) => styles[parent]?.value)
    if (!style.languages) continue
    const entries = languageEntries(style)
    if (entries.length) result.set(textStyleClass(name), { kind: style.kind, name, entries, paired: style.surroundingMarks === 'phrase' })
  }
  return result
}

function insideAuthoredLanguage(node: Element): boolean {
  let parent = node.parent
  while (parent && isTag(parent) && !headingTextBlock(parent) && parent.name !== 'html') {
    if (parent.attribs['lang'] !== undefined) return true
    parent = parent.parent
  }
  return false
}

function nearestLanguage(node: Element): string | undefined {
  for (let current: Element | null = node; current; current = current.parent && isTag(current.parent) ? current.parent : null) {
    if (current.attribs['lang']) return current.attribs['lang']
  }
  return undefined
}

function deliveryLabel(labels: Record<string, string>, lang: string | undefined, documentLang: string | undefined) {
  const entries = Object.entries(labels)
  const match = (tag: string | undefined) => {
    const lower = tag?.toLowerCase()
    return entries.find(([key]) => key.toLowerCase() === lower) ?? entries.find(([key]) => key.toLowerCase() === lower?.split('-')[0])
  }
  return match(lang) ?? match(documentLang) ?? entries[0]
}

function writeDelivery(node: Element, labels: Record<string, string>, documentLang: string | undefined, direction: Direction): void {
  const selected = deliveryLabel(labels, nearestLanguage(node), documentLang)
  if (!selected) return
  if (headingTextBlock(node)) applyBlockDirection(node, direction)
  const [lang, value] = selected
  const span = element('span', { [DELIVERY_LABEL_ATTRIBUTE]: '', lang, dir: languageDirection(lang) }, [text(value)])
  node.children.unshift(span, text(' '))
  linkChildren(node)
}

function writeDeliveries(
  nodes: Element[],
  deliveries: NonNullable<Source['deliveries']>,
  documentLang: string | undefined,
  direction: Direction,
): boolean {
  const labels = new Map(deliveries.map((delivery) => [delivery.name, delivery.labels]))
  let changed = false
  for (const node of nodes) {
    const declared = labels.get(node.attribs[DELIVERY_ATTRIBUTE] ?? '')
    if (!declared) continue
    writeDelivery(node, declared, documentLang, direction)
    changed = true
  }
  return changed
}

function findScopes(nodes: Element[], styles: Map<string, LanguageEntries>): Scopes {
  const scopes: Scopes = new Map()
  for (const node of nodes) {
    const classes = node.attribs['class']?.split(/\s+/) ?? []
    const isBlock = headingTextBlock(node)
    const style = classes.map((name) => styles.get(name)).find((entry) => entry && (entry.kind === 'character' || isBlock))
    if (!style || boundaries.has(node.name)) continue
    scopes.set(node, { style, isBlock })
  }
  return scopes
}

function paragraphDecorations(sheet: MergedStyleSheet) {
  const styles = new Map<string, TextStyle>()
  const entries = Object.entries(sheet.textStyles)
  if (!entries.some(([, { value }]) => value.marker || value.ruleAbove || value.ruleBelow)) return styles
  for (const origin of ['brand', 'document']) {
    for (const [name, entry] of entries) {
      if (entry.origin !== origin || entry.value.kind !== 'paragraph') continue
      styles.set(
        textStyleClass(name),
        flattenTextStyle(entry.value, (parent) => sheet.textStyles[parent]?.value),
      )
    }
  }
  return styles
}

function insertParagraphMarker(node: Element, marker: NonNullable<TextStyle['marker']>, source: Source) {
  if (node.children.some((child) => isTag(child) && child.attribs['data-segnavia-paragraph-marker'] !== undefined)) return
  const leading = directionMarker(marker, source.settings ?? source, {
    'data-segnavia-paragraph-marker': '',
    style: 'user-select:none!important;white-space:nowrap;padding-inline-end:0.25em',
  })
  const first = node.children[0]
  const afterDirection = first && isTag(first) && first.attribs['data-segnavia-direction-marker'] !== undefined
  const separator = node.children[1]
  const hasSpace = separator && isText(separator) && !separator.data.trim()
  node.children.splice(afterDirection ? (hasSpace ? 2 : 1) : 0, 0, leading)
  linkChildren(node)
}

function decorateParagraph(node: Element, styles: Map<string, TextStyle>, source: Source): boolean {
  if (!headingTextBlock(node) || boundaries.has(node.name) || node.attribs['data-segnavia-paragraph-rules'] !== undefined) return false
  const classes = new Set(node.attribs['class']?.split(/\s+/))
  const style: Partial<TextStyle> = {}
  for (const [name, entry] of styles) {
    if (classes.has(name)) Object.assign(style, entry)
  }
  const { marker, ruleAbove, ruleBelow } = style
  if (marker) insertParagraphMarker(node, marker, source)
  if (
    (ruleAbove || ruleBelow) &&
    !(node.parent && isTag(node.parent) && node.parent.attribs['data-segnavia-paragraph-rules'] !== undefined)
  ) {
    const wrapper = element('div', {
      'data-segnavia-paragraph-rules': [...classes].filter((name) => styles.has(name)).join(' '),
    })
    const dir = node.attribs['dir']
    if (dir) wrapper.attribs['dir'] = dir
    replace(node, wrapper)
    const rule = (edge: 'start' | 'end', value: TextStyle['ruleAbove']) =>
      element('div', {
        'data-segnavia-paragraph-rule': edge,
        'aria-hidden': 'true',
        style: `position:relative;z-index:1;${ruleStyle(edge, value)}`,
      })
    if (ruleAbove) wrapper.children.push(rule('start', ruleAbove))
    wrapper.children.push(node)
    if (ruleBelow) wrapper.children.push(rule('end', ruleBelow))
    linkChildren(wrapper)
  }
  return Boolean(marker || ruleAbove || ruleBelow)
}

function applyDecorations(nodes: Element[], styles: Map<string, TextStyle>, source: Source): boolean {
  let changed = false
  for (const node of nodes) {
    if (decorateParagraph(node, styles, source)) changed = true
  }
  return changed
}

/** Derive phrase spans on a fresh tree, leaving the authored HTML and style sheets intact. */
export function applyLanguageStyles(html: string, source: Source): string {
  const merged = html.includes(textStyleClass('')) ? mergeStyleSheets(source.brand, source.style ?? {}) : undefined
  const styles = merged?.ok ? languageStyles(merged.sheet) : new Map<string, LanguageEntries>()
  const boxes = merged?.ok ? textBoxes(merged.sheet) : undefined
  const decorations = merged?.ok ? paragraphDecorations(merged.sheet) : new Map<string, TextStyle>()
  const deliveries = html.toLowerCase().includes(DELIVERY_ATTRIBUTE) ? source.deliveries : undefined
  if (!styles.size && !boxes?.size && !decorations.size && !deliveries?.length) return html
  const document = parse(html)
  const nodes = elements(document.children)
  const root = nodes.find((node) => node.name === 'html')
  const documentLang = source.lang ?? root?.attribs['lang']
  const rootDir = root?.attribs['dir']?.toLowerCase()
  const direction = rootDir === 'rtl' || rootDir === 'ltr' ? rootDir : (source.dir ?? languageDirection(documentLang ?? ''))
  let changed = boxes !== undefined && boxes.size > 0 && joinTextBoxes(nodes, boxes)
  const scopes = findScopes(nodes, styles)
  for (const [node, scope] of scopes) {
    applyLanguageStyle(node, scope, { direction, documentLang }, scopes)
    changed = true
  }
  if (decorations.size) changed = applyDecorations(nodes, decorations, source) || changed
  if (deliveries?.length && writeDeliveries(nodes, deliveries, documentLang, direction)) changed = true
  return changed ? serialize(document) : html
}
