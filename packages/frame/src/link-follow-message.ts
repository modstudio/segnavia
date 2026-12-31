export const LINK_FOLLOW_LIMIT = 2048
const LINK_TOKEN_LIMIT = 64

export interface LinkFollowMessage<Type extends string = string> {
  type: Type
  href: string
  token: string
}

function boundedText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit
}

/** Accepts exactly a type, one bounded address and one bounded token. */
export function linkFollowMessage(data: unknown, type: string): LinkFollowMessage | null {
  if (typeof data !== 'object' || data === null || Object.keys(data).length !== 3) return null
  if (!('type' in data && 'href' in data && 'token' in data) || data.type !== type) return null
  const { href, token } = data
  return boundedText(href, LINK_FOLLOW_LIMIT) && boundedText(token, LINK_TOKEN_LIMIT) ? { type, href, token } : null
}
