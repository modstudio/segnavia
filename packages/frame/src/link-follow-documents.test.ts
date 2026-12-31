import { afterAll, beforeAll, expect, test } from 'bun:test'
import { BookView, Deck, Imposition, impose, Page, resolvePreflightProfile } from '@segnavia/format'
import { resolvePageHtml, resolvePrintedPageHtml } from '@segnavia/html'
import { bookFrame } from './book-frame.ts'
import { DeckController, type ResolvedContent } from './controller.ts'
import { ELEMENT_PROPERTIES } from './element-properties.ts'
import { harness, installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import { believesLinkReport } from './link-follow.test-helper.ts'
import { loadShownPageDocument } from './page-document-loading.ts'
import { renderPageValue } from './page-value-render.ts'
import { printablePagesDocument } from './print-document.ts'
import { printablePaperFrames } from './printable-paper.ts'
import { composePrintedPaper, type PrintedPaperState } from './printed-pages-dom.ts'
import { stageCanvas } from './stage-content.ts'
import { thumbnailCanvas } from './thumbnail-canvas.ts'

let restoreDocument = () => {}
beforeAll(() => {
  restoreDocument = installFramePoolTestDocument()
})
afterAll(() => {
  restoreDocument()
})

const REPORT = 'segnavia:link-follow'
const HTML = '<p><a href="https://read.example/">Read</a></p>'
const printed = Page.parse({
  print: { paper: 'letter' },
  printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }], sections: [{ id: 'body', html: HTML }] },
})

async function pageDocument(page: Page, reportLinks: boolean): Promise<string> {
  const written: string[] = []
  renderPageValue(
    page,
    { date: '2026-11-22', zone: 'UTC', kind: 'current' },
    {},
    new AbortController().signal,
    { frame: document.createElement('iframe'), generation: 1 },
    { css: '', origins: [], reportLinks },
    {
      show: () => {},
      report: (error) => {
        throw error
      },
      write: (html) => written.push(html),
      composed: () => {},
      fit: () => {},
    },
  )
  await Bun.sleep(5)
  return written.at(-1) ?? ''
}

function shownPageDocument(reportLinks: boolean): string {
  let written = ''
  loadShownPageDocument(
    resolvePageHtml(Page.parse({ html: HTML })),
    undefined,
    { css: '', origins: [], reportLinks },
    (html) => {
      written = html
    },
    (error) => {
      throw error
    },
  )
  return written
}

function printedFrame(reportLinks: boolean): HTMLIFrameElement | undefined {
  const state: PrintedPaperState = { page: 1, slot: document.createElement('div') }
  const page = resolvePrintedPageHtml(printed)
  const prepared = { page, count: 1, fontCss: '', fontFailures: [], layouts: [], preflightSeed: [] }
  composePrintedPaper(state, prepared, 1, 1, { css: '', origins: [], profile: resolvePreflightProfile(), reportLinks })
  return state.pending
}

function printedPaper(reportLinks: boolean): string {
  return printedFrame(reportLinks)?.srcdoc ?? ''
}

const imposition = Imposition.parse({
  paper: { width: 8.5, height: 11, unit: 'in' },
  columns: 1,
  rows: 1,
  cell: { width: 215.9, height: 279.4 },
})

function paperFrame(reportLinks: boolean): string {
  const page = Page.parse({ html: HTML, print: { paper: 'letter' } })
  const imposed = impose(imposition, 1, page.print)
  return printablePaperFrames([resolvePageHtml(page)], imposition, imposed, 0, { reportLinks })[0]?.document.html ?? ''
}

function slideFrame(reportLinks: boolean): string {
  const content: ResolvedContent = { kind: 'html', html: HTML }
  const { host, pool, controller, options } = harness([content])
  pool.update(controller.state, controller, { ...options, neighbors: false, reportLinks })
  return host.querySelector('iframe')?.srcdoc ?? ''
}

