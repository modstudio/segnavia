import type { Deck, PixelSize } from '@segnavia/format'
import { fitSheet } from './fit.ts'

export interface StageBox {
  width: number
  height?: number
}

export interface StageCanvasLayout {
  size: { width: number; height: number }
  scale: number
}

/** Decides the unscaled canvas and its display scale from a stage box. */
export function stageCanvasLayout(layout: Deck['layout'], size: PixelSize, box: StageBox): StageCanvasLayout {
  if (layout === 'responsive') {
    const width = Math.max(0, Math.round(box.width))
    const height = box.height && box.height > 0 ? Math.round(box.height) : Math.round(width * (size.height / size.width))
    return { size: { width, height }, scale: 1 }
  }
  const { scale } = fitSheet({
    width: box.width,
    height: box.height ?? 0,
    paddingInlineStart: 0,
    paddingInlineEnd: 0,
    reserveBlockStart: 0,
    reserveBlockEnd: 0,
    sheetWidth: size.width,
    sheetHeight: size.height,
  })
  return { size, scale }
}
