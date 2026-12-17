import { expect } from 'bun:test'
import type { MarkElement, measureLineEdgeOwners } from './composer-marks.ts'

export const BOOK_VIEW_HTML =
  '<style>.first-build-style{color:red}</style><main data-segnavia-galleys>Held<style>.second-build-style{color:blue}</style></main>'
export type MarkMeasure = typeof measureLineEdgeOwners
export type Heads = (
  templates: { name: string; parts: { variable: string }[]; separator: string; dropEmpty: boolean; collapseEqual: boolean }[],
  variables: Record<string, string>,
  recordSlots: Record<string, string>,
  direction?: string,
  lang?: string,
) => Record<string, string>
export type Fill = (
  root: { innerHTML: string; querySelectorAll: () => never[] },
  html: string,
  heads: Record<string, string>,
  slots: Record<string, string>,
) => void

export function expectEmbeddedMarkMeasurement(embeddedMeasure: MarkMeasure): void {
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
    expect(embeddedMeasure(block, [{ top: 0, bottom: 10 }], 0, document.createRange())).toEqual([{ first: 'image', last: 'image' }])
  } finally {
    Reflect.set(globalThis, 'getComputedStyle', previous)
  }
}
