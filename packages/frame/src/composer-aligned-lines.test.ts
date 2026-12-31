import { expect, test } from 'bun:test'
import { alignedWidths } from './composer-aligned-lines.ts'
import { measureLineBoxes } from './composer-measure.ts'

test('spare measure stays at the end and a short final column keeps its natural width', () => {
  expect(alignedWidths([36, 80, 12], 200)).toEqual([36, 80, 12])
})

test('each narrow column releases space to the remaining columns in authored order', () => {
  expect(alignedWidths([100, 10, 35, 80], 125)).toEqual([40, 10, 35, 40])
  expect(alignedWidths([100, 10, 35, 80], 70)).toEqual([20, 10, 20, 20])
  expect(alignedWidths([100, 10], 0)).toEqual([0, 0])
})

test('a wrapped aligned row gives pagination a single box', () => {
  const row = {
    tagName: 'P',
    querySelectorAll: () => [],
    hasAttribute: (name: string) => name === 'data-segnavia-aligned-line',
    getBoundingClientRect: () => ({ top: 10, bottom: 30, height: 20 }),
  }
  const range = {
    getClientRects: () => [
      { top: 10, bottom: 20 },
      { top: 20, bottom: 30 },
    ],
  }
  const original = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', () => ({ display: 'grid' }))
  try {
    expect(Reflect.apply(measureLineBoxes, undefined, [row, 5, range])).toEqual([{ top: 5, bottom: 25 }])
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', original)
  }
})
