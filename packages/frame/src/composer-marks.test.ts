import { expect, test } from 'bun:test'
import type { PaginateBlock, PaginateLine } from '@segnavia/format'
import { applyForcedBreaks, type MarkElement, type MarkNode, measureBlockMarks, measureLineEdgeOwners } from './composer-marks.ts'
import { PAGE_LIST_START_ATTRIBUTE } from './composer-page-list.ts'
import { COMPOSITION_CONTINUATION_ATTRIBUTE } from './composer-paragraph-dom.ts'

interface HeldNode extends MarkNode {
  readonly boxes: readonly { top: number; bottom: number }[]
  readonly childNodes: HeldNode[]
  readonly ownerDocument: { createRange(): HeldRange }
  parentElement: HeldElement | null
  textContent: string | null
}

interface HeldElement extends MarkElement {
  readonly boxes: readonly { top: number; bottom: number }[]
  readonly childNodes: HeldNode[]
  readonly id: string | null
  readonly ownerDocument: { createRange(): HeldRange }
  parentElement: HeldElement | null
  readonly sideNote: boolean
  readonly replaced: boolean
  readonly attributes: ReadonlySet<string>
  readonly breakAfter: string
  readonly breakBefore: string
  readonly display: string
  readonly position: string
  getAttribute(name: string): string | null
  getClientRects(): Iterable<{ top: number; bottom: number }>
  hasAttribute(name: string): boolean
  matches(selector: string): boolean
  querySelector(selector: string): HeldElement | null
  querySelectorAll(selector: string): Iterable<HeldElement>
}

interface HeldRange {
  getClientRects(): Iterable<{ top: number; bottom: number }>
  selectNodeContents(node: HeldNode): void
}

const document = {
  createRange(): HeldRange {
    let selected: HeldNode | undefined
    return {
      getClientRects: () => selected?.boxes ?? [],
      selectNodeContents: (node) => {
        selected = node
      },
    }
  },
}

function text(value: string, boxes: readonly { top: number; bottom: number }[]): HeldNode {
  return { nodeType: 3, boxes, childNodes: [], ownerDocument: document, parentElement: null, textContent: value }
}

function element(
  id: string | null,
  children: HeldNode[],
  options: {
    attributes?: readonly string[]
    boxes?: readonly { top: number; bottom: number }[]
    breakAfter?: string
    breakBefore?: string
    display?: string
    position?: string
    replaced?: boolean
    sideNote?: boolean
  } = {},
): HeldElement {
  const held: HeldElement = {
    nodeType: 1,
    id,
    boxes: options.boxes ?? [],
    childNodes: children,
    ownerDocument: document,
    parentElement: null,
    textContent: children.map((child) => child.textContent ?? '').join(''),
    sideNote: options.sideNote ?? false,
    replaced: options.replaced ?? false,
    attributes: new Set(options.attributes),
    breakAfter: options.breakAfter ?? 'auto',
    breakBefore: options.breakBefore ?? 'auto',
    display: options.display ?? 'block',
    position: options.position ?? 'static',
    getAttribute: (name) => (name === 'data-segnavia-id' ? id : null),
    getClientRects: () => held.boxes,
    hasAttribute: (name) => (name === 'data-side-note' && held.sideNote) || held.attributes.has(name),
    matches: () => held.replaced,
    querySelector: (selector) =>
      selector === '[data-segnavia-id]' ? (descendants(held).find((child) => child.id !== null) ?? null) : null,
    querySelectorAll: (selector) =>
      selector === `[${PAGE_LIST_START_ATTRIBUTE}]`
        ? descendants(held).filter((child) => child.hasAttribute(PAGE_LIST_START_ATTRIBUTE))
        : selector === '*'
          ? descendants(held)
          : [],
  }
  for (const child of children) child.parentElement = held
  return held
}

function descendants(held: HeldElement): HeldElement[] {
  return held.childNodes.flatMap((child) => (isHeldElement(child) ? [child, ...descendants(child)] : []))
}

function isHeldElement(node: HeldNode): node is HeldElement {
  return node.nodeType === 1 && 'getAttribute' in node
}

