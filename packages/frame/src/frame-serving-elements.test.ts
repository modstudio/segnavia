import { afterAll, beforeAll, expect, test } from 'bun:test'
import { type BuiltFrameDocument, MESSAGE, messageFrom } from './bridge.ts'
import { defineFollowLinksProperty } from './follow-links-property.ts'
import { FramePoolTestElement, installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import { type ServedFrameDocument, writeFrameDocument } from './frame-write.ts'
import { followedDetail, invoke, unconstructed } from './link-follow.test-helper.ts'

let restoreDocument = () => {}
const previousHTMLElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class {
      observe() {}
    },
  })
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class extends EventTarget {} })
  restoreDocument = installFramePoolTestDocument()
})
const previousResizeObserver = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver')
afterAll(() => {
  if (previousResizeObserver) Object.defineProperty(globalThis, 'ResizeObserver', previousResizeObserver)
  else Reflect.deleteProperty(globalThis, 'ResizeObserver')
  restoreDocument()
  if (previousHTMLElement) Object.defineProperty(globalThis, 'HTMLElement', previousHTMLElement)
  else Reflect.deleteProperty(globalThis, 'HTMLElement')
})

const html =
  '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="script-src \'none\'"></head><body>Frame</body></html>'

test('the page writer passes page documents to its serving seam', async () => {
  const { SegnaviaPage } = await import('./page.ts')
  let received: ServedFrameDocument | undefined
  const page = Object.create(SegnaviaPage.prototype) as InstanceType<typeof SegnaviaPage>
  Object.assign(page, { documentWrites: 0, loadGeneration: 0 })
  Object.defineProperty(page, 'serveFrame', {
    value: (document: ServedFrameDocument) => {
      received = document
      return '/frames/page'
    },
  })
  const frame = new FramePoolTestElement('iframe') as unknown as HTMLIFrameElement

  ;(
    page as unknown as {
      writeDocument(frame: HTMLIFrameElement, built: BuiltFrameDocument, provisional: boolean, layouts: boolean): void
    }
  ).writeDocument(frame, { html, policy: "script-src 'none'", documentToken: undefined }, false, false)
  await Promise.resolve()

  expect(received?.kind).toBe('page')
  expect(frame.src).toBe('https://frames.example/frames/page')
})

test('a page reports a serving rejection through its existing error event', async () => {
  const { SegnaviaPage } = await import('./page.ts')
  const page = Object.create(SegnaviaPage.prototype) as InstanceType<typeof SegnaviaPage>
  Object.assign(page, { documentWrites: 0, loadGeneration: 0, contains: () => true })
  Object.defineProperty(page, 'serveFrame', { value: () => Promise.reject(new Error('store unavailable')) })
  let message = ''
  Object.defineProperty(page, 'dispatchEvent', {
    value: (event: ErrorEvent) => {
      message = event.message
      return true
    },
  })
  const frame = new FramePoolTestElement('iframe') as unknown as HTMLIFrameElement

  ;(
    page as unknown as {
      writeDocument(frame: HTMLIFrameElement, built: BuiltFrameDocument, provisional: boolean, layouts: boolean): void
    }
  ).writeDocument(frame, { html, policy: "script-src 'none'", documentToken: undefined }, false, false)
  await Promise.resolve()
  await Promise.resolve()

  expect(message).toContain('serveFrame rejected: store unavailable')
  expect(message).toContain('make serveFrame resolve to an HTTP(S) URL to clear this refusal')
})

test('the book writer passes book documents to its serving seam', async () => {
  const { SegnaviaBook } = await import('./book.ts')
  let received: ServedFrameDocument | undefined
  const book = Object.create(SegnaviaBook.prototype) as InstanceType<typeof SegnaviaBook>
  Object.assign(book, { loadGeneration: 0 })
  book.serveFrame = (document: ServedFrameDocument) => {
    received = document
    return '/frames/book'
  }

  const frame = (
    book as unknown as {
      mountFrame(rendered: { title: string; srcdoc: string; policy: string; scripts: 'refuse' }, layout?: null): HTMLIFrameElement
    }
  ).mountFrame({ title: 'Book', srcdoc: html, policy: "script-src 'none'", scripts: 'refuse' })
  await Promise.resolve()

  expect(received?.kind).toBe('book')
  expect(frame.src).toBe('https://frames.example/frames/book')
})

