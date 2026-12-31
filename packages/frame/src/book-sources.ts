import { type OriginApproval, type PageWidths, type PreflightProfileInput, resolvePreflightProfile } from '@segnavia/format'
import type { LinkPolicy } from '@segnavia/html'
import { type AsOfElementProperties, defineAsOfPropertyAccessors, HTMLElementBase } from './as-of-element.ts'
import type { AssetPlacementsOptions as PlacementsOptions } from './board-policy.ts'
import type { FormsOption } from './bridge.ts'
import { defineStylesheetPropertyAccessors } from './element-property-accessors.ts'
import { defineFollowLinksProperty } from './follow-links-property.ts'
import type { MotifsOptions } from './motif-expansion.ts'
import type { FontsOptions } from './page-fonts.ts'
import { parsePageWidths, samePageWidths } from './page-widths.ts'

export abstract class BookSourcesElement extends HTMLElementBase {
  static {
    defineStylesheetPropertyAccessors(BookSourcesElement.prototype, ['origins'])
    defineStylesheetPropertyAccessors(BookSourcesElement.prototype, ['forms'], (book) => (book as BookSourcesElement).sourcesChanged())
    defineAsOfPropertyAccessors(BookSourcesElement.prototype)
    defineFollowLinksProperty(BookSourcesElement.prototype, (book, reportingChanged) => {
      if (reportingChanged) book.sourcesChanged()
    })
  }
  declare forms: FormsOption | undefined
  declare followLinks: LinkPolicy | undefined
  declare origins: Iterable<OriginApproval>
  declare anchors: AsOfElementProperties['anchors']
  declare asOf: AsOfElementProperties['asOf']
  declare moment: AsOfElementProperties['moment']
  protected fontOptions: FontsOptions | undefined
  protected motifOptions: MotifsOptions | undefined
  protected placementOptions: PlacementsOptions | undefined
  protected widthOptions: PageWidths | undefined
  protected profileInput: PreflightProfileInput = 'default'
  /** Whether an option changed while a source was loading and no mount has read it yet. */
  protected changeHeld = false

  get profile(): PreflightProfileInput {
    return this.profileInput
  }

  set profile(value: PreflightProfileInput) {
    resolvePreflightProfile(value)
    this.profileInput = value
    this.sourcesChanged()
  }

  get spread(): boolean {
    return this.hasAttribute('spread')
  }

  set spread(value: boolean) {
    this.toggleAttribute('spread', value)
  }

  get fonts(): FontsOptions | undefined {
    return this.fontOptions
  }

  set fonts(value: FontsOptions | undefined) {
    this.fontOptions = value
    this.sourcesChanged()
  }

  get motifs(): MotifsOptions | undefined {
    return this.motifOptions
  }

  set motifs(value: MotifsOptions | undefined) {
    this.motifOptions = value
    this.sourcesChanged()
  }

  get placements(): PlacementsOptions | undefined {
    return this.placementOptions
  }

  set placements(value: PlacementsOptions | undefined) {
    this.placementOptions = value
    this.sourcesChanged()
  }

  get pageWidths(): PageWidths | undefined {
    return this.widthOptions
  }

  set pageWidths(value: PageWidths | undefined) {
    const parsed = parsePageWidths(value)
    if (samePageWidths(this.widthOptions, parsed)) return
    this.widthOptions = parsed
    this.sourcesChanged()
  }

  protected abstract sourcesChanged(): void

  /** Applies a held change to the book still shown, as when the load it waited for failed. */
  protected applyHeldChange(): void {
    if (this.changeHeld) this.sourcesChanged()
  }

  asOfInputsChanged() {
    this.sourcesChanged()
  }
}
