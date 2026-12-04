import { describe, expect, test } from 'bun:test'
import { deviceKeyStep } from './device-control-values.ts'

describe('device control', () => {
  test('horizontal arrows follow visual direction and vertical arrows follow document order', () => {
    expect(deviceKeyStep('ArrowRight', 'ltr')).toBe(1)
    expect(deviceKeyStep('ArrowLeft', 'ltr')).toBe(-1)
    expect(deviceKeyStep('ArrowRight', 'rtl')).toBe(-1)
    expect(deviceKeyStep('ArrowLeft', 'rtl')).toBe(1)
    expect(deviceKeyStep('ArrowDown', 'rtl')).toBe(1)
    expect(deviceKeyStep('ArrowUp', 'rtl')).toBe(-1)
    expect(deviceKeyStep('Enter', 'ltr')).toBe(0)
  })
})
