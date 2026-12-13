import { type Document, type DocumentInput, resolvePreflightProfile } from '@segnavia/format'
import { parseDocument, resolveEdition } from '@segnavia/html'
import { captureAsOfLoad } from './as-of-element.ts'
import { ensureBaseStyle } from './base-style.ts'
import { defineEditionPropertyAccessor } from './edition-property.ts'
import { upgradeProperties } from './element-properties.ts'
import type { PageParseOption } from './page-parse-options-element.ts'
import { PrintedPagesComposeTasks } from './printed-pages-compose-tasks.ts'
import { type PrintedPaperState, printedSlotElement, refitPrintedPagesDom, renderPrintedPagesFailure } from './printed-pages-dom.ts'
import type { PreparedPrintedPages } from './printed-pages-load.ts'
import { handlePrintedPagesMessage } from './printed-pages-message.ts'
import { PrintedPagesOptionsElement, positivePrintedPagesOption } from './printed-pages-options.ts'
import { printedPagesWindow } from './printed-pages-policy.ts'
import { preparePrintedPagesDocument } from './printed-pages-prepare.ts'
import {
  buildPrintedPagesView,
  clearPendingPrintedFrames,
  type PrintedSheetState,
  printedPagesRecordPage,
  releasePrintedPagesOutside,
  sheetPage,
  viewSlotForPage,
} from './printed-pages-sheets.ts'
import { PrintedPagesViewport } from './printed-pages-viewport.ts'
import { ReloadCoalescer } from './reload-coalescer.ts'

export class SegnaviaPrintedPages extends PrintedPagesOptionsElement {
  static {
    defineEditionPropertyAccessor(SegnaviaPrintedPages.prototype)
  }
  static observedAttributes = ['edition']
  declare edition: string | undefined
  private documentValue: Document | null = null
  private editionDocument: Document | null = null
  private papers = new Map<number, PrintedPaperState>()
  private abort: AbortController | undefined
  private generation = 0
  private appliedGeneration = 0
  private fontFailureGeneration: number | undefined
  private currentPage = 1
  private currentSlot = 1
  private count = 0
  private sheetCountValue = 0
  private sheets: Map<number, PrintedSheetState> | undefined
  private currentRecord: string | undefined
  private reloadAnchor: number | undefined
  private programmaticScrollTop: number | undefined
  private composeCurrent: ((page: number) => void) | undefined
  private recordMapping: (page: number) => string | undefined = () => undefined
  private readonly resize = new ResizeObserver(() => this.refit())
  private readonly composeTasks = new PrintedPagesComposeTasks()
  private readonly onScroll = () => {
    this.updateWindow()
    if (this.programmaticScrollTop !== undefined && Math.abs(this.viewport.band().scroll - this.programmaticScrollTop) < 2) return
    this.programmaticScrollTop = undefined
    this.updateCurrent()
  }
  private readonly viewport = new PrintedPagesViewport(this, this.onScroll, this.refit.bind(this))
  private readonly reloads = new ReloadCoalescer(
    { set: (callback, delay) => window.setTimeout(callback, delay), clear: (timer) => window.clearTimeout(timer as number) },
    () => void this.reload(),
  )

  constructor() {
    super()
    upgradeProperties(this)
  }