function onlySlide(html: string, scripts: 'refuse' | 'sandboxed') {
  const deck = Deck.parse({ title: 'Deck', scripts, slides: [{ id: 'one', content: { kind: 'html', html } }] })
  const slide = deck.slides[0]
  if (!slide) throw new Error('the deck has no slide')
  const content: ResolvedContent = { kind: 'html', html }
  const controller = new DeckController({ hash: null, persist: false, followLinks: { protocols: ['https:'] } })
  return { deck, slide, content, controller }
}

function slideCanvasFrame(scripts: 'refuse' | 'sandboxed'): HTMLIFrameElement | null {
  const { controller, deck, slide, content } = onlySlide(HTML, scripts)
  const folio = { number: 1, text: '1', printed: true }
  const options = { css: '', csp: '', frameTitle: () => '', loaded: () => {}, folio, reportLinks: true }
  return stageCanvas(controller, deck, slide, content, options).querySelector('iframe')
}

test.each([
  ['page', (reportLinks: boolean) => pageDocument(Page.parse({ html: HTML }), reportLinks)],
  ['page with resolved slots', shownPageDocument],
  ['page of printed pages', (reportLinks: boolean) => pageDocument(printed, reportLinks)],
  ['book', (reportLinks: boolean) => bookFrame(BookView.parse({ html: HTML }), { reportLinks }).srcdoc],
  ['printed page', printedPaper],
  ['paper', paperFrame],
  ['slide', slideFrame],
])('a %s frame reports links only for a host that asks', async (_, build) => {
  expect(await build(true)).toContain(REPORT)
  const without = await build(false)
  expect(without).toContain('read.example')
  expect(without).not.toContain(REPORT)
})

test('a scripted page keeps its document whatever the host asks', async () => {
  const scripted = Page.parse({ html: HTML, scripts: 'sandboxed' })
  expect(await pageDocument(scripted, true)).not.toContain(REPORT)
})

test('a mounted slide is replaced when link reporting starts or stops', () => {
  const { host, pool, controller, options } = harness([{ kind: 'html', html: HTML }])
  const update = (reportLinks: boolean) => {
    pool.update(controller.state, controller, { ...options, neighbors: false, reportLinks })
    return host.querySelectorAll('iframe').at(-1)?.srcdoc.includes(REPORT)
  }
  expect([update(false), update(true), update(false)]).toEqual([false, true, false])
})

test('a printed page and a slide are believed only when they refuse author scripts', () => {
  expect(believesLinkReport(printedFrame(true))).toBe(true)
  expect(believesLinkReport(slideCanvasFrame('refuse'))).toBe(true)
  expect(believesLinkReport(slideCanvasFrame('sandboxed'))).toBe(false)
})

test('a slide thumbnail never reports links', () => {
  const html = '<p data-slot-overflow="name:truncate">Fit</p><a href="https://read.example/">Read</a>'
  const { controller, deck, slide, content } = onlySlide(html, 'refuse')
  const canvas = thumbnailCanvas(controller, deck, slide, 0, content)
  const frame = canvas.querySelector('iframe')
  expect(frame?.srcdoc).toContain('<script nonce')
  expect(frame?.srcdoc).not.toContain(REPORT)
})

test('a document built for printing never reports links', () => {
  const page = { type: 'page' as const, body: { html: HTML } }
  const { html } = printablePagesDocument([{ type: 'document', kind: 'page', children: [page] }], imposition)
  expect(html).toContain('read.example')
  expect(html).not.toContain(REPORT)
})

test('every element that owns its frames takes the option, and a thumbnail does not', () => {
  for (const element of ['page', 'book', 'printedPages', 'paper', 'stage', 'player', 'board'] as const) {
    expect(ELEMENT_PROPERTIES[element].properties).toContain('followLinks')
  }
  expect(ELEMENT_PROPERTIES.thumbnail.properties).not.toContain('followLinks')
})
