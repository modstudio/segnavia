import { expect, test } from 'bun:test'
import { directlyHoldsInlineContent, measuredBlockContainers } from './composer-block-containers.ts'

interface TestElementOptions {
  top?: number
  bottom?: number
  table?: boolean
  sideNote?: boolean
  containsTable?: boolean
}

interface TestElement {
  nodeType: number
  childNodes: unknown[]
  children: TestElement[]
  parentElement: TestElement | null
  closest: (selector: string) => TestElement | null
  getBoundingClientRect: () => { top: number; bottom: number }
  querySelector: (selector: string) => TestElement | null
}

function element(children: unknown[], options: TestElementOptions = {}): TestElement {
  const elementChildren = children.filter(
    (child): child is TestElement => typeof child === 'object' && child !== null && Reflect.get(child, 'nodeType') === 1,
  )
  const candidate: TestElement = {
    nodeType: 1,
    childNodes: children,
    children: elementChildren,
    parentElement: null,
    closest: (selector) => {
      if (selector === 'table' && options.table) return candidate
      if (selector === '[data-side-note]' && options.sideNote) return candidate
      return null
    },
    getBoundingClientRect: () => ({ top: options.top ?? 0, bottom: options.bottom ?? 0 }),
    querySelector: (selector) => (selector === 'table' && options.containsTable ? candidate : null),
  }
  for (const child of candidate.children) child.parentElement = candidate
  return candidate
}

test('direct inline content is text or an inline-level element, not whitespace or a nested block', () => {
  const inline = element([])
  const block = element([])
  const styles = new Map<unknown, string>([
    [inline, 'inline'],
    [block, 'block'],
  ])
  const original = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', (candidate: unknown) => ({ display: styles.get(candidate) }))
  try {
    expect(Reflect.apply(directlyHoldsInlineContent, undefined, [element([{ nodeType: 3, textContent: ' word ' }])])).toBe(true)
    expect(Reflect.apply(directlyHoldsInlineContent, undefined, [element([{ nodeType: 3, textContent: '  ' }, inline])])).toBe(true)
    expect(Reflect.apply(directlyHoldsInlineContent, undefined, [element([{ nodeType: 3, textContent: '\n' }, block])])).toBe(false)
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', original)
  }
})

test('measurement records eligible descendants and excludes tables, side notes, and positioned boxes', () => {
  const text = { nodeType: 3, textContent: 'paragraph' }
  const paragraph = element([text], { top: 10, bottom: 30 })
  const inTable = element([text], { top: 30, bottom: 50, table: true })
  const inSideNote = element([text], { top: 50, bottom: 70, sideNote: true })
  const hidden = element([text], { top: 70, bottom: 90 })
  const containsTable = element([text], { top: 90, bottom: 110, containsTable: true })
  const positioned = element([])
  const inPositioned = element([text], { top: 110, bottom: 130 })
  inPositioned.parentElement = positioned
  const descendants = [paragraph, inTable, inSideNote, hidden, containsTable, inPositioned]
  const root = { querySelectorAll: () => descendants }
  const styles = new Map<unknown, Partial<CSSStyleDeclaration>>([
    [paragraph, { display: 'block', orphans: '2', widows: '3', position: 'static' }],
    [inTable, { display: 'block', orphans: '2', widows: '2', position: 'static' }],
    [inSideNote, { display: 'block', orphans: '2', widows: '2', position: 'static' }],
    [hidden, { display: 'none', orphans: '2', widows: '2', position: 'static' }],
    [containsTable, { display: 'block', orphans: '2', widows: '2', position: 'static' }],
    [positioned, { display: 'block', position: 'absolute' }],
    [inPositioned, { display: 'block', orphans: '2', widows: '2', position: 'static' }],
  ])
  const original = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', (candidate: unknown) => styles.get(candidate))
  try {
    expect(
      Reflect.apply(measuredBlockContainers, undefined, [
        [
          { top: 0, bottom: 10 },
          { top: 10, bottom: 20 },
          { top: 20, bottom: 30 },
          { top: 30, bottom: 40 },
        ],
        root,
        0,
      ]),
    ).toEqual([{ start: 1, end: 3, orphans: 2, widows: 3 }])
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', original)
  }
})
