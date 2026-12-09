import {
  type Deck,
  type Document,
  type DocumentInput,
  deckFromDocument,
  type Page,
  Print,
  type PrintInput,
  pageFromDocument,
} from '@segnavia/format'
import { type EstablishedPageDay, hasAsOfBinding } from '@segnavia/html'
import { captureAsOfLoad, dispatchAsof } from './as-of-element.ts'
import { prepareSurfaceSlots, resolveSurfaceDay } from './as-of-slots.ts'
import { ensureBaseStyle } from './base-style.ts'
import type { BoardFrameInputs } from './board-frame-inputs.ts'
import type { BrandsOptions } from './brands.ts'
import { type ControllerOptions, DeckController, type ResolvedContent } from './controller.ts'
import { mountDesignedCover } from './designed-cover.ts'
import { coverPresentation, type DesignedCover, type ParsedDesignedCover, parseDesignedCover } from './designed-cover-policy.ts'
import { internalThumbnailDeckLoad, internalThumbnailPageLoad } from './document-value-load.ts'
import { defineEditionPropertyAccessor } from './edition-property.ts'
import { upgradeProperties } from './element-properties.ts'
import { fitDesignedCover } from './fit.ts'
import { hasSlotWork, slotFillRefusal } from './slot-render.ts'
import { resolveThumbnailDocument } from './thumbnail-brand.ts'
import { isCurrentThumbnailResolution, thumbnailCanvas } from './thumbnail-canvas.ts'
import { mountThumbnailDesignedCover, thumbnailCoverFrameInputs, thumbnailCoverSources } from './thumbnail-designed-cover.ts'
import { changeThumbnailEditionSource, resolveThumbnailEditionSource, type ThumbnailEditionSource } from './thumbnail-edition.ts'
import { cancelThumbnailFonts, prepareThumbnailFonts, resolveThumbnailFonts } from './thumbnail-fonts.ts'
import { mountThumbnailPage, updateThumbnailPageAspect } from './thumbnail-page.ts'
import { ThumbnailProperties } from './thumbnail-properties.ts'

function thumbnailDayChangesCanvas(deck: Deck, content: ResolvedContent, slots: ThumbnailProperties['slots'], refused: boolean): boolean {
  return refused || hasSlotWork(deck.slots, slots) || (content.kind === 'html' && hasAsOfBinding(content.html))
}

