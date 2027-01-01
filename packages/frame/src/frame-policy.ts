import { approvedSources, type FetchKind, type Scripts } from '@segnavia/format'
import type { FrameOptions } from './bridge.ts'

const SCRIPTED_DIRECTIVES = ['media-src data: blob:', "connect-src 'none'", "frame-src 'none'", 'worker-src blob:']

/** A document that refuses author scripts runs only what carries the nonce, and one without a bridge runs nothing. */
function scriptDirective(options: FrameOptions, scripts: Scripts, origins: string): string {
  if (options.bridge === false) return "script-src 'none'"
  return scripts === 'refuse' ? `script-src 'nonce-${options.nonce}'` : `script-src 'self' 'unsafe-inline' 'unsafe-eval'${origins}`
}

/** The policy a frame document is written under, before any the host adds. */
export function framePolicy(options: FrameOptions, scripts: Scripts): string {
  const origins = options.origins === undefined ? undefined : [...options.origins]
  const sources = (kind: FetchKind) => {
    const values = [...approvedSources(origins, kind, scripts === 'sandboxed')].sort()
    return values.length ? ` ${values.join(' ')}` : ''
  }
  const refusedDirectives = [
    'media-src * data: blob:',
    options.layoutScripts?.length ? "connect-src 'none'" : 'connect-src *',
    'frame-src *',
    "worker-src 'none'",
  ]
  return [
    "default-src 'none'",
    scriptDirective(options, scripts, sources('script')),
    `style-src 'unsafe-inline'${sources('style')}`,
    `font-src data:${sources('font')}`,
    `img-src data: blob:${sources('image')}`,
    ...(scripts === 'refuse' ? refusedDirectives : SCRIPTED_DIRECTIVES),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}
