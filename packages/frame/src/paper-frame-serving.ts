import type { Imposed, Imposition } from '@segnavia/format'
import type { HtmlPage } from '@segnavia/html'
import { newDocumentToken } from './document-token.ts'
import { reportWhileHeld } from './element-error.ts'
import { defineElementPropertyAccessors, defineStylesheetPropertyAccessors } from './element-property-accessors.ts'
import { defineFollowLinksProperty } from './follow-links-property.ts'
import { recordFrameDocument } from './frame-document-record.ts'
import { type ServeFrame, writeFrameDocument } from './frame-write.ts'
import { type PrintablePaperOptions, printablePaperFrames } from './printable-paper.ts'

function repaint(host: object): void {
  const paper = host as { imposed: Imposed | null; paint(): void }
  if (paper.imposed) paper.paint()
}

export function definePaperFrameServing(prototype: object): void {
  defineElementPropertyAccessors(prototype, () => ({ serveFrame: undefined as ServeFrame | undefined }), repaint)
  defineStylesheetPropertyAccessors(prototype, ['forms'], repaint)
  defineFollowLinksProperty(prototype, (host, reportingChanged) => {
    if (reportingChanged) repaint(host)
  })
}

export function writePrintablePaper(
  host: HTMLElement,
  box: HTMLElement,
  pages: HtmlPage[],
  imposition: Imposition,
  imposed: Imposed,
  paper: number,
  options: PrintablePaperOptions,
  side: 'front' | 'back',
  serveFrame: ServeFrame | undefined,
): void {
  const live = { ...options, newToken: newDocumentToken }
  const frames = printablePaperFrames(pages, imposition, imposed, paper, live, side)
  box.innerHTML = frames.map((frame) => frame.markup).join('')
  const elements = [...box.querySelectorAll<HTMLIFrameElement>('iframe')]
  frames.forEach((frame, index) => {
    const element = elements[index]
    if (!element) return
    recordFrameDocument(element, frame.document)
    if (serveFrame) void writeFrameDocument(element, frame.document, 'printed-page', serveFrame).catch(reportWhileHeld(host, box))
  })
}
