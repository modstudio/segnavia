import { describe, expect, test } from 'bun:test'
import { type Board, LABEL_MIN_WIDTH } from './board.ts'
import { editBoardForBoard as editBoard, refusedBoardEditForBoard } from './board-document-test-helper.ts'
import { boardShapes, type ComputedBoardShapes } from './board-shapes.ts'

function fixture(direction: Board['direction'] = 'ltr'): Board {
  return {
    title: 'Board',
    direction,
    items: [{ id: 'a', kind: 'page', address: 'a', x: 100, y: 100, width: 100 }],
    labels: [{ id: 'old', text: 'Old', x: 300, y: 100, size: { width: 30, height: 20 } }],
    sections: [],
  }
}

const shapes = (board: Board): ComputedBoardShapes => boardShapes(board, { a: { kind: 'page', size: { width: 2, height: 1 } } })

function success(result: ReturnType<typeof editBoard>) {
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.refusal)
  return result
}

type SuccessfulEdit = ReturnType<typeof success>

function labelById(board: Board, id: string): Board['labels'][number] {
  const label = board.labels.find((entry) => entry.id === id)
  expect(label === undefined).toBe(false)
  if (label === undefined) throw new Error(`test board has no ${id} label`)
  return label
}

function hasAdjustment(result: SuccessfulEdit, kind: SuccessfulEdit['adjustments'][number]['kind'], id: string): boolean {
  return result.adjustments.some((adjustment) => adjustment.kind === kind && adjustment.id === id)
}

function hasChangedLabel(result: SuccessfulEdit, id: string): boolean {
  return result.changed.some((changed) => changed.kind === 'label' && changed.id === id)
}

function onExpectedSide(x: number, direction: Board['direction']): boolean {
  return direction === 'ltr' ? x < 100 : x > 200
}

