import { z } from 'zod'
import type { AdviceFor } from './refusal.ts'

export type FetchKind = 'script' | 'style' | 'font' | 'image' | 'media'
export const FETCH_KINDS = ['script', 'style', 'font', 'image', 'media'] as const satisfies readonly FetchKind[]

export const OriginApproval = z.strictObject(
  {
    origin: z.string({ error: 'An origin approval needs an origin string; change origins[].origin to clear this refusal.' }),
    kinds: z
      .array(z.enum(FETCH_KINDS), {
        error:
          'An origin approval needs an array of script, style, font, image, or media kinds; change origins[].kinds to clear this refusal.',
      })
      .readonly(),
    pathname: z
      .string({ error: 'An origin approval pathname needs to be a string; change origins[].pathname to clear this refusal.' })
      .optional(),
  },
  {
    error: (issue) =>
      issue.code === 'unrecognized_keys'
        ? `An origin approval has unknown field ${JSON.stringify(issue.keys[0])}; remove it to clear this refusal.`
        : 'An origin approval needs an object with origin and kinds; change origins[] to clear this refusal.',
  },
)
export type OriginApproval = z.output<typeof OriginApproval>

export type AssetRefusalReason =
  | 'not-absolute'
  | 'unapproved-origin'
  | 'outside-approved-path'
  | 'unversioned-script'
  | 'scripts-off'
  | 'unreadable-srcset'
  | 'removed-markup'

export interface AssetRefusal {
  url: string
  origin?: string | undefined
  kind: FetchKind
  reason: AssetRefusalReason
  message: string
  advice: string
  adviceFor: AdviceFor
}

export function assetRefusalText(refusal: AssetRefusal): string {
  return `${refusal.message}; ${refusal.advice}`
}

export function authoredOrigin(value: string | URL): string | undefined {
  try {
    const origin = (typeof value === 'string' ? new URL(value) : value).origin.toLowerCase()
    return origin === 'null' ? undefined : origin
  } catch {
    return undefined
  }
}

export function potentiallyTrustworthy(url: URL): boolean {
  if (url.protocol === 'https:') return true
  if (url.protocol !== 'http:') return false
  const hostname = url.hostname
  return hostname === 'localhost' || hostname.endsWith('.localhost') || /^127(?:\.\d{1,3}){3}$/.test(hostname)
}

export type OriginDecision = { allowed: true; origin: string } | { allowed: false; refusal: AssetRefusal }

const VERSIONED_SCRIPT_PATHS: Record<string, RegExp> = {
  'https://cdn.jsdelivr.net': /^\/npm\/(?:@[^/]+\/)?[^/@]+@(\d+\.\d+\.\d+)(?:\/|$)/,
  'https://unpkg.com': /^\/(?:@[^/]+\/)?[^/@]+@(\d+\.\d+\.\d+)(?:\/|$)/,
  'https://cdnjs.cloudflare.com': /^\/ajax\/libs\/[^/]+\/(\d+\.\d+\.\d+)(?:\/|$)/,
  'https://cdn.tailwindcss.com': /^\/(\d+\.\d+\.\d+)(?:\/|$)/,
  'https://code.jquery.com': /^\/jquery-(\d+\.\d+\.\d+)(?:\.slim)?(?:\.min)?\.js$/,
}

export const DEFAULT_ORIGINS: readonly OriginApproval[] = [
  { origin: 'https://fonts.googleapis.com', kinds: ['style'] },
  { origin: 'https://fonts.gstatic.com', kinds: ['font'] },
  { origin: 'https://api.iconify.design', kinds: ['image'] },
  { origin: 'https://images.unsplash.com', kinds: ['image'] },
  { origin: 'https://plus.unsplash.com', kinds: ['image'] },
  { origin: 'https://images.pexels.com', kinds: ['image'] },
  { origin: 'https://cdnjs.cloudflare.com', kinds: ['script'] },
  { origin: 'https://cdn.jsdelivr.net', kinds: ['script'] },
  { origin: 'https://cdn.jsdelivr.net', kinds: ['style'], pathname: '/fontsource/css' },
  { origin: 'https://cdn.jsdelivr.net', kinds: ['font'], pathname: '/fontsource/fonts' },
  { origin: 'https://unpkg.com', kinds: ['script'] },
  { origin: 'https://cdn.tailwindcss.com', kinds: ['script'] },
  { origin: 'https://code.jquery.com', kinds: ['script'] },
]

