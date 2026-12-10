import { describe, expect, test } from 'bun:test'
import type { Board } from './board.ts'
import { applyBoardTarget } from './board-command-targets.ts'
import type { BoardShapes } from './board-geometry.ts'

const shapes: BoardShapes = {
  items: { a: { width: 100, height: 50 }, b: { width: 100, height: 50 } },
  labels: { l: { width: 30, height: 10 } },
}
const value = (direction: Board['direction']): Board => ({
  title: 'B',
  direction,
  items: [
    { id: 'a', kind: 'page', address: 'a', x: 0, y: 0, width: 100 },
    { id: 'b', kind: 'page', address: 'b', x: 200, y: 0, width: 100 },
  ],
  labels: [{ id: 'l', text: 'L', x: 400, y: 0 }],
  sections: [{ id: 's', title: 'S', rectangle: { x: 0, y: 200, width: 400, height: 200 }, items: [], layout: 'manual' }],
})

function itemById(board: Board, id: string): Board['items'][number] {
  const item = board.items.find((candidate) => candidate.id === id)
  expect(item === undefined).toBe(false)
  if (item === undefined) throw new Error(`test board has no ${id} item`)
  return item
}

function sectionAt(board: Board, index: number): Board['sections'][number] {
  const section = board.sections[index]
  expect(section === undefined).toBe(false)
  if (section === undefined) throw new Error(`test board has no section ${String(index)}`)
  return section
}

function onGreaterSide(value: number, pivot: number, greater: boolean): boolean {
  return greater ? value > pivot : value < pivot
}

describe('applyBoardTarget', () => {
  test.each([
    ['ltr', true, false],
    ['rtl', false, true],
  ] as const)('places section, point, free and logical beside targets in %s', (direction, freeGreater, besideGreater) => {
    const board = value(direction)
    expect(applyBoardTarget(board, shapes, ['a'], { section: { id: 's' } }).sections[0]?.items).toEqual(['a'])
    expect(applyBoardTarget(board, shapes, ['a'], { at: { x: 20, y: 30 } }).items[0]).toMatchObject({ x: 20, y: 30 })
    const free = itemById(applyBoardTarget(board, shapes, ['a'], { free: true }), 'a')
    expect(onGreaterSide(free.x, freeGreater ? 400 : 0, freeGreater)).toBe(true)
    const beside = itemById(applyBoardTarget(board, shapes, ['a'], { beside: { id: 'b' }, side: 'start' }), 'a')
    expect(onGreaterSide(beside.x, 200, besideGreater)).toBe(true)
  })

  test('aligns an above target to the logical start edge in rtl', () => {
    const board = value('rtl')
    const moved = applyBoardTarget(board, shapes, ['a'], { beside: { id: 'l' }, side: 'above' }).items[0]
    expect(moved).toMatchObject({ x: 330 })
  })

  test('uses membership assignment for a point drop and preserves its top-left', () => {
    const board = value('ltr')
    const moved = applyBoardTarget(board, shapes, ['a'], { at: { x: 20, y: 230 } })
    expect(moved.items[0]).toMatchObject({ x: 20, y: 230 })
    expect(moved.sections[0]?.items).toEqual(['a'])
  })

  test('keeps group offsets when placing items beside a reference', () => {
    const board = value('ltr')
    const beforeA = itemById(board, 'a')
    const beforeB = itemById(board, 'b')
    const moved = applyBoardTarget(board, shapes, ['a', 'b'], { beside: { id: 'l' }, side: 'below' })
    const afterA = itemById(moved, 'a')
    const afterB = itemById(moved, 'b')
    expect({ x: afterB.x - afterA.x, y: afterB.y - afterA.y }).toEqual({
      x: beforeB.x - beforeA.x,
      y: beforeB.y - beforeA.y,
    })
  })

  test('places ordered and point targets into an auto-layout grid', () => {
    const board = value('ltr')
    const section = sectionAt(board, 0)
    const first = itemById(board, 'a')
    board.sections[0] = { ...section, layout: 'auto', items: ['a'], cells: [{ id: 'a', row: 0, column: 0 }] }
    board.items[0] = { ...first, x: 24, y: 264 }

    const ordered = applyBoardTarget(board, shapes, ['b'], { section: { id: 's' }, after: { id: 'a' } })
    expect(ordered.sections[0]?.cells).toEqual([
      { id: 'a', row: 0, column: 0 },
      { id: 'b', row: 0, column: 1 },
    ])

    const dropped = applyBoardTarget(board, shapes, ['b'], { at: { x: 120, y: 280 } })
    expect(dropped.sections[0]?.items).toEqual(['a', 'b'])
    expect(dropped.sections[0]?.cells?.map((cell) => cell.id)).toEqual(['a', 'b'])
  })
})
