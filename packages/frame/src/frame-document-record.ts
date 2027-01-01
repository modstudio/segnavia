import type { BuiltFrameDocument } from './bridge.ts'

const expectedTokens = new WeakMap<HTMLIFrameElement, string>()

/** Remembers the token the document now written into a frame reports with, or that it has none. */
export function recordFrameDocument(iframe: HTMLIFrameElement, { documentToken }: Pick<BuiltFrameDocument, 'documentToken'>): void {
  if (documentToken === undefined) expectedTokens.delete(iframe)
  else expectedTokens.set(iframe, documentToken)
}

export interface TrustedFrameMessage {
  data: unknown
  /** Whether the message carried the frame's token. A scripted document is also written by the library, but has no token. */
  tokenMatched: boolean
}

function hasToken(data: unknown): data is { token: unknown } {
  return typeof data === 'object' && data !== null && 'token' in data
}

function withoutToken(data: unknown, expected: string): TrustedFrameMessage | null {
  if (!hasToken(data)) return null
  const { token, ...rest } = data
  return token === expected ? { data: rest, tokenMatched: true } : null
}

/**
 * The message a frame's own document sent, without its token. The window alone
 * does not prove that: it stays the same when another page replaces the
 * document. A frame with no recorded token is known by its window only.
 */
export function trustedFrameMessage(event: MessageEvent, frame: HTMLIFrameElement | null | undefined): TrustedFrameMessage | null {
  if (!frame) return null
  if (event.source !== frame.contentWindow) return null
  const expected = expectedTokens.get(frame)
  return expected === undefined ? { data: event.data, tokenMatched: false } : withoutToken(event.data, expected)
}
