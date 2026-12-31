import type { FrameMessage } from './bridge-message.ts'
import { followedLinksFor } from './follow-links-property.ts'
import { MESSAGE } from './frame-message-types.ts'

export interface LinkFollowDetail {
  href: string
}

const LINK_FOLLOW_EVENT = 'segnavia-link-follow'

/**
 * Raises the followed link when it carries the token of the owner whose policy
 * applies, `target` or else `fallback`, and that policy allows it. The library
 * writes the token only into a document that refuses author scripts, so a
 * scripted frame, a host's own URL and a document that replaced the frame's
 * own cannot send it. The library never opens the address.
 */
export function dispatchLinkFollow(target: EventTarget, message: FrameMessage | null, fallback: object | null = null): boolean {
  if (message?.type !== MESSAGE.linkFollow || message.href === undefined) return false
  const links = followedLinksFor(target, fallback)
  if (links === undefined || message.token !== links.token) return false
  const href = links.resolve(message.href)
  if (href === undefined) return false
  target.dispatchEvent(new CustomEvent<LinkFollowDetail>(LINK_FOLLOW_EVENT, { detail: { href }, bubbles: true, composed: true }))
  return true
}
