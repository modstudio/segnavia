import type { z } from 'zod'
import { renderIssuePath } from './closed-object.ts'
import type { DocumentShapeValue } from './document.ts'
import { walkDocumentNodes } from './document-node-refinement.ts'
import { nextTagAttributes } from './document-variable-html.ts'

const marker = 'data-segnavia-delivery'
const voidElements = 'area base br col embed hr img input link meta param source track wbr'
const replaced = new Set(`${voidElements} audio video canvas iframe object picture svg math select textarea`.split(' '))

function deliveryIssue(element: string, attributes: { value?: string }[], body: boolean, declared: Set<string>): string | undefined {
  const name = attributes[0]?.value ?? ''
  if (!body) return 'belongs in body HTML. Move it from the template or region to a body block or span'
  if (replaced.has(element.toLowerCase())) return `cannot label <${element}>. Move it to a text block or span`
  if (attributes.length > 1 || !/^\S+$/.test(name)) return 'needs one name. Use one declared delivery name per element'
  if (!declared.has(name)) return `names undeclared delivery ${JSON.stringify(name)}. Declare it in deliveries or remove the attribute`
  return undefined
}

export function refineDeliveries(document: DocumentShapeValue, ctx: z.RefinementCtx): void {
  const declared = new Set(document.deliveries?.map(({ name }) => name))
  function check(html: string, path: PropertyKey[], body: boolean): void {
    if (!html.toLowerCase().includes(marker)) return
    const refuse = (message: string) => {
      ctx.addIssue({
        code: 'custom',
        path,
        message: `${renderIssuePath(path)}: ${marker} ${message} to clear this refusal`,
      })
    }
    let cursor = 0
    for (let tag = nextTagAttributes(html, cursor); tag; tag = nextTagAttributes(html, cursor)) {
      cursor = tag.next
      const attributes = tag.attributes.filter(({ name }) => name.toLowerCase() === marker)
      if (!attributes.length) continue
      const issue = deliveryIssue(tag.name, attributes, body, declared)
      if (issue) refuse(issue)
    }
  }
  walkDocumentNodes(document.children, (node, path) => {
    if (node.type === 'flow' || node.type === 'part') check(node.html ?? '', [...path, 'html'], true)
    if (node.type === 'slide' && 'kind' in node.content && node.content.kind === 'html') {
      check(node.content.html, [...path, 'content', 'html'], true)
    }
    if (node.type === 'page') {
      if (node.body && 'html' in node.body) check(node.body.html, [...path, 'body', 'html'], true)
      for (const [name, html] of Object.entries(node.regions ?? {})) check(html, [...path, 'regions', name], false)
    }
  })
  document.templates.forEach(({ html }, index) => {
    check(html, ['templates', index, 'html'], false)
  })
  document.parentPages.forEach(({ regions }, index) => {
    for (const [name, region] of Object.entries(regions)) check(region.html, ['parentPages', index, 'regions', name, 'html'], false)
  })
}
