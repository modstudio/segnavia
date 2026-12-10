import { describe, expect, test } from 'bun:test'
import type { Board } from './board.ts'
import { changedEntities } from './board-edit-result.ts'

const firstItem: Board['items'][number] = { id: 'a', kind: 'page', address: 'a', x: 0, y: 0, width: 100 }
const before: Board = {
  title: 'B',
  direction: 'ltr',
  items: [firstItem],
  labels: [],
  sections: [],
}
const shapes = { items: { a: { width: 100, height: 50 } }, labels: {} }

describe('changedEntities', () => {
  test('keeps boxes only at full detail', () => {
    const after = { ...before, items: [{ ...firstItem, x: 10 }] }
    expect(changedEntities({ before, after, shapes, detail: 'concise' })).toEqual([{ kind: 'item', id: 'a' }])
    expect(changedEntities({ before, after, shapes, detail: 'full' })[0]?.box).toEqual({ x: 10, y: 0, width: 100, height: 50 })
  })
})
