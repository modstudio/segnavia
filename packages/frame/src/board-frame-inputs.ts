import type { OriginApproval, PageWidths } from '@segnavia/format'
import type { LinkPolicy } from '@segnavia/html'
import { type AsOfElementProperties, defineAsOfPropertyAccessors } from './as-of-element.ts'
import { BoardDocumentElement } from './board-document-element.ts'
import type { AssetPlacementsOptions as PlacementsOptions } from './board-policy.ts'
import type { FormsOption } from './bridge.ts'
import { defineFollowLinksProperty } from './follow-links-property.ts'
import type { ServeFrame } from './frame-write.ts'
import { HEADLESS_ELEMENTS } from './headless-elements.ts'
import type { MotifsOptions } from './motif-expansion.ts'
import type { FontsOptions } from './page-fonts.ts'
import { parsePageWidths, samePageWidths } from './page-widths.ts'

export interface BoardFrameInputs {
  motifs?: MotifsOptions | undefined
  fonts?: FontsOptions | undefined
  placements?: PlacementsOptions | undefined
  pageWidths?: PageWidths | undefined
  origins: readonly OriginApproval[]
  anchors?: AsOfElementProperties['anchors'] | undefined
  asOf?: AsOfElementProperties['asOf'] | undefined
  moment?: AsOfElementProperties['moment'] | undefined
  forms?: FormsOption | undefined
  serveFrame?: ServeFrame | undefined
  followLinks?: LinkPolicy | undefined
}

export interface FrameInputsTarget {
  motifs: MotifsOptions | undefined
  fonts: FontsOptions | undefined
  placements: PlacementsOptions | undefined
  pageWidths: PageWidths | undefined
  origins: Iterable<OriginApproval>
  anchors: AsOfElementProperties['anchors']
  asOf: AsOfElementProperties['asOf']
  moment: AsOfElementProperties['moment']
  forms?: FormsOption | undefined
  serveFrame?: ServeFrame | undefined
}

// `followLinks` is absent because covers and thumbnails, which take these inputs too, never report a link.
export function applyFrameInputs(target: FrameInputsTarget, inputs: BoardFrameInputs): void {
  target.motifs = inputs.motifs
  target.fonts = inputs.fonts
  target.placements = inputs.placements
  target.pageWidths = inputs.pageWidths
  target.origins = inputs.origins
  target.anchors = inputs.anchors
  target.asOf = inputs.asOf
  target.moment = inputs.moment
  target.forms = inputs.forms
  target.serveFrame = inputs.serveFrame
}

export abstract class BoardFrameInputsElement extends BoardDocumentElement {
  static {
    defineAsOfPropertyAccessors(BoardFrameInputsElement.prototype)
    defineFollowLinksProperty(BoardFrameInputsElement.prototype, (board, reportingChanged) => {
      if (reportingChanged) {
        board.frameInputs = { ...board.frameInputs, followLinks: board.followLinks }
        board.frameInputsChanged()
        return
      }
      // The same inputs with another policy: items painted later read it, and those shown take it without a repaint.
      board.frameInputs.followLinks = board.followLinks
      for (const element of board.liveFrames()) if (element.followLinks) element.followLinks = board.followLinks
    })
  }
  declare anchors: AsOfElementProperties['anchors']
  declare asOf: AsOfElementProperties['asOf']
  declare moment: AsOfElementProperties['moment']
  declare followLinks: LinkPolicy | undefined
  protected frameInputs: BoardFrameInputs = { origins: [] }

  asOfInputsChanged(): void {
    this.frameInputs = { ...this.frameInputs, anchors: this.anchors, asOf: this.asOf, moment: this.moment }
    this.frameInputsChanged()
  }

  set motifs(value: MotifsOptions | undefined) {
    this.frameInputs = { ...this.frameInputs, motifs: value }
    this.frameInputsChanged()
  }
  set placements(value: PlacementsOptions | undefined) {
    this.frameInputs = { ...this.frameInputs, placements: value }
    this.frameInputsChanged()
  }
  set pageWidths(value: PageWidths | undefined) {
    const pageWidths = parsePageWidths(value)
    if (samePageWidths(this.frameInputs.pageWidths, pageWidths)) return
    this.frameInputs = { ...this.frameInputs, pageWidths }
    this.frameInputsChanged()
  }
  set fonts(value: FontsOptions | undefined) {
    this.frameInputs = { ...this.frameInputs, fonts: value }
    this.frameInputsChanged()
  }
  get origins(): Iterable<OriginApproval> {
    return this.frameInputs.origins
  }
  set origins(value: Iterable<OriginApproval> | undefined) {
    this.frameInputs = { ...this.frameInputs, origins: value === undefined ? [] : [...value] }
    this.frameInputsChanged()
  }
  get serveFrame(): ServeFrame | undefined {
    return this.frameInputs.serveFrame
  }
  get forms(): FormsOption | undefined {
    return this.frameInputs.forms
  }
  set forms(value: FormsOption | undefined) {
    this.frameInputs = { ...this.frameInputs, forms: value }
    this.frameInputsChanged()
  }
  set serveFrame(value: ServeFrame | undefined) {
    this.frameInputs = { ...this.frameInputs, serveFrame: value }
    this.frameInputsChanged()
  }

  protected abstract frameInputsChanged(): void

  /** The elements showing live items; one that reports no links, as inside a cover, holds no policy. */
  protected liveFrames(): Iterable<Pick<BoardFrameInputs, 'followLinks'>> {
    const { page, paper, book } = HEADLESS_ELEMENTS
    return this.shadowRoot?.querySelectorAll<HTMLElement & Pick<BoardFrameInputs, 'followLinks'>>(`${page}, ${paper}, ${book}`) ?? []
  }
}
