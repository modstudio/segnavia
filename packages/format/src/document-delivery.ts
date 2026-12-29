import type { z } from 'zod'
import { renderIssuePath } from './closed-object.ts'
import { DELIVERY_ATTRIBUTE } from './condition-attributes.ts'
import type { DocumentShapeValue } from './document.ts'
import { documentHtmlLocations } from './document-html.ts'
import { nextTagAttributes } from './document-variable-html.ts'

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
    if (!html.toLowerCase().includes(DELIVERY_ATTRIBUTE)) return
    const refuse = (message: string) => {
      ctx.addIssue({
        code: 'custom',
        path,
        message: `${renderIssuePath(path)}: ${DELIVERY_ATTRIBUTE} ${message} to clear this refusal`,
      })
    }
    let cursor = 0
    for (let tag = nextTagAttributes(html, cursor); tag; tag = nextTagAttributes(html, cursor)) {
      cursor = tag.next
      const attributes = tag.attributes.filter(({ name }) => name.toLowerCase() === DELIVERY_ATTRIBUTE)
      if (!attributes.length) continue
      const issue = deliveryIssue(tag.name, attributes, body, declared)
      if (issue) refuse(issue)
    }
  }
  for (const { html, fieldPath, body } of documentHtmlLocations(document)) {
    if (fieldPath.at(-1) !== 'notes') check(html, fieldPath, body)
  }
}