  get document(): Document | null {
    return this.documentValue
  }
  set document(value: DocumentInput | null | undefined) {
    if (value == null) {
      this.editionDocument = null
      this.documentValue = null
      this.clear()
      return
    }
    try {
      const document = parseDocument(value, { alertLabels: this.alertLabels, newId: this.newId })
      this.documentValue = resolveEdition(document, this.edition)
      this.editionDocument = document
      this.schedule()
    } catch (error) {
      this.editionDocument = null
      this.refuseDocument(error)
    }
  }
  attributeChangedCallback(name: string): void {
    if (name !== 'edition' || !this.editionDocument) return
    try {
      this.documentValue = resolveEdition(this.editionDocument, this.edition)
      this.schedule()
    } catch (error) {
      this.refuseDocument(error)
    }
  }
  get page(): number {
    return this.currentPage
  }
  set page(value: number) {
    const requested = Math.trunc(positivePrintedPagesOption(value, 'page'))
    if (this.count) this.scrollToPage(Math.min(this.count, requested))
    else this.currentPage = requested
  }
  get pageCount(): number {
    return this.count
  }
  get sheetCount(): number {
    return this.sheetCountValue
  }
  get record(): string | undefined {
    return this.currentRecord
  }
  get recordFor(): (page: number) => string | undefined {
    return this.recordMapping
  }
  set recordFor(value: (page: number) => string | undefined) {
    this.recordMapping = value
    this.updateCurrent(viewSlotForPage(this.sheets, this.currentPage), this.currentPage)
    this.schedule()
  }
  protected printedPagesReload(): void {
    this.schedule()
  }
  protected printedPagesWindowChanged(): void {
    this.updateWindow()
  }
  protected override stylesheetPropertyChanged(_property: string): void {
    this.schedule()
  }
  protected override pageParseOptionsChanged(_option: PageParseOption): void {
    if (this.documentValue) this.schedule()
  }
  protected asOfInputsChanged(): void {
    this.schedule()
  }
  protected override brandsChanged(): void {
    this.schedule()
  }
  connectedCallback(): void {
    if (!this.hasAttribute('unstyled')) ensureBaseStyle(this)
    this.viewport.connect()
    window.addEventListener('message', this.onMessage)
    this.resize.observe(this)
    this.schedule()
  }
  disconnectedCallback(): void {
    this.reloads.cancel()
    this.discardLoad()
    this.viewport.disconnect()
    window.removeEventListener('message', this.onMessage)
    this.resize.disconnect()
  }
  next(): void {
    this.navigate(this.layoutValue === 'facing' ? 2 : 1)
  }
  previous(): void {
    this.navigate(this.layoutValue === 'facing' ? -2 : -1)
  }
  goToRecord(id: string): void {
    this.scrollToPage(printedPagesRecordPage(this.count, this.recordMapping, id))
  }

  private schedule(): void {
    if (this.isConnected && this.documentValue) {
      this.reloadAnchor ??= this.currentPage
      this.reloads.schedule(this.reloadDelayValue)
    }
  }
  private refuseDocument(error: unknown): void {
    this.documentValue = null
    this.reloads.cancel()
    this.discardLoad()
    renderPrintedPagesFailure(this, error)
  }
  private async reload(): Promise<void> {
    const document = this.documentValue
    if (!document) return
    const keepPage = this.reloadAnchor ?? this.currentPage
    this.reloadAnchor = undefined
    this.discardLoad()
    const generation = this.generation
    const asOfLoad = captureAsOfLoad(this)
    clearPendingPrintedFrames(this.papers.values(), this.sheets?.values())
    const controller = new AbortController()
    this.abort = controller
    try {
      const loaded = await preparePrintedPagesDocument(document, {
        signal: controller.signal,
        ...(this.brands?.source === undefined ? {} : { brandSource: this.brands.source }),
        asOf: asOfLoad,
        ...(this.slotsValue === undefined ? {} : { slots: this.slotsValue }),
        prepare: {
          ...(this.motifsValue === undefined ? {} : { motifs: this.motifsValue }),
          ...(this.placementsValue === undefined ? {} : { placements: this.placementsValue }),
          ...(this.widthsValue === undefined ? {} : { widths: this.widthsValue }),
          ...(this.fontsValue === undefined ? {} : { fonts: this.fontsValue }),
          css: this.css,
          ...(this.cspExtra ? { csp: this.cspExtra } : {}),
          origins: this.origins,
          profile: resolvePreflightProfile(this.profileValue),
          ...(this.pageListValue === undefined ? {} : { pageList: this.pageListValue }),
          ...(this.serveFrameValue === undefined ? {} : { serveFrame: this.serveFrameValue }),
        },
        report: (report) => {
          if (generation === this.generation && !controller.signal.aborted)
            this.dispatchEvent(new CustomEvent('preflight', { detail: report, bubbles: true, composed: true }))
        },
        active: () => generation === this.generation,
        dayTarget: this,
      })
      if (!loaded || generation !== this.generation || controller.signal.aborted) return
      this.applyPrepared(loaded, generation, keepPage)
    } catch (error) {
      if (generation === this.generation && !controller.signal.aborted) renderPrintedPagesFailure(this, error)
    }
  }

  private applyPrepared(prepared: PreparedPrintedPages, generation: number, readingPage: number): void {
    const keepPage = Math.min(readingPage, prepared.count)
    const view = buildPrintedPagesView(this, prepared, {
      generation,
      currentGeometry: this.dataset.geometry,
      current: { papers: this.papers, sheets: this.sheets },
      layout: this.layoutValue,
      compose: {
        css: this.css,
        ...(this.cspExtra ? { csp: this.cspExtra } : {}),
        origins: this.origins,
        profile: resolvePreflightProfile(this.profileValue),
        ...(this.serveFrameValue === undefined ? {} : { serveFrame: this.serveFrameValue }),
        failed: (reason) => {
          if (generation === this.generation && this.isConnected) renderPrintedPagesFailure(this, reason)
        },
      },
    })
    this.dataset.geometry = view.geometry
    this.papers = view.papers
    this.sheets = view.sheets
    this.count = prepared.count
    this.sheetCountValue = view.sheetCount
    this.appliedGeneration = generation
    renderPrintedPagesFailure(this)
    this.composeCurrent = (page) => {
      view.compose(page)
    }
    this.refit()
    this.updateWindow()
    const keepSlot = viewSlotForPage(this.sheets, keepPage)
    this.updateCurrent(keepSlot, keepPage)
    if (this.viewport.current(this.papers.values()) !== keepSlot) this.scrollToPage(keepPage)
  }

