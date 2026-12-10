import { expect, test } from 'bun:test'
import { evaluateScript } from './evaluate-script.test-helper.ts'
import type { Box, Glue, Penalty } from './line-break.ts'
import { breakLines, breakLinesScript } from './line-break.ts'

const box = (width: number): Box => ({ type: 'box', width })
const glue = (width = 1, stretch = 1, shrink = 1): Glue => ({ type: 'glue', width, stretch, shrink })
const penalty = (value: number, flagged = false, width = 0): Penalty => ({ type: 'penalty', width, penalty: value, flagged })
const paragraph = (widths: readonly number[]): (Box | Glue | Penalty)[] => {
  const items: (Box | Glue | Penalty)[] = widths.flatMap((width, index) =>
    index === widths.length - 1 ? [box(width)] : [box(width), glue(1, 3, 1)],
  )
  items.push(penalty(Number.POSITIVE_INFINITY), glue(0, 100_000, 0), penalty(Number.NEGATIVE_INFINITY))
  return items
}

function generatedBreakFixtures() {
  let state = 0x5e67a577
  const random = () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 0x1_0000_0000
  }
  const generated = Array.from({ length: 80 }, (_, caseIndex) => {
    const items: (Box | Glue | Penalty)[] = []
    const words = 6 + Math.floor(random() * 18)
    for (let index = 0; index < words; index++) {
      const first = 2 + Math.floor(random() * 5)
      const second = 1 + Math.floor(random() * 4)
      items.push(box(first))
      if (index % 4 === 2) items.push(penalty(25, true, 1), box(second))
      if (index < words - 1) items.push(glue(2, 8, 1))
      if (caseIndex % 9 === 0 && index === Math.floor(words / 2)) items.push(penalty(Number.NEGATIVE_INFINITY))
    }
    items.push(penalty(Number.POSITIVE_INFINITY), glue(0, 100_000, 0), penalty(Number.NEGATIVE_INFINITY))
    const firstMeasure = 15 + Math.floor(random() * 15)
    const widths = caseIndex % 3 === 0 ? [firstMeasure, firstMeasure + 3, firstMeasure - 2] : [firstMeasure]
    return { items, widths }
  })
  const chunked: (Box | Glue | Penalty)[] = Array.from({ length: 30 }, (_, index) => [box(1 + (index % 3)), glue(1, 8, 1)]).flat()
  chunked.push(box(2), penalty(Number.NEGATIVE_INFINITY))
  return { generated, chunked }
}

function frozenBreakResults(
  generated: ReturnType<typeof generatedBreakFixtures>['generated'],
  frozen: ReadonlyMap<number, readonly number[]>,
) {
  return [...frozen].map(([index, expected]) => ({
    expected,
    result: breakLines(generated[index]?.items ?? [], generated[index]?.widths ?? []),
  }))
}

test('chooses a total-fit optimum for synthetic uneven word widths', () => {
  const items = paragraph([5, 4, 7, 6, 1, 8, 3, 2, 5])

  const result = breakLines(items, [13])

  // Greedy first-fit produces [3, 5, 9, 13, 19] for this measure.
  expect(result.breaks).toEqual([3, 7, 13, 19])
  expect(result.violations).toEqual([false, false, false, false])
})

test('uses a forced penalty even when the resulting lines need emergency stretch', () => {
  const result = breakLines([box(3), penalty(Number.NEGATIVE_INFINITY), box(3), penalty(Number.NEGATIVE_INFINITY)], [10], {
    emergencyStretch: 10,
  })

  expect(result.breaks).toEqual([1, 3])
  expect(result.ratios).toEqual([Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY])
  expect(result.violations).toEqual([true, true])
})

test('adds the terminal break after a forced penalty in the middle', () => {
  expect(breakLines([box(3), penalty(Number.NEGATIVE_INFINITY), box(3)], [10]).breaks).toEqual([1, 3])
})

test('returns and flags the least-bad set when no feasible set exists', () => {
  const result = breakLines([box(15), penalty(Number.NEGATIVE_INFINITY)], [10])

  expect(result.breaks).toEqual([1])
  expect(result.ratios).toEqual([Number.NEGATIVE_INFINITY])
  expect(result.violations).toEqual([true])
})

test('chooses the least overflow when every set has a violation', () => {
  const result = breakLines([box(12), glue(1, 1, 0), box(1), penalty(Number.NEGATIVE_INFINITY)], [10], { emergencyStretch: 10 })

  expect(result.breaks).toEqual([1, 3])
  expect(result.violations).toEqual([true, true])
})

test('does not hyphenate when an unhyphenated feasible set exists', () => {
  const items = [box(4), penalty(0, true, 1), box(1), glue(1, 2, 1), box(2), glue(), box(4), penalty(Number.NEGATIVE_INFINITY)]

  expect(breakLines(items, [8], { emergencyStretch: 8 }).breaks).toEqual([3, 7])
})

test('uses a flagged hyphen opportunity on the second pass', () => {
  const items = [
    box(7),
    penalty(0, true, 1),
    box(7),
    penalty(Number.POSITIVE_INFINITY),
    glue(0, 100_000, 0),
    penalty(Number.NEGATIVE_INFINITY),
  ]
  const result = breakLines(items, [8])

  expect(result.breaks).toEqual([1, 5])
  expect(result.violations).toEqual([false, false])
})

