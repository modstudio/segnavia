import { expect, test } from 'bun:test'
import { sameTrimmedLines } from './composer-window-trimming.ts'

test('one layout unit on either line edge requires a full copy', () => {
  const expected = [{ top: 10, bottom: 20 }]
  expect(sameTrimmedLines(expected, [{ top: 10 - 1 / 64, bottom: 20 }])).toBe(false)
  expect(sameTrimmedLines(expected, [{ top: 10, bottom: 20 + 1 / 64 }])).toBe(false)
  expect(sameTrimmedLines(expected, [{ top: 10 + 1 / 256, bottom: 20 }])).toBe(true)
})
