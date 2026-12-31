// An href on these elements is a link the reader follows. On any other
// element, an href is a resource the page fetches.
export const LINK_ELEMENTS = new Set(['a', 'area'])

/**
 * Governs hrefs on link elements (`a` and `area`) only. An href on any other
 * element is judged as a fetch: a same-document fragment or a safe data image.
 */
export interface LinkPolicy {
  // Absolute URL protocols a link may use.
  protocols: Iterable<string>
  // Origins that http(s) links may use.
  origins?: Iterable<string>
  // Whether fragment-only links are allowed; defaults to true.
  fragments?: boolean
}

export interface ResolvedLinkPolicy {
  protocols: ReadonlySet<string>
  origins?: Set<string>
  fragments: boolean
}

const FORBIDDEN_LINK_PROTOCOLS = new Set(['javascript:', 'vbscript:', 'data:'])

function normalizedProtocol(protocol: string): string {
  const normalized = protocol.toLowerCase()
  if (!/^[a-z][a-z\d+.-]*:$/.test(normalized)) {
    throw new TypeError(`links.protocols contains ${JSON.stringify(protocol)}; use URL protocols such as "https:" to clear this refusal`)
  }
  if (FORBIDDEN_LINK_PROTOCOLS.has(normalized)) {
    throw new TypeError(`links.protocols contains ${JSON.stringify(protocol)}; remove it from links.protocols to clear this refusal`)
  }
  return normalized
}

function normalizedOrigin(origin: string): string {
  try {
    const parsed = new URL(origin)
    if (parsed.origin !== 'null') return parsed.origin.toLowerCase()
  } catch {}
  throw new TypeError(`links.origins contains ${JSON.stringify(origin)}; use an absolute URL origin to clear this refusal`)
}

export function resolveLinkPolicy(policy: LinkPolicy): ResolvedLinkPolicy {
  return {
    protocols: new Set([...policy.protocols].map(normalizedProtocol)),
    origins: policy.origins === undefined ? undefined : new Set([...policy.origins].map(normalizedOrigin)),
    fragments: policy.fragments ?? true,
  }
}

export function defaultLinkPolicy(origins: Set<string>, fragments: boolean): ResolvedLinkPolicy {
  return { protocols: new Set(['https:']), origins, fragments }
}

// The URL parser removes ASCII tabs, LF and CR throughout, then trims
// surrounding C0 controls and spaces.
export function urlParserText(value: string): string {
  const withoutParserWhitespace = value.replace(/[\t\n\r]/g, '')
  let start = 0
  while (start < withoutParserWhitespace.length && withoutParserWhitespace.charCodeAt(start) <= 0x20) start += 1
  let end = withoutParserWhitespace.length
  while (end > start && withoutParserWhitespace.charCodeAt(end - 1) <= 0x20) end -= 1
  return withoutParserWhitespace.slice(start, end)
}

function allowedUrl(value: string, policy: ResolvedLinkPolicy): URL | undefined {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return undefined
  }
  if (FORBIDDEN_LINK_PROTOCOLS.has(parsed.protocol) || !policy.protocols.has(parsed.protocol)) return undefined
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return parsed
  return policy.origins === undefined || policy.origins.has(parsed.origin.toLowerCase()) ? parsed : undefined
}

export function linkAllowed(value: string, policy: ResolvedLinkPolicy): boolean {
  if (urlParserText(value).startsWith('#')) return policy.fragments
  return allowedUrl(value, policy) !== undefined
}

/** Returns an absolute address as its policy judged it, or undefined for a relative, fragment-only or refused one. */
export type LinkResolver = (href: string) => string | undefined

/** Reads a link policy once and judges one address at a time. An invalid policy throws here, not at the address. */
export function linkResolver(policy: LinkPolicy): LinkResolver {
  const resolved = resolveLinkPolicy(policy)
  return (href) => allowedUrl(href, resolved)?.href
}
