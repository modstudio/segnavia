import { expect, test } from 'bun:test'
import { windowTrimAction } from './composer-window-trimming.ts'

test('content outside the window becomes a selector-preserving stub', () => {
  expect(windowTrimAction({ overlaps: false, hasElementChildren: true, inline: false, preserveWhole: false })).toBe('stub')
})

test('a block container overlapping the window is recursively trimmed', () => {
  expect(windowTrimAction({ overlaps: true, hasElementChildren: true, inline: false, preserveWhole: false })).toBe('recurse')
})

test('leaf, inline and protected subtrees stay whole', () => {
  expect(windowTrimAction({ overlaps: true, hasElementChildren: false, inline: false, preserveWhole: false })).toBe('keep')
  expect(windowTrimAction({ overlaps: true, hasElementChildren: true, inline: true, preserveWhole: false })).toBe('keep')
  expect(windowTrimAction({ overlaps: true, hasElementChildren: true, inline: false, preserveWhole: true })).toBe('keep')
})
