import { SECTION_BOUNDARY_CLASS } from '@segnavia/format'
import { cloneNode } from 'domhandler'
import type { BuiltSection } from './book-held.ts'
import { encodedPartNumbers } from './book-part-values.ts'
import { element, text } from './dom.ts'

function boundary(section: BuiltSection): ReturnType<typeof element> {
  const title = section.info.title ?? ''
  return element(
    'div',
    {
      class: SECTION_BOUNDARY_CLASS,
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

export function continuingFlowRoots(sections: BuiltSection[]): BuiltSection[] {
  const roots: BuiltSection[] = []
  for (const section of sections) {
    const continued = section.node.attribs['data-opens'] === 'continue'
    if (!continued) {
      roots.push({ info: section.info, node: cloneNode(section.node, true) })
      continue
    }
    const preceding = roots.at(-1)
    if (!preceding) throw new Error(`continuing section ${section.info.id} has no preceding flow`)
    preceding.node.children.push(boundary(section), ...section.node.children.map((child) => cloneNode(child, true)))
  }
  return roots
}
