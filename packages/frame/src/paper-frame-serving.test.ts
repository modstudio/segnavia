import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Imposition, impose, Page } from '@segnavia/format'
import { type LinkPolicy, resolvePageHtml } from '@segnavia/html'
import { MESSAGE, messageFrom } from './bridge.ts'
import { tokensIn } from './document-token.test-helper.ts'
import { installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import type { ServedFrameDocument, ServeFrame } from './frame-write.ts'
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
  )
  await Promise.resolve()
  expect(served?.kind).toBe('printed-page')
  expect(frameValue.src).toBe('https://frames.example/frames/paper')
})

test.each([
  ['without serving', undefined],
  ['while serving is pending', () => new Promise<string>(() => {})],
] satisfies [string, ServeFrame | undefined][])('each frame placed on a paper %s is known by its own token at once', (_, serveFrame) => {
  const frames = [document.createElement('iframe'), document.createElement('iframe')]
  const box = Object.assign(document.createElement('div'), { innerHTML: '', querySelectorAll: () => frames })
  const page = Page.parse({ html: '<p>paper</p>', print: { paper: { width: 100, height: 100, unit: 'mm' } } })
  const imposition = Imposition.parse({ paper: 'a4', columns: 1, rows: 2, cell: { width: 100, height: 100 } })
  const pages = [resolvePageHtml(page), resolvePageHtml(page)]
  writePrintablePaper(box, box, pages, imposition, impose(imposition, 2, page.print), 0, {}, 'front', serveFrame)
  const tokens = tokensIn(box.innerHTML)
  expect(new Set(tokens).size).toBe(2)
  const taken = frames.map((frame) =>
    tokens.map((token) => {
      const event = new MessageEvent('message', { data: { type: MESSAGE.ready, token } })
      Object.defineProperty(event, 'source', { value: frame.contentWindow })
      return messageFrom(event, frame)?.type
    }),
  )
  expect(taken).toEqual([
    [MESSAGE.ready, undefined],
    [undefined, MESSAGE.ready],
  ])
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
