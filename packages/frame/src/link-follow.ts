import type { Scripts } from '@segnavia/format'
import type { FrameMessage } from './bridge-message.ts'
import { linkResolverFor } from './follow-links-property.ts'
import { MESSAGE } from './frame-message-types.ts'

export interface LinkFollowDetail {
  href: string
}

const LINK_FOLLOW_EVENT = 'segnavia-link-follow'

// Frames showing a document the library built with author scripts refused. A
// frame that runs scripts, or that shows a host's own URL, could send an
// address without a click, so it is never recorded and never believed.
const refusedScriptFrames = new WeakSet<HTMLIFrameElement>()

/** Records how the document written to a frame treats author scripts. */
export function recordFrameScripts(frame: HTMLIFrameElement, scripts: Scripts | undefined): void {
  if (scripts === 'refuse') refusedScriptFrames.add(frame)
  else refusedScriptFrames.delete(frame)
}

/** The frame an event came from, by its source window alone. */
export function sourceFrame(event: MessageEvent, frames: Iterable<HTMLIFrameElement>): HTMLIFrameElement | undefined {
  return [...frames].find((frame) => frame.contentWindow !== null && frame.contentWindow === event.source)
}

/**
 * Raises the followed link when `target`, or else `fallback`, holds a policy
 * that allows it. The library never opens the address.
 */
export function dispatchLinkFollow(
  target: EventTarget,
  message: FrameMessage | null,
  frame: HTMLIFrameElement | null | undefined,
  fallback: object | null = null,
): boolean {
  if (message?.type !== MESSAGE.linkFollow || message.href === undefined) return false
  if (!frame || !refusedScriptFrames.has(frame)) return false
  const resolve = linkResolverFor(target) ?? linkResolverFor(fallback)
  const href = resolve?.(message.href)
  if (href === undefined) return false
  target.dispatchEvent(new CustomEvent<LinkFollowDetail>(LINK_FOLLOW_EVENT, { detail: { href }, bubbles: true, composed: true }))
  return true
}
