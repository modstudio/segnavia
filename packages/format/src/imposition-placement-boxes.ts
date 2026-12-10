import type { ImpositionPlacement, MillimeterEdges } from './imposition.ts'
import { roundMillimeters } from './paper.ts'

export interface PlacementBoxesInput {
  x: number
  y: number
  width: number
  height: number
  bleed: MillimeterEdges
  safe: number
}

export function impositionPlacementBoxes({
  x,
  y,
  width,
  height,
  bleed,
  safe,
}: PlacementBoxesInput): Pick<ImpositionPlacement, 'bleedBox' | 'safeBox'> {
  return {
    bleedBox: {
      x: roundMillimeters(x - bleed.left),
      y: roundMillimeters(y - bleed.top),
      width: roundMillimeters(width + bleed.left + bleed.right),
      height: roundMillimeters(height + bleed.top + bleed.bottom),
    },
    safeBox: {
      x: roundMillimeters(x + safe),
      y: roundMillimeters(y + safe),
      width: roundMillimeters(width - safe * 2),
      height: roundMillimeters(height - safe * 2),
    },
  }
}
