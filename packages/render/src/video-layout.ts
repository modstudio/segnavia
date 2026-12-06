import type { MeasuredSize, PixelSize } from '@segnavia/format'

export interface VideoLayout {
  viewport: PixelSize
  scale: number
  layout: MeasuredSize
}

export function videoLayout(size: PixelSize, layoutWidth: number): VideoLayout {
  const scale = size.width / layoutWidth
  return {
    // The viewport is the whole-pixel browser viewport; layout is the exact stage size whose ceil difference the encoder crops.
    viewport: { width: layoutWidth, height: Math.ceil(size.height / scale) },
    scale,
    layout: { width: layoutWidth, height: size.height / scale },
  }
}
