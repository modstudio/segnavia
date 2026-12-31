import { afterAll, beforeAll, expect, test } from 'bun:test'
import { BookView, Deck, Imposition, impose, Page, resolvePreflightProfile } from '@segnavia/format'
import { resolvePageHtml, resolvePrintedPageHtml } from '@segnavia/html'
import { bookFrame } from './book-frame.ts'
import { DeckController, type ResolvedContent } from './controller.ts'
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
const TOKEN = 'a1b2c3'
const HTML = '<p><a href="https://read.example/">Read</a></p>'
const printed = Page.parse({
  print: { paper: 'letter' },
  printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }], sections: [{ id: 'body', html: HTML }] },
})

function pageDocument(page: Page, linkToken: string | undefined): Promise<string> {
  return new Promise((resolve, reject) => {
    renderPageValue(
      page,
      { date: '2026-11-22', zone: 'UTC', kind: 'current' },
      {},
      new AbortController().signal,
      { frame: document.createElement('iframe'), generation: 1 },
      { css: '', origins: [], linkToken },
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

function shownPageDocument(linkToken: string | undefined): string {
  let written = ''
  loadShownPageDocument(
    resolvePageHtml(Page.parse({ html: HTML })),
    undefined,
    { css: '', origins: [], linkToken },
    (html) => {
      written = html
    },
    (error) => {
      throw error
    },
  )
  return written
}

function printedPaper(linkToken: string | undefined): string {
  const state: PrintedPaperState = { page: 1, slot: document.createElement('div') }
  const page = resolvePrintedPageHtml(printed)
  const prepared = { page, count: 1, fontCss: '', fontFailures: [], layouts: [], preflightSeed: [] }
  composePrintedPaper(state, prepared, 1, 1, { css: '', origins: [], profile: resolvePreflightProfile(), linkToken })
  return state.pending?.srcdoc ?? ''
}

const imposition = Imposition.parse({
  paper: { width: 8.5, height: 11, unit: 'in' },
  columns: 1,
  rows: 1,
  cell: { width: 215.9, height: 279.4 },
})

function paperFrame(linkToken: string | undefined): string {
  const page = Page.parse({ html: HTML, print: { paper: 'letter' } })
  const imposed = impose(imposition, 1, page.print)
  return printablePaperFrames([resolvePageHtml(page)], imposition, imposed, 0, { linkToken })[0]?.document.html ?? ''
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
  const options = { css: '', csp: '', frameTitle: () => '', loaded: () => {}, folio, linkToken: TOKEN }
  return stageCanvas(controller, deck, slide, content, options).querySelector('iframe')?.srcdoc ?? ''
}

test.each([
  ['page', (linkToken: string | undefined) => pageDocument(Page.parse({ html: HTML }), linkToken)],
  ['page with resolved slots', shownPageDocument],
  ['page of printed pages', (linkToken: string | undefined) => pageDocument(printed, linkToken)],
  ['book', (linkToken: string | undefined) => bookFrame(BookView.parse({ html: HTML }), { linkToken }).srcdoc],
  ['paginated book', (linkToken: string | undefined) => bookFrame(paginated, { linkToken }).srcdoc],
  ['book in flow layout', (linkToken: string | undefined) => bookFrame(paginated, { linkToken, layout: 'flow' }).srcdoc],
  ['printed page', printedPaper],
  ['paper', paperFrame],
])('a %s frame reports links only for a host that asks', async (_, build) => {
  expect(await build(TOKEN)).toContain(TOKEN)
  const without = await build(undefined)
  expect(without).toContain('read.example')
  expect(without).not.toContain(REPORT)
})

test('a document that runs author scripts never holds the token', async () => {
  const scripted = [
    await pageDocument(Page.parse({ html: HTML, scripts: 'sandboxed' }), TOKEN),
    bookFrame(BookView.parse({ html: HTML, scripts: 'sandboxed' }), { linkToken: TOKEN }).srcdoc,
    slideDocument('sandboxed'),
  ]
  for (const html of scripted) {
    expect(html).toContain('read.example')
    expect(html).not.toContain(TOKEN)
  }
  expect(slideDocument('refuse')).toContain(TOKEN)
})

test("a mounted slide of the host's own URL stays when link reporting changes", () => {
  const { host, pool, controller, options } = harness([{ kind: 'url', src: 'one.html' }])
  pool.update(controller.state, controller, { ...options, neighbors: false })
  const shown = [...host.querySelectorAll('iframe')]
  expect(shown).toHaveLength(1)
  pool.update(controller.state, controller, { ...options, neighbors: false, linkToken: TOKEN })
  expect([...host.querySelectorAll('iframe')]).toEqual(shown)
  expect(host.querySelectorAll('iframe')[0]).toBe(shown[0])
})

test('a mounted slide is replaced when link reporting starts, moves to another owner or stops', () => {
  const { host, pool, controller, options } = harness([{ kind: 'html', html: HTML }])
  const update = (linkToken: string | undefined) => {
    pool.update(controller.state, controller, { ...options, neighbors: false, linkToken })
    return ['first', 'second'].filter((token) => host.querySelectorAll('iframe').at(-1)?.srcdoc.includes(`token:"${token}"`))
  }
  expect([update(undefined), update('first'), update('second'), update(undefined)]).toEqual([[], ['first'], ['second'], []])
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
    expect(ELEMENT_PROPERTIES[element].events).toContain('segnavia-link-follow')
  }
  expect(ELEMENT_PROPERTIES.thumbnail.properties).not.toContain('followLinks')
  expect(ELEMENT_PROPERTIES.thumbnail.events).not.toContain('segnavia-link-follow')
})
