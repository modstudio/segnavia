import type { Board } from './board.ts'
import type { BoardCommand } from './board-commands.ts'
import type { ComputedBoardShapes } from './board-shapes.ts'

interface SeededEdit {
  command: BoardCommand
  suppliedShapes: ComputedBoardShapes
}

interface SeededEditInput {
  before: Board
  index: number
  id: string
  random: () => number
  shapes: ComputedBoardShapes
}

type SeededEditFactory = (input: SeededEditInput) => SeededEdit

const FACTORIES: SeededEditFactory[] = [
  ({ id, random, shapes }) => ({
    command: { type: 'item-move', items: [{ id }], target: { at: { x: random() * 300, y: random() * 150 } } },
    suppliedShapes: shapes,
  }),
  ({ index, shapes }) => ({
    command: { type: 'section-add', id: 'new', title: 'New', items: [{ id: 'a' }, { id: 'b' }], layout: index % 2 ? 'manual' : 'auto' },
    suppliedShapes: shapes,
  }),
  ({ index, random, shapes }) => ({
    command: { type: 'label-add', id: 'label', text: `Label ${String(index)}`, target: { at: { x: random() * 300, y: random() * 150 } } },
    suppliedShapes: shapes,
  }),
  ({ before, shapes }) => ({
    command: { type: 'board-set', direction: before.direction === 'ltr' ? 'rtl' : 'ltr' },
    suppliedShapes: shapes,
  }),
  ({ before, index, shapes }) => {
    before.labels = [{ id: 'label', text: 'Old', x: 10, y: 10, size: { width: 24, height: 19 } }]
    return {
      command: { type: 'label-set', label: { id: 'label' }, text: `Changed ${String(index)}` },
      suppliedShapes: { ...shapes, shapes: { ...shapes.shapes, labels: { label: { width: 24, height: 19 } } } },
    }
  },
  ({ before, shapes }) => {
    const section = before.sections[0]
    if (section === undefined) throw new Error('test board has no section')
    before.sections[0] = { ...section, items: ['a', 'b'], layout: 'manual' }
    return { command: { type: 'section-set', section: { id: 's' }, layout: 'auto' }, suppliedShapes: shapes }
  },
  ({ shapes }) => ({
    command: { type: 'section-remove', section: { id: 's' }, members: 'release' },
    suppliedShapes: shapes,
  }),
]

export function seededEdit(input: SeededEditInput): SeededEdit {
  const { index } = input
  const factory = FACTORIES[index % FACTORIES.length]
  if (factory === undefined) throw new Error('the seeded command fixture needs a factory')
  return factory(input)
}
