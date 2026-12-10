import { describe, expect, test } from 'bun:test'
import type { Board } from './board.ts'
import { documentForBoard, editBoardForBoard as editBoard, refusedBoardEditForBoard } from './board-document-test-helper.ts'
import type { ComputedBoardShapes } from './board-shapes.ts'
import { applyOps } from './document-apply.ts'
import { boardFromDocument, documentFromBoard } from './document-lowering.ts'
import { seededEdit } from './edit-board-seeded-test-helper.ts'
import {
  clearsObstacle,
  defaultResizeX,
  directionForIndex,
  editRefusal,
  endResizeX,
  hasEditAdjustment,
  inReadingOrder,
  isAtomicThirdRefusal,
  moveThirdItem,
  onLogicalEnd,
  onLogicalStart,
} from './edit-board-test-helper.ts'
import { expectDefined } from './expect-defined.test-helper.ts'

const item = (id: string, address = id, x = 0) => ({ id, kind: 'page' as const, address, x, y: 0, width: 100 })
const board = (direction: Board['direction'] = 'ltr'): Board => ({
  title: 'B',
  direction,
  items: [item('a', 'shared'), item('b', 'shared', 200), item('c', 'c', 400)],
  labels: [],
  sections: [{ id: 's', title: 'Pages', rectangle: { x: 0, y: 200, width: 500, height: 200 }, items: [], layout: 'manual' }],
})
const shapes: ComputedBoardShapes = {
  shapes: {
    items: { a: { width: 100, height: 50 }, b: { width: 100, height: 50 }, c: { width: 100, height: 50 } },
    labels: {},
  },
  provisional: [],
  estimated: [],
}

function success(value: ReturnType<typeof editBoard>) {
  if (!value.ok) throw new Error(value.refusal)
  return value
}

function expectChangedCoverage(before: Board, after: Board, changed: ReadonlySet<string>): void {
  for (const item of after.items) {
    const previous = before.items.find((entry) => entry.id === item.id)
    if (previous && (previous.x !== item.x || previous.y !== item.y || previous.width !== item.width))
      expect(changed.has(item.id)).toBe(true)
  }
  for (const section of after.sections) {
    const previous = before.sections.find((entry) => entry.id === section.id)
    if (previous && JSON.stringify(previous.rectangle) !== JSON.stringify(section.rectangle)) expect(changed.has(section.id)).toBe(true)
  }
  for (const label of after.labels) {
    const previous = before.labels.find((entry) => entry.id === label.id)
    if (previous && (previous.x !== label.x || previous.y !== label.y)) expect(changed.has(label.id)).toBe(true)
  }
}


describe('editBoard item commands', () => {
  test('a bad third command returns no board or ops and leaves the input untouched', () => {
    const before = board()
    const snapshot = structuredClone(before)
    const result = editBoard(
      before,
      [
        { type: 'item-resize', item: { id: 'a' }, width: 120 },
        { type: 'item-move', items: [{ id: 'c' }], target: { free: true } },
        { type: 'item-remove', items: [{ id: 'missing' }] },
      ],
      shapes,
    )
    expect(isAtomicThirdRefusal(result)).toBe(true)
    expect(before).toEqual(snapshot)
    expect(result).not.toHaveProperty('ops')
  })

  test('seeded edits round-trip their ops and changed covers every moved entity', () => {
    let seed = 0x316
    const random = () => {
      seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
      return seed / 0x1_0000_0000
    }
    for (let index = 0; index < 35; index += 1) {
      const before = board(directionForIndex(index))
      const id = ['a', 'b', 'c'][Math.floor(random() * 3)]
      expectDefined(id)
      const { command, suppliedShapes } = seededEdit({ before, index, id, random, shapes })
      const result = success(editBoard(before, [command], suppliedShapes))
      expect(boardFromDocument(applyOps(documentForBoard(before), result.batch))).toEqual(result.board)
      const changed = new Set(result.changed.map((entry) => entry.id))
      expectChangedCoverage(before, result.board, changed)
    }
  })
})