  private readonly onMessage = (event: MessageEvent) => {
    const reported = handlePrintedPagesMessage({
      event,
      host: this,
      papers: this.papers.values(),
      sheets: this.sheets?.values(),
      generation: this.appliedGeneration,
      fontFailuresReported: this.fontFailureGeneration === this.appliedGeneration,
      profile: resolvePreflightProfile(this.profileValue),
    })
    if (reported) {
      this.fontFailureGeneration = this.appliedGeneration
    }
  }
  private updateWindow(): void {
    if (!this.papers.size) return
    const { scroll, viewport } = this.viewport.band()
    const policy = printedPagesWindow(
      this.viewport.extents(this.papers.values()),
      scroll,
      viewport,
      viewport * this.composeMarginValue,
      viewport * this.keepMarginValue,
    )
    this.composeTasks.schedule(policy.compose, this.composeCurrent)
    const keep = new Set(policy.keep)
    releasePrintedPagesOutside(this.papers.values(), this.sheets, keep)
  }
  private refit(): void {
    refitPrintedPagesDom(this, this.fitValue, this.zoomValue, this.viewport.fitBlock())
    this.updateWindow()
  }
  private navigate(delta: number): void {
    if (this.sheets) {
      const slot = this.viewport.current(this.papers.values()) ?? viewSlotForPage(this.sheets, this.currentPage)
      if (slot !== undefined) this.scrollToSlot(Math.max(1, Math.min(this.papers.size, slot + Math.sign(delta))))
      return
    }
    this.scrollToPage(Math.max(1, Math.min(this.count, this.currentPage + delta)))
  }
  private scrollToPage(page: number): void {
    const slot = viewSlotForPage(this.sheets, page)
    if (slot !== undefined) this.scrollToSlot(slot, page)
  }
  private scrollToSlot(slot: number, page?: number): void {
    this.programmaticScrollTop = this.viewport.scrollToElement(printedSlotElement(this.papers, slot))
    this.updateCurrent(slot, page)
  }
  private updateCurrent(
    slot = this.viewport.current(this.papers.values()) ?? viewSlotForPage(this.sheets, this.currentPage),
    requestedPage?: number,
  ): void {
    const page = requestedPage ?? (slot === undefined ? undefined : this.sheets ? sheetPage(this.sheets, slot) : slot)
    const next = Math.max(1, Math.min(this.count || 1, page ?? this.currentPage))
    const moved = slot !== undefined && slot !== this.currentSlot
    if (next !== this.currentPage || moved) {
      this.currentPage = next
      if (slot !== undefined) this.currentSlot = slot
      const sheet = slot === undefined ? undefined : (this.sheets?.get(slot)?.sheet ?? slot)
      this.dispatchEvent(
        new CustomEvent('page', { detail: { page: next, pageCount: this.count, sheet, sheetCount: this.sheetCountValue } }),
      )
    }
    const record = this.recordMapping(next)
    if (record !== this.currentRecord) {
      this.currentRecord = record
      this.dispatchEvent(new CustomEvent('record', { detail: { record } }))
    }
  }
  private clear(): void {
    this.discardLoad()
    delete this.dataset.geometry
    this.count = 0
    this.sheetCountValue = 0
    this.sheets = undefined
    this.currentPage = 1
    this.currentSlot = 1
    this.currentRecord = undefined
    this.reloadAnchor = undefined
    this.composeCurrent = undefined
    this.appliedGeneration = 0
    this.fontFailureGeneration = undefined
    this.papers.clear()
    this.replaceChildren()
    renderPrintedPagesFailure(this)
    this.dispatchEvent(new CustomEvent('page', { detail: { page: 1, pageCount: 0, sheet: undefined, sheetCount: 0 } }))
    this.dispatchEvent(new CustomEvent('record', { detail: { record: undefined } }))
  }
  private discardLoad(): void {
    this.abort?.abort()
    this.abort = undefined
    this.composeTasks.cancel()
    this.generation++
  }
}
