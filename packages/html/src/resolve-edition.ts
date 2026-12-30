import { CONDITION_ATTRIBUTE, conditionNames, type Document, EXCEPT_ATTRIBUTE, retainOpenerVariable } from '@segnavia/format'
import { type ChildNode, isTag } from 'domhandler'
import { LABEL_ATTRIBUTE, LABEL_EXCEPT_ATTRIBUTE, MARKED_ATTRIBUTE, MARKED_EXCEPT_ATTRIBUTE } from './condition-attributes.ts'
import { layoutDirections } from './directions.ts'
import { parse, serialize } from './sanitize.ts'

interface Selection {
  enabled: ReadonlySet<string>
  unmarked: ReadonlySet<string>
  marked: Document['conditions']
}

function writeMarks(
  attributes: Record<string, string>,
  matches: Document['conditions'],
  {
    markAttribute,
    labelAttribute,
    labelKey,
  }: {
    markAttribute: string
    labelAttribute: string
    labelKey: 'label' | 'exceptLabel'
  },
): void {
  Reflect.deleteProperty(attributes, markAttribute)
  Reflect.deleteProperty(attributes, labelAttribute)
  if (matches.length === 0) return
  attributes[markAttribute] = matches.map(({ name }) => name).join(' ')
  const labels = matches.flatMap((condition) => condition[labelKey] ?? [])
  if (labels.length > 0) attributes[labelAttribute] = labels.join(', ')
}

function keepElement(attributes: Record<string, string>, selection: Selection): boolean {
  const marker = attributes[CONDITION_ATTRIBUTE]
  const names = conditionNames(marker ?? '')
  const excluded = conditionNames(attributes[EXCEPT_ATTRIBUTE] ?? '')
  if (excluded.some((name) => selection.unmarked.has(name))) return false
  if (marker !== undefined && !names.some((name) => selection.enabled.has(name))) return false
  Reflect.deleteProperty(attributes, CONDITION_ATTRIBUTE)
  Reflect.deleteProperty(attributes, EXCEPT_ATTRIBUTE)
  const includedMarks = selection.marked.filter(({ name }) => names.includes(name))
  const excludedMarks = selection.marked.filter(({ name }) => excluded.includes(name))
  writeMarks(attributes, includedMarks, { markAttribute: MARKED_ATTRIBUTE, labelAttribute: LABEL_ATTRIBUTE, labelKey: 'label' })
  writeMarks(attributes, excludedMarks, {
    markAttribute: MARKED_EXCEPT_ATTRIBUTE,
    labelAttribute: LABEL_EXCEPT_ATTRIBUTE,
    labelKey: 'exceptLabel',
  })
  return true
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
      if (!keepElement(node.attribs, selection)) continue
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
  if ('conditions' in node && node.conditions !== undefined && !node.conditions.some((name) => selection.enabled.has(name)))
    return undefined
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

export function resolveEdition(document: Document, edition?: string): Document {
  const unconditional = document.conditions.length === 0 && edition === undefined
  const selected = edition ?? document.defaultEdition
  const declared = document.editions.map((entry) => entry.name)
  const entry = document.editions.find((candidate) => candidate.name === selected)
  if (!entry && !unconditional) {
    const names = declared.map((name) => JSON.stringify(name)).join(', ')
    throw new RangeError(`requested edition ${JSON.stringify(selected)} is unknown; use one of ${names} to clear this refusal`)
  }
  const marked = new Set(entry?.marked)
  const selection = {
    enabled: new Set([...(entry?.conditions ?? []), ...marked]),
    unmarked: new Set(entry?.conditions.filter((name) => !marked.has(name))),
    marked: document.conditions.filter(({ name }) => marked.has(name)),
  }
  const changed = { value: false }
  const html = (value: string) => {
    const filtered = unconditional && !/data-segnavia-(?:marked|label)\b/i.test(value) ? value : resolveHtml(value, selection)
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