export class SegnaviaThumbnail extends ThumbnailProperties {
  static {
    defineEditionPropertyAccessor(SegnaviaThumbnail.prototype)
  }
  static observedAttributes = ['edition']
  declare edition: string | undefined
  private margin = 400
  private value: Deck | null = null
  private deckDocument: Document | null = null
  private pageValue: Page | null = null
  private pageDocument: Document | null = null
  private editionSource: ThumbnailEditionSource | null = null
  private printValue: Print | null = null
  private slideIndex = 0
  private slideResolver: ControllerOptions['resolveSlide']
  private controller: DeckController | null = null
  private observer: IntersectionObserver | null = null
  private resize = new ResizeObserver(() => this.measure())
  private near = false
  private resolution = 0
  private brandOptions: BrandsOptions | undefined
  private brandResolution: AbortController | undefined
  private designedCoverInput: DesignedCover | undefined
  private designedCoverValue: ParsedDesignedCover | undefined
  private designedCoverDisposal: (() => void) | undefined
  private slotPreparation: AbortController | undefined
  private readonly root = this.attachShadow({ mode: 'open' })
  private readonly viewport = document.createElement('div')
  constructor() {
    super()
    upgradeProperties(this)
    this.viewport.part.add('thumbnail')
    this.root.append(this.viewport)
  }
  get mountMargin(): number {
    return this.margin
  }
  set mountMargin(value: number) {
    this.margin = value
    if (this.isConnected) this.observe()
  }
  get deck(): Document | null {
    return this.deckDocument
  }
  set deck(input: DocumentInput | null) {
    const change = changeThumbnailEditionSource('deck', input, this.edition)
    this.editionSource = change.source
    this.deckDocument = change.document
    this.resolveDeckDocument(change.document)
  }
  [internalThumbnailDeckLoad](deck: Deck | null) {
    this.brandResolution?.abort()
    this.editionSource = null
    this.deckDocument = null
    this.value = deck
    if (this.value) this.pageValue = null
    if (this.value) this.pageDocument = null
    if (this.value) this.style.setProperty('--segnavia-aspect', `${this.value.size.width} / ${this.value.size.height}`)
    else this.style.removeProperty('--segnavia-aspect')
    this.changed()
  }
  get page(): Document | null {
    return this.pageDocument
  }
  set page(input: DocumentInput | null | undefined) {
    const change = changeThumbnailEditionSource('page', input, this.edition)
    this.editionSource = change.source
    this.pageDocument = change.document
    this.resolvePageDocument(change.document)
  }
  [internalThumbnailPageLoad](page: Page | null) {
    this.brandResolution?.abort()
    this.editionSource = null
    this.pageDocument = null
    this.pageValue = page
    if (this.pageValue) this.value = null
    if (this.pageValue) this.deckDocument = null
    this.updatePageAspect()
    this.changed()
  }
  get print(): Print | null {
    return this.printValue
  }
  set print(input: PrintInput | Print | null | undefined) {
    this.printValue = input == null ? null : Print.parse(input)
    this.updatePageAspect()
    this.changed()
  }
  get index(): number {
    return this.slideIndex
  }
  set index(value: number) {
    this.slideIndex = value
    this.changed()
  }
  get resolveSlide(): ControllerOptions['resolveSlide'] {
    return this.slideResolver
  }
  set resolveSlide(value: ControllerOptions['resolveSlide']) {
    this.slideResolver = value
    this.changed()
  }
  protected override thumbnailPropertiesChanged() {
    this.changed()
  }

  get designedCover(): DesignedCover | undefined {
    return this.designedCoverInput
  }

  set designedCover(value: DesignedCover | undefined) {
    const parsed = value === undefined ? undefined : parseDesignedCover(value, 'The thumbnail')
    this.designedCoverInput = value
    this.designedCoverValue = parsed
    this.changed()
  }

  get brands(): BrandsOptions | undefined {
    return this.brandOptions
  }

  set brands(value: BrandsOptions | undefined) {
    this.brandOptions = value
    if (this.deckDocument) this.resolveDeckDocument(this.deckDocument)
    else if (this.pageDocument) this.resolvePageDocument(this.pageDocument)
  }

  attributeChangedCallback(name: string) {
    if (name !== 'edition') return
    try {
      this.applyEditionSource()
    } catch (error) {
      this.dispatchEvent(new CustomEvent('segnavia-thumbnail-error', { detail: error, bubbles: true, composed: true }))
    }
  }

  private applyEditionSource() {
    const source = resolveThumbnailEditionSource(this.editionSource, this.edition)
    if (!source) return
    if (source.kind === 'deck') {
      this.deckDocument = source.document
      this.resolveDeckDocument(source.document)
    } else {
      this.pageDocument = source.document
      this.resolvePageDocument(source.document)
    }
  }

  connectedCallback() {
    ensureBaseStyle(this.viewport)
    this.resize.observe(this)
    this.observe()
  }

