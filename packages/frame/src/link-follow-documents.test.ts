import { afterAll, beforeAll, expect, test } from 'bun:test'
import { BookView, Deck, Imposition, impose, Page, resolvePreflightProfile } from '@segnavia/format'
import { resolvePageHtml, resolvePrintedPageHtml } from '@segnavia/html'
import { bookFrame } from './book-frame.ts'
import type { BuiltFrameDocument } from './bridge.ts'
import { DeckController, type ResolvedContent } from './controller.ts'
import { tokensIn } from './document-token.test-helper.ts'
import { newDocumentToken } from './document-token.ts'
import { ELEMENT_PROPERTIES } from './element-properties.ts'
import { harness, installFramePoolTestDocument } from './frame-pool.test-helper.ts'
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

function pageDocument(page: Page, reportLinks: boolean): Promise<BuiltFrameDocument> {
  return new Promise((resolve, reject) => {
    renderPageValue(
      page,
      { date: '2026-11-22', zone: 'UTC', kind: 'current' },
      {},
      new AbortController().signal,
      { frame: document.createElement('iframe'), generation: 1 },
      { css: '', origins: [], reportLinks },
      { show: () => {}, report: reject, write: resolve, composed: () => {}, fit: () => {} },
    )
  })
}

const geometry = {
  paper: { width: 148, height: 210 },
  margin: { blockStart: 12, blockEnd: 12, inlineStart: 15, inlineEnd: 10 },
}
const paginated = BookView.parse({
  html: `<main data-segnavia-galleys>${HTML}</main>`,
  scripts: 'refuse',
  flow: `<main>${HTML}</main>`,
  pagination: {
    ...geometry,
    columnGap: 4,
    geometries: [{ ...geometry, columns: { count: 1, gap: 4 }, parents: [] }],
    direction: 'ltr',
    numbering: { frontMatter: 'roman-lower', body: 'arabic', printed: { frontMatter: true, body: true } },
    rectoOpenings: false,
    orphans: 2,
    widows: 2,
    parents: [],
    endnotePlacement: 'book',
    contents: { pageNumbers: true, depth: 2 },
    variables: [],
    headTemplates: [],
  },
})

function shownPageDocument(reportLinks: boolean): string {
  let written = ''
  loadShownPageDocument(
    resolvePageHtml(Page.parse({ html: HTML })),
    undefined,
    { css: '', origins: [], reportLinks },
    (built) => {
      written = built.html
    },
    (error) => {
      throw error
    },
  )
  return written
}

function printedPaper(reportLinks: boolean): string {
  const state: PrintedPaperState = { page: 1, slot: document.createElement('div') }
  const page = resolvePrintedPageHtml(printed)
  const prepared = { page, count: 1, fontCss: '', fontFailures: [], layouts: [], preflightSeed: [] }
  composePrintedPaper(state, prepared, 1, 1, { css: '', origins: [], profile: resolvePreflightProfile(), reportLinks })
  return state.pending?.srcdoc ?? ''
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
  return (
    printablePaperFrames([resolvePageHtml(page)], imposition, imposed, 0, { newToken: newDocumentToken, reportLinks })[0]?.document.html ??
    ''
  )
}

function onlySlide(html: string, scripts: 'refuse' | 'sandboxed') {
  const deck = Deck.parse({ title: 'Deck', scripts, slides: [{ id: 'one', content: { kind: 'html', html } }] })
  const slide = deck.slides[0]
  if (!slide) throw new Error('the deck has no slide')
  const content: ResolvedContent = { kind: 'html', html }
  const controller = new DeckController({ hash: null, persist: false, followLinks: { protocols: ['https:'] } })
  return { deck, slide, content, controller }
}

function slideDocument(scripts: 'refuse' | 'sandboxed'): string {
  const { controller, deck, slide, content } = onlySlide(HTML, scripts)
  const folio = { number: 1, text: '1', printed: true }
  const options = { css: '', csp: '', frameTitle: () => '', loaded: () => {}, folio, reportLinks: true }
  return stageCanvas(controller, deck, slide, content, options).querySelector('iframe')?.srcdoc ?? ''
}