test('charges extra demerits for consecutive flagged breaks', () => {
  const items = [
    box(2),
    glue(1, 8, 1),
    box(2),
    penalty(0, true, 1),
    box(4),
    glue(),
    box(1),
    glue(1, 4, 1),
    box(2),
    penalty(0, true, 1),
    box(9),
    penalty(Number.POSITIVE_INFINITY),
    glue(0, 100_000, 0),
    penalty(Number.NEGATIVE_INFINITY),
  ]

  expect(breakLines(items, [10], { flaggedDemerits: 0 }).breaks).toEqual([3, 9, 13])
  expect(breakLines(items, [10], { flaggedDemerits: 1_000_000 }).breaks).toEqual([5, 9, 13])
})

test('does not charge isolated flagged breaks as consecutive', () => {
  const items = [
    box(4),
    penalty(0, true, 2),
    box(5),
    penalty(0, true, 5),
    box(7),
    penalty(0, true, 5),
    box(7),
    glue(3, 4, 1),
    box(5),
    glue(2, 6, 1),
    box(3),
    penalty(0, true, 1),
    box(5),
    glue(3, 7, 1),
    box(6),
    penalty(Number.POSITIVE_INFINITY),
    glue(0, 100_000, 0),
    penalty(Number.NEGATIVE_INFINITY),
  ]

  expect(breakLines(items, [14], { flaggedDemerits: 1_000_000 }).breaks).toEqual([3, 7, 11, 17])
})

test('charges demerits for non-adjacent fitness classes', () => {
  const items = paragraph([4, 7, 6, 1, 8, 3, 2, 5])

  expect(breakLines(items, [14]).breaks).toEqual([3, 7, 11, 17])
  expect(breakLines(items, [14], { fitnessDemerits: 0 }).breaks).toEqual([3, 7, 13, 17])
})

test('uses the passed maximum ratio when reporting violations', () => {
  const items = [box(3), glue(1, 2, 1), box(3), penalty(Number.NEGATIVE_INFINITY)]

  expect(breakLines(items, [10]).violations).toEqual([false])
  expect(breakLines(items, [10], { maxRatio: 1 }).violations).toEqual([true])
})

test('chunks paragraphs above two thousand items at a legal breakpoint', () => {
  const items: (Box | Glue | Penalty)[] = Array.from({ length: 1_002 }, () => [box(1), glue(1, 10, 1)]).flat()
  items.push(box(1), penalty(Number.NEGATIVE_INFINITY))
  const result = breakLines(items, [100])

  expect(result.breaks).toContain(1_999)
  expect(result.breaks.at(-1)).toBe(items.length - 1)
})

test('does not invent a line at the two-thousand-item chunk boundary', () => {
  const items: (Box | Glue | Penalty)[] = Array.from({ length: 1_000 }, () => [box(1), glue()]).flat()
  items.push(penalty(Number.NEGATIVE_INFINITY))

  const result = breakLines(items, [20])

  expect(result.breaks.every((index) => index < items.length)).toBe(true)
  expect(result.ratios).toHaveLength(result.breaks.length)
  expect(result.violations).toHaveLength(result.breaks.length)
})

test('active-node deactivation preserves frozen generated breaks', async () => {
  const { generated, chunked } = generatedBreakFixtures()

  const frozen = new Map<number, readonly number[]>([
    [0, [9, 20, 28, 36]],
    [1, [9, 19, 29, 43]],
    [2, [11, 21, 33, 45]],
    [9, [7, 18, 28, 34]],
    [23, [3, 11, 17, 21, 27, 33, 41]],
  ])
  const frozenResults = frozenBreakResults(generated, frozen)
  expect(frozenResults.map(({ result }) => result.breaks)).toEqual(frozenResults.map(({ expected }) => [...expected]))
  expect(frozenResults.flatMap(({ result }) => result.violations)).not.toContain(true)
  const serializedBreakLines = (
    items: Parameters<typeof breakLines>[0],
    widths: Parameters<typeof breakLines>[1],
    options?: Parameters<typeof breakLines>[2],
  ): ReturnType<typeof breakLines> => breakLines(items, widths, options)
  const embedded = await evaluateScript(breakLinesScript().replace('var CHUNK_ITEMS=2000', 'var CHUNK_ITEMS=20'), {
    breakLines: serializedBreakLines,
  })
  const chunkedBreakLines = embedded.breakLines
  expect(chunkedBreakLines(chunked, [18, 20]).breaks).toEqual([9, 19, 29, 39, 49, 59, 61])
})

test('keeps a shrinkable active node after its natural width passes the measure', () => {
  const items = [
    box(9),
    glue(2, 4, 2),
    box(2),
    glue(4, 3, 5),
    box(9),
    glue(1, 1, 3),
    box(2),
    glue(5, 2, 3),
    box(8),
    glue(3, 1, 3),
    box(2),
    glue(1, 4, 1),
    box(9),
    penalty(Number.POSITIVE_INFINITY),
    glue(0, 100_000, 0),
    penalty(Number.NEGATIVE_INFINITY),
  ]

  const result = breakLines(items, [23])

  // At breakpoint 5 the first line's natural width is 26, but its 7px shrink
  // keeps the start node viable. Breakpoint 7 then fits 29px into 23px with
  // 10px available shrink, producing the optimal -0.6 ratio.
  expect(result.breaks).toEqual([7, 15])
  expect(result.ratios).toEqual([-0.6, 0])
  expect(result.violations).toEqual([false, false])
})
