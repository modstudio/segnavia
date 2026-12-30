// Names the image addresses the sanitizer takes out of a piece of asset markup.
import { activeContentFindings, htmlElementAttributes, type SanitizeOptions } from '@segnavia/html'

const IMAGE_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  img: ['src', 'srcset'],
  input: ['src'],
  source: ['src', 'srcset'],
  image: ['href', 'xlink:href'],
  feimage: ['href', 'xlink:href'],
}
// Carried by any element.
const ANY_IMAGE_ATTRIBUTES = ['poster', 'background']

// One entry for each place the markup names an image.
function attributeAddresses(markup: string): string[] {
  return htmlElementAttributes(markup).flatMap(({ name, attributes }) =>
    [...(IMAGE_ATTRIBUTES[name] ?? []), ...ANY_IMAGE_ATTRIBUTES].flatMap((attribute) => {
      const value = attributes[attribute]
      return value === undefined ? [] : [value]
    }),
  )
}

// A removed style finding carries each address it was refused for.
function styleAddresses(markup: string, options: SanitizeOptions): string[] {
  return activeContentFindings(markup, options)
    .filter((finding) => finding.construct !== undefined)
    .flatMap((finding) => finding.refusals)
    .filter((refusal) => refusal.kind === 'image')
    .map((refusal) => refusal.url)
}

/** The image addresses in `markup` that are missing from `clean`, its sanitized form. */
export function droppedImageAddresses(markup: string, clean: string, options: SanitizeOptions): string[] {
  const kept = new Set(attributeAddresses(clean))
  const removed = attributeAddresses(markup).filter((address) => !kept.has(address))
  return [...new Set([...removed, ...styleAddresses(markup, options)])]
}
