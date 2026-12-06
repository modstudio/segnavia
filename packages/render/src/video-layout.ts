import type { PixelSize } from '@segnavia/format'

export interface VideoLayout {
  viewport: PixelSize
  scale: number
  layout: PixelSize
}

export function videoLayout(size: PixelSize, layoutWidth: number): VideoLayout {
  const scale = size.width / layoutWidth
  return {
    viewport: { width: layoutWidth, height: Math.ceil(size.height / scale) },
    scale,
    layout: { width: layoutWidth, height: size.height / scale },
  }
}
