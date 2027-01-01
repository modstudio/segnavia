import type { FrameMessage } from './bridge-message.ts'
import { followedLinksFor } from './follow-links-property.ts'
import { MESSAGE } from './frame-message-types.ts'

export interface LinkFollowDetail {
  href: string
}

const LINK_FOLLOW_EVENT = 'segnavia-link-follow'

/**
 * Raises the followed link when the policy that applies, of `target` or else
 * of `fallback`, allows it. `messageFrom` reads one only from a document that
 * holds the library's token, so a scripted frame, a host's own URL and a
 * document that replaced the frame's own cannot send it. The library never
 * opens the address.
 */
export function dispatchLinkFollow(target: EventTarget, message: FrameMessage | null, fallback: object | null = null): boolean {
  if (message?.type !== MESSAGE.linkFollow || message.href === undefined) return false
  const href = followedLinksFor(target, fallback)?.resolve(message.href)
  if (href === undefined) return false
  target.dispatchEvent(new CustomEvent<LinkFollowDetail>(LINK_FOLLOW_EVENT, { detail: { href }, bubbles: true, composed: true }))
  return true
}
