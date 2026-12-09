import type { Deck, Device, PublishedShot, Slide } from '@segnavia/format'
import { resolveControllerContent, takeResolvedContent } from './controller-resolution.ts'
import type { ControllerOptions, ResolvedContent } from './controller-types.ts'

export class ControllerContent {
  private prefetched: Map<string, Promise<ResolvedContent>>
  private options: () => ControllerOptions
  private resolveUrl: (path: string) => string
  private shots: Map<string, Promise<PublishedShot>>
  private deck: () => Deck | null
  private device: () => Device
  private signal: () => AbortSignal

  constructor(
    prefetched: Map<string, Promise<ResolvedContent>>,
    options: () => ControllerOptions,
    resolveUrl: (path: string) => string,
    shots: Map<string, Promise<PublishedShot>>,
    deck: () => Deck | null,
    device: () => Device,
    signal: () => AbortSignal,
  ) {
    this.prefetched = prefetched
    this.options = options
    this.resolveUrl = resolveUrl
    this.shots = shots
    this.deck = deck
    this.device = device
    this.signal = signal
  }

  resolve(slide: Slide, index: number): Promise<ResolvedContent> {
    return takeResolvedContent(this.prefetched, slide.id, () => this.fresh(slide, index))
  }

  fresh(slide: Slide, index: number): Promise<ResolvedContent> {
    return resolveControllerContent({
      slide,
      index,
      options: this.options(),
      resolveUrl: this.resolveUrl,
      shots: this.shots,
      deck: this.deck(),
      device: this.device(),
      signal: this.signal(),
    })
  }
}
