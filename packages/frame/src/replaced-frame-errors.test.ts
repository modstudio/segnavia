import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Imposition, impose, Page } from '@segnavia/format'
import { resolvePageHtml } from '@segnavia/html'
import { FramePoolTestElement, installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import type { ServeFrame } from './frame-write.ts'
import { invoke, unconstructed } from './link-follow.test-helper.ts'
import { createPageRequestState } from './page-request.ts'

const globals = ['HTMLElement', 'ResizeObserver', 'document', 'window']
const previous = globals.map((name) => ({ name, descriptor: Object.getOwnPropertyDescriptor(globalThis, name) }))
beforeAll(() => {
  installFramePoolTestDocument()
  for (const name of ['HTMLElement', 'ResizeObserver']) Object.defineProperty(globalThis, name, { configurable: true, value: EventTarget })
  // A box writes its frames as markup, which this document does not parse, so each box starts with one frame.
  const createElement = (name: string) => {
    const element = new FramePoolTestElement(name)
    if (name === 'div') element.append(new FramePoolTestElement('iframe'))
    return element
  }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement } })
})
afterAll(() => {
  for (const { name, descriptor } of previous) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else Reflect.deleteProperty(globalThis, name)
  }
})

/** Gives an element the children it was last handed, and collects the errors it raises. */
function shown(element: object, values: object): string[] {
  const errors: string[] = []
  let children: unknown[] = []
  const own = {
    style: { setProperty: () => undefined },
    querySelector: () => null,
    replaceChildren: (...next: unknown[]) => {
      children = next
    },
    contains: (child: unknown) => children.includes(child),
    dispatchEvent: (event: Event) => errors.push(String(Reflect.get(event, 'message'))) > 0,
    ...values,
  }
  for (const [name, value] of Object.entries(own)) Object.defineProperty(element, name, { value, writable: true })
  return errors
}

async function paper(serveFrame: ServeFrame) {
  const { SegnaviaPaper } = await import('./paper.ts')
  const imposition = Imposition.parse({
    paper: { width: 8.5, height: 11, unit: 'in' },
    columns: 1,
    rows: 1,
    cell: { width: 215.9, height: 279.4 },
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    gap: { column: 0, row: 0 },
  })
  const page = Page.parse({ html: '<p>paper</p>', print: { paper: 'letter' } })
  const element = unconstructed(SegnaviaPaper.prototype)
  const errors = shown(element, { pages: [resolvePageHtml(page)], css: '', paperIndex: 0, shownSide: 'front', serveFrame })
  const draw = () => invoke(element, 'paintResolved', imposition, impose(imposition, 1, page.print))
  return { draw, errors }
}

async function book(serveFrame: ServeFrame) {
  const { SegnaviaBook } = await import('./book.ts')
  const element = unconstructed(SegnaviaBook.prototype)
  const errors = shown(element, { loadGeneration: 0, serveFrameValue: serveFrame, forms: undefined })
  const rendered = { title: 'Book', srcdoc: '<p>book</p>', policy: '', scripts: 'refuse' }
  const draw = () => invoke(element, 'replaceChildren', invoke(element, 'mountFrame', rendered))
  return { draw, errors }
}

test.each([
  { name: 'paper', build: paper },
  { name: 'book', build: book },
])('a redrawn $name reports a refused frame only while it shows that frame', async ({ build }) => {
  const refusals: ((reason: Error) => void)[] = []
  const { draw, errors } = await build(() => new Promise((_, reject) => refusals.push(reject)))
  draw()
  draw()
  expect(refusals).toHaveLength(2)
  refusals[0]?.(new Error('first store refused'))
  await Bun.sleep(0)
  expect(errors).toEqual([])
  refusals[1]?.(new Error('second store refused'))
  await Bun.sleep(0)
  expect(errors).toHaveLength(1)
  expect(errors[0]).toContain('second store refused')
})

test('a cleared page does not report a refused frame it no longer shows', async () => {
  const { SegnaviaPage } = await import('./page.ts')
  const refusals: ((reason: Error) => void)[] = []
  const serveFrame: ServeFrame = () => new Promise((_, reject) => refusals.push(reject))
  const page = unconstructed(SegnaviaPage.prototype)
  const errors = shown(page, {
    serveFrame,
    documentWrites: 0,
    loadGeneration: 0,
    pageRequests: createPageRequestState(),
    frameHeight: { contentHeight: 0, hasReport: false, ownsElementHeight: false },
    dataset: {},
    removeAttribute: () => undefined,
  })
  const frame = new FramePoolTestElement('iframe')
  invoke(page, 'replaceChildren', frame)
  invoke(page, 'writeDocument', frame, { html: '<p>page</p>', policy: '' }, false, false)
  page.page = null
  refusals[0]?.(new Error('store refused'))
  await Bun.sleep(0)
  expect(refusals).toHaveLength(1)
  expect(errors).toEqual([])
})
