import { readSlotOverflowMarker } from '@segnavia/html'

/** Selects the path lines an author asked to centre by their printed letters. */
export const INK_CENTER_SELECTOR = '[data-path-align="ink-center"]'
/** Set on a frame's root once the bridge has been through the marked lines. */
export const INK_CENTERED_ATTRIBUTE = 'data-segnavia-ink-centered'

/** Whether a document, or one it carries in a `srcdoc`, marks a line to centre by its ink. */
export function documentMarksInkCenter(html: string): boolean {
  // The pattern opens on the attribute's name, which the engine finds quickly in megabytes of inline fonts.
  for (const match of html.matchAll(/data-path-align\s*=\s*(?:"|'|&quot;|&#39;)?ink-center(?![\w-])/gi)) {
    if (/\s/.test(html.charAt(match.index - 1))) return true
  }
  return false
}

/** Whether filled HTML asks the bridge to fit a slot's overflow or to centre a line by its ink. */
export function documentNeedsSlotFit(html: string): boolean {
  if (documentMarksInkCenter(html)) return true
  const marker = /\bdata-slot-overflow\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi
  for (const match of html.matchAll(marker)) {
    const value = match[1] ?? match[2] ?? match[3] ?? ''
    if (readSlotOverflowMarker(value)) return true
  }
  return false
}
