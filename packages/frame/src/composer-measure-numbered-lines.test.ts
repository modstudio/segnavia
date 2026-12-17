import { expect, test } from 'bun:test'
import { lineNumberedLines } from './composer-measure.ts'

test('numbered lines reuse their measuring pass range', () => {
  const heading = { closest: () => null, getBoundingClientRect: () => ({ top: 10, bottom: 20 }) }
  const ranges = new Map<unknown, { top: number; bottom: number }[]>([[heading, [{ top: 10, bottom: 20 }]]])
  let selected: unknown
  const range = {
    selectNodeContents: (candidate: unknown) => {
      selected = candidate
    },
    getClientRects: () => ranges.get(selected) ?? [],
  }
  const element = { querySelectorAll: () => [heading] }
  expect(
    Reflect.apply(lineNumberedLines, undefined, [
      [
        { top: 10, bottom: 20 },
        { top: 20, bottom: 30 },
      ],
      element,
      0,
      range,
    ]),
  ).toEqual([
    { top: 10, bottom: 20, counted: false },
    { top: 20, bottom: 30 },
  ])
})
