import { LIBRARY_MOTIF_ELEMENT, MOTIF_ATTRIBUTE, motifFieldAttribute } from './motif.ts'

function skipSpace(html: string, from: number): number {
  let index = from
  while (/\s/.test(html[index] ?? '')) index += 1
  return index
}

function readAttributeValue(html: string, from: number): { next: number; value: string } {
  let index = skipSpace(html, from)
  const quote = html[index] === '"' || html[index] === "'" ? html[index] : undefined
  if (!quote) {
    const start = index
    while (index < html.length && !/[\s<>]/.test(html[index] ?? '')) index += 1
    return { next: index, value: html.slice(start, index) }
  }
  index += 1
  const start = index
  while (index < html.length && html[index] !== quote) index += 1
  return { next: html[index] === quote ? index + 1 : index, value: html.slice(start, index) }
}

interface HtmlTag {
  attributes: { name: string; value?: string }[]
  name: string
  next: number
}

function tagAttributes(html: string, start: number): HtmlTag {
  let index = start + 1
  while (/[\w:.-]/.test(html[index] ?? '')) index += 1
  const name = html.slice(start + 1, index)
  const attributes: { name: string; value?: string }[] = []
  while (index < html.length) {
    index = skipSpace(html, index)
    if (html[index] === '>') return { attributes, name, next: index + 1 }
    if (html[index] === '/' && html[index + 1] === '>') return { attributes, name, next: index + 2 }
    if (html[index] === '<') return { attributes, name, next: index }
    const nameStart = index
    while (/[^\s"'<>/=]/.test(html[index] ?? '')) index += 1
    const attributeName = html.slice(nameStart, index)
    if (!attributeName) {
      index += 1
      continue
    }
    index = skipSpace(html, index)
    if (html[index] !== '=') {
      attributes.push({ name: attributeName })
      continue
    }
    const read = readAttributeValue(html, index + 1)
    attributes.push({ name: attributeName, value: read.value })
    index = read.next
  }
  return { attributes, name, next: index }
}

export function nextTagAttributes(html: string, from: number): HtmlTag | undefined {
  let start = html.indexOf('<', from)
  while (start >= 0) {
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4)
      if (end < 0) return undefined
      start = html.indexOf('<', end + 3)
      continue
    }
    if (/[A-Za-z]/.test(html[start + 1] ?? '')) return tagAttributes(html, start)
    start = html.indexOf('<', start + 1)
  }
  return undefined
}

export interface MotifFormIssue {
  element: string
  attribute?: string
  kind: 'field-without-placement' | 'malformed-attribute' | 'element'
}

function motifAttributeIssue(element: string, attribute: string, names: ReadonlySet<string>): MotifFormIssue | undefined {
  const motifFieldPrefix = motifFieldAttribute('')
  const field = attribute.startsWith(motifFieldPrefix) ? attribute.slice(motifFieldPrefix.length) : ''
  if (/^[\w:.-]+$/.test(field) && attribute === motifFieldAttribute(field)) {
    return names.has(MOTIF_ATTRIBUTE) ? undefined : { element, attribute, kind: 'field-without-placement' }
  }
  return attribute !== MOTIF_ATTRIBUTE && attribute.startsWith(MOTIF_ATTRIBUTE)
    ? { element, attribute, kind: 'malformed-attribute' }
    : undefined
}

export function motifFormIssues(html: string): MotifFormIssue[] {
  const issues: MotifFormIssue[] = []
  let cursor = 0
  for (let tag = nextTagAttributes(html, cursor); tag; tag = nextTagAttributes(html, cursor)) {
    const element = tag.name.toLowerCase()
    const attributes = tag.attributes.map((attribute) => attribute.name.toLowerCase())
    const names = new Set(attributes)
    if (element === LIBRARY_MOTIF_ELEMENT) issues.push({ element, kind: 'element' })
    for (const attribute of attributes) {
      const issue = motifAttributeIssue(element, attribute, names)
      if (issue !== undefined) issues.push(issue)
    }
    cursor = tag.next
  }
  return issues
}

export function slotPaths(html: string): string[] {
  const paths: string[] = []
  let cursor = 0
  for (let tag = nextTagAttributes(html, cursor); tag; tag = nextTagAttributes(html, cursor)) {
    for (const attribute of tag.attributes) {
      if (attribute.name.toLowerCase() === 'data-slot-value' && attribute.value !== undefined) paths.push(attribute.value)
    }
    cursor = tag.next
  }
  return paths
}