function readOrigins(values: Iterable<string> | undefined, bare: boolean): Set<string> {
  const result = new Set<string>()
  for (const value of values ?? []) {
    try {
      const url = new URL(value)
      const origin = authoredOrigin(url)
      if (origin && potentiallyTrustworthy(url) && (!bare || (url.pathname === '/' && !url.search && !url.hash))) result.add(origin)
    } catch {
      // Invalid URLs are absent from the readable origin set.
    }
  }
  return result
}

export function originSet(values: Iterable<string> | undefined): Set<string> {
  return readOrigins(values, false)
}

function strictOriginSet(values: Iterable<string> | undefined): Set<string> {
  return readOrigins(values, true)
}

const READABLE_PATHNAME = /^\/(?:[A-Za-z0-9._~!$&'()*+=:@/-]|%[0-9A-Fa-f]{2})*$/
const ENCODED_SEPARATOR = /%(?:2f|5c)/i

function readablePathname(value: string, origin: string): string | undefined {
  if (!READABLE_PATHNAME.test(value) || /%2e/i.test(value) || ENCODED_SEPARATOR.test(value)) return undefined
  try {
    if (new URL(value, origin).pathname !== value) return undefined
  } catch {
    return undefined
  }
  return value === '/' ? undefined : value.replace(/\/+$/, '')
}

function readableApproval(approval: OriginApproval): { origin: string; pathname: string | undefined } | undefined {
  const origin = [...strictOriginSet([approval.origin])][0]
  if (origin === undefined) return undefined
  const pathname = approval.pathname === undefined ? undefined : readablePathname(approval.pathname, origin)
  if (approval.pathname !== undefined && pathname === undefined && approval.pathname !== '/') return undefined
  return { origin, pathname }
}

function readableApprovals(approvals: Iterable<OriginApproval> | undefined): OriginApproval[] {
  const result: OriginApproval[] = []
  const seen = new Set<string>()
  for (const approval of [...DEFAULT_ORIGINS, ...(approvals ?? [])]) {
    const readable = readableApproval(approval)
    if (readable === undefined) continue
    const { origin, pathname } = readable
    for (const kind of approval.kinds) {
      const key = JSON.stringify([origin, kind, pathname])
      if (seen.has(key)) continue
      seen.add(key)
      result.push(pathname === undefined ? { origin, kinds: [kind] } : { origin, kinds: [kind], pathname })
    }
  }
  return result
}

function approvalsFor(approvals: Iterable<OriginApproval> | undefined, kind: FetchKind, scripts: boolean): OriginApproval[] {
  if (kind === 'script' && !scripts) return []
  return readableApprovals(approvals).filter((approval) => approval.kinds.includes(kind))
}

/**
 * Returns the origins approved for a kind as a whole. This leaves out approvals scoped to a path, so a Content-Security-Policy
 * built from it would drop those approvals; build CSP sources from `approvedSources`.
 */
export function approvedOrigins(approvals: Iterable<OriginApproval> | undefined, kind: FetchKind, scripts: boolean): Set<string> {
  return new Set(
    approvalsFor(approvals, kind, scripts)
      .filter((approval) => approval.pathname === undefined)
      .map((approval) => approval.origin),
  )
}

/**
 * Returns the CSP sources approved for a kind: a bare origin for an unscoped approval, or the origin plus the path prefix both
 * without and with a trailing slash, which covers the prefix and its whole-segment descendants.
 */
export function approvedSources(approvals: Iterable<OriginApproval> | undefined, kind: FetchKind, scripts: boolean): Set<string> {
  const result = new Set<string>()
  for (const approval of approvalsFor(approvals, kind, scripts)) {
    if (approval.pathname === undefined) {
      result.add(approval.origin)
      continue
    }
    const source = `${approval.origin}${approval.pathname}`
    result.add(source)
    result.add(`${source}/`)
  }
  return result
}

function readableRequestPrefix(pathname: string, origin: string): string | undefined {
  let end = pathname.length
  while (end > 0) {
    const prefix = readablePathname(pathname.slice(0, end), origin)
    if (prefix) return prefix
    end = pathname.lastIndexOf('/', end - 1)
  }
  return undefined
}

interface PathRefusalInput {
  value: string
  url: URL
  origin: string
  kind: FetchKind
  candidates: OriginApproval[]
}

function pathRefusal({ value, url, origin, kind, candidates }: PathRefusalInput): AssetRefusal | undefined {
  const prefixes = candidates.map((approval) => approval.pathname).filter((pathname): pathname is string => pathname !== undefined)
  if (prefixes.length !== candidates.length) return undefined
  const separator = ENCODED_SEPARATOR.exec(url.pathname)?.[0]
  const matches = prefixes.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))
  if (!separator && matches) return undefined
  const suggestedPathname = readableRequestPrefix(url.pathname, origin)
  const prefixList = prefixes.map((prefix) => JSON.stringify(prefix)).join(', ')
  const suggestedApproval =
    suggestedPathname === undefined
      ? `{ origin: ${JSON.stringify(origin)}, kinds: [${JSON.stringify(kind)}] }`
      : `{ origin: ${JSON.stringify(origin)}, kinds: [${JSON.stringify(kind)}], pathname: ${JSON.stringify(suggestedPathname)} }`
  return {
    url: value,
    origin,
    kind,
    reason: 'outside-approved-path',
    message: separator
      ? `${url.href} contains encoded path separator ${separator}`
      : `${url.href} is outside the approved ${kind} path prefixes at ${origin}: ${prefixList}`,
    advice: separator
      ? 'use literal path separators instead of encoded separators to clear this refusal'
      : `add ${suggestedApproval} to origins to clear this refusal`,
    adviceFor: separator ? 'author' : 'host',
  }
}

