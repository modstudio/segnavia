import { expect, test } from 'bun:test'
import {
  separatedTrimmedContent,
  trimmedListOrdinal,
  trimSensitiveSelectorAffectsFlow,
  windowTrimAction,
  windowTrimDrivesCounterOrQuote,
  windowTrimExtent,
  windowTrimPreservesWhole,
} from './composer-window-trimming-policy.ts'

test('content outside the window becomes a selector-preserving stub', () => {
  expect(windowTrimAction({ overlaps: false, hasElementChildren: true, holdsInlineContent: false, preserveWhole: false })).toBe('stub')
})

test('a block container overlapping the window is recursively trimmed', () => {
  expect(windowTrimAction({ overlaps: true, hasElementChildren: true, holdsInlineContent: false, preserveWhole: false })).toBe('recurse')
})

test('leaf, inline and protected subtrees stay whole', () => {
  expect(windowTrimAction({ overlaps: true, hasElementChildren: false, holdsInlineContent: false, preserveWhole: false })).toBe('keep')
  expect(windowTrimAction({ overlaps: true, hasElementChildren: true, holdsInlineContent: true, preserveWhole: false })).toBe('keep')
  expect(windowTrimAction({ overlaps: true, hasElementChildren: true, holdsInlineContent: false, preserveWhole: true })).toBe('keep')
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

test('layout and generated-content classifications protect the required scope', () => {
  const style = {
    tag: 'section',
    display: 'block',
    columnCount: '1',
    columnWidth: 'auto',
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
  }
  expect(['table-row', 'inline-block', 'flex', 'grid'].map((display) => windowTrimPreservesWhole({ ...style, display }))).toEqual([
    true,
    true,
    true,
    true,
  ])
  expect(windowTrimPreservesWhole({ ...style, columnWidth: '12em' })).toBe(true)
  expect(windowTrimPreservesWhole({ ...style, translate: '10px' })).toBe(true)
  expect(windowTrimPreservesWhole(style)).toBe(false)
  const generated = { counterReset: 'none', counterSet: 'none', counterIncrement: 'none', content: 'normal' }
  expect(windowTrimDrivesCounterOrQuote({ ...generated, counterIncrement: 'chapter' })).toBe(true)
  expect(windowTrimDrivesCounterOrQuote({ ...generated, content: 'open-quote' })).toBe(true)
  expect(windowTrimDrivesCounterOrQuote(generated)).toBe(false)
})

test('a wrapper extent includes every descendant painted extent', () => {
  expect(
    windowTrimExtent(undefined, [
      { top: 20, bottom: 40 },
      { top: -10, bottom: 80 },
    ]),
  ).toEqual({ top: -10, bottom: 80 })
  expect(windowTrimExtent({ top: 0, bottom: 50 }, [{ top: 10, bottom: 90 }])).toEqual({ top: 0, bottom: 90 })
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
