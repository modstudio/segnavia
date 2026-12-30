import { type Element, isTag } from 'domhandler'
import type { ParsedPart } from './parse-parts.ts'
import type { IdmlSection } from './types.ts'
import { attribute, localName } from './xml.ts'

// The design map holds the style as a property element; an attribute is read too.
function pageNumberStyle(element: Element): string | undefined {
  const properties = element.children.find((child): child is Element => isTag(child) && localName(child.name) === 'Properties')
  const property = properties?.children.find((child): child is Element => isTag(child) && localName(child.name) === 'PageNumberStyle')
  if (!property) return attribute(element, 'PageNumberStyle')
  return property.children
    .map((child) => ('data' in child ? child.data : ''))
    .join('')
    .trim()
}

function section(element: Element, id: string, pageStart: string): IdmlSection {
  const start = attribute(element, 'PageNumberStart')
  const style = pageNumberStyle(element)
  const prefix = attribute(element, 'IncludeSectionPrefix') === 'true' ? attribute(element, 'SectionPrefix') : undefined
  return {
    id,
    name: attribute(element, 'Name') ?? id,
    pageStart,
    ...(attribute(element, 'ContinueNumbering') === 'false' ? { continueNumbering: false } : {}),
    ...(start === undefined ? {} : { pageNumberStart: Number(start) }),
    ...(style === undefined ? {} : { pageNumberStyle: style }),
    ...(prefix ? { prefix } : {}),
  }
}

export function parseSections(document: ParsedPart): IdmlSection[] {
  return document.all.flatMap((element) => {
    if (localName(element.name) !== 'Section') return []
    const id = attribute(element, 'Self')
    const pageStart = attribute(element, 'PageStart')
    return id && pageStart ? [section(element, id, pageStart)] : []
  })
}
