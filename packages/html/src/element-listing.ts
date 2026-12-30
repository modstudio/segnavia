// Lists what the elements of a piece of markup carry.
import { elements, parse } from './sanitize.ts'

export function attributeValues(html: string, attribute: string): string[] {
  const name = attribute.toLowerCase()
  return elements(parse(html).children).flatMap((element) => (element.attribs[name] === undefined ? [] : [element.attribs[name]]))
}

export interface HtmlElementAttributes {
  readonly name: string
  readonly attributes: Readonly<Record<string, string>>
}

export function htmlElementAttributes(html: string): HtmlElementAttributes[] {
  return elements(parse(html).children).map((element) => ({ name: element.name.toLowerCase(), attributes: element.attribs }))
}
