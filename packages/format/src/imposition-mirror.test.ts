import { describe, expect, test } from 'bun:test'
import { type ImpositionPlacement, mirrorPlacement } from './index.ts'

const front: ImpositionPlacement = {
  page: 0,
  paper: 0,
  side: 'front',
  column: 0,
  row: 0,
  trim: { x: 10, y: 20, width: 30, height: 40 },
  bleed: { top: 1, right: 2, bottom: 3, left: 4 },
  bleedBox: { x: 5, y: 18, width: 38, height: 46 },
  safeBox: { x: 14, y: 26, width: 22, height: 28 },
  clipped: ['top', 'right'],
}

describe('mirrorPlacement', () => {
  test.each([
    {
      name: 'portrait long',
      paper: { width: 100, height: 200 },
      flip: 'long',
      position: { x: 60, y: 20 },
      bleed: { top: 1, right: 4, bottom: 3, left: 2 },
      clipped: ['top', 'left'],
      bleedPosition: { x: 57, y: 18 },
      safePosition: { x: 64, y: 26 },
    },
    {
      name: 'portrait short',
      paper: { width: 100, height: 200 },
      flip: 'short',
      position: { x: 10, y: 140 },
      bleed: { top: 3, right: 2, bottom: 1, left: 4 },
      clipped: ['right', 'bottom'],
      bleedPosition: { x: 5, y: 136 },
      safePosition: { x: 14, y: 146 },
    },
    {
      name: 'landscape long',
      paper: { width: 200, height: 100 },
      flip: 'long',
      position: { x: 10, y: 40 },
      bleed: { top: 3, right: 2, bottom: 1, left: 4 },
      clipped: ['right', 'bottom'],
      bleedPosition: { x: 5, y: 36 },
      safePosition: { x: 14, y: 46 },
    },
    {
      name: 'landscape short',
      paper: { width: 200, height: 100 },
      flip: 'short',
      position: { x: 160, y: 20 },
      bleed: { top: 1, right: 4, bottom: 3, left: 2 },
      clipped: ['top', 'left'],
      bleedPosition: { x: 157, y: 18 },
      safePosition: { x: 164, y: 26 },
    },
  ] as const)(
    'mirrors a $name placement and its edge metadata',
    ({ paper, flip, position, bleed, clipped, bleedPosition, safePosition }) => {
      const mirrored = mirrorPlacement(front, paper, flip, 9)
      expect(mirrored).toMatchObject({ page: 9, side: 'back', trim: { ...position, width: 30, height: 40 }, bleed, clipped })
      expect(mirrored.bleedBox).toEqual({ ...bleedPosition, width: 38, height: 46 })
      expect(mirrored.safeBox).toEqual({ ...safePosition, width: 22, height: 28 })
    },
  )
})