test('setting and clearing followLinks reloads a page and a book, and a changed policy does not', async () => {
  const { SegnaviaPage } = await import('./page.ts')
  const { SegnaviaBook } = await import('./book.ts')
  let reloads = 0
  const page = unconstructed(SegnaviaPage.prototype)
  Object.assign(page, { pageValue: {}, loadValue: () => reloads++ })
  const book = unconstructed(SegnaviaBook.prototype)
  Object.defineProperty(book, 'sourcesChanged', { value: () => reloads++ })
  for (const element of [page, book]) {
    reloads = 0
    element.followLinks = { protocols: ['https:'] }
    expect(reloads).toBe(1)
    element.followLinks = { protocols: ['https:', 'mailto:'] }
    expect(element.followLinks).toEqual({ protocols: ['https:', 'mailto:'] })
    expect(reloads).toBe(1)
    element.followLinks = undefined
    expect(reloads).toBe(2)
  }
})

function atHost(run: () => void): void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location')
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { href: 'https://host.example/' } })
  try {
    run()
  } finally {
    if (previous) Object.defineProperty(globalThis, 'location', previous)
    else Reflect.deleteProperty(globalThis, 'location')
  }
}

test('a page showing a host URL keeps it when followLinks or serveFrame changes', async () => {
  const { SegnaviaPage } = await import('./page.ts')
  const page = unconstructed(SegnaviaPage.prototype)
  let reloads = 0
  Object.assign(page, {
    releaseFrame() {},
    fit() {},
    loadValue: () => reloads++,
    mount(value: unknown) {
      Object.assign(page, { pageValue: value })
      return document.createElement('iframe')
    },
  })
  atHost(() => {
    page.showUrl('/shown')
  })
  page.followLinks = { protocols: ['https:'] }
  page.followLinks = undefined
  page.serveFrame = () => '/frames/page'
  expect(reloads).toBe(0)
})

test('a page and a book pass on whether they follow links, and a book gives every document its own token', async () => {
  const { pageFrameOptions } = await import('./page-frame-serving-property.ts')
  const { SegnaviaBook } = await import('./book.ts')
  const page = Object.assign(new EventTarget(), { css: '', cspExtra: '', origins: [], followLinks: undefined })
  defineFollowLinksProperty(page, () => {})
  expect(pageFrameOptions(page).reportLinks).toBe(false)
  Reflect.set(page, 'followLinks', { protocols: ['https:'] })
  expect(pageFrameOptions(page).reportLinks).toBe(true)
  const book = unconstructed(SegnaviaBook.prototype)
  Object.assign(book, { layoutScripts: [], profileInput: 'default', preflightSeed: [], hasAttribute: () => false })
  book.followLinks = { protocols: ['https:'] }
  const render = () => invoke(book, 'renderFrame', { html: '<p>x</p>', scripts: 'refuse' }, undefined, 'pages')
  const rendered = render()
  const field = (built: unknown, name: string): unknown => Reflect.get(Object(built), name)
  const token = field(rendered, 'documentToken')
  expect(field(rendered, 'srcdoc')).toContain('segnavia:link-follow')
  expect(token).toMatch(/^[0-9a-f]{32}$/)
  expect(field(render(), 'documentToken')).not.toBe(token)
  const frame = invoke(book, 'mountFrame', rendered)
  const receive = (message: object): unknown =>
    Reflect.apply(messageFrom, undefined, [{ source: field(frame, 'contentWindow'), data: message }, frame])
  expect(receive({ type: MESSAGE.ready })).toBeNull()
  expect(receive({ type: MESSAGE.ready, token })).toEqual({ type: MESSAGE.ready })
})

test('a paper raises a followed link from its own frame', async () => {
  const { SegnaviaPaper } = await import('./paper.ts')
  const paper = new SegnaviaPaper()
  const frame = document.createElement('iframe')
  await writeFrameDocument(frame, { html, policy: '', documentToken: 'own' }, 'printed-page')
  Object.assign(paper, { querySelectorAll: () => [frame] })
  paper.followLinks = { protocols: ['https:'] }
  const details: unknown[] = []
  paper.addEventListener('segnavia-link-follow', (event) => details.push(followedDetail(event)))
  const data = { type: 'segnavia:link-follow', href: 'https://read.example/', token: 'own' }
  const receive = (source: unknown) => invoke(paper, 'onMessage', { source, data })
  receive(frame.contentWindow)
  receive({})
  expect(details).toEqual([{ href: 'https://read.example/' }])
})
