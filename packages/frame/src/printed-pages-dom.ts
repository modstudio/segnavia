import type { OriginApproval, PreflightProfile } from '@segnavia/format'
import { frameSandbox, newNonce } from './bridge.ts'
import { newDocumentToken } from './document-token.ts'
import { dispatchElementError } from './element-error.ts'
import { type ServeFrame, writeFrameDocument } from './frame-write.ts'
import { buildPrintedPageValueDocument } from './printed-page-document.ts'
import type { PreparedPrintedPages } from './printed-pages-load.ts'
import {
  type PaperExtent,
  type PrintedPagesFit,
  type PrintedPagesLayout,
  type PrintedSpread,
  printedPageSpreads,
  printedPagesScale,
  shouldReusePrintedPageSrcdoc,
} from './printed-pages-policy.ts'

/** The random values one composed document holds, kept so that an equal document compares equal. */
interface PrintedDocumentIdentity {
  nonce: string
  documentToken: string
}

function newPrintedDocumentIdentity(): PrintedDocumentIdentity {
  return { nonce: newNonce(), documentToken: newDocumentToken() }
}

export interface PrintedPaperState {
  page: number
  slot: HTMLElement
  frame?: { x: number; y: number; width: number; height: number }
  shown?: HTMLIFrameElement
  pending?: HTMLIFrameElement
  pendingDocument?: string
  document?: string
  identity?: PrintedDocumentIdentity | undefined
}

export function renderPrintedPagesFailure(host: HTMLElement, reason?: unknown): void {
  const existing = host.querySelector<HTMLElement>('[part="failure"]')
  if (reason === undefined) {
    host.removeAttribute('failure')
    existing?.remove()
    return
  }
  const error = reason instanceof Error ? reason : new Error(String(reason))
  host.setAttribute('failure', '')
  const part = existing ?? document.createElement('div')
  part.setAttribute('part', 'failure')
  part.setAttribute('role', 'alert')
  part.dir = 'auto'
  part.textContent = error.message
  if (!existing) host.append(part)
  dispatchElementError(host, error)
}

const SPREAD_SIDES: Record<PrintedPagesLayout, readonly (keyof PrintedSpread)[]> = {
  single: ['inlineStart'],
  facing: ['inlineStart', 'inlineEnd'],
}

export function buildPrintedPagesDom(
  host: HTMLElement,
  count: number,
  direction: 'ltr' | 'rtl',
  viewport: { width: number; height: number },
  layout: PrintedPagesLayout,
): Map<number, PrintedPaperState> {
  const papers = new Map<number, PrintedPaperState>()
  host.replaceChildren()
  host.dir = direction
  const sides = SPREAD_SIDES[layout]
  const spreads: PrintedSpread[] =
    layout === 'facing' ? printedPageSpreads(count) : Array.from({ length: count }, (_, index) => ({ inlineStart: index + 1 }))
  for (const spread of spreads) {
    const outer = document.createElement('div')
    outer.className = 'segnavia-printed-pages__spread'
    const inner = document.createElement('div')
    inner.className = 'segnavia-printed-pages__spread-content'
    for (const side of sides) {
      const page = spread[side]
      const slot = document.createElement('div')
      slot.className = 'segnavia-printed-pages__paper'
      slot.style.inlineSize = `${viewport.width}px`
      slot.style.blockSize = `${viewport.height}px`
      if (page) {
        slot.dataset.page = String(page)
        papers.set(page, { page, slot })
      }
      inner.append(slot)
    }
    inner.style.inlineSize = `${viewport.width * sides.length}px`
    inner.style.blockSize = `${viewport.height}px`
    outer.append(inner)
    host.append(outer)
  }
  return papers
}

export function printedPaperExtents(host: HTMLElement, papers: Iterable<PrintedPaperState>): PaperExtent[] {
  const top = host.getBoundingClientRect().top
  return [...papers].map(({ page, slot }) => ({
    page,
    start: slot.getBoundingClientRect().top - top + host.scrollTop,
    end: slot.getBoundingClientRect().bottom - top + host.scrollTop,
  }))
}