  private observe() {
    this.observer?.disconnect()
    this.observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)
        if (!entry) return
        this.near = entry.isIntersecting
        if (this.near) void this.mount()
        else this.clear()
      },
      { rootMargin: `${this.margin}px` },
    )
    this.observer.observe(this)
  }

  disconnectedCallback() {
    this.brandResolution?.abort()
    this.observer?.disconnect()
    this.observer = null
    this.resize.disconnect()
    this.near = false
    this.clear()
  }

  private changed() {
    this.clear()
    if (this.isConnected && this.near) void this.mount()
  }

  private clear() {
    this.designedCoverDisposal?.()
    this.designedCoverDisposal = undefined
    this.slotPreparation?.abort()
    this.slotPreparation = undefined
    cancelThumbnailFonts(this)
    this.resolution++
    this.viewport.replaceChildren()
    this.controller?.destroy()
    this.controller = null
  }

  private async mount() {
    const presentation = coverPresentation(this.designedCoverValue)
    if (presentation.kind !== 'fallback') {
      const sources = thumbnailCoverSources(this.motifOptions, this.fontOptions, this.placementOptions, this.slotOptions)
      const mounted = mountThumbnailDesignedCover(this.viewport, presentation, (selected) =>
        mountDesignedCover(
          selected,
          (error) => this.dispatchEvent(new CustomEvent('segnavia-thumbnail-error', { detail: error, bubbles: true, composed: true })),
          thumbnailCoverFrameInputs(
            sources,
            this.widthOptions,
            this.origins,
            this.formsValue,
            this.serveFrameValue,
          ) satisfies BoardFrameInputs,
          sources.slots,
          this.ratio,
        ),
      )
      if (!mounted) return
      this.designedCoverDisposal = mounted.dispose
      return
    }
    if (this.pageValue) {
      await this.mountPageValue(this.pageValue)
      return
    }
    await this.mountDeck()
  }

  private async mountPageValue(page: Page) {
    const resolution = ++this.resolution
    const slotPreparation = new AbortController()
    const asOfLoad = captureAsOfLoad(this)
    this.slotPreparation = slotPreparation
    try {
      const established = await resolveSurfaceDay(page, asOfLoad, this.slotOptions, slotPreparation.signal)
      if (!this.isConnected || slotPreparation.signal.aborted || !isCurrentThumbnailResolution(resolution, this.resolution)) return
      dispatchAsof(this, established.day)
      this.mountPage(established)
    } catch (error) {
      if (slotPreparation.signal.aborted || !this.isConnected || !isCurrentThumbnailResolution(resolution, this.resolution)) return
      this.dispatchEvent(new CustomEvent('segnavia-thumbnail-error', { detail: error, bubbles: true, composed: true }))
    }
  }

  private async mountDeck() {
    const deck = this.value
    const slide = deck?.slides[this.slideIndex]
    if (!deck || !slide || this.controller) return
    const resolution = ++this.resolution
    const asOfLoad = captureAsOfLoad(this)
    const fontPreparation = prepareThumbnailFonts(this)
    const controller = new DeckController({
      base: this.baseUrl,
      resolveSlide: this.slideResolver,
      placements: this.placementOptions,
      hash: null,
      persist: false,
      forms: this.formsValue,
      serveFrame: this.serveFrameValue,
    })
    this.controller = controller
    try {
      await controller.loadDeckValue(deck, this.baseUrl)
      const resolvedFonts = await resolveThumbnailFonts(deck, this.fontOptions, this.origins, fontPreparation.signal)
      const content = await controller.contentFor(this.slideIndex)
      if (!this.isConnected || !this.near || !isCurrentThumbnailResolution(resolution, this.resolution)) return
      const authored = thumbnailCanvas(
        controller,
        deck,
        slide,
        this.slideIndex,
        content,
        this.css,
        undefined,
        this.origins,
        false,
        resolvedFonts,
      )
      authored.part.add('canvas')
      this.viewport.append(authored)
      this.measure()
      const refusal = slotFillRefusal(deck.scripts, deck.slots, this.slotOptions)
      if (refusal) {
        this.dispatchEvent(new CustomEvent('segnavia-thumbnail-error', { detail: refusal, bubbles: true, composed: true }))
      }
      const slotPreparation = new AbortController()
      this.slotPreparation = slotPreparation
      try {
        const established = await resolveSurfaceDay(deck, asOfLoad, refusal ? undefined : this.slotOptions, slotPreparation.signal)
        const refreshCanvas = thumbnailDayChangesCanvas(deck, content, this.slotOptions, refusal !== undefined)
        if (!refreshCanvas) {
          if (this.isConnected && !slotPreparation.signal.aborted && isCurrentThumbnailResolution(resolution, this.resolution)) {
            dispatchAsof(this, established.day)
          }
          return
        }
        const slots = await prepareSurfaceSlots(refusal ? undefined : deck.slots, established, slotPreparation.signal)
        if (!this.isConnected || slotPreparation.signal.aborted || !isCurrentThumbnailResolution(resolution, this.resolution)) return
        dispatchAsof(this, established.day)
        const filled = thumbnailCanvas(
          controller,
          deck,
          slide,
          this.slideIndex,
          content,
          this.css,
          slots,
          this.origins,
          false,
          resolvedFonts,
        )
        filled.part.add('canvas')
        this.viewport.replaceChildren(filled)
        this.measure()
      } catch (error) {
        if (slotPreparation.signal.aborted || !this.isConnected || !isCurrentThumbnailResolution(resolution, this.resolution)) return
        this.dispatchEvent(new CustomEvent('segnavia-thumbnail-error', { detail: error, bubbles: true, composed: true }))
      }
    } catch (error) {
      if (!isCurrentThumbnailResolution(resolution, this.resolution)) return
      this.clear()
      this.dispatchEvent(new CustomEvent('segnavia-thumbnail-error', { detail: error, bubbles: true, composed: true }))
    }
  }

  private measure() {
    const canvas = this.viewport.firstElementChild as HTMLElement | null
    if (canvas && this.value) {
      const fitted = fitDesignedCover({ width: this.clientWidth, height: this.clientHeight }, this.value.size, this.ratio)
      canvas.style.transform = `scale(${fitted.scale})`
    }
  }

  private updatePageAspect() {
    updateThumbnailPageAspect(this.style, this.pageValue, this.printValue, this.value !== null)
  }

  private resolveDeckDocument(documentValue: Document | null) {
    this.brandResolution?.abort()
    if (!documentValue) {
      this.value = null
      this.style.removeProperty('--segnavia-aspect')
      this.changed()
      return
    }
    const commit = (deck: Deck) => {
      if (this.deckDocument !== documentValue) return
      this.value = deck
      this.pageValue = null
      this.pageDocument = null
      this.style.setProperty('--segnavia-aspect', `${this.value.size.width} / ${this.value.size.height}`)
      this.changed()
    }
    this.value = null
    this.changed()
    this.brandResolution = resolveThumbnailDocument(documentValue, this.brandOptions, deckFromDocument, commit, (error) => {
      if (this.deckDocument === documentValue)
        this.dispatchEvent(new CustomEvent('segnavia-thumbnail-error', { detail: error, bubbles: true, composed: true }))
    })
  }

  private resolvePageDocument(documentValue: Document | null) {
    this.brandResolution?.abort()
    if (!documentValue) {
      this.pageValue = null
      this.updatePageAspect()
      this.changed()
      return
    }
    const commit = (page: Page) => {
      if (this.pageDocument !== documentValue) return
      this.pageValue = page
      this.value = null
      this.deckDocument = null
      this.updatePageAspect()
      this.changed()
    }
    this.pageValue = null
    this.changed()
    this.brandResolution = resolveThumbnailDocument(documentValue, this.brandOptions, pageFromDocument, commit, (error) => {
      if (this.pageDocument === documentValue)
        this.dispatchEvent(new CustomEvent('segnavia-thumbnail-error', { detail: error, bubbles: true, composed: true }))
    })
  }

  private mountPage(established?: EstablishedPageDay) {
    mountThumbnailPage(
      this.viewport,
      this.pageValue,
      this.printValue,
      {
        motifs: this.motifOptions,
        placements: this.placementOptions,
        pageWidths: this.widthOptions,
        fonts: this.fontOptions,
        slots: this.slotOptions,
        origins: this.origins,
        css: this.css,
        forms: this.formsValue,
        serveFrame: this.serveFrameValue,
      },
      established,
    )
  }
}
