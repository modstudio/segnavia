import { expect, test } from 'bun:test'
import { collectSlotLines } from './slot-lines.ts'

function element(inSource = false) {
  return { closest: () => (inSource ? {} : null) }
}

test('lines are grouped by key in document order, however late each was measured', () => {
  const [first, second] = [element(), element()]
  const measured = [
    { element: second, key: 'name', line: { size: 18, length: 90 } },
    { element: first, key: 'name', line: { size: 32, length: 200 } },
  ]
  expect(collectSlotLines(measured, [first, second])).toEqual({
    name: [
      { size: 32, length: 200 },
      { size: 18, length: 90 },
    ],
  })
})

test('a composed document counts its page copies, not the source beside them', () => {
  const [source, copy] = [element(true), element()]
  const measured = [source, copy].map((each) => ({ element: each, key: 'name', line: { size: 32, length: 200 } }))
  expect(collectSlotLines(measured, [source, copy])?.['name']).toHaveLength(1)
})

test('a document with no measured line reports none', () => {
  expect(collectSlotLines([], [element()])).toBeUndefined()
})
