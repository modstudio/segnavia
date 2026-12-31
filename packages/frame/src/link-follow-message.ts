export const LINK_FOLLOW_LIMIT = 2048

export interface LinkFollowMessage<Type extends string = string> {
  type: Type
  href: string
}

/** Accepts exactly a type and one bounded address. */
export function linkFollowMessage(data: unknown, type: string): LinkFollowMessage | null {
  if (typeof data !== 'object' || data === null) return null
  if (Object.keys(data).length !== 2 || !('type' in data) || !('href' in data)) return null
  const { href } = data
  return data.type === type && typeof href === 'string' && href.length <= LINK_FOLLOW_LIMIT ? { type, href } : null
}
