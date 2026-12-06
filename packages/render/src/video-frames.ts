import type { Deck } from '@segnavia/format'
import { type DeckTimeline, deckTimeline, positionAt, slideDurationMs } from '@segnavia/frame/timeline'

export interface VideoFrame {
  index: number
  timeMs: number
  slideIndex: number
  slideLocalMs: number
}

export function videoDeck(deck: Deck, untimedHoldMs: number): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => (slideDurationMs(slide, deck) === null ? { ...slide, holdMs: untimedHoldMs } : slide)),
  }
}

export function videoTimeline(deck: Deck, untimedHoldMs: number): DeckTimeline {
  return deckTimeline(videoDeck(deck, untimedHoldMs))
}

export function videoFrameCount(durationMs: number, fps: number): number {
  return Math.ceil((durationMs * fps) / 1000)
}

export function videoFrameAt(timeline: DeckTimeline, fps: number, index: number): VideoFrame {
  const timeMs = Math.floor((index * 1000) / fps)
  const position = positionAt(timeline, timeMs)
  return { index, timeMs, slideIndex: position.index, slideLocalMs: position.localMs }
}

export function videoFrames(timeline: DeckTimeline, fps: number): VideoFrame[] {
  return Array.from({ length: videoFrameCount(timeline.totalMs, fps) }, (_, index) => videoFrameAt(timeline, fps, index))
}
