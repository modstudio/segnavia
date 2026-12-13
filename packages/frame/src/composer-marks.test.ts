import { expect, test } from 'bun:test'
import { measureMarks } from './composer-marks.ts'

interface HeldElement {
  readonly id: string | null
  readonly boxes: readonly { top: number; bottom: number }[]
  parentElement: HeldElement | null
  children: HeldElement[]
}

function element(id: string | null, boxes: readonly { top: number; bottom: number }[], children: HeldElement[] = []): HeldElement {
  const held: HeldElement = { id, boxes, parentElement: null, children }
  children.forEach((child) => (child.parentElement = held))
  return held
}

const elements = new WeakMap<HeldElement, Element>()

function descendants(held: HeldElement): HeldElement[] {
  return held.children.flatMap((child) => [child, ...descendants(child)])
}

function asElement(held: HeldElement): Element {
  const existing = elements.get(held)
  if (existing) return existing
  const result = {
    get parentElement() {
      return held.parentElement === null ? null : asElement(held.parentElement)
    },
    hasAttribute: (name: string) => name === 'data-segnavia-id' && held.id !== null,
    getAttribute: (name: string) => (name === 'data-segnavia-id' ? held.id : null),
    getClientRects: () => held.boxes,
    querySelectorAll: () => descendants(held).map(asElement),
  } as unknown as Element
  elements.set(held, result)
  return result
}

test('measures inline marks by logical DOM order and combines continuation fragments', () => {
  const first = element('word-1', [{ top: 100, bottom: 110 }])
  const continued = element('word-1', [{ top: 110, bottom: 120 }])
  const inner = element('letter-2', [{ top: 110, bottom: 120 }])
  const second = element('word-2', [{ top: 110, bottom: 120 }], [inner])
  const block = element('article', [{ top: 100, bottom: 120 }], [first, continued, second])
  expect(
    measureMarks(
      asElement(block),
      [
        { top: 0, bottom: 10 },
        { top: 10, bottom: 20 },
      ],
      100,
    ),
  ).toEqual([
    { id: 'article', first: 0, last: 1, depth: 0 },
    { id: 'word-1', first: 0, last: 1, depth: 1 },
    { id: 'word-2', first: 1, last: 1, depth: 1 },
    { id: 'letter-2', first: 1, last: 1, depth: 2 },
  ])
})
