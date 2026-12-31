// A page as a complete web page document, served at its own public address
// with no frame around it. Its isolation comes from the returned policy: the
// sandbox directive gives the document an opaque origin, and no script runs.
// Pure string building, so the browser and a server produce the same bytes.

import { type OriginApproval, pageDirection, printProperties } from '@segnavia/format'
import {
  applyLanguageStyles,
  bindingPaths,
  documentLanguage,
  type HtmlPage,
  htmlElementAttributes,
  type LinkPolicy,
  sanitize,
} from '@segnavia/html'
import { type BuiltFrameDocument, buildFrameDocument, frameStyleSheets } from './bridge.ts'
import { type WebPageHead, webPageHeadHtml, webPageRefusal } from './web-page-head.ts'

export type { WebPageHead } from './web-page-head.ts'

export interface WebPageDocumentOptions {
  head: WebPageHead
  // Links the page may hold; any other link loses its address.
  links: LinkPolicy
  origins?: Iterable<OriginApproval>
  // Styles the host applies to every document it shows, such as its house style.
  css?: string
  baseCss?: string
}

// Links open in the same tab or a new one, and a page opened in a new tab
// keeps its own origin. A browser honors this directive only in a header.
const SANDBOX = 'sandbox allow-popups allow-popups-to-escape-sandbox'

function refuseUnservable(page: HtmlPage): void {
  if (page.scripts !== 'refuse') {
    throw webPageRefusal(
      'scripts',
      `A web page document runs no author scripts, and this page has scripts: ${JSON.stringify(page.scripts)}; ` +
        "set scripts to 'refuse', or show the page in <segnavia-page>, to clear this refusal.",
    )
  }
  if (page.printedPages !== undefined) {
    throw webPageRefusal(
      'printedPages',
      'A web page document flows on screen, and this page is composed into printed pages; ' +
        'remove printedPages, or build it with printedPageDocument, to clear this refusal.',
    )
  }
  const slots = [...new Set(bindingPaths(page.html, 'slot'))].map((slot) => JSON.stringify(slot))
  if (slots.length > 0) {
    throw webPageRefusal(
      'slots',
      `A web page document could not establish values for slots ${slots.join(', ')}; ` +
        'fill the page with prepareSlots and its apply method, or remove the data-slot bindings, to clear this refusal.',
    )
  }
}

// The document always opens with a root of its own, because the frame builder
// writes the language and direction into the first root it finds, and author
// text can hold one inside an attribute. The parser adds an authored root's
// other attributes to this one.
function webPageMarkup(body: string, head: string): string {
  const authoredRoot = htmlElementAttributes(body).some((element) => element.name === 'html')
  return authoredRoot ? `<html>${head}${body}` : `<html><head>${head}</head><body>${body}</body></html>`
}

/**
 * Builds a prepared page, filled and with its motifs expanded, as a web page document.
 * The host must send `policy` as the Content-Security-Policy header: without it the page is not sandboxed.
 */
export function webPageDocument(page: HtmlPage, options: WebPageDocumentOptions): BuiltFrameDocument {
  refuseUnservable(page)
  const origins = [...(options.origins ?? [])]
  const headHtml = webPageHeadHtml(options.head, origins)
  // An author's meta elements would compete with the head the host supplies.
  const body = sanitize(applyLanguageStyles(page.html, page), {
    links: options.links,
    origins,
    dataFonts: true,
    refuseElements: ['meta'],
  })
  const lang = documentLanguage(body) ?? page.lang
  // Link previews read only the start of a document, so the head's facts come
  // before host styles, which can carry whole fonts.
  const head = `${headHtml}${options.css ? `<style>${options.css}</style>` : ''}`
  const built = buildFrameDocument(webPageMarkup(body, head), {
    scripts: 'refuse',
    bridge: false,
    nonce: '',
    title: options.head.title,
    dir: pageDirection({ dir: page.dir, lang, html: body }),
    ...(lang === undefined ? {} : { lang }),
    sheets: frameStyleSheets(page.style, page.brand, `${page.print ? printProperties(page.print) : ''}${options.baseCss ?? ''}`),
    origins,
  })
  return { html: built.html, policy: `${built.policy}; ${SANDBOX}` }
}
