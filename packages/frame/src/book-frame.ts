import {
  type BookView,
  type BookViewPagination,
  type OriginApproval,
  type PreflightEntry,
  type PreflightProfileInput,
  resolveDirection,
  resolvePreflightProfile,
  type Scripts,
} from '@segnavia/format'
import { applyLanguageStyles } from '@segnavia/html'
import type { BookLayout } from './book-presentation.ts'
import { buildFlowViewDocument, buildPaginatedViewDocument } from './book-view-document.ts'
import { type BuiltFrameDocument, buildFrameDocument, frameStyleSheets, newNonce } from './bridge.ts'
import { flowAlignmentScript } from './composer-aligned-lines.ts'
import { bookLabel } from './labels.ts'
import type { LoadedLayoutScript } from './layout.ts'

interface BookFrameOptions {
  css?: string | undefined
  spread?: boolean | undefined
  layout?: BookLayout | undefined
  origins?: Iterable<OriginApproval> | undefined
  layoutScripts?: readonly LoadedLayoutScript[] | undefined
  profile?: PreflightProfileInput | undefined
  preflightSeed?: PreflightEntry[] | undefined
  reportLinks?: boolean | undefined
}

function paginatedFrame(view: BookView, pagination: BookViewPagination, options: BookFrameOptions): BuiltFrameDocument {
  const { css: fontCss, layoutScripts, preflightSeed, reportLinks } = options
  const nonce = newNonce()
  if (options.layout === 'flow' && view.flow) return buildFlowViewDocument(view, { nonce, fontCss, layoutScripts, reportLinks })
  return buildPaginatedViewDocument(view, pagination, {
    nonce,
    fontCss,
    screen: { spread: options.spread ?? false },
    layoutScripts,
    profile: resolvePreflightProfile(options.profile),
    preflightSeed,
    reportLinks,
  })
}

export function bookFrame(
  view: BookView,
  options: BookFrameOptions = {},
): { title: string; srcdoc: string; policy: string; scripts: Scripts } {
  const title = view.title ?? bookLabel(view.lang)
  if (view.pagination) {
    const document = paginatedFrame(view, view.pagination, options)
    return { title, scripts: 'refuse', srcdoc: document.html, policy: document.policy }
  }
  const nonce = newNonce()
  const document = buildFrameDocument(continuousHtml(view, nonce), {
    scripts: view.scripts,
    nonce,
    dir: resolveDirection(view.dir, view.lang, view.title ?? ''),
    lang: view.lang,
    sheets: frameStyleSheets(view.style, view.brand, options.css, { styleSets: view.styleSets }),
    relayKeys: false,
    reportHeight: false,
    origins: options.origins ?? [],
    fonts: view.style?.fonts,
    layoutScripts: options.layoutScripts,
    reportLinks: options.reportLinks,
  })
  return { title, scripts: view.scripts, srcdoc: document.html, policy: document.policy }
}

function continuousHtml(view: BookView, nonce: string): string {
  const html = applyLanguageStyles(view.html, view)
  const alignment = /\bdata-align\b/i.test(html) ? `<script nonce="${nonce}">${flowAlignmentScript()}</script>` : ''
  return html + alignment
}
