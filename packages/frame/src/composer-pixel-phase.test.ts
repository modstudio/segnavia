import { expect, test } from 'bun:test'
import { pixelPhase } from './composer.ts'

test('carries a whole-book galley position as a pixel phase', () => {
  expect(pixelPhase(7474.375)).toBe(0.375)
  expect(pixelPhase(-0.25)).toBe(0.75)
})
