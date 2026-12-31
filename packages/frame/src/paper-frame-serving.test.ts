import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Imposition, impose, Page } from '@segnavia/format'
import { type LinkPolicy, resolvePageHtml } from '@segnavia/html'
import { installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import type { ServedFrameDocument } from './frame-write.ts'
import { believesLinkReport } from './link-follow.test-helper.ts'
import { definePaperFrameServing, writePrintablePaper } from './paper-frame-serving.ts'

let restoreDocument = () => {}
beforeAll(() => {
  restoreDocument = installFramePoolTestDocument()
})
afterAll(() => {
  restoreDocument()
})

test('a paper DOM writer serves its bridge-carrying page frame', async () => {
  const frameValue = {
    ownerDocument: { baseURI: 'https://frames.example/deck/' },
    src: '',
    srcdoc: '',
    removeAttribute(this: { srcdoc: string }, name: string) {
      if (name === 'srcdoc') this.srcdoc = ''
    },
  }
  const frame = frameValue as unknown as HTMLIFrameElement
  const box = { innerHTML: '', querySelectorAll: () => [frame] } as unknown as HTMLElement
  let served: ServedFrameDocument | undefined
  const imposition = Imposition.parse({
    paper: { width: 8.5, height: 11, unit: 'in' },
    columns: 1,
    rows: 1,
    cell: { width: 215.9, height: 279.4 },
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    gap: { column: 0, row: 0 },
  })
  const page = Page.parse({ html: '<p>paper</p>', print: { paper: 'letter' } })
  writePrintablePaper(
    box,
    [resolvePageHtml(page)],
    imposition,
    impose(imposition, 1, page.print),
    0,
    { nonce: 'test' },
    'front',
    (document) => {
      served = document
      return '/frames/paper'
    },
    () => {},
  )
  await Promise.resolve()
  expect(served?.kind).toBe('printed-page')
  expect(frameValue.src).toBe('https://frames.example/frames/paper')
})

test.each([
  ['refuse', true],
  ['sandboxed', false],
] as const)('a paper frame whose page is %s is believed: %p', (scripts, believed) => {
  const frame = document.createElement('iframe')
  const box = Object.assign(document.createElement('div'), { querySelectorAll: () => [frame] })
  const imposition = Imposition.parse({
    paper: { width: 8.5, height: 11, unit: 'in' },
    columns: 1,
    rows: 1,
    cell: { width: 215.9, height: 279.4 },
  })
  const page = Page.parse({ html: '<p>paper</p>', scripts, print: { paper: 'letter' } })
  const imposed = impose(imposition, 1, page.print)
  writePrintablePaper(box, [resolvePageHtml(page)], imposition, imposed, 0, { reportLinks: true }, 'front', undefined, () => {})
  expect(believesLinkReport(frame)).toBe(believed)
})

test('setting and clearing followLinks repaints a shown paper, and a changed policy does not', () => {
  class Paper {
    declare followLinks: LinkPolicy | undefined
    imposed = {}
    paints = 0
    paint() {
      this.paints++
    }
  }
  definePaperFrameServing(Paper.prototype)
  const paper = new Paper()
  paper.followLinks = { protocols: ['https:'] }
  paper.followLinks = { protocols: ['mailto:'] }
  expect(paper.paints).toBe(1)
  paper.followLinks = undefined
  expect(paper.paints).toBe(2)
})
