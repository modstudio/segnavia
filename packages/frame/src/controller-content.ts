import type { Deck, Device, PublishedShot, Slide } from '@segnavia/format'
import { resolveControllerContent, takeResolvedContent } from './controller-resolution.ts'
import type { ControllerOptions, ResolvedContent } from './controller-types.ts'

export class ControllerContent {
  constructor(
    private prefetched: Map<string, Promise<ResolvedContent>>,
    private options: () => ControllerOptions,
    private resolveUrl: (path: string) => string,
    private shots: Map<string, Promise<PublishedShot>>,
    private deck: () => Deck | null,
    private device: () => Device,
    private signal: () => AbortSignal,
  ) {}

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
