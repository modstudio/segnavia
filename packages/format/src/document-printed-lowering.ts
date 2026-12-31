import { defined } from './closed-object.ts'
import type { DocumentShapeValue } from './document.ts'
import { documentSectionFields } from './document-book-items.ts'
import type { ShapeNode } from './document-lowering.ts'
import { DOCUMENT_PROFILES } from './document-profile.ts'
import type { PrintedPages } from './printed-pages.ts'
import { recordExpansion } from './record-expansion.ts'
import { plainText } from './text-run.ts'

export interface PrintedSectionEntry {
  value: NonNullable<PrintedPages['sections']>[number]
  path: (string | number)[]
}

function printedPageHtml(node: Extract<ShapeNode, { type: 'page' }>): string {
  if (node.body && 'html' in node.body) return node.body.html
  throw new Error('a printed designed page needs an HTML body; provide body.html to clear this refusal')
}

function recordSectionEntry(
  node: Extract<ShapeNode, { type: 'record' }>,
  index: number,
  expanded: ReturnType<typeof recordExpansion>,
): PrintedSectionEntry {
  const section = expanded.get(node)
  if (!section) throw new Error('record expansion was not established during lowering')
  return {
    path: ['children', index],
    value: {
      ...section,
      id: section.id ?? `children.${String(index)}`,
      ...(section.recordTemplate
        ? { recordTemplate: { name: section.recordTemplate.name, slots: section.recordTemplate.slots.map(({ key }) => ({ key })) } }
        : {}),
    },
  }
}

function flowingSectionEntry(
  node: Extract<ShapeNode, { type: 'section' }>,
  index: number,
  fields: ReturnType<typeof documentSectionFields>,
): PrintedSectionEntry {
  const flow = node.children[0]
  if (flow?.type !== 'flow') throw new Error(DOCUMENT_PROFILES.printed.sectionChildren.message)
  return {
    path: ['children', index],
    value: defined({
      id: fields.id,
      styleSet: fields.styleSet,
      title: plainText(fields.title),
      opens: fields.opens,
      numbering: fields.numbering,
      parentRules: fields.parentRules,
      pageGeometry: fields.pageGeometry,
      html: flow.html,
    }),
  }
}

function sectionEntry(node: Extract<ShapeNode, { type: 'section' }>, index: number): PrintedSectionEntry {
  const fields = documentSectionFields(node, ['children', index])
  const pages = node.children.filter((child): child is Extract<typeof child, { type: 'page' }> => child.type === 'page')
  if (pages.length === 0) return flowingSectionEntry(node, index, fields)
  return {
    path: ['children', index],
    value: defined({
      id: fields.id,
      styleSet: fields.styleSet,
      title: plainText(fields.title),
      opens: fields.opens,
      numbering: fields.numbering,
      parentRules: fields.parentRules,
      pageGeometry: fields.pageGeometry,
      pages: pages.map((page) => ({ html: printedPageHtml(page) })),
    }),
  }
}

export function printedSectionEntries(document: DocumentShapeValue): PrintedSectionEntry[] {
  const expanded = recordExpansion(document)
  return document.children.flatMap((node, index): PrintedSectionEntry[] => {
    if (node.type === 'record') return [recordSectionEntry(node, index, expanded)]
    if (node.type === 'page') {
      return [
        { path: ['children', index], value: { id: node.id ?? `children.${String(index)}`, pages: [{ html: printedPageHtml(node) }] } },
      ]
    }
    return node.type === 'section' ? [sectionEntry(node, index)] : []
  })
}
