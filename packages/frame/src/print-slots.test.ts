import { expect, test } from 'bun:test'
import type { DocumentInput, SlotDeclarationInput } from '@segnavia/format'
import { RequiredSlotsRefusedError, SlotFillRefusedError, SlotFillsConflictError, SlotFillsRefusedError } from '@segnavia/html'
import { MESSAGE } from './bridge.ts'
import { registerLayoutProvider, resetLayoutProvidersForTest } from './layout.ts'
import { copiesPrint, preparedDeckPrint, printDeck, printPages } from './print.ts'
import { EMPTY_SLOTS } from './slot-render.ts'

function deckDocument(title: string, html: string, slots?: SlotDeclarationInput[], scripts?: 'sandboxed'): DocumentInput {
  return {
    type: 'document',
    kind: 'deck',
    title,
    settings: { scripts },
    data: { slots },
    children: [{ type: 'slide', id: 'one', content: { kind: 'html', html } }],
  }
}

function pageDocument(html: string, slots?: SlotDeclarationInput[], size?: { width: number; height: number }): DocumentInput {
  return { type: 'document', kind: 'page', size, data: { slots }, children: [{ type: 'page', body: { html } }] }
}

test('browser print refuses a fill for a scripted deck before reporting', async () => {
  let reports = 0
  const deck = deckDocument(
    'Private fill',
    '<p data-slot-value="name">Authored</p>',
    [{ key: 'name', label: 'Name', type: 'text' }],
    'sandboxed',
  )
  await expect(
    printDeck(deck, {
      slots: {
        fill: { id: 'private', values: { name: 'Filled' } },
        report: () => reports++,
      },
    }),
  ).rejects.toBeInstanceOf(SlotFillRefusedError)
  expect(reports).toBe(0)
})

test('browser deck and page printing refuse every required slot state before creating output', async () => {
  const declarations = [
    { key: 'name', label: 'Name', type: 'text' as const, required: true, placeholder: 'Preview' },
    { key: 'email', label: 'Email', type: 'email' as const, required: true },
    { key: 'site', label: 'Site', type: 'link' as const, required: true },
  ]
  const slots = { fill: { id: 'x', values: { email: 'invalid', site: 'javascript:bad()' } } }
  const deck = deckDocument('Required', '<p>Design</p>', declarations)
  const printings = [
    () => printDeck(deck, { slots }),
    () =>
      printPages(
        [pageDocument('<p>Design</p>', declarations)],
        { paper: { unit: 'mm', width: 210, height: 297 }, columns: 1, rows: 1, cell: { width: 210, height: 297 } },
        { slots },
      ),
  ]
  for (const print of printings) {
    const printing = print()
    await expect(printing).rejects.toBeInstanceOf(RequiredSlotsRefusedError)
    await expect(printing).rejects.toThrow('"name" (placeholder), "email" (invalid), "site" (invalid)')
  }
})

const imposition = { paper: { unit: 'mm' as const, width: 210, height: 297 }, columns: 1, rows: 1, cell: { width: 210, height: 297 } }

test('browser deck printing injects the provider selected by a slide', async () => {
  registerLayoutProvider('printed-layout', { script: async () => 'window.segnaviaLayout.define({galley(){window.printedLayout=true}})' })
  try {
    const prepared = await preparedDeckPrint(deckDocument('Layout', '<p data-segnavia-layout="printed-layout">Design</p>'), {})
    expect(prepared.html).toContain('window.printedLayout=true')
  } finally {
    resetLayoutProvidersForTest()
  }
})

test('printPages resolves placements before building the browser print document', async () => {
  let written = ''
  let anchorCalls = 0
  let slotCalls = 0
  const reports: unknown[] = []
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
    const src = 'data:image/png;base64,AA=='
    const dayPage = {
      ...pageDocument('<p>Data as of <time data-slot-value="asOf.date"></time><img data-segnavia-media="cover">'),
      asOf: { kind: 'anchor' as const, anchor: 'week' },
    }
    await printPages([dayPage, dayPage], imposition, {
      moment: Date.parse('2026-11-14T12:00:00Z'),
      anchors: {
        choices: [{ name: 'week', label: 'Week' }],
        resolve: async () => {
          anchorCalls++
          return '2026-11-09'
        },
      },
      slots: {
        resolve: async () => {
          slotCalls++
          return { id: 'week', values: {} }
        },
      },
      asOf: { report: (days) => reports.push(days) },
      placements: { resolve: async () => ({ kind: 'media', media: { format: 'png', size: { width: 20, height: 10 } }, src }) },
      print: () => {},
    })
    expect(written).toContain(src)
    expect(written).toContain('2026-11-09')
    expect(written).not.toContain('data-segnavia-media')
    expect({ anchorCalls, slotCalls }).toEqual({ anchorCalls: 1, slotCalls: 1 })
    expect(reports).toEqual([
      [{ date: '2026-11-09', zone: 'UTC', kind: 'anchor', anchor: 'week', moment: Date.parse('2026-11-14T12:00:00Z') }],
    ])
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  }
})

