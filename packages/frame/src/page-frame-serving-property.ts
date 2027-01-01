import type { OriginApproval, Page } from '@segnavia/format'
import type { LinkPolicy } from '@segnavia/html'
import { defineElementPropertyAccessors } from './element-property-accessors.ts'
import { defineFollowLinksProperty, reportsLinks } from './follow-links-property.ts'
import type { ServeFrame } from './frame-write.ts'
import type { ShownPageDocumentOptions } from './shown-page-document.ts'

interface PageFrameOwner {
  css: string
  cspExtra: string
  origins: Iterable<OriginApproval>
  followLinks: LinkPolicy | undefined
}

/** The element's options that every document it writes carries. */
export function pageFrameOptions(
  owner: PageFrameOwner,
): Pick<ShownPageDocumentOptions, 'csp' | 'reportLinks'> & { css: string; origins: Iterable<OriginApproval> } {
  return { css: owner.css, csp: owner.cspExtra || undefined, origins: owner.origins, reportLinks: reportsLinks(owner) }
}

function reloadPage(host: object): void {
  // A host's own URL is no library document, so these options have nothing in it to change.
  if (Reflect.get(host, 'hostServed') === true) return
  const page = host as { pageValue?: Page; loadValue(page: Page): void }
  if (page.pageValue) page.loadValue(page.pageValue)
}

export function definePageFrameServing(prototype: object): void {
  defineElementPropertyAccessors(prototype, () => ({ serveFrame: undefined as ServeFrame | undefined }), reloadPage)
  defineFollowLinksProperty(prototype, (host, reportingChanged) => {
    if (reportingChanged) reloadPage(host)
  })
}
