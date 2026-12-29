import { expect, test } from 'bun:test'
import { PREFLIGHT_PRESETS } from '@segnavia/format'
import { unevenDirectionStacks } from './composer-directions.ts'

test('balances direction stacks only above the declared height ratio', () => {
  expect(unevenDirectionStacks([20, 40, 30], 2)).toBe(false)
  expect(unevenDirectionStacks([20, 41, 30], 2)).toBe(true)
  expect(unevenDirectionStacks([0, 40], 2)).toBe(true)
  expect(unevenDirectionStacks([0, 0], 2)).toBe(false)
})

test('empty directions block the default profile and respect an explicit override', () => {
  expect(PREFLIGHT_PRESETS.default['empty-direction']).toBe('error')
  expect(PREFLIGHT_PRESETS.off['empty-direction']).toBe('off')
})
