import { describe, expect, test } from 'bun:test'
import type { Board } from './board.ts'
import { editBoardForBoard as editBoard, refusedBoardEditForBoard } from './board-document-test-helper.ts'
import type { ComputedBoardShapes } from './board-shapes.ts'

type EditResult = ReturnType<typeof editBoard>

function edited(result: EditResult) {
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.refusal)
  return result
}

function itemX(board: Board, id: string): number {
  const item = board.items.find((candidate) => candidate.id === id)
  expect(item === undefined).toBe(false)
  if (item === undefined) throw new Error(`fixture has no ${id} item`)
  return item.x
}

function hasAutoLayout(result: Extract<EditResult, { ok: true }>, direction: Board['direction']): boolean {
  return result.adjustments.some(
    (adjustment) => adjustment.kind === 'auto-layout' && adjustment.id === 'auto' && adjustment.detail.includes(direction),
  )
}

const shapes: ComputedBoardShapes = {
  shapes: { items: { a: { width: 2, height: 1 }, b: { width: 2, height: 1 }, c: { width: 2, height: 1 } }, labels: {} },
  provisional: [],
  estimated: [],
}

function fixture(direction: Board['direction'] = 'ltr'): Board {
  return {
    title: 'Board',
    direction,
    items: [
      { id: 'a', kind: 'page', address: 'a', x: 20, y: 50, width: 80 },
      { id: 'b', kind: 'page', address: 'b', x: 130, y: 50, width: 80 },
      { id: 'c', kind: 'page', address: 'c', x: 500, y: 50, width: 80 },
    ],
    labels: [],
    sections: [
      {
        id: 'auto',
        title: 'Auto',
        rectangle: { x: 0, y: 0, width: 240, height: 160 },
        items: ['a', 'b'],
        layout: 'auto',
        cells: [
          { id: 'a', row: 0, column: 0 },
          { id: 'b', row: 0, column: 1 },
        ],
      },
      { id: 'manual', title: 'Manual', rectangle: { x: 450, y: 0, width: 180, height: 160 }, items: ['c'], layout: 'manual' },
    ],
  }
}

describe('board property commands', () => {
  test.each([
    ['ltr', 'rtl', false],
    ['rtl', 'ltr', true],
  ] as const)('sets board title and direction from %s', (direction, nextDirection, aBeforeB) => {
    const before = fixture(direction)
    const result = edited(editBoard(before, [{ type: 'board-set', title: 'Renamed', direction: nextDirection }], shapes))
    expect(result.board).toMatchObject({ title: 'Renamed', direction: nextDirection })
    expect(itemX(result.board, 'a') < itemX(result.board, 'b')).toBe(aBeforeB)
    expect(result.board.items.find((item) => item.id === 'c')).toEqual(before.items.find((item) => item.id === 'c'))
    expect(hasAutoLayout(result, nextDirection)).toBe(true)
  })

  test('does nothing geometric when setting current values', () => {
    const before = fixture()
    const result = edited(editBoard(before, [{ type: 'board-set', title: 'Board', direction: 'ltr' }], shapes))
    expect(result.board).toEqual(before)
    expect(result.adjustments).toEqual([])
  })

  test('refuses an empty command and a missing auto-section shape', () => {
    const empty = refusedBoardEditForBoard(fixture(), [{ type: 'board-set' }], shapes)
    expect(empty.refusal).toMatch(
      /board-set requires at least one of title or direction.*pass a command matching BoardCommand.*Nothing was changed/,
    )
    const incomplete = structuredClone(shapes)
    delete incomplete.shapes.items['a']
    const missing = refusedBoardEditForBoard(fixture(), [{ type: 'board-set', direction: 'rtl' }], incomplete)
    expect(missing.refusal).toMatch(/item "a" has no resolved shape.*pass the resolved shape.*Nothing was changed/)
  })
})