function unapprovedOriginRefusal(value: string, url: URL, origin: string | undefined, kind: FetchKind): AssetRefusal {
  if (origin !== undefined && !potentiallyTrustworthy(url)) {
    return {
      url: value,
      origin,
      kind,
      reason: 'unapproved-origin',
      message: `${url.href} is not https or loopback http`,
      advice: 'serve it over https, or over http from a loopback host, from an approved origin to clear this refusal',
      adviceFor: 'author',
    }
  }
  if (origin !== undefined) {
    return {
      url: value,
      origin,
      kind,
      reason: 'unapproved-origin',
      message: `${url.href} at origin ${origin} is not approved for ${kind}`,
      advice: `add { origin: ${JSON.stringify(origin)}, kinds: [${JSON.stringify(kind)}] } to origins to clear this refusal`,
      adviceFor: 'host',
    }
  }
  return {
    url: value,
    kind,
    reason: 'unapproved-origin',
    message: `${url.href} has no origin approved for ${kind}`,
    advice: 'use an absolute URL at a potentially trustworthy approved origin to clear this refusal',
    adviceFor: 'author',
  }
}

export function originDecision(
  value: string,
  kind: FetchKind,
  approvals: Iterable<OriginApproval> | undefined,
  scripts: boolean,
): OriginDecision {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return {
      allowed: false,
      refusal: {
        url: value,
        kind,
        reason: 'not-absolute',
        message: `${JSON.stringify(value)} is not an absolute URL at a potentially trustworthy origin`,
        advice: 'an absolute URL at an approved origin clears this refusal',
        adviceFor: 'author',
      },
    }
  }
  const origin = authoredOrigin(url)
  const candidates = origin ? approvalsFor(approvals, kind, scripts).filter((approval) => approval.origin === origin) : []
  if (!origin || !potentiallyTrustworthy(url) || candidates.length === 0) {
    return { allowed: false, refusal: unapprovedOriginRefusal(value, url, origin, kind) }
  }
  const outsidePath = pathRefusal({ value, url, origin, kind, candidates })
  if (outsidePath) return { allowed: false, refusal: outsidePath }
  const shape = kind === 'script' ? VERSIONED_SCRIPT_PATHS[origin] : undefined
  if (shape && !shape.test(url.pathname)) {
    return {
      allowed: false,
      refusal: {
        url: value,
        origin,
        kind,
        reason: 'unversioned-script',
        message: `${url.href} does not name an exact x.y.z package version`,
        advice: 'use an exact version to clear this refusal',
        adviceFor: 'author',
      },
    }
  }
  return { allowed: true, origin }
}