describe('board label commands', () => {
  test.each(['ltr', 'rtl'] as const)('adds, moves and removes a label in %s', (direction) => {
    const before = fixture(direction)
    const added = success(
      editBoard(before, [{ type: 'label-add', id: 'new', text: 'New', target: { beside: { id: 'a' }, side: 'start' } }], shapes(before)),
    )
    expect(onExpectedSide(labelById(added.board, 'new').x, direction)).toBe(true)
    expect(hasAdjustment(added, 'estimated-shape', 'new')).toBe(true)
    const moved = success(
      editBoard(
        added.board,
        [{ type: 'label-set', label: { id: 'new' }, target: { at: { x: 20, y: 30 } } }],
        boardShapes(added.board, { a: { kind: 'page', size: { width: 2, height: 1 } } }),
      ),
    )
    expect(moved.board.labels.find((entry) => entry.id === 'new')).toMatchObject({ x: 20, y: 30 })
    const removed = success(
      editBoard(
        moved.board,
        [{ type: 'label-remove', labels: [{ id: 'new' }] }],
        boardShapes(moved.board, { a: { kind: 'page', size: { width: 2, height: 1 } } }),
      ),
    )
    expect(removed.board.labels.map((entry) => entry.id)).toEqual(['old'])
  })

  test.each([
    ['ltr', 616],
    ['rtl', 460],
  ] as const)('places a label after existing content by default in %s', (direction, expectedX) => {
    const before = fixture(direction)
    before.items[0] = { id: 'a', kind: 'page', address: 'a', x: 500, y: 400, width: 100 }
    before.labels = []
    const result = success(editBoard(before, [{ type: 'label-add', id: 'new', text: 'New' }], shapes(before)))
    expect(result.board.labels[0]).toMatchObject({ x: expectedX, y: 400 })
    expect(hasAdjustment(result, 'default-target', 'new')).toBe(true)
  })

  test('clears stored size and measures changed text for the working batch', () => {
    const before = fixture()
    const result = success(
      editBoard(
        before,
        [
          { type: 'label-set', label: { id: 'old' }, text: 'Measured' },
          { type: 'label-set', label: { id: 'old' }, target: { beside: { id: 'a' }, side: 'below' } },
        ],
        shapes(before),
        { measureLabel: () => ({ width: 88, height: 24 }) },
      ),
    )
    expect(result.board.labels[0]?.size).toEqual({ width: 88, height: 24 })
    expect(hasAdjustment(result, 'measured-label', 'old')).toBe(true)
    expect(hasChangedLabel(result, 'old')).toBe(true)
  })

  test('clears stored size and estimates changed text', () => {
    const before = fixture()
    const result = success(editBoard(before, [{ type: 'label-set', label: { id: 'old' }, text: 'A much longer label' }], shapes(before)))
    expect(result.board.labels[0]).not.toHaveProperty('size')
    expect(hasAdjustment(result, 'estimated-shape', 'old')).toBe(true)
    expect(hasChangedLabel(result, 'old')).toBe(true)
  })

  test('sets, clamps and clears authored width while invalidating stored size', () => {
    const before = fixture()
    const set = success(editBoard(before, [{ type: 'label-set', label: { id: 'old' }, width: 80 }], shapes(before)))
    expect(set.board.labels[0]).toEqual({ id: 'old', text: 'Old', x: 300, y: 100, width: 80 })
    expect(hasChangedLabel(set, 'old')).toBe(true)

    const clamped = success(editBoard(set.board, [{ type: 'label-set', label: { id: 'old' }, width: 1 }], boardShapes(set.board, {})))
    expect(clamped.board.labels[0]?.width).toBe(LABEL_MIN_WIDTH)
    expect(hasAdjustment(clamped, 'width-clamped', 'old')).toBe(true)

    const cleared = success(
      editBoard(clamped.board, [{ type: 'label-set', label: { id: 'old' }, width: null }], boardShapes(clamped.board, {})),
    )
    expect(cleared.board.labels[0]).not.toHaveProperty('width')
    expect(cleared.board.labels[0]).not.toHaveProperty('size')
  })

  test('reports an estimated label used to place another label', () => {
    const before = fixture()
    delete before.labels[0]?.size
    const computed = shapes(before)
    const result = success(
      editBoard(before, [{ type: 'label-add', id: 'new', text: 'New', target: { beside: { id: 'old' }, side: 'below' } }], computed),
    )
    expect(hasAdjustment(result, 'estimated-shape', 'old')).toBe(true)
  })

  test('refuses invalid label commands with the shared refusal format', () => {
    const before = fixture()
    const cases: [unknown, RegExp, Parameters<typeof editBoard>[2], Parameters<typeof editBoard>[3]?][] = [
      [
        { type: 'label-set', label: { id: 'missing' }, text: 'x' },
        /label id "missing" does not exist.*pass the id of an existing label/,
        shapes(before),
      ],
      [{ type: 'label-add', id: 'a', text: 'x' }, /id "a" already exists.*supply a unique id/, shapes(before)],
      [{ type: 'label-add', text: 'x' }, /new label has no id.*return a non-empty id from newId/, shapes(before), { newId: () => '' }],
      [
        { type: 'label-remove', labels: [{ id: 'old' }, { id: 'old' }] },
        /label "old" is named more than once.*name every label at most once/,
        shapes(before),
      ],
      [
        { type: 'label-add', id: 'new', text: 'x' },
        /label "new" measured 0x0.*return a positive width and height from measureLabel/,
        shapes(before),
        { measureLabel: () => ({ width: 0, height: 0 }) },
      ],
      [
        { type: 'label-set', label: { id: 'old' } },
        /requires at least one of text, width or target.*pass a command matching BoardCommand/,
        shapes(before),
      ],
      [
        { type: 'label-set', label: { id: 'old' }, target: { free: true } },
        /label "old" has no resolved shape.*pass the resolved shape/,
        { ...shapes(before), shapes: { ...shapes(before).shapes, labels: {} } },
      ],
    ]
    for (const [command, expected, supplied, options] of cases) {
      const result = refusedBoardEditForBoard(before, [command], supplied, options)
      expect(result.refusal).toMatch(expected)
      expect(result.refusal).toMatch(/^board command 0 .*Nothing was changed\.$/)
    }
  })
})
