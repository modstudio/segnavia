import type { Element } from 'domhandler'
import type { ParsedPart } from './parse-parts.ts'
import type { IdmlSection } from './types.ts'
import { attribute, boolAttribute, localName, propertyElements, textContent } from './xml.ts'

// The design map holds the style as a property element; an attribute is read too.
function pageNumberStyle(element: Element): string | undefined {
  const property = propertyElements(element).find((child) => localName(child.name) === 'PageNumberStyle')
  return property ? textContent(property) : attribute(element, 'PageNumberStyle')
}

function section(element: Element, id: string, pageStart: string): IdmlSection {
  const start = attribute(element, 'PageNumberStart')
  const style = pageNumberStyle(element)
  const prefix = boolAttribute(element, 'IncludeSectionPrefix', false) ? attribute(element, 'SectionPrefix') : undefined
  return {
    id,
    name: attribute(element, 'Name') ?? id,
    pageStart,
    ...(boolAttribute(element, 'ContinueNumbering', true) ? {} : { continueNumbering: false }),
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