export function refitPrintedPagesDom(host: HTMLElement, fit: PrintedPagesFit, zoom: number, availableBlock: number): void {
  for (const outer of host.querySelectorAll<HTMLElement>('.segnavia-printed-pages__spread')) {
    const inner = outer.firstElementChild as HTMLElement
    const scale = printedPagesScale(
      fit,
      { inline: inner.offsetWidth, block: inner.offsetHeight },
      { inline: host.clientWidth, block: availableBlock },
      zoom,
    )
    inner.style.transform = `scale(${scale})`
    outer.style.inlineSize = `${inner.offsetWidth * scale}px`
    outer.style.blockSize = `${inner.offsetHeight * scale}px`
  }
}

export function printedSlotElement(slots: Map<number, PrintedPaperState>, slot: number): HTMLElement | undefined {
  const spread = slots.get(slot)?.slot.parentElement?.parentElement
  return spread ?? undefined
}

export interface ComposePrintedPaperOptions {
  css: string
  csp?: string
  origins: Iterable<OriginApproval>
  profile: PreflightProfile
  serveFrame?: ServeFrame
  reportLinks?: boolean | undefined
  failed?: (reason: unknown) => void
}

function positionPrintedFrame(frame: HTMLIFrameElement, state: PrintedPaperState): void {
  if (!state.frame) return
  frame.style.inset = 'auto'
  frame.style.left = `${String(state.frame.x)}px`
  frame.style.top = `${String(state.frame.y)}px`
  frame.style.width = `${String(state.frame.width)}px`
  frame.style.height = `${String(state.frame.height)}px`
  frame.style.inlineSize = `${String(state.frame.width)}px`
  frame.style.blockSize = `${String(state.frame.height)}px`
}

function printedPaperDocument(
  prepared: PreparedPrintedPages,
  index: number,
  identity: PrintedDocumentIdentity,
  options: ComposePrintedPaperOptions,
) {
  return buildPrintedPageValueDocument(prepared.page, {
    ...identity,
    baseCss: prepared.fontCss,
    css: options.css,
    ...(options.csp === undefined ? {} : { csp: options.csp }),
    origins: options.origins,
    only: index,
    expectedCount: prepared.count,
    layoutScripts: prepared.layouts,
    fontFailures: prepared.fontFailures,
    profile: options.profile,
    preflightSeed: prepared.preflightSeed,
    ...(prepared.pageList === undefined ? {} : { pageList: prepared.pageList }),
    screen: { spread: false },
    reportLinks: options.reportLinks,
  })
}

export function composePrintedPaper(
  state: PrintedPaperState,
  prepared: PreparedPrintedPages,
  index: number,
  generation: number,
  options: ComposePrintedPaperOptions,
): void {
  const belongsToGeneration = (frame: HTMLIFrameElement | undefined) => frame?.dataset.generation === String(generation)
  if (belongsToGeneration(state.shown) || belongsToGeneration(state.pending)) return
  const build = (identity: PrintedDocumentIdentity) => printedPaperDocument(prepared, index, identity, options)
  const candidateIdentity = state.identity ?? newPrintedDocumentIdentity()
  const candidate = build(candidateIdentity)
  if (shouldReusePrintedPageSrcdoc(state.document, candidate.html)) {
    if (state.shown) state.shown.dataset.generation = String(generation)
    return
  }
  state.pending?.remove()
  state.pending = undefined
  state.pendingDocument = undefined
  state.identity = state.document === undefined ? candidateIdentity : newPrintedDocumentIdentity()
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', frameSandbox('refuse'))
  frame.title = `Page ${index}`
  frame.dataset.generation = String(generation)
  frame.style.visibility = 'hidden'
  positionPrintedFrame(frame, state)
  const built = state.identity === candidateIdentity ? candidate : build(state.identity)
  state.pendingDocument = built.html
  void writeFrameDocument(frame, built, 'printed-page', options.serveFrame).catch((reason) => {
    if (state.pending === frame) {
      frame.remove()
      state.pending = undefined
      state.pendingDocument = undefined
      options.failed?.(reason)
    }
  })
  state.pending = frame
  state.slot.append(frame)
}
