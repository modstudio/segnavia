import { describe, expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import { stageCanvasLayout } from './stage-layout.ts'

const deck = (layout: Deck['layout']) => ({ layout, size: { width: 1280, height: 720 } })

describe('stageCanvasLayout', () => {
  test('keeps the fixed deck canvas and scales it to several boxes', () => {
    expect(stageCanvasLayout('fixed', { width: 1280, height: 720 }, { width: 640, height: 360 })).toEqual({
      size: deck('fixed').size,
      scale: 0.5,
    })
    expect(stageCanvasLayout('fixed', { width: 820, height: 1180 }, { width: 410, height: 590 })).toEqual({
      size: { width: 820, height: 1180 },
      scale: 0.5,
    })
    expect(stageCanvasLayout('fixed', { width: 390, height: 844 }, { width: 195, height: 422 })).toEqual({
      size: { width: 390, height: 844 },
      scale: 0.5,
    })
  })

  test('uses the rounded box as an unscaled responsive canvas', () => {
    expect(stageCanvasLayout('responsive', { width: 820, height: 1180 }, { width: 719.6, height: 519.5 })).toEqual({
      size: { width: 720, height: 520 },
      scale: 1,
    })
  })

  test('uses the deck aspect ratio when responsive box height is absent or zero', () => {
    expect(stageCanvasLayout('responsive', { width: 1280, height: 720 }, { width: 640 })).toEqual({
      size: { width: 640, height: 360 },
      scale: 1,
    })
    expect(stageCanvasLayout('responsive', { width: 390, height: 844 }, { width: 390, height: 0 })).toEqual({
      size: { width: 390, height: 844 },
      scale: 1,
    })
  })
})