test('measures the marked owners of each line edge in logical content order', () => {
  const phrase = element('phrase', [
    text('leading ', [{ top: 100, bottom: 110 }]),
    element('middle', [text('nested', [{ top: 100, bottom: 110 }])]),
    text(' trailing', [{ top: 100, bottom: 110 }]),
  ])
  const firstWord = element('word-1', [
    text('first', [{ top: 110, bottom: 120 }]),
    element('late-inner', [text('inner', [{ top: 110, bottom: 120 }])]),
  ])
  const secondWord = element('word-2', [text('second', [{ top: 110, bottom: 120 }])])
  const lastWord = element('word-3', [
    text('last', [{ top: 120, bottom: 130 }]),
    element('letter-3', [text('t', [{ top: 120, bottom: 130 }])]),
  ])
  const sideNote = element('side-note', [text('aside', [{ top: 130, bottom: 140 }])], { sideNote: true })
  const realWord = element('word-4', [text('body', [{ top: 130, bottom: 140 }])])
  const image = element('image-mark', [], { boxes: [{ top: 140, bottom: 150 }], replaced: true })
  const block = element('article', [phrase, firstWord, secondWord, lastWord, sideNote, realWord, image])
  const previous = globalThis.getComputedStyle
  const style = { display: 'inline', position: 'static' }
  Reflect.set(globalThis, 'getComputedStyle', () => style)
  try {
    const lines = Array.from({ length: 5 }, (_, index) => ({ top: index * 10, bottom: index * 10 + 10 }))
    const range = document.createRange()
    expect(measureLineEdgeOwners(block, lines, 100, range)).toEqual([
      { first: 'phrase', last: 'phrase' },
      { first: 'word-1', last: 'word-2' },
      { first: 'word-3', last: 'letter-3' },
      { first: 'word-4', last: 'word-4' },
      { first: 'image-mark', last: 'image-mark' },
    ])
    const measured: Pick<PaginateBlock, 'id' | 'lineEdgeOwners'> = {}
    measureBlockMarks(measured, block, lines, {
      compositionContinuationAttribute: COMPOSITION_CONTINUATION_ATTRIBUTE,
      origin: 100,
      pageListStartAttribute: PAGE_LIST_START_ATTRIBUTE,
      range,
    })
    expect(measured).toEqual({
      id: 'article',
      lineEdgeOwners: [
        { first: 'phrase', last: 'phrase' },
        { first: 'word-1', last: 'word-2' },
        { first: 'word-3', last: 'letter-3' },
        { first: 'word-4', last: 'word-4' },
        { first: 'image-mark', last: 'image-mark' },
      ],
    })
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', previous)
  }
})

test('omits line edge owners when a block has no marked descendants', () => {
  const block = element('article', [text('plain', [{ top: 100, bottom: 110 }])])
  expect(measureLineEdgeOwners(block, [{ top: 0, bottom: 10 }], 100, document.createRange())).toBeUndefined()
})

test('applies forced break points to block edges and interior lines', () => {
  const measured: Pick<PaginateBlock, 'breakAfter' | 'breakBefore'> = {}
  const lines: PaginateLine[] = [
    { top: 0, bottom: 10 },
    { top: 10, bottom: 20 },
    { top: 20, bottom: 30 },
  ]
  applyForcedBreaks(measured, lines, [0, 2, 3])
  expect(measured).toEqual({ breakBefore: true, breakAfter: true })
  expect(lines.map((line) => line.breakBefore)).toEqual([undefined, undefined, true])
})

