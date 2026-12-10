import { describe, expect, test } from 'bun:test'
import {
  FULL_PAGE_SIZE,
  fitPage,
  type ImpositionPlacement,
  PX_PER_MM,
  pagePlacementLayout,
} from './index.ts'

const placement = (overrides: Partial<ImpositionPlacement> = {}): ImpositionPlacement => ({
  page: 0,
  paper: 0,
  side: 'front',
  column: 0,
  row: 0,
  trim: { x: 10, y: 20, width: 100, height: 50 },
  bleed: { top: 3, right: 3, bottom: 3, left: 3 },
  bleedBox: { x: 7, y: 17, width: 106, height: 56 },
  safeBox: { x: 15, y: 25, width: 90, height: 40 },
  clipped: [],
  ...overrides,
})

describe('fitPage', () => {
  test('fluid pages lay out at the bleed box width', () => {
    expect(fitPage({ size: FULL_PAGE_SIZE }, placement(), 'contain')).toEqual({
      flow: true,
      width: 106 * PX_PER_MM,
      height: null,
      scale: 1,
      x: 7,
      y: 17,
      bands: { inline: 0, block: 0 },
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      differs: false,
    })
  })

  test('auto-height pages keep their own layout width and scale to trim', () => {
    const fit = fitPage({ size: { width: 400, height: 'auto' } }, placement(), 'contain')
    expect(fit).toMatchObject({ flow: true, width: 400, height: null, x: 10, y: 20, bands: { inline: 0, block: 0 } })
    expect(fit.scale).toBeCloseTo((100 * PX_PER_MM) / 400)
  })

  test('a named width caps, centers, reflows, and honors its override', () => {
    const wideTrim = placement({ trim: { x: 10, y: 20, width: 600, height: 50 } })
    const capped = fitPage({ size: { width: 'standard', height: 'auto' } }, wideTrim, 'contain', { standard: 900 })
    expect(capped).toMatchObject({ flow: true, width: 900, scale: 1 })
    expect(capped.x).toBeCloseTo(10 + (600 - 900 / PX_PER_MM) / 2, 2)
    expect(fitPage({ size: { width: 'wide', height: 'auto' } }, placement(), 'contain')).toMatchObject({
      width: 100 * PX_PER_MM,
      scale: 1,
      x: 10,
    })
  })

  test('contain centers wide and tall pages with bands on the other axis', () => {
    expect(fitPage({ size: { width: 400, height: 100 } }, placement(), 'contain')).toMatchObject({
      x: 10,
      y: 32.5,
      bands: { inline: 0, block: 12.5 },
    })
    expect(fitPage({ size: { width: 100, height: 400 } }, placement(), 'contain')).toMatchObject({
      x: 53.75,
      y: 20,
      bands: { inline: 43.75, block: 0 },
    })
  })

  test('cover crops one axis and never stretches', () => {
    const result = fitPage({ size: { width: 400, height: 100 } }, placement(), 'cover')
    expect(result.crop.top).toBe(0)
    expect(result.crop.bottom).toBe(0)
    expect(result.crop.left).toBeGreaterThan(0)
    expect(result.crop.right).toBe(result.crop.left)
  })

  test('fixed pages may scale up', () => {
    expect(fitPage({ size: { width: 100, height: 50 } }, placement(), 'contain').scale).toBeCloseTo(PX_PER_MM)
  })

  test('differs compares a page print trim with the cell', () => {
    expect(
      fitPage(
        {
          size: FULL_PAGE_SIZE,
          print: {
            paper: { width: 100, height: 50, unit: 'mm' },
            orientation: 'landscape',
            bleed: 0,
            safe: 0,
            marks: false,
            markColor: 'black',
          },
        },
        placement(),
        'contain',
      ).differs,
    ).toBe(false)
    expect(
      fitPage(
        { size: FULL_PAGE_SIZE, print: { paper: 'a4', orientation: 'portrait', bleed: 0, safe: 0, marks: false, markColor: 'black' } },
        placement(),
        'contain',
      ).differs,
    ).toBe(true)
  })

  test('asymmetric cover stays centered on trim and covers every side of the bleed box', () => {
    const place = placement({ bleed: { top: 1, right: 2, bottom: 3, left: 4 }, bleedBox: { x: 6, y: 19, width: 106, height: 54 } })
    const result = fitPage({ size: { width: 100, height: 50 } }, place, 'cover')
    const width = (100 * result.scale) / PX_PER_MM
    const height = (50 * result.scale) / PX_PER_MM
    expect(result.x + width / 2).toBeCloseTo(place.trim.x + place.trim.width / 2)
    expect(result.y + height / 2).toBeCloseTo(place.trim.y + place.trim.height / 2)
    expect(result.x).toBeLessThanOrEqual(place.bleedBox.x)
    expect(result.y).toBeLessThanOrEqual(place.bleedBox.y)
    expect(result.x + width).toBeGreaterThanOrEqual(place.bleedBox.x + place.bleedBox.width)
    expect(result.y + height).toBeGreaterThanOrEqual(place.bleedBox.y + place.bleedBox.height)
    expect(result.crop).toEqual({ top: 2, right: 4, bottom: 0, left: 2 })
  })
})

describe('pagePlacementLayout', () => {
  test('a fluid piece fills the bleed box and insets its layout', () => {
    const place = placement({ bleed: { top: 1, right: 2, bottom: 3, left: 4 }, bleedBox: { x: 6, y: 19, width: 106, height: 54 } })
    const size = FULL_PAGE_SIZE
    const layout = pagePlacementLayout(size, place, fitPage({ size }, place, 'contain'))
    expect(layout).toEqual({
      kind: 'fluid',
      piece: { width: 106 * PX_PER_MM, height: 54 * PX_PER_MM },
      inset: true,
      paper: place.bleedBox,
    })
  })

  test('a growing piece uses its own width and occupies the trim even with no left bleed', () => {
    const place = placement({ bleed: { top: 3, right: 4, bottom: 3, left: 0 }, bleedBox: { x: 10, y: 17, width: 104, height: 56 } })
    const size = { width: 400, height: 'auto' } as const
    const fit = fitPage({ size }, place, 'contain')
    expect(pagePlacementLayout(size, place, fit)).toEqual({
      kind: 'growing',
      piece: { width: 400, height: (place.trim.height * PX_PER_MM) / fit.scale },
      inset: false,
      paper: { ...place.trim, width: (fit.width * fit.scale) / PX_PER_MM },
    })
  })

  test('a named piece in a wider cell keeps its physical width and is centered', () => {
    const place = placement({ trim: { x: 10, y: 20, width: 305, height: 50 } })
    const size = { width: 'standard', height: 'auto' } as const
    const fit = fitPage({ size }, place, 'contain')
    const layout = pagePlacementLayout(size, place, fit)
    expect(layout.paper.width * PX_PER_MM).toBeCloseTo(layout.piece.width * fit.scale)
    expect(layout.paper.x).toBeCloseTo(place.trim.x + (place.trim.width - layout.paper.width) / 2)
  })

  test('a fixed piece keeps its CSS size and occupies its scaled fit rectangle', () => {
    const size = { width: 400, height: 100 } as const
    const place = placement()
    const fit = fitPage({ size }, place, 'contain')
    expect(pagePlacementLayout(size, place, fit)).toEqual({
      kind: 'fixed',
      piece: size,
      inset: false,
      paper: {
        x: fit.x,
        y: fit.y,
        width: (size.width * fit.scale) / PX_PER_MM,
        height: (size.height * fit.scale) / PX_PER_MM,
      },
    })
  })
})
