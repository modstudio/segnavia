import { expect, test } from 'bun:test'
import { bookFrame } from './book-frame.ts'
import { alignedLinesScript, alignedWidths } from './composer-aligned-lines.ts'
import { measureLineBoxes } from './composer-measure.ts'

test('spare measure stays at the end and a short final column keeps its natural width', () => {
  expect(alignedWidths([36, 80, 12], 200)).toEqual([36, 80, 12])
})

test('each narrow column releases space to the remaining columns in authored order', () => {
  expect(alignedWidths([100, 10, 35, 80], 125)).toEqual([40, 10, 35, 40])
  expect(alignedWidths([100, 10, 35, 80], 70)).toEqual([20, 10, 20, 20])
  expect(alignedWidths([100, 10], 0)).toEqual([0, 0])
})

test('a wrapped aligned row gives pagination a single box', () => {
  const row = {
    tagName: 'P',
    querySelectorAll: () => [],
    hasAttribute: (name: string) => name === 'data-segnavia-aligned-line',
    getBoundingClientRect: () => ({ top: 10, bottom: 30, height: 20 }),
  }
  const range = {
    getClientRects: () => [
      { top: 10, bottom: 20 },
      { top: 20, bottom: 30 },
    ],
  }
  const original = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', () => ({ display: 'grid' }))
  try {
    expect(Reflect.apply(measureLineBoxes, undefined, [row, 5, range])).toEqual([{ top: 5, bottom: 25 }])
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', original)
  }
})

test('the embedded layout skips hidden rows, remeasures revealed rows and refuses exhausted measure', () => {
  const boxes: object[] = []
  let gap = 10
  const row = (tracks: string, rects: object[]) => ({
    style: { display: '', direction: '', gridTemplateColumns: '' },
    tracks,
    lang: '',
    textContent: '42 שלום',
    getAttribute: () => null,
    getClientRects: () => rects,
    getBoundingClientRect: () => ({ width: 100, height: 20 }),
    setAttribute: () => {},
    querySelectorAll: () => [{ style: {} }, { style: {} }],
    closest: () => block,
  })
  const first = row('20px 30px', [{}])
  const second = row('50px 30px', boxes)
  const block = {
    ownerDocument: { createElement: () => ({ style: {}, remove: () => {} }) },
    append: () => {},
    querySelectorAll: () => [first, second],
  }
  const root = { querySelectorAll: () => [block] }
  const style = (element: { tracks?: string }) => ({
    writingMode: 'horizontal-tb',
    columnGap: String(gap),
    gridTemplateColumns: element.tracks,
  })
  const runtime = scriptRuntime()
  const scope = { getComputedStyle: style, root }
  const align = () => {
    runtime.runInNewContext(`${alignedLinesScript()}\nalignLines(root)`, scope)
  }
  align()
  expect(first.style.direction).toBe('rtl')
  expect(first.style.gridTemplateColumns).toBe('20px 30px')
  expect(second.style.display).toBe('')
  boxes.push({})
  align()
  expect(first.style.gridTemplateColumns).toBe('50px 30px')
  gap = 100
  expect(() => align()).toThrow(/pieceGap of 100px.*width of 100px/)
})

function isScriptRuntime(value: unknown): value is { runInNewContext(script: string, scope: object): unknown } {
  return typeof value === 'object' && value !== null && 'runInNewContext' in value && typeof value.runInNewContext === 'function'
}

function scriptRuntime() {
  const vm: unknown = process.getBuiltinModule('node:vm')
  if (!isScriptRuntime(vm)) throw new Error('Expected a script runtime')
  return vm
}

test('continuous aligned books run alignment under the book script policy', () => {
  for (const scripts of ['refuse', 'sandboxed'] as const) {
    const frame = bookFrame({ html: '<main data-align></main>', scripts })
    expect(frame.scripts).toBe(scripts)
    expect(frame.srcdoc).toContain('alignLines(document)')
  }
})
