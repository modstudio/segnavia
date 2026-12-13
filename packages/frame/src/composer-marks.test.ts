import { expect, test } from 'bun:test'
import type { PaginateBlock } from '@segnavia/format'
import { type MarkElement, type MarkNode, measureBlockMarks, measureLineEdgeOwners } from './composer-marks.ts'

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
  getAttribute(name: string): string | null
  getClientRects(): Iterable<{ top: number; bottom: number }>
  hasAttribute(name: string): boolean
  matches(selector: string): boolean
  querySelector(selector: string): HeldElement | null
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
  options: { boxes?: readonly { top: number; bottom: number }[]; replaced?: boolean; sideNote?: boolean } = {},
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
    getAttribute: (name) => (name === 'data-segnavia-id' ? id : null),
    getClientRects: () => held.boxes,
    hasAttribute: (name) => name === 'data-side-note' && held.sideNote,
    matches: () => held.replaced,
    querySelector: (selector) =>
      selector === '[data-segnavia-id]' ? (descendants(held).find((child) => child.id !== null) ?? null) : null,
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
    expect(measureLineEdgeOwners(block, lines, 100)).toEqual([
      { first: 'phrase', last: 'phrase' },
      { first: 'word-1', last: 'word-2' },
      { first: 'word-3', last: 'letter-3' },
      { first: 'word-4', last: 'word-4' },
      { first: 'image-mark', last: 'image-mark' },
    ])
    const measured: Pick<PaginateBlock, 'id' | 'lineEdgeOwners'> = {}
    measureBlockMarks(measured, block, lines, 100)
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
  expect(measureLineEdgeOwners(block, [{ top: 0, bottom: 10 }], 100)).toBeUndefined()
})