test('printDeck fills and reports the deck day before opening the browser print dialog', async () => {
  let written = ''
  const reports: unknown[] = []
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
    const deck = {
      ...deckDocument('Day', '<time data-slot-value="asOf.date">placeholder</time>'),
      asOf: { kind: 'fixed' as const, date: '2026-11-09' },
    }
    await printDeck(deck, { asOf: { report: (days) => reports.push(days) }, print: () => {} })
    expect(written).toContain('2026-11-09')
    expect(written).not.toContain('placeholder')
    expect(reports).toEqual([[{ date: '2026-11-09', zone: 'UTC', kind: 'fixed' }]])
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  }
})

test('browser print refuses fills together with fill', async () => {
  const deck = deckDocument('Fills', '<p>Design</p>')
  const slots = { fills: [{ fill: { id: 'ada', values: { name: 'Ada' } } }], fill: { id: 'ada', values: { name: 'Ada' } } }
  await expect(printDeck(deck, { slots })).rejects.toBeInstanceOf(SlotFillsConflictError)
  await expect(printPages([pageDocument('<p>Design</p>')], imposition, { slots })).rejects.toBeInstanceOf(SlotFillsConflictError)
})

test('browser print lists every refused fill before creating output', async () => {
  const declarations = [{ key: 'name', label: 'Name', type: 'text' as const, required: true, placeholder: 'Preview' }]
  const slots = {
    fills: [{ fill: { id: 'missing', values: {} } }, { source: { id: 'staff', values: {} } }],
  }
  const deck = deckDocument('Required', '<p>Design</p>', declarations)
  const printings = [
    () => printDeck(deck, { slots }),
    () => printPages([pageDocument('<p>Design</p>', declarations)], imposition, { slots }),
  ]
  for (const print of printings) {
    const printing = print()
    await expect(printing).rejects.toBeInstanceOf(SlotFillsRefusedError)
    await expect(printing).rejects.toThrow('"missing" "name" (placeholder); 1 "name" (placeholder)')
  }
})

function dispatchFrom(target: EventTarget, source: EventTarget, data: unknown) {
  const event = new MessageEvent('message', { data })
  Object.defineProperty(event, 'source', { value: source })
  target.dispatchEvent(event)
}

async function until(predicate: () => boolean, what: string) {
  const start = Date.now()
  while (!predicate()) {
    if (Date.now() - start > 1000) throw new Error(what)
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

test('printPages refuses an overflowed slot when its fit report arrives after the call', async () => {
  const inner = new EventTarget()
  const printWindow = new EventTarget() as EventTarget & {
    document: {
      open: () => void
      write: () => void
      close: () => void
      querySelectorAll: (selector: string) => unknown[]
      fonts: { ready: Promise<void> }
    }
    setTimeout: typeof setTimeout
  }
  let listening = false
  const add = printWindow.addEventListener.bind(printWindow)
  printWindow.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ) => {
    if (type === 'message') listening = true
    add(type, listener, options)
  }) as EventTarget['addEventListener']
  printWindow.document = {
    open() {},
    write() {},
    close() {},
    querySelectorAll(selector: string) {
      if (selector === 'iframe') return [{ contentWindow: inner }]
      return []
    },
    fonts: { ready: Promise.resolve() },
  }
  printWindow.setTimeout = setTimeout
  const host = { style: { cssText: '' }, contentWindow: printWindow, remove() {} }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => host,
      body: { append() {} },
    },
  })
  try {
    const printing = printPages(
      [
        pageDocument(
          '<strong data-slot-value="name" style="display:block;inline-size:100px;white-space:nowrap">Design Name</strong>',
          [{ key: 'name', label: 'Name', type: 'text', overflow: 'refuse' }],
          { width: 336, height: 192 },
        ),
      ],
      imposition,
      {
        slots: { fill: { id: 'long', values: { name: 'Alexandria Montgomery' } } },
        print: () => {
          throw new Error('overflowed refuse slot reached print')
        },
        deadlineMs: 2000,
      },
    )
    await until(() => listening, 'printPages did not listen for frame messages')
    dispatchFrom(printWindow, inner, { type: MESSAGE.ready })
    await Promise.resolve()
    let settled = false
    void printing.then(
      () => {
        settled = true
      },
      () => {
        settled = true
      },
    )
    await Promise.resolve()
    expect(settled).toBeFalse()
    dispatchFrom(printWindow, inner, { type: MESSAGE.slotFit, slots: { name: 'overflowed' } })
    await expect(printing).rejects.toBeInstanceOf(RequiredSlotsRefusedError)
    await expect(printing).rejects.toThrow('"name" (overflowed)')
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  }
})

test('copies print with their own prepared slots, never the caller options', () => {
  const prepared = {
    declarations: [],
    report: { fill: 'a', slots: {}, origins: {} },
    marked: new Map(),
    apply: (html: string) => html,
    mergeFit: () => prepared.report,
  }
  const one = { html: '<!doctype html><html><head></head><body><p>A</p></body></html>', slots: prepared, deadlineMs: 5 }
  const two = { ...one, html: '<!doctype html><html><head></head><body><p>B</p></body></html>' }
  expect(copiesPrint([one] as never)).toBe(one as never)
  const joined = copiesPrint([one, two] as never)
  expect(joined.html).toContain('<p>A</p><p>B</p>')
  expect(joined.slots).toBe(EMPTY_SLOTS)
  expect(joined.deadlineMs).toBe(5)
})
