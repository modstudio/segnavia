import { expect, test } from 'bun:test'
import { balanceColumns } from './balance-columns.ts'
import type { PaginateBlock, PaginateUnit } from './paginate-types.ts'

function units(heights: number[], keepRuns?: PaginateBlock['keepRuns']): PaginateUnit[] {
  let top = 0
  const lines = heights.map((height) => {
    const line = { top, bottom: top + height }
    top += height
    return line
  })
  const block: PaginateBlock = { kind: 'text', tag: 'p', position: { chapter: 1, block: 1 }, lines, keepRuns }
  return lines.map((line, index) => ({ ...line, flowId: 'chapter', block, index, refs: [] }))
}

test('minimizes the tallest column for mixed line heights', () => {
  expect(balanceColumns(units([40, 10, 10]), 2)).toEqual([
    { from: 0, to: 1 },
    { from: 1, to: 3 },
  ])
})

test('does not break a keep run that fits the available height', () => {
  expect(balanceColumns(units([10, 10, 10, 10], [{ start: 1, end: 3 }]), 2, 40)).toEqual([
    { from: 0, to: 3 },
    { from: 3, to: 4 },
  ])
})

test('breaks a keep run taller than the available height', () => {
  expect(balanceColumns(units([10, 10, 10, 10], [{ start: 0, end: 4 }]), 2, 30)).toEqual([
    { from: 0, to: 2 },
    { from: 2, to: 4 },
  ])
})

test('does not break a fitting crossing keep after an oversized crossing keep', () => {
  expect(
    balanceColumns(
      units(
        [10, 10, 10, 10],
        [
          { start: 0, end: 4 },
          { start: 1, end: 3 },
        ],
      ),
      2,
      30,
    ),
  ).toEqual([
    { from: 0, to: 3 },
    { from: 3, to: 4 },
  ])
})

test('keeps every keep whole when no available height is given', () => {
  expect(balanceColumns(units([10, 10, 10, 10], [{ start: 0, end: 4 }]), 2)).toEqual([{ from: 0, to: 4 }])
})
