import { expect } from 'bun:test'
import { type MarkElement, type measureLineEdgeOwners } from './composer-marks.ts'

export type EmbeddedMarkMeasurement = typeof measureLineEdgeOwners

export function expectEmbeddedMarkMeasurement(embeddedMeasure: EmbeddedMarkMeasurement): void {
  const document = {
    createRange: () => ({ getClientRects: () => [], selectNodeContents: () => undefined }),
  }
  const image: MarkElement = {
    childNodes: [],
    nodeType: 1,
    parentElement: null,
    textContent: '',
    ownerDocument: document,
    getAttribute: () => 'image',
    getClientRects: () => [{ top: 0, bottom: 10 }],
    hasAttribute: () => false,
    matches: () => true,
    querySelector: () => null,
  }
  const block: MarkElement = {
    childNodes: [image],
    nodeType: 1,
    ownerDocument: document,
    parentElement: null,
    textContent: '',
    getAttribute: () => 'block',
    getClientRects: () => [],
    hasAttribute: () => false,
    matches: () => false,
    querySelector: () => image,
  }
  const previous = globalThis.getComputedStyle
  Reflect.set(globalThis, 'getComputedStyle', () => ({ display: 'inline', position: 'static' }))
  try {
    expect(embeddedMeasure(block, [{ top: 0, bottom: 10 }], 0)).toEqual([{ first: 'image', last: 'image' }])
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', previous)
  }
}
