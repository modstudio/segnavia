import { isRecord } from './closed-object.ts'
import { DOCUMENT_NODE_MODEL, type DocumentNodeType } from './document-node-model.ts'
import { walkDocumentNodes } from './document-node-refinement.ts'
import type { DocumentNode } from './document-nodes.ts'

export interface HtmlLocation {
  html: string
  path: PropertyKey[]
  fieldPath: PropertyKey[]
  body: boolean
  region?: boolean
}

function htmlValues(node: { type: DocumentNodeType } & Record<string, unknown>, path: PropertyKey[]): HtmlLocation[] {
  return [...DOCUMENT_NODE_MODEL[node.type].content].flatMap((field): HtmlLocation[] => {
    const value: unknown = node[field]
    const fieldPath = [...path, field]
    const body = field !== 'regions' && field !== 'notes' && node.type !== 'template'
    if (typeof value === 'string') return [{ html: value, path, fieldPath, body }]
    if (!value || typeof value !== 'object' || Array.isArray(value)) return []
    if ('html' in value && typeof value.html === 'string') {
      return [{ html: value.html, path, fieldPath: [...fieldPath, 'html'], body }]
    }
    const entries = Object.entries(value)
    if (!entries.every(([, entry]) => typeof entry === 'string')) return []
    return entries.map(([name, entry]) => ({ html: String(entry), path, fieldPath: [...fieldPath, name], body }))
  })
}

function contentHtml(nodes: DocumentNode[]): HtmlLocation[] {
  const result: HtmlLocation[] = []
  walkDocumentNodes(nodes, (node, path) => {
    if (isRecord(node)) result.push(...htmlValues(node, path))
  })
  return result
}

export function documentHtmlLocations(document: {
  children?: DocumentNode[] | undefined
  templates?: { html: string }[] | undefined
  parentPages: { regions: Record<string, { html: string }> }[]
}): HtmlLocation[] {
  return [
    ...contentHtml(document.children ?? []),
    ...(document.templates ?? []).flatMap((template, index) => htmlValues({ ...template, type: 'template' }, ['templates', index])),
    ...document.parentPages.flatMap((parent, index) =>
      Object.entries(parent.regions).map(([name, region]) => {
        const path = ['parentPages', index, 'regions', name]
        return { html: region.html, path, fieldPath: [...path, 'html'], body: false, region: true }
      }),
    ),
  ]
}

export function dataAttributeValues(html: string, attributeName: string): string[] {
  const values: string[] = []
  const escapedName = attributeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const attribute = new RegExp(`\\b${escapedName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'gi')
  for (const match of html.matchAll(attribute)) values.push(match[1] ?? match[2] ?? match[3] ?? '')
  return values
}
