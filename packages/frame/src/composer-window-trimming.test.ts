import { expect, test } from 'bun:test'
import {
  separatedTrimmedContent,
  trimmedListOrdinal,
  trimSensitiveSelectorAffectsFlow,
  windowTrimAction,
  windowTrimProtection,
} from './composer-window-trimming-policy.ts'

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

test('structural selectors only disable trimming when they can match the flow', () => {
  const selectors: string[] = []
  const matches = (selector: string): boolean => {
    selectors.push(selector)
    return selector.includes('[data-field]')
  }
  expect(trimSensitiveSelectorAffectsFlow(':where(:has(> [data-segnavia-field="line"]))', matches)).toBe(false)
  expect(trimSensitiveSelectorAffectsFlow('p:empty::before, section:has(> [data-field])', matches)).toBe(true)
  expect(selectors).toEqual([':where(:has(> [data-segnavia-field="line"]))', 'p:empty', ' section:has(> [data-field])'])
})

test('a protected descendant does not keep its ancestors whole', () => {
  const protectedChild = windowTrimAction({ overlaps: true, hasElementChildren: true, inline: false, preserveWhole: true })
  const ancestor = windowTrimAction({ overlaps: true, hasElementChildren: true, inline: false, preserveWhole: false })
  expect({ protectedChild, ancestor }).toEqual({ protectedChild: 'keep', ancestor: 'recurse' })
})

test('counters and quote depth make the flow unsafe without protecting every ancestor', () => {
  expect(windowTrimProtection(false, true)).toEqual({ preserveWhole: false, unsafeFlow: true })
  expect(windowTrimProtection(true, false)).toEqual({ preserveWhole: true, unsafeFlow: false })
})

test('ordered list items are pinned to their resolved ordinal', () => {
  expect(trimmedListOrdinal({ ordered: true, start: undefined, reversed: false, values: [undefined, undefined, undefined], item: 2 })).toBe(
    3,
  )
  expect(trimmedListOrdinal({ ordered: true, start: 4, reversed: false, values: [undefined, 10, undefined], item: 2 })).toBe(11)
  expect(trimmedListOrdinal({ ordered: true, start: undefined, reversed: true, values: [undefined, undefined, undefined], item: 1 })).toBe(
    2,
  )
  expect(trimmedListOrdinal({ ordered: true, start: 8, reversed: true, values: [undefined, 5, undefined], item: 2 })).toBe(4)
  expect(trimmedListOrdinal({ ordered: false, start: undefined, reversed: false, values: [undefined], item: 0 })).toBeUndefined()
})

test('a gap between retained children keeps their container whole', () => {
  expect(separatedTrimmedContent(['keep', 'stub', 'recurse'])).toBe(true)
  expect(separatedTrimmedContent(['stub', 'keep', 'recurse', 'stub'])).toBe(false)
})
