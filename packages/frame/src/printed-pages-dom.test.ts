import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Page, type PreflightProfile, resolvePreflightProfile } from '@segnavia/format'
import { resolvePrintedPageHtml } from '@segnavia/html'
import { FramePoolTestElement, installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import type { ServedFrameDocument } from './frame-write.ts'
import { composePrintedPaper, type PrintedPaperState } from './printed-pages-dom.ts'

let restoreDocument = () => {}
beforeAll(() => {
  restoreDocument = installFramePoolTestDocument()
})
afterAll(() => restoreDocument())

const page = resolvePrintedPageHtml(
  Page.parse({
    print: { paper: 'letter' },
    printedPages: { parents: [{ name: 'body' }], parentRules: [{ parent: 'body' }], sections: [{ id: 'body', html: '<p>Body</p>' }] },
  }),
)
const prepared = {
  page,
  count: 1,
  fontCss: '',
  fontFailures: [],
  layouts: [],
  preflightSeed: [],
  pageList: { version: 1 as const, pages: [{ first: 'word-1', last: 'word-4' }] },
}

test('a printed paper serves its frame and reuses the unchanged document', async () => {
  const served: ServedFrameDocument[] = []
  const state: PrintedPaperState = { page: 1, slot: new FramePoolTestElement('div') as unknown as HTMLElement }
  const options = {
    css: '',
    origins: [],
    profile: resolvePreflightProfile(),
    serveFrame: (document: ServedFrameDocument) => {
      served.push(document)
      return '/frames/printed-page'
    },
  }

  composePrintedPaper(state, prepared, 1, 1, options)
  await Promise.resolve()
  expect(served[0]?.kind).toBe('printed-page')
  expect(state.pending?.src).toBe('https://frames.example/frames/printed-page')
  expect(state.pendingDocument).toContain('"pageList":{"version":1,"pages":[{"first":"word-1","last":"word-4"}]}')

  state.shown = state.pending
  state.pending = undefined
  state.document = state.pendingDocument
  state.pendingDocument = undefined
  composePrintedPaper(state, prepared, 1, 2, options)
  await Promise.resolve()
  expect(served).toHaveLength(1)
  expect(state.shown?.dataset.generation).toBe('2')
})

test('a rejected printed paper write retries the same content', async () => {
  let calls = 0
  const state: PrintedPaperState = { page: 1, slot: new FramePoolTestElement('div') as unknown as HTMLElement }
  const options = {
    css: '',
    origins: [],
    profile: {} as PreflightProfile,
    serveFrame: () => {
      calls++
      return Promise.reject(new Error('offline'))
    },
    failed: () => {},
  }
  composePrintedPaper(state, prepared, 1, 1, options)
  await Promise.resolve()
  await Promise.resolve()
  expect(state.document).toBeUndefined()
  expect(state.pending).toBeUndefined()
  composePrintedPaper(state, prepared, 1, 2, options)
  await Promise.resolve()
  expect(calls).toBe(2)
})

test('a rejected superseded printed paper write reports no failure', async () => {
  let rejectFirst: (reason?: unknown) => void = () => undefined
  let calls = 0
  const failures: unknown[] = []
  const first = new Promise<string>((_resolve, reject) => (rejectFirst = reject))
  let serve = () => first
  const state: PrintedPaperState = { page: 1, slot: document.createElement('div') }
  const options = {
    css: '',
    origins: [],
    profile: resolvePreflightProfile(),
    serveFrame: () => {
      calls++
      return serve()
    },
    failed: (reason: unknown) => failures.push(reason),
  }
  composePrintedPaper(state, prepared, 1, 1, options)
  serve = () => Promise.resolve('/frames/printed-page')
  composePrintedPaper(state, { ...prepared, pageList: { version: 1, pages: [{ first: 'word-1', last: 'word-3' }] } }, 1, 2, options)
  rejectFirst(new Error('superseded'))
  await Promise.resolve()
  await Promise.resolve()

  expect(calls).toBe(2)
  expect(state.pending?.dataset['generation']).toBe('2')
  expect(failures).toEqual([])
})
