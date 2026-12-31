import { expect, test } from 'bun:test'
import { alignedWidths } from './composer-aligned-lines.ts'

test('spare measure stays at the end and a short final column keeps its natural width', () => {
  expect(alignedWidths([36, 80, 12], 200)).toEqual([36, 80, 12])
})

test('each narrow column releases space to the remaining columns in authored order', () => {
  expect(alignedWidths([100, 10, 35, 80], 125)).toEqual([40, 10, 35, 40])
  expect(alignedWidths([100, 10, 35, 80], 70)).toEqual([20, 10, 20, 20])
  expect(alignedWidths([100, 10], 0)).toEqual([0, 0])
})