test('measures nested forced breaks at their descendant line boundaries once', () => {
  const before = element('before', [text('before', [{ top: 110, bottom: 120 }])], {
    boxes: [{ top: 110, bottom: 120 }],
    breakBefore: 'left',
  })
  const after = element('after', [text('after', [{ top: 120, bottom: 130 }])], {
    boxes: [{ top: 120, bottom: 130 }],
    breakAfter: 'page',
  })
  const inline = element('inline', [text('opening', [{ top: 100, bottom: 110 }])], {
    boxes: [{ top: 100, bottom: 110 }],
    breakBefore: 'page',
    display: 'inline',
  })
  const block = element('article', [inline, before, after, text('closing', [{ top: 130, bottom: 140 }])])
  const lines: PaginateLine[] = [
    { top: 0, bottom: 10 },
    { top: 10, bottom: 20 },
    { top: 20, bottom: 30 },
    { top: 30, bottom: 40 },
  ]
  const previous = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', (held: HeldElement) => ({
    breakAfter: held.breakAfter,
    breakBefore: held.breakBefore,
    display: held.display,
    position: held.position,
  }))
  try {
    const measured: Pick<PaginateBlock, 'breakAfter' | 'breakBefore'> = {}
    measureBlockMarks(measured, block, lines, {
      compositionContinuationAttribute: COMPOSITION_CONTINUATION_ATTRIBUTE,
      origin: 100,
      pageListStartAttribute: PAGE_LIST_START_ATTRIBUTE,
      range: document.createRange(),
    })
    expect(measured.breakAfter).toBeUndefined()
    expect(measured.breakBefore).toBeUndefined()
    expect(lines.map((line) => line.breakBefore)).toEqual([undefined, true, undefined, true])
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', previous)
  }
})

test('breaks around a multi-line descendant and skips side notes and out-of-flow boxes', () => {
  const span = element('span', [text('span', [{ top: 110, bottom: 130 }])], {
    boxes: [{ top: 110, bottom: 130 }],
    breakAfter: 'page',
    breakBefore: 'page',
  })
  const sideNote = element('note', [text('note', [{ top: 120, bottom: 130 }])], {
    boxes: [{ top: 120, bottom: 130 }],
    breakBefore: 'page',
    sideNote: true,
  })
  const floating = element('floating', [text('floating', [{ top: 140, bottom: 150 }])], {
    boxes: [{ top: 140, bottom: 150 }],
    breakBefore: 'page',
    position: 'absolute',
  })
  const block = element('article', [
    text('opening', [{ top: 100, bottom: 110 }]),
    span,
    sideNote,
    text('middle', [{ top: 130, bottom: 140 }]),
    floating,
    text('closing', [{ top: 140, bottom: 150 }]),
  ])
  const lines: PaginateLine[] = [0, 10, 20, 30, 40].map((top) => ({ top, bottom: top + 10 }))
  const previous = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', (held: HeldElement) => ({
    breakAfter: held.breakAfter,
    breakBefore: held.breakBefore,
    display: held.display,
    position: held.position,
  }))
  try {
    const measured: Pick<PaginateBlock, 'breakAfter' | 'breakBefore'> = {}
    measureBlockMarks(measured, block, lines, {
      compositionContinuationAttribute: COMPOSITION_CONTINUATION_ATTRIBUTE,
      origin: 100,
      pageListStartAttribute: PAGE_LIST_START_ATTRIBUTE,
      range: document.createRange(),
    })
    expect([measured.breakBefore, measured.breakAfter]).toEqual([undefined, undefined])
    expect(lines.map((line) => line.breakBefore)).toEqual([undefined, true, undefined, true, undefined])
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', previous)
  }
})

test('marks only the first composed fragment of a page-list start to break before', () => {
  const first = element('word-1', [text('first', [{ top: 100, bottom: 110 }])], {
    boxes: [{ top: 100, bottom: 110 }],
    attributes: [PAGE_LIST_START_ATTRIBUTE],
  })
  const continuation = element('word-1', [text('continued', [{ top: 110, bottom: 120 }])], {
    boxes: [{ top: 110, bottom: 120 }],
    attributes: [PAGE_LIST_START_ATTRIBUTE, COMPOSITION_CONTINUATION_ATTRIBUTE],
  })
  const block = element('article', [first, continuation])
  const lines: PaginateLine[] = [
    { top: 0, bottom: 10 },
    { top: 10, bottom: 20 },
  ]
  const previous = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', () => ({ display: 'inline', position: 'static' }))
  try {
    const measured: Pick<PaginateBlock, 'breakBefore'> = {}
    measureBlockMarks(measured, block, lines, {
      compositionContinuationAttribute: COMPOSITION_CONTINUATION_ATTRIBUTE,
      origin: 100,
      pageListStartAttribute: PAGE_LIST_START_ATTRIBUTE,
      range: document.createRange(),
    })
    expect(measured.breakBefore).toBe(true)
    expect(lines.map((line) => line.breakBefore)).toEqual([undefined, undefined])
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', previous)
  }
})
