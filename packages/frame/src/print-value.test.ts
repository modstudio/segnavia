import { expect, test } from 'bun:test'
import { Deck } from '@segnavia/format'
import { printDeckValue } from './print.ts'

test('printDeckValue prints a lowered deck with draft notes at its print moment', async () => {
  let written = ''
  const printWindow = new EventTarget() as EventTarget & {
    document: { open(): void; write(html: string): void; close(): void; querySelectorAll(): unknown[]; fonts: { ready: Promise<void> } }
    setTimeout: typeof setTimeout
    requestAnimationFrame: (callback: FrameRequestCallback) => number
  }
  printWindow.document = {
    open() {},
    write(html) {
      written = html
    },
    close() {},
    querySelectorAll: () => [],
    fonts: { ready: Promise.resolve() },
  }
  printWindow.setTimeout = setTimeout
  printWindow.requestAnimationFrame = (callback) => {
    callback(0)
    return 1
  }
  const host = { style: { cssText: '' }, contentWindow: printWindow, remove() {} }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => host, body: { append() {} } } })
  try {
    const deck = Deck.parse({
      title: 'Draft',
      slides: [{ id: 'one', content: { kind: 'html', html: '<p>Slide</p>' }, notes: 'Unsaved speaker note', printAtMs: 875 }],
    })
    await printDeckValue(deck, { layout: 'notes', print: () => {} })
    expect(written).toContain('Unsaved speaker note')
    expect(written).toContain('var printAt=875')
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  }
})

test('printDeckValue validates a malformed lowered deck at its edge', async () => {
  await expect(printDeckValue({ title: 'Broken', slides: 'not slides' } as never)).rejects.toThrow('"expected": "array"')
})
