import { expect, test } from 'bun:test'
import { childLineBoxes } from './composer-measure.ts'
import { type ParagraphToken, planParagraphLinesWith } from './composer-paragraph.ts'
import { appendTextTokens } from './composer-paragraph-measure.ts'
import { hyphenWidth, structuredParagraphReuseKey } from './composer-paragraph-performance.ts'
import { cellTextBoxes } from './composer-table-measure.ts'

const settings = { measure: 32, language: 'en-US', hyphenate: true, spacing: { minimum: 80, desired: 100, maximum: 133 } }

test('returns a fitting line without invoking hyphenation or the breaker', () => {
  const unavailable = () => {
    throw new Error('a fitting paragraph does not need the breaker')
  }
  const tokens: ParagraphToken[] = Array.from('one', (text) => ({ kind: 'text', text, width: 5 }))
  expect(planParagraphLinesWith(tokens, settings, 0, unavailable, unavailable)).toEqual([
    { start: 0, end: 3, wordSpacing: 0, ratio: 0, hyphen: false, forced: false },
  ])
})

test('measures a hyphen once for paragraphs with the same measured style', () => {
  let appended = 0
  const paragraph = { nodeType: 1, append: () => appended++ } as unknown as Element
  const marker = {
    style: { cssText: '' },
    textContent: '',
    getBoundingClientRect: () => ({ width: 4, height: 9 }),
    remove: () => undefined,
  }
  const doc = { createElement: () => marker } as unknown as Document
  const styleFor = () =>
    ({
      writingMode: 'horizontal-tb',
      font: '16px serif',
      fontKerning: 'auto',
      fontFeatureSettings: 'normal',
      fontVariationSettings: 'normal',
      letterSpacing: 'normal',
      textTransform: 'none',
    }) as CSSStyleDeclaration
  const widths = new Map<string, number>()
  expect([hyphenWidth(paragraph, doc, styleFor, widths), hyphenWidth(paragraph, doc, styleFor, widths)]).toEqual([4, 4])
  expect(appended).toBe(1)
})

test('reuses one range for uncached graphemes and none for cached graphemes', () => {
  let ranges = 0
  const node = { data: 'abab', parentElement: {} }
  const doc = {
    createRange: () => {
      ranges++
      let start = 0
      let end = 0
      return {
        setStart: (_node: unknown, offset: number) => {
          start = offset
        },
        setEnd: (_node: unknown, offset: number) => {
          end = offset
        },
        getBoundingClientRect: () => {
          const text = node.data.slice(start, end)
          return {
            width: new Map<string, number>([
              ['a', 3],
              ['b', 5],
            ]).get(text),
            height: 9,
          }
        },
      }
    },
  }
  const styleFor = () => ({
    font: '16px serif',
    fontKerning: 'auto',
    fontFeatureSettings: 'normal',
    fontVariationSettings: 'normal',
    letterSpacing: 'normal',
    textTransform: 'none',
  })
  const widths = new Map<string, number>()
  const expected = [
    { kind: 'text', text: 'a', width: 3, start: 0, end: 1 },
    { kind: 'text', text: 'b', width: 5, start: 1, end: 2 },
    { kind: 'text', text: 'a', width: 3, start: 2, end: 3 },
    { kind: 'text', text: 'b', width: 5, start: 3, end: 4 },
  ] satisfies Omit<ParagraphToken, 'node'>[]
  const withoutNode = ({ kind, text, width, start, end }: ParagraphToken) => ({ kind, text, width, start, end })
  const measured: ParagraphToken[] = []
  Reflect.apply(appendTextTokens, undefined, [node, measured, widths, doc, styleFor, 'horizontal-tb'])
  expect(measured.map(withoutNode)).toEqual(expected)
  expect(measured.every((token) => Object.is(token.node, node))).toBe(true)
  expect(ranges).toBe(1)
  const cached: ParagraphToken[] = []
  Reflect.apply(appendTextTokens, undefined, [node, cached, widths, doc, styleFor, 'horizontal-tb'])
  expect(cached.map(withoutNode)).toEqual(expected)
  expect(cached.every((token) => Object.is(token.node, node))).toBe(true)
  expect(ranges).toBe(1)
})

