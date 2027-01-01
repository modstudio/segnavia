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
import { buildFlowViewDocument, buildPaginatedViewDocument, carriedOptions } from './book-view-document.ts'
import { type BuiltFrameDocument, buildFrameDocument, frameStyleSheets, newNonce } from './bridge.ts'
import { flowAlignmentScript } from './composer-aligned-lines.ts'
import { newDocumentToken } from './document-token.ts'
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
  const { css: fontCss, preflightSeed } = options
  const carried = carriedOptions({ ...options, documentToken: newDocumentToken() })
  const nonce = newNonce()
  if (options.layout === 'flow' && view.flow) return buildFlowViewDocument(view, { nonce, fontCss, ...carried })
  return buildPaginatedViewDocument(view, pagination, {
    nonce,
    fontCss,
    screen: { spread: options.spread ?? false },
    ...carried,
    profile: resolvePreflightProfile(options.profile),
    preflightSeed,
  })
}

export interface BookFrameDocument extends Omit<BuiltFrameDocument, 'html'> {
  title: string
  srcdoc: string
  scripts: Scripts
}

function titledFrame(title: string, scripts: Scripts, { html, ...built }: BuiltFrameDocument): BookFrameDocument {
  return { title, scripts, srcdoc: html, ...built }
}

export function bookFrame(view: BookView, options: BookFrameOptions = {}): BookFrameDocument {
  const title = view.title ?? bookLabel(view.lang)
  if (view.pagination) {
    return titledFrame(title, 'refuse', paginatedFrame(view, view.pagination, options))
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
    ...carriedOptions({ ...options, documentToken: newDocumentToken() }),
  })
  return titledFrame(title, view.scripts, document)
}

function continuousHtml(view: BookView, nonce: string): string {
  const html = applyLanguageStyles(view.html, view)
  const alignment = /\bdata-align\b/i.test(html) ? `<script nonce="${nonce}">${flowAlignmentScript()}</script>` : ''
  return html + alignment
}
