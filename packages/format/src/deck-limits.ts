import type { Deck } from './deck.ts'
import { type LimitExceeded, type Limits, limitExceeded } from './limits.ts'

export function deckLimitsExceeded(deck: Deck, limits: Limits): LimitExceeded[] {
  const exceeded: LimitExceeded[] = []
  const bytes = (text: string) => new TextEncoder().encode(text).length
  if (limits.slides !== undefined && deck.slides.length > limits.slides) {
    exceeded.push(limitExceeded('slides', deck.slides.length, limits.slides))
  }
  deck.slides.forEach((slide, index) => {
    if (
      limits.slideBytes !== undefined &&
      'kind' in slide.content &&
      slide.content.kind === 'html' &&
      bytes(slide.content.html) > limits.slideBytes
    ) {
      const actual = bytes(slide.content.html)
      const where = `slide ${String(index + 1)}`
      exceeded.push(limitExceeded('slideBytes', actual, limits.slideBytes, { where }))
    }
    if (limits.notesBytes !== undefined && slide.notes && bytes(slide.notes) > limits.notesBytes) {
      const actual = bytes(slide.notes)
      const where = `slide ${String(index + 1)}`
      exceeded.push(limitExceeded('notesBytes', actual, limits.notesBytes, { where }))
    }
  })
  return exceeded
}

export function exceedsLimits(deck: Deck, limits: Limits): string[] {
  return deckLimitsExceeded(deck, limits).map(({ message }) => message)
}