test.each([
  ['page', async (reportLinks: boolean) => (await pageDocument(Page.parse({ html: HTML }), reportLinks)).html],
  ['page with resolved slots', shownPageDocument],
  ['page of printed pages', async (reportLinks: boolean) => (await pageDocument(printed, reportLinks)).html],
  ['book', (reportLinks: boolean) => bookFrame(BookView.parse({ html: HTML }), { reportLinks }).srcdoc],
  ['paginated book', (reportLinks: boolean) => bookFrame(paginated, { reportLinks }).srcdoc],
  ['book in flow layout', (reportLinks: boolean) => bookFrame(paginated, { reportLinks, layout: 'flow' }).srcdoc],
  ['printed page', printedPaper],
  ['paper', paperFrame],
])('a %s frame has its own token, and reports links only for a host that asks', async (_, build) => {
  const reporting = await build(true)
  expect(reporting).toContain(REPORT)
  const without = await build(false)
  expect(tokensIn(reporting)).toHaveLength(1)
  expect(tokensIn(without)).toHaveLength(1)
  expect(tokensIn(without)).not.toEqual(tokensIn(reporting))
  expect(without).toContain('read.example')
  expect(without).not.toContain(REPORT)
})

test('a document that runs author scripts never holds the token', async () => {
  const scripted = [
    (await pageDocument(Page.parse({ html: HTML, scripts: 'sandboxed' }), true)).html,
    bookFrame(BookView.parse({ html: HTML, scripts: 'sandboxed' }), { reportLinks: true }).srcdoc,
    slideDocument('sandboxed'),
  ]
  for (const html of scripted) {
    expect(html).toContain('read.example')
    expect(html).not.toContain('sent.token')
    expect(html).not.toContain(REPORT)
  }
  expect(tokensIn(slideDocument('refuse'))).toHaveLength(1)
})

test("a mounted slide of the host's own URL stays when link reporting changes", () => {
  const { host, pool, controller, options } = harness([{ kind: 'url', src: 'one.html' }])
  pool.update(controller.state, controller, { ...options, neighbors: false })
  const shown = [...host.querySelectorAll('iframe')]
  expect(shown).toHaveLength(1)
  pool.update(controller.state, controller, { ...options, neighbors: false, reportLinks: true })
  expect([...host.querySelectorAll('iframe')]).toEqual(shown)
  expect(host.querySelectorAll('iframe')[0]).toBe(shown[0])
})

test('a mounted slide is replaced only when link reporting starts or stops', () => {
  const { host, pool, controller, options } = harness([{ kind: 'html', html: HTML }])
  const shown = (reportLinks: boolean) => {
    pool.update(controller.state, controller, { ...options, neighbors: false, reportLinks })
    return host.querySelectorAll('iframe').at(-1)
  }
  const first = shown(false)
  expect(shown(false)).toBe(first)
  const reporting = shown(true)
  expect(reporting).not.toBe(first)
  expect(reporting?.srcdoc).toContain(REPORT)
  expect(shown(true)).toBe(reporting)
  expect(shown(false)?.srcdoc).not.toContain(REPORT)
})

test('a slide thumbnail never reports links', () => {
  const html = '<p data-slot-overflow="name:truncate">Fit</p><a href="https://read.example/">Read</a>'
  const { controller, deck, slide, content } = onlySlide(html, 'refuse')
  const canvas = thumbnailCanvas(controller, deck, slide, 0, content)
  const frame = canvas.querySelector('iframe')
  expect(frame?.srcdoc).toContain('<script nonce')
  expect(frame?.srcdoc).not.toContain(REPORT)
})

test('a document built for printing has no token and never reports links', () => {
  const page = { type: 'page' as const, body: { html: HTML } }
  const { html } = printablePagesDocument([{ type: 'document', kind: 'page', children: [page] }], imposition)
  expect(html).toContain('read.example')
  expect(html).not.toContain(REPORT)
  expect(html).not.toContain('sent.token')
})

test('every element that owns its frames takes the option, and a thumbnail does not', () => {
  for (const element of ['page', 'book', 'printedPages', 'paper', 'stage', 'player', 'board'] as const) {
    expect(ELEMENT_PROPERTIES[element].properties).toContain('followLinks')
    expect(ELEMENT_PROPERTIES[element].events).toContain('segnavia-link-follow')
  }
  expect(ELEMENT_PROPERTIES.thumbnail.properties).not.toContain('followLinks')
  expect(ELEMENT_PROPERTIES.thumbnail.events).not.toContain('segnavia-link-follow')
})
