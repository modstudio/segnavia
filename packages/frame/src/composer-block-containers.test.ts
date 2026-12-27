import { expect, test } from 'bun:test'
import { directlyHoldsInlineContent, measuredBlockContainers } from './composer-block-containers.ts'

interface TestElementOptions {
  top?: number
  bottom?: number
  table?: boolean
  sideNote?: boolean
}

interface TestElement {
  nodeType: number
  childNodes: unknown[]
  children: unknown[]
  closest: (selector: string) => TestElement | null
  getBoundingClientRect: () => { top: number; bottom: number }
}

function element(children: unknown[], options: TestElementOptions = {}): TestElement {
  const candidate: TestElement = {
    nodeType: 1,
    childNodes: children,
    children: children.filter((child) => typeof child === 'object' && child !== null && Reflect.get(child, 'nodeType') === 1),
    closest: (selector) => {
      if (selector === 'table' && options.table) return candidate
      if (selector === '[data-side-note]' && options.sideNote) return candidate
      return null
    },
    getBoundingClientRect: () => ({ top: options.top ?? 0, bottom: options.bottom ?? 0 }),
  }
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

test('measurement records eligible descendants and excludes tables, side notes, and skippable boxes', () => {
  const text = { nodeType: 3, textContent: 'paragraph' }
  const paragraph = element([text], { top: 10, bottom: 30 })
  const inTable = element([text], { top: 30, bottom: 50, table: true })
  const inSideNote = element([text], { top: 50, bottom: 70, sideNote: true })
  const hidden = element([text], { top: 70, bottom: 90 })
  const descendants = [paragraph, inTable, inSideNote, hidden]
  const root = { querySelectorAll: () => descendants }
  const styles = new Map<unknown, Partial<CSSStyleDeclaration>>([
    [paragraph, { display: 'block', orphans: '2', widows: '3' }],
    [inTable, { display: 'block', orphans: '2', widows: '2' }],
    [inSideNote, { display: 'block', orphans: '2', widows: '2' }],
    [hidden, { display: 'none', orphans: '2', widows: '2' }],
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
