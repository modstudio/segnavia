import type { Deck } from './deck.ts'

export interface ShotUse {
  slide: string
  key?: string | undefined
  href?: string | undefined
}

// Every shot a deck shows, so a host can record where each one is used and
// say which decks a recapture reaches.
export function shotsUsed(deck: Deck): ShotUse[] {
  return deck.slides.flatMap((slide): ShotUse[] => {
    if ('kind' in slide.content && slide.content.kind === 'shot') return [{ slide: slide.id, key: slide.content.shot.key }]
    if ('kind' in slide.content && slide.content.kind === 'shot-ref') return [{ slide: slide.id, href: slide.content.href }]
    return []
  })
}
