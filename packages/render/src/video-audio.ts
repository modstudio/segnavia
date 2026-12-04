import type { Deck } from '@segnavia/format'
import type { DeckTimeline } from '@segnavia/frame/timeline'

export interface NarrationPlacement {
  slideIndex: number
  url: string
  startMs: number
}

export function narrationPlacements(deck: Deck, timeline: DeckTimeline): NarrationPlacement[] {
  return deck.slides.flatMap((slide, slideIndex) => {
    const narration = slide.narration
    if (!narration || narration.kind === 'text' || !narration.audio) return []
    return [{ slideIndex, url: narration.audio, startMs: (timeline.slides[slideIndex]?.startMs ?? 0) + (slide.beforeMs ?? 0) }]
  })
}

export function audioFilterGraph(placements: readonly Pick<NarrationPlacement, 'startMs'>[], durationMs: number): string {
  const seconds = (durationMs / 1000).toFixed(6)
  if (placements.length === 0) return `anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${seconds}[audio]`
  const inputs = placements.map((placement, index) => `[${index + 1}:a]adelay=${placement.startMs}:all=1,apad[a${index}]`).join(';')
  const mix = placements.map((_, index) => `[a${index}]`).join('')
  return `${inputs};${mix}amix=inputs=${placements.length}:normalize=0:duration=longest,atrim=duration=${seconds}[audio]`
}
