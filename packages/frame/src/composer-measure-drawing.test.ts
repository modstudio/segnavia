import { expect, test } from 'bun:test'
import { measureLineBoxes } from './composer-measure.ts'

const isElement = (value: object): value is Element => 'tagName' in value
const isRange = (value: object): value is Range => 'selectNodeContents' in value

// A drawing is measured by its own box, so these stubs answer nothing else.
function drawingStub(): { drawing: Element; range: Range } {
  const drawing = { tagName: 'svg', getBoundingClientRect: () => ({ top: 20, bottom: 100 }) }
  const range = { selectNodeContents: () => {} }
  if (!isElement(drawing) || !isRange(range)) throw new Error('the stubs name no element and range')
  return { drawing, range }
}

test('an svg is one box, whatever text it sets', () => {
  const { drawing, range } = drawingStub()
  expect(measureLineBoxes(drawing, 10, range)).toEqual([{ top: 10, bottom: 90 }])
})
