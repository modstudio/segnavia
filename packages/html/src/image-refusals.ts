// Sanitizes markup and says, for every image address that takes out of it, why.
// Removal is decided by the sanitizer's own predicates; only what counts as an
// image address is stated here. The data of an object, embed or frame is a
// document's address, so it is not counted.
import { type AssetRefusal, originDecision } from '@segnavia/format'
import type { ChildNode, Element } from 'domhandler'
import { isTag } from 'domhandler'
import { assetCss, cssImageAddresses } from './asset-css.ts'
import type { ResolvedLinkPolicy } from './link-policy.ts'
import {
  assetAttribute,
  insidePicture,
  parse,
  refusedAttribute,
  refusedElement,
  refusedSet,
  type SanitizeOptions,
  safeImageSource,
  sanitize,
  sanitizeLinkPolicy,
  srcsetCandidates,
} from './sanitize.ts'

export interface ImageSanitizeResult {
  /** What `sanitize` returns for the same markup and options. */
  html: string
  /** One refusal for each place an image address was taken out. */
  imageRefusals: AssetRefusal[]
}

interface Rules {
  options: SanitizeOptions
  links: ResolvedLinkPolicy
  refused: ReadonlySet<string>
}

function namesImage(element: Element, attribute: string): boolean {
  const tag = element.name.toLowerCase()
  if (attribute === 'background') return true
  if (tag === 'img') return attribute === 'src' || attribute === 'srcset'
  if (tag === 'source') return attribute === 'srcset' && insidePicture(element)
  if (tag === 'video') return attribute === 'poster'
  if (tag === 'input') return attribute === 'src' && element.attribs['type']?.toLowerCase() === 'image'
  return (tag === 'image' || tag === 'feimage') && (attribute === 'href' || attribute === 'xlink:href')
}

// For an address no approval would keep where it stands.
function removedRefusal(url: string, place: string): AssetRefusal {
  return {
    url,
    kind: 'image',
    reason: 'removed-markup',
    message: `${url} on ${place} is removed with the markup that holds it`,
    advice: 'carry it as an img src holding a data image or an approved address to clear this refusal',
    adviceFor: 'author',
  }
}

// A refused candidate drops the whole list, so each of the others is lost with it.
function srcsetRefusals(value: string, place: string, options: SanitizeOptions): AssetRefusal[] | undefined {
  return srcsetCandidates(value)?.map((candidate) => {
    if (safeImageSource(candidate)) return removedRefusal(candidate, place)
    const decision = originDecision(candidate, 'image', options.origins, options.keepScripts === true)
    return decision.allowed ? removedRefusal(candidate, place) : decision.refusal
  })
}

function lostAddress(element: Element, attribute: string, value: string, options: SanitizeOptions): AssetRefusal[] {
  const place = `<${element.name} ${attribute}>`
  const split = attribute === 'srcset' ? srcsetRefusals(value, place, options) : undefined
  if (split) return split
  // An empty string and no answer both say the sanitizer has no asset record of its own.
  const own = assetAttribute(element, attribute, value, options)
  return [own === undefined || own === '' ? removedRefusal(value, place) : own]
}

function cssSources(element: Element): { source: string; declarations: boolean }[] {
  const text = element.children.map((child) => ('data' in child ? child.data : '')).join('')
  const sheet = element.name.toLowerCase() === 'style' ? [{ source: text, declarations: false }] : []
  const inline = Object.entries(element.attribs).filter(([name]) => name.toLowerCase() === 'style')
  return [...sheet, ...inline.map(([, source]) => ({ source, declarations: true }))]
}

function cssRefusals(element: Element, removed: boolean, options: SanitizeOptions): AssetRefusal[] {
  return cssSources(element).flatMap(({ source, declarations }) =>
    removed
      ? cssImageAddresses(source).map((url) => removedRefusal(url, `<${element.name}> CSS`))
      : assetCss(source, declarations, options).refusals.filter((refusal) => refusal.kind === 'image'),
  )
}

function elementRefusals(element: Element, removed: boolean, { options, links }: Rules): AssetRefusal[] {
  const found = cssRefusals(element, removed, options)
  for (const [name, value] of Object.entries(element.attribs)) {
    const attribute = name.toLowerCase()
    if (!value.trim() || !namesImage(element, attribute)) continue
    if (!removed && refusedAttribute(element, name, value, links, options) === undefined) continue
    found.push(...lostAddress(element, attribute, value, options))
  }
  return found
}

function lostFrom(nodes: ChildNode[], removedAbove: boolean, rules: Rules): AssetRefusal[] {
  return nodes.flatMap((node) => {
    if (!isTag(node)) return []
    const removed = removedAbove || refusedElement(node, rules.refused, rules.options.keepScripts === true)
    return [...elementRefusals(node, removed, rules), ...lostFrom(node.children, removed, rules)]
  })
}

/** `sanitize`, with a refusal for every image address it removed. */
export function sanitizeNamingImages(markup: string, options: SanitizeOptions = {}): ImageSanitizeResult {
  const held = options.origins === undefined ? options : { ...options, origins: [...options.origins] }
  const rules = { options: held, links: sanitizeLinkPolicy(held), refused: refusedSet(held) }
  return { html: sanitize(markup, held), imageRefusals: lostFrom(parse(markup).children, false, rules) }
}