test('line boxes reuse one range across child and side-note splits', () => {
  let ranges = 0
  const leading = { rects: [{ top: 12, bottom: 18 }] }
  const trailing = { rects: [{ top: 42, bottom: 48 }] }
  const line = { getBoundingClientRect: () => ({ top: 22, bottom: 28 }) }
  const child = {
    tagName: 'P',
    parentElement: null,
    childNodes: [],
    rects: [],
    closest: () => null,
    querySelectorAll: (selector: string) => new Map<string, unknown[]>([[':scope > span[data-segnavia-line]', [line]]]).get(selector),
    getBoundingClientRect: () => ({ top: 20, bottom: 30, height: 10 }),
  }
  const note = { tagName: 'ASIDE', parentElement: null, rects: [], closest: () => note }
  const children = [leading, note, child, trailing]
  const document = {
    createRange: () => {
      ranges++
      let selected: typeof children = []
      let start = 0
      return {
        setStart: (_node: unknown, offset: number) => {
          start = offset
        },
        setEndBefore: (node: (typeof children)[number]) => {
          selected = children.slice(start, children.indexOf(node))
        },
        setStartAfter: (node: (typeof children)[number]) => {
          start = children.indexOf(node) + 1
        },
        setEnd: (_node: unknown, offset: number) => {
          selected = children.slice(start, offset)
        },
        getClientRects: () => selected.flatMap((node) => node.rects),
      }
    },
  }
  const element = {
    ownerDocument: document,
    childNodes: children,
    querySelectorAll: (selector: string) => new Map<string, unknown[]>([['[data-side-note]', [note]]]).get(selector),
  }
  Reflect.set(note, 'parentElement', element)
  Reflect.set(child, 'parentElement', element)
  const originalComputedStyle = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', () => ({
    display: 'block',
    position: 'static',
    borderTopWidth: '0',
    borderBottomWidth: '0',
    paddingTop: '0',
    paddingBottom: '0',
  }))
  try {
    expect(Reflect.apply(childLineBoxes, undefined, [element, 2])).toEqual({
      groups: [{ top: 18, bottom: 28 }],
      boxes: [
        { top: 10, bottom: 16 },
        { top: 40, bottom: 46 },
      ],
    })
    expect(ranges).toBe(1)
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', originalComputedStyle)
  }
})

test('cell text boxes reuse one range for every qualifying text node', () => {
  let ranges = 0
  let selected: { rects: { top: number; bottom: number }[] } = { rects: [] }
  const nodes = [
    { rects: [{ top: 12, bottom: 18 }], parentElement: {} },
    {
      rects: [
        { top: 22, bottom: 28 },
        { top: 32, bottom: 38 },
      ],
      parentElement: {},
    },
    { rects: [{ top: 42, bottom: 48 }], parentElement: {} },
  ]
  const iterator = nodes.values()
  const document = {
    createTreeWalker: () => ({ nextNode: () => iterator.next().value }),
    createRange: () => {
      ranges++
      return {
        selectNodeContents: (node: (typeof nodes)[number]) => {
          selected = node
        },
        getClientRects: () => selected.rects,
      }
    },
  }
  const table = { ownerDocument: document }
  const ancestors = new Map<string, unknown>([
    ['[data-side-note]', null],
    ['table', table],
  ])
  const parent = { closest: (selector: string) => ancestors.get(selector) }
  for (const node of nodes) node.parentElement = parent
  const originalNodeFilter = globalThis.NodeFilter
  Reflect.set(globalThis, 'NodeFilter', { SHOW_TEXT: 4 })
  try {
    expect(Reflect.apply(cellTextBoxes, undefined, [{}, table, 2])).toEqual([
      { top: 10, bottom: 16 },
      { top: 20, bottom: 26 },
      { top: 30, bottom: 36 },
      { top: 40, bottom: 46 },
    ])
    expect(ranges).toBe(1)
  } finally {
    Reflect.set(globalThis, 'NodeFilter', originalNodeFilter)
  }
})

test('reuses structured markup only with identical measured content', () => {
  const facts = [100, 'en', 'ltr']
  const paragraph = { innerHTML: '<a href="#note">note</a>' }
  const token: ParagraphToken = { kind: 'text', text: 'n', width: 4 }
  expect(Reflect.apply(structuredParagraphReuseKey, undefined, [{ innerHTML: paragraph.innerHTML }, facts, [token]])).toBe(
    Reflect.apply(structuredParagraphReuseKey, undefined, [paragraph, facts, [token]]),
  )
  expect(Reflect.apply(structuredParagraphReuseKey, undefined, [{ innerHTML: '<a href="#other">note</a>' }, facts, [token]])).not.toBe(
    Reflect.apply(structuredParagraphReuseKey, undefined, [paragraph, facts, [token]]),
  )
  expect(Reflect.apply(structuredParagraphReuseKey, undefined, [paragraph, facts, [{ ...token, width: 5 }]])).not.toBe(
    Reflect.apply(structuredParagraphReuseKey, undefined, [paragraph, facts, [token]]),
  )
})
