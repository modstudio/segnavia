import { expect, test } from 'bun:test'
import { repairInheritance } from './style-inheritance.ts'
import type { IdmlStyle } from './types.ts'

const style = (name: string, basedOn?: string, kind: IdmlStyle['kind'] = 'paragraph'): IdmlStyle => ({
  id: `${kind}/${name}`,
  name,
  kind,
  properties: { [name]: 'set' },
  ...(basedOn ? { basedOn } : {}),
  location: `Styles#${name}`,
})

test('drops a parent that is missing or of the other kind, but not a built-in one', () => {
  const repaired = repairInheritance([
    style('A', 'paragraph/Gone'),
    style('B', 'character/C'),
    style('C', undefined, 'character'),
    style('D', '$ID/[No paragraph style]'),
  ])
  expect(repaired.faults).toEqual({ unknownParent: ['A', 'B'], cycle: [], depth: [] })
  expect(repaired.styles.map((entry) => entry.basedOn)).toEqual([undefined, undefined, undefined, '$ID/[No paragraph style]'])
})

test('breaks each cycle at the link that closes it and names every member', () => {
  const repaired = repairInheritance([
    style('A', 'paragraph/B'),
    style('B', 'paragraph/C'),
    style('C', 'paragraph/A'),
    style('Self', 'paragraph/Self'),
    style('Outside', 'paragraph/A'),
  ])
  expect(repaired.faults.cycle).toEqual(['A', 'B', 'C', 'Self'])
  expect([...repaired.parents]).toEqual([
    ['paragraph/A', 'paragraph/B'],
    ['paragraph/B', 'paragraph/C'],
    ['paragraph/Outside', 'paragraph/A'],
  ])
})

test('cuts a chain at the ninth link and keeps the cut style computed properties', () => {
  const chain = Array.from({ length: 10 }, (_, index) =>
    style(`S${String(index)}`, [undefined, `paragraph/S${String(index - 1)}`][Math.min(index, 1)]),
  )
  const repaired = repairInheritance([...chain].reverse())
  expect(repaired.faults.depth).toEqual(['S9'])
  const cut = repaired.styles.find((entry) => entry.name === 'S9')
  expect(cut?.basedOn).toBeUndefined()
  expect(cut?.properties).toEqual(Object.fromEntries(chain.map((entry) => [entry.name, 'set'])))
  expect(repaired.parents.get('paragraph/S8')).toBe('paragraph/S7')
})
