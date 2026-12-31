import { type BookSectionEntry, SECTION_BOUNDARY_CLASS } from '@segnavia/format'
import { cloneNode, isTag } from 'domhandler'
import { styleSetAttribute } from '../style-names.ts'
import type { BuiltSection } from './book-held.ts'
import { encodedPartNumbers } from './book-part-values.ts'
import { element, text } from './dom.ts'

export function scopeSection(section: BuiltSection, { entry, ancestry }: BookSectionEntry): void {
  const inherited = ancestry.reduce<string | undefined>((name, part) => part.styleSet ?? name, undefined)
  const styleSet = ('styleSet' in entry ? entry.styleSet : undefined) ?? inherited
  if (styleSet !== undefined) section.node.attribs[styleSetAttribute] = styleSet
}

function boundary(section: BuiltSection): ReturnType<typeof element> {
  const title = section.info.title ?? ''
  return element(
    'div',
    {
      class: SECTION_BOUNDARY_CLASS,
      ...(section.node.attribs[styleSetAttribute] === undefined ? {} : { [styleSetAttribute]: section.node.attribs[styleSetAttribute] }),
      'data-segnavia-section-title': title,
      ...(section.info.kavana ? { 'data-segnavia-kavana': section.info.kavana } : {}),
      ...(section.info.kind === 'chapter' && section.info.number !== undefined
        ? { 'data-segnavia-section-number': section.info.number }
        : {}),
      ...(section.info.parts === undefined
        ? {}
        : {
            'data-segnavia-parts': JSON.stringify({
              ...section.info.parts,
              ...encodedPartNumbers(section.info.partNumbers ?? {}),
            }),
          }),
      'data-segnavia-chapter': section.node.attribs['data-segnavia-chapter'] ?? '0',
      id: section.info.id,
    },
    [text(title)],
  )
}

// Pagination copies direct children into windows, including continuations without their boundary.
function scopedCopy(section: BuiltSection): BuiltSection {
  const node = cloneNode(section.node, true)
  const name = section.node.attribs[styleSetAttribute]
  if (name === undefined) return { ...section, node }
  for (const child of node.children) {
    if (isTag(child)) child.attribs[styleSetAttribute] = name
  }
  delete node.attribs['data-segnavia-style-set']
  return { ...section, node }
}

export function continuingFlowRoots(sections: BuiltSection[]): BuiltSection[] {
  const roots: BuiltSection[] = []
  for (const section of sections) {
    const copy = scopedCopy(section)
    const continued = section.node.attribs['data-opens'] === 'continue'
    if (!continued) {
      roots.push(copy)
      continue
    }
    const preceding = roots.at(-1)
    if (!preceding) throw new Error(`continuing section ${section.info.id} has no preceding flow`)
    preceding.node.children.push(boundary(section), ...copy.node.children)
  }
  return roots
}
