import {
  type Book,
  bookFromDocument,
  CONDITION_ATTRIBUTE,
  conditionNames,
  type Document,
  EXCEPT_ATTRIBUTE,
  MARK_KINDS,
  retainOpenerVariable,
} from '@segnavia/format'
import { type ChildNode, isTag } from 'domhandler'
import { bookCounters, type CounterMarker, printedCounters } from './counters.ts'
import { layoutDirections } from './directions.ts'
import { parse, serialize } from './sanitize.ts'

import { textStyleClass } from './style-names.ts'

const markAttributes = MARK_KINDS.flatMap(({ mark, label }) => [mark, label])
const authoredMarks = new RegExp(`(?:${markAttributes.join('|')})\\b`, 'i')

interface Selection {
  state: ReadonlyMap<string, 'on' | 'marked'>
  conditions: Document['conditions']
}

function elementDecision(attributes: Readonly<Record<string, string>>, selection: Selection): Record<string, string> | undefined {
  const marker = attributes[CONDITION_ATTRIBUTE]
  const names = conditionNames(marker ?? '')
  const excluded = conditionNames(attributes[EXCEPT_ATTRIBUTE] ?? '')
  if (excluded.some((name) => selection.state.get(name) === 'on')) return undefined
  if (marker !== undefined && !names.some((name) => selection.state.has(name))) return undefined

  const marks: Record<string, string> = {}
  const lists = { [CONDITION_ATTRIBUTE]: names, [EXCEPT_ATTRIBUTE]: excluded }
  for (const { source, mark, label, field } of MARK_KINDS) {
    const matches = selection.conditions.filter(({ name }) => selection.state.get(name) === 'marked' && lists[source].includes(name))
    if (matches.length === 0) continue
    marks[mark] = matches.map(({ name }) => name).join(' ')
    const labels = matches.flatMap((condition) => condition[field] ?? [])
    if (labels.length > 0) marks[label] = labels.join(', ')
  }
  const classes = selection.conditions.flatMap(({ name, style }) =>
    style !== undefined && selection.state.get(name) === 'marked' && (names.includes(name) || excluded.includes(name))
      ? [textStyleClass(style)]
      : [],
  )
  if (classes.length) marks['class'] = [attributes['class'], ...classes].filter(Boolean).join(' ')
  return marks
}

function resolveHtml(html: string, selection: Selection): string {
  const tree = parse(html)
  const resolve = (nodes: ChildNode[]): ChildNode[] => {
    const kept: ChildNode[] = []
    for (const node of nodes) {
      if (!isTag(node)) {
        kept.push(node)
        continue
      }
      const marks = elementDecision(node.attribs, selection)
      if (!marks) continue
      for (const attribute of [CONDITION_ATTRIBUTE, EXCEPT_ATTRIBUTE, ...markAttributes]) {
        Reflect.deleteProperty(node.attribs, attribute)
      }
      Object.assign(node.attribs, marks)
      node.children = resolve(node.children)
      kept.push(node)
    }
    return kept
  }
  tree.children = resolve(tree.children)
  return serialize(tree)
}

function resolveNode(
  node: Document['children'][number],
  selection: Selection,
  html: (value: string) => string,
): Document['children'][number] | undefined {
  if ('conditions' in node && node.conditions !== undefined && !node.conditions.some((name) => selection.state.has(name))) return undefined
  const { conditions: _conditions, ...unmarked } = node as typeof node & { conditions?: string[] }
  let next: Document['children'][number] = unmarked
  if (next.type === 'flow') next = { ...next, html: html(next.html) }
  if (next.type === 'part' && next.html !== undefined) next = { ...next, html: html(next.html) }
  if (next.type === 'page') {
    const body = next.body && 'html' in next.body ? { ...next.body, html: html(next.body.html) } : next.body
    const regions = next.regions && Object.fromEntries(Object.entries(next.regions).map(([name, value]) => [name, html(value)]))
    next = { ...next, body, regions }
  }
  if (next.type === 'slide' && 'kind' in next.content && next.content.kind === 'html') {
    next = { ...next, content: { ...next.content, html: html(next.content.html) } }
  }
  if ('children' in next && next.children !== undefined) {
    const children = next.children.flatMap((child) => resolveNode(child, selection, html) ?? [])
    const emptiedContainer =
      next.children.length > 0 &&
      children.length === 0 &&
      (next.type === 'section' || next.type === 'division' || (next.type === 'part' && next.html === undefined))
    if (emptiedContainer) return undefined
    next = { ...next, children }
  }
  return next
}

function selectEdition(document: Document, edition?: string): Document {
  const unconditional = document.conditions.length === 0 && edition === undefined
  const selected = edition ?? document.defaultEdition
  const declared = document.editions.map((entry) => entry.name)
  const entry = document.editions.find((candidate) => candidate.name === selected)
  if (!entry && !unconditional) {
    const names = declared.map((name) => JSON.stringify(name)).join(', ')
    throw new RangeError(`requested edition ${JSON.stringify(selected)} is unknown; use one of ${names} to clear this refusal`)
  }
  const state = new Map<string, 'on' | 'marked'>()
  for (const name of entry?.conditions ?? []) state.set(name, 'on')
  for (const name of entry?.marked ?? []) state.set(name, 'marked')
  const selection = { state, conditions: document.conditions }
  const changed = { value: false }
  const html = (value: string) => {
    const filtered = unconditional && !authoredMarks.test(value) ? value : resolveHtml(value, selection)
    const laidOut = layoutDirections(filtered, document)
    if (laidOut !== value) changed.value = true
    return laidOut
  }
  const children = document.children.flatMap((node) => resolveNode(node, selection, html) ?? [])
  if (!unconditional && document.children.length > 0 && children.length === 0) {
    throw new RangeError(
      `edition ${JSON.stringify(selected)} leaves the document with no content; mark at least one child for it to clear this refusal`,
    )
  }
  const resolved = {
    ...document,
    children,
    templates: document.templates.map((template) => ({ ...template, html: html(template.html) })),
    parentPages: document.parentPages.map((parent) => ({
      ...parent,
      regions: Object.fromEntries(Object.entries(parent.regions).map(([name, region]) => [name, { ...region, html: html(region.html) }])),
    })),
  }
  return changed.value || !unconditional ? retainOpenerVariable(document, resolved) : document
}

export function resolveEdition(document: Document, edition?: string): Document {
  const selected = selectEdition(document, edition)
  return selected.kind === 'printed' ? printedCounters(selected).document : selected
}

export function resolveCounters(document: Document | Book): CounterMarker[] {
  if (!('kind' in document)) return bookCounters(document).markers
  const selected = selectEdition(document)
  if (selected.kind === 'printed') return printedCounters(selected).markers
  return selected.kind === 'book' ? bookCounters(bookFromDocument(selected)).markers : []
}
