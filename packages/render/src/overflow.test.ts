import { describe, expect, test } from 'bun:test'
import { RenderRefusedError } from './errors.ts'
import {
  CHROMIUM_MAX_SHRINK,
  clippedHorizontalBox,
  horizontalOverflow,
  printWithOverflow,
  type ScaleMeasurement,
  solveScale,
} from './overflow.ts'

test('ancestor clip boxes limit the visible horizontal contribution', () => {
  expect(
    clippedHorizontalBox({ left: -20, right: 500 }, [
      { left: -10, right: 450 },
      { left: 0, right: 400 },
    ]),
  ).toEqual({ left: 0, right: 400 })
  expect(clippedHorizontalBox({ left: 420, right: 500 }, [{ left: 0, right: 400 }])).toBeUndefined()
})

test('an ancestor-clipped element is reported without raising the print scale', () => {
  expect(horizontalOverflow({ left: 360, right: 460 }, [{ left: 0, right: 400 }], 400, false)).toEqual({
    clippedStart: 0,
    clippedEnd: 60,
    rightOverflow: 0,
  })
})

test('overflow visible through an ancestor clip margin raises the print scale', () => {
  expect(horizontalOverflow({ left: 360, right: 460 }, [{ left: -100, right: 500 }], 400, false)).toEqual({
    clippedStart: 0,
    clippedEnd: 60,
    rightOverflow: 60,
  })
})

test('refuses a fractional print-overflow page width before using the tab', async () => {
  await expect(printWithOverflow({} as never, 816.1, 'page', {})).rejects.toEqual(
    new RenderRefusedError(
      'Print overflow received page width 816.1; callers must pass a whole number of CSS pixels to clear this refusal.',
    ),
  )
})

function solved(pageWidth: number, widthAt: (layoutWidth: number) => number): { scale: number; layouts: number[] } {
  const measurements: ScaleMeasurement[] = []
  const layouts: number[] = []
  while (true) {
    const decision = solveScale(pageWidth, measurements)
    if ('scale' in decision) return { scale: decision.scale, layouts }
    layouts.push(decision.measure)
    measurements.push({ layoutWidth: decision.measure, contentWidth: widthAt(decision.measure) })
  }
}

describe('print overflow solved scale', () => {
  test('keeps scale one without rightward overflow', () => {
    expect(solved(400, (layout) => layout)).toEqual({ scale: 1, layouts: [400] })
  })

  test('uses the exact Chromium cap for fixed overflow', () => {
    expect(solved(400, () => 1200).scale).toBe(CHROMIUM_MAX_SHRINK)
  })

  test('solves page-relative overflow', () => {
    expect(solved(400, (layout) => layout + 20).scale).toBeCloseTo(400 / 380)
  })

  test('solves mixed fixed and page-relative overflow', () => {
    const result = solved(400, (layout) => Math.max(500, layout + 120))
    expect(result.scale).toBe(CHROMIUM_MAX_SHRINK)
    expect(result.layouts.length).toBeLessThanOrEqual(Math.ceil(Math.log2(400)) + 2)
  })
})
