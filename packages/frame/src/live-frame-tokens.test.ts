import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Page, resolvePreflightProfile } from '@segnavia/format'
import { resolvePrintedPageHtml } from '@segnavia/html'
import { MESSAGE } from './bridge.ts'
import { harness, installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import { invoke, unconstructed } from './link-follow.test-helper.ts'
import { sentFrameEvent } from './page-element.test-helper.ts'
import { handlePageElementMessage } from './page-message-handler.ts'
import { renderPageValue } from './page-value-render.ts'
import { composePrintedPaper, type PrintedPaperState } from './printed-pages-dom.ts'
import { handlePrintedPagesMessage } from './printed-pages-message.ts'
import { handleStageMessage } from './stage-message.ts'

let restoreDocument = () => {}
const previous = new Map(['HTMLElement', 'ResizeObserver'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))
beforeAll(() => {
  restoreDocument = installFramePoolTestDocument()
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class extends EventTarget {} })
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class {
      observe() {}
    },
  })
})
afterAll(() => {
  for (const [name, descriptor] of previous) {
    Reflect.deleteProperty(globalThis, name)
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
  }
  restoreDocument()
})

/** An element showing one frame: `receive` gives it a window message, and `heard` holds what it reported. */
interface LiveElement {
  frame: HTMLIFrameElement
  receive(event: MessageEvent): void
  heard: unknown[]
}

function written(frame: HTMLIFrameElement | null | undefined): HTMLIFrameElement {
  if (!frame?.srcdoc) throw new Error('the element wrote no frame document')
  return frame
}

const REPORT = { type: MESSAGE.fontFailures, failures: [{ font: 'body', family: 'Body', reason: 'unloaded' }] }

/** Sends the element the same report from its frame's window, as the document with this markup would. */
function report(live: LiveElement, srcdoc: string): void {
  live.receive(sentFrameEvent({ srcdoc, contentWindow: live.frame.contentWindow ?? {} }, REPORT))
}

function reporting<Target extends object>(target: Target, heard: unknown[]): Target & { dispatchEvent(event: Event): boolean } {
  return Object.assign(target, { dispatchEvent: (event: Event) => heard.push(event.type) > 0 })
}

async function livePage(): Promise<LiveElement> {
  const { SegnaviaPage } = await import('./page.ts')
  const heard: unknown[] = []
  const frame = document.createElement('iframe')
  const page = reporting(unconstructed(SegnaviaPage.prototype), heard)
  Object.assign(page, { documentWrites: 0, loadGeneration: 1, profileInput: 'default', querySelector: () => frame })
  renderPageValue(
    Page.parse({ html: '<p>Page</p>' }),
    { date: '2026-11-22', zone: 'UTC', kind: 'current' },
    {},
    new AbortController().signal,
    { frame, generation: 1 },
    { css: '', origins: [] },
    {
      show: () => {},
      report: (error) => heard.push(error),
      write: (built, provisional, hasLayoutScripts) => invoke(page, 'writeDocument', frame, built, provisional, hasLayoutScripts),
      composed: () => {},
      fit: () => {},
    },
  )
  const fields = {
    composedFrame: undefined,
    resolvedSlots: undefined,
    slotFrame: undefined,
    layoutFrame: undefined,
    loadedDocument: undefined,
    sounds: new Map(),
    documentIsFinal: false,
  }
  return {
    frame: written(frame),
    heard,
    receive: (event) => {
      handlePageElementMessage(page, event, fields)
    },
  }
}

function liveStage(): LiveElement {
  const heard: unknown[] = []
  const { pool, controller, options } = harness([{ kind: 'html', html: '<p>Slide</p>' }])
  pool.update(controller.state, controller, { ...options, neighbors: false })
  const stage = document.createElement('div')
  return {
    frame: written(pool.activeFrame()),
    heard,
    receive: (event) => {
      handleStageMessage(
        stage,
        pool,
        undefined,
        controller,
        () => {},
        () => {},
        event,
        (failures) => heard.push(failures),
      )
    },
  }
}

function livePrintedPages(): LiveElement {
  const heard: unknown[] = []
  const state: PrintedPaperState = { page: 1, slot: document.createElement('div') }
  const printedPages = { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }], sections: [{ id: 'body', html: '<p>Body</p>' }] }
  const page = resolvePrintedPageHtml(Page.parse({ print: { paper: 'letter' }, printedPages }))
  const profile = resolvePreflightProfile()
  const prepared = { page, count: 1, fontCss: '', fontFailures: [], layouts: [], preflightSeed: [] }
  composePrintedPaper(state, prepared, 1, 1, { css: '', origins: [], profile })
  const host = reporting(document.createElement('div'), heard)
  return {
    frame: written(state.pending),
    heard,
    receive: (event) => {
      handlePrintedPagesMessage({
        event,
        host,
        papers: [state],
        sheets: undefined,
        generation: 1,
        fontFailuresReported: false,
        profile,
      })
    },
  }
}

// The book, the paper and the printed page count prove the same beside their own tests.
test.each([
  ['page', livePage],
  ['stage', liveStage],
  ['printed page', livePrintedPages],
])('a %s acts on a message only from the document it wrote', async (_, mount) => {
  const live = await mount()
  report(live, 'a document with no token')
  expect(live.heard).toEqual([])
  report(live, live.frame.srcdoc)
  expect(live.heard).toHaveLength(1)
})
