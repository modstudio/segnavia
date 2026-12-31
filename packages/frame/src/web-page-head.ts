// The head of a web page document: what a browser tab, a search engine and a
// link preview read. Every value comes from the host and is escaped here.

import { assetRefusalText, type OriginApproval, originDecision, Refusal } from '@segnavia/format'
import { escapeHtml } from './svg.ts'

export interface WebPageHead {
  title: string
  description?: string
  // The page's own public address, as an absolute http(s) URL.
  canonical?: string
  // A data image, or an address the `origins` option approves for images.
  icon?: string
  // The picture a link preview shows. Its address is an absolute http(s) URL.
  sharingImage?: { src: string; alt: string }
}

const VIEWPORT = 'width=device-width,initial-scale=1'

export function webPageRefusal(subject: string, message: string): Refusal {
  return new Refusal('web-page', message, { subject })
}

function publicAddress(field: string, value: string): string {
  if (URL.canParse(value)) {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  }
  throw webPageRefusal(
    field,
    `A web page document could not establish a public address from ${field} ${JSON.stringify(value)}; ` +
      'use an absolute http or https URL to clear this refusal.',
  )
}

// The host supplies the icon, so any image type is admitted, .ico included.
function iconAddress(field: string, origins: readonly OriginApproval[]): string {
  const value = field.trim()
  if (/^data:image\//i.test(value)) return value
  const decision = originDecision(value, 'image', origins, false)
  if (decision.allowed) return value
  throw webPageRefusal(
    'head.icon',
    `The policy of a web page document would block head.icon: ${assetRefusalText(decision.refusal)}. A data image also clears it.`,
  )
}

function tag(name: 'meta' | 'link', attributes: Record<string, string>): string {
  const written = Object.entries(attributes).map(([attribute, value]) => ` ${attribute}="${escapeHtml(value)}"`)
  return `<${name}${written.join('')}>`
}

/** The head elements beside the title, which the document builder writes. */
export function webPageHeadHtml(head: WebPageHead, origins: readonly OriginApproval[]): string {
  const canonical = head.canonical === undefined ? undefined : publicAddress('head.canonical', head.canonical)
  const icon = head.icon === undefined ? undefined : iconAddress(head.icon, origins)
  const sharingImage =
    head.sharingImage === undefined
      ? undefined
      : { src: publicAddress('head.sharingImage.src', head.sharingImage.src), alt: head.sharingImage.alt }
  const property = (name: string, content: string) => tag('meta', { property: name, content })
  return [
    tag('meta', { name: 'viewport', content: VIEWPORT }),
    ...(head.description === undefined ? [] : [tag('meta', { name: 'description', content: head.description })]),
    ...(canonical === undefined ? [] : [tag('link', { rel: 'canonical', href: canonical })]),
    ...(icon === undefined ? [] : [tag('link', { rel: 'icon', href: icon })]),
    property('og:title', head.title),
    ...(head.description === undefined ? [] : [property('og:description', head.description)]),
    ...(canonical === undefined ? [] : [property('og:url', canonical)]),
    ...(sharingImage === undefined ? [] : [property('og:image', sharingImage.src), property('og:image:alt', sharingImage.alt)]),
  ].join('')
}
