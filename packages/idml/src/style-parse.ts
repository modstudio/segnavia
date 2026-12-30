// Reads the file's style and swatch elements.
import { type Element, isTag } from 'domhandler'
import type { IdmlStyle, IdmlSwatch } from './types.ts'
import { localName, propertyElements, textContent } from './xml.ts'

function properties(element: Element): Record<string, string> {
  const result: Record<string, string> = { ...element.attribs }
  for (const child of propertyElements(element)) {
    const value = textContent(child)
    if (value || child.children.some(isTag)) result[localName(child.name)] = value || '[entry]'
  }
  return result
}
export function parseStyles(roots: Element[], part: string): IdmlStyle[] {
  const result: IdmlStyle[] = []
  for (const element of roots) {
    const tag = localName(element.name)
    if (!isStyleTag(tag)) continue
    const values = properties(element)
    const id = values.Self
    if (!id) continue
    result.push({
      id,
      name: values.Name ?? id.split('/').at(-1) ?? id,
      kind: STYLE_KINDS[tag],
      ...(values.BasedOn ? { basedOn: values.BasedOn } : {}),
      properties: Object.fromEntries(Object.entries(values).filter(([name]) => !['Self', 'Name', 'BasedOn'].includes(name))),
      location: `${part}#${id}`,
    })
  }
  return result
}

const STYLE_KINDS = {
  ParagraphStyle: 'paragraph',
  CharacterStyle: 'character',
  ObjectStyle: 'object',
  TableStyle: 'table',
  CellStyle: 'cell',
} as const satisfies Record<string, IdmlStyle['kind']>

const isStyleTag = (tag: string): tag is keyof typeof STYLE_KINDS => Object.hasOwn(STYLE_KINDS, tag)

export function parseSwatches(roots: Element[]): IdmlSwatch[] {
  const result: IdmlSwatch[] = []
  for (const element of roots.filter((candidate) => localName(candidate.name) === 'Color')) {
    const id = element.attribs.Self
    if (!id) continue
    const name = element.attribs.Name ?? id
    const space = element.attribs.Space
    const values = (element.attribs.ColorValue ?? '').trim().split(/\s+/).map(Number).filter(Number.isFinite)
    const model = element.attribs.Model === 'Spot' ? 'spot' : space === 'RGB' ? 'rgb' : space === 'CMYK' ? 'cmyk' : 'named'
    result.push({ id, name, model, ...(values.length > 0 ? { values } : {}) })
  }
  return result
}
