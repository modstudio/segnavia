import { expect, test } from 'bun:test'
import { type OriginApproval, Page, Print } from '@segnavia/format'
import type { EstablishedPageDay } from '@segnavia/html'
import { frameDocument } from './bridge.ts'
import { internalPageDayLoad, internalPageLoad } from './document-value-load.ts'
import type { ServeFrame } from './frame-write.ts'

test('a thumbnail page frame carries approved image origins in its CSP', async () => {
  const originalElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
  const originalElements = Object.getOwnPropertyDescriptor(globalThis, 'customElements')
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const definitions = new Map<string, CustomElementConstructor>()
  let srcdoc = ''
  let plainLoads = 0
  let received: EstablishedPageDay | undefined
  const serveFrame = () => '/frames/page'
  const attributes = new Set<string>()
  const load = (page: Page) => {
    const html = thumbnailBodyHtml(page)
    srcdoc = frameDocument(html, { scripts: 'refuse', nonce: 'test', origins: pageElement.origins })
  }
  const pageElement = {
    part: { add() {} },
    style: {} as CSSStyleDeclaration,
    origins: [] as Iterable<OriginApproval>,
    serveFrame: undefined as ServeFrame | undefined,
    toggleAttribute(name: string, force?: boolean) {
      if (force ?? !attributes.has(name)) attributes.add(name)
      else attributes.delete(name)
    },
    [internalPageLoad](page: Page) {
      plainLoads++
      load(page)
    },
    [internalPageDayLoad](page: Page, established: EstablishedPageDay) {
      received = established
      load(page)
    },
  }
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class HTMLElement extends EventTarget {} })
  Object.defineProperty(globalThis, 'customElements', {
    configurable: true,
    value: {
      define: (name: string, value: CustomElementConstructor) => definitions.set(name, value),
      get: (name: string) => definitions.get(name),
    },
  })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => pageElement } })
  try {
    const { mountThumbnailPage } = await import('./thumbnail-page.ts')
    const source = Page.parse({ html: '<img src="https://images.example/a.png">', print: { paper: 'letter' } })
    const print = Print.parse({ paper: 'letter' })
    const established: EstablishedPageDay = { day: { date: '2026-11-16', zone: 'UTC', kind: 'fixed' }, slots: {} }
    const viewport = { firstElementChild: null, append() {} } as unknown as HTMLElement
    mountThumbnailPage(
      viewport,
      source,
      print,
      {
        css: '',
        origins: [{ origin: 'https://images.example', kinds: ['image'] }],
        serveFrame,
      },
      established,
    )
    expect(srcdoc).toMatch(/img-src [^;]*https:\/\/images\.example/)
    expect(attributes.has('bounded')).toBe(true)
    expect(received).toBe(established)
    expect(plainLoads).toBe(0)
    expect(pageElement.serveFrame).toBe(serveFrame)
  } finally {
    if (originalElement) Object.defineProperty(globalThis, 'HTMLElement', originalElement)
    else Reflect.deleteProperty(globalThis, 'HTMLElement')
    if (originalElements) Object.defineProperty(globalThis, 'customElements', originalElements)
    else Reflect.deleteProperty(globalThis, 'customElements')
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else Reflect.deleteProperty(globalThis, 'document')
  }
})

function thumbnailBodyHtml(page: Page): string {
  if (page.body === undefined) throw new Error('a sectioned page cannot load as a thumbnail page')
  return 'html' in page.body ? page.body.html : ''
}
