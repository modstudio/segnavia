import { expect, test } from 'bun:test'
import {
  currentPrintedPage,
  printedPageSpreads,
  printedPagesScale,
  printedPagesVisibleBand,
  printedPagesWindow,
  shouldReusePrintedPageSrcdoc,
} from './printed-pages-policy.ts'

const papers = Array.from({ length: 6 }, (_, index) => ({ page: index + 1, start: index * 100, end: index * 100 + 90 }))

test('windowing composes nearby papers while hysteresis keeps farther papers', () => {
  expect(printedPagesWindow(papers, 200, 100, 100, 300)).toEqual({ compose: [3, 4, 2, 5], keep: [1, 2, 3, 4, 5, 6] })
})

test('the keep window contains the compose window when its margin is smaller', () => {
  expect(printedPagesWindow(papers, 200, 100, 300, 0)).toEqual({ compose: [3, 4, 1, 2, 5, 6], keep: [1, 2, 3, 4, 5, 6] })
})

test('the visible band follows the screen for auto-height hosts and the host for self-scrolling ones', () => {
  const screen = { top: 0, bottom: 900 }
  expect(printedPagesVisibleBand({ top: 0, bottom: 40_000, scrollTop: 0, clientHeight: 40_000, scrollHeight: 40_000 }, screen)).toEqual({
    scroll: 0,
    viewport: 900,
  })
  expect(
    printedPagesVisibleBand({ top: -12_000, bottom: 28_000, scrollTop: 0, clientHeight: 40_000, scrollHeight: 40_000 }, screen),
  ).toEqual({ scroll: 12_000, viewport: 900 })
  expect(printedPagesVisibleBand({ top: 0, bottom: 900, scrollTop: 2400, clientHeight: 900, scrollHeight: 40_000 }, screen)).toEqual({
    scroll: 2400,
    viewport: 900,
  })
})

test('off-screen hosts compose and keep papers inside their margins', () => {
  const below = printedPagesVisibleBand(
    { top: 1000, bottom: 41_000, scrollTop: 0, clientHeight: 40_000, scrollHeight: 40_000 },
    { top: 0, bottom: 900 },
  )
  expect(below).toEqual({ scroll: -1000, viewport: 900 })
  expect(printedPagesWindow(papers, below.scroll, below.viewport, 100, 0).compose).toEqual([1])

  const past = printedPagesVisibleBand(
    { top: -1000, bottom: 39_000, scrollTop: 0, clientHeight: 40_000, scrollHeight: 40_000 },
    { top: 0, bottom: 900 },
  )
  expect(past).toEqual({ scroll: 1000, viewport: 900 })
  expect(printedPagesWindow(papers, past.scroll, past.viewport, 0, 900)).toEqual({ compose: [], keep: [2, 3, 4, 5, 6] })
})

test('a zero-height visible band composes nothing when its zero margins fall between papers', () => {
  const band = printedPagesVisibleBand({ top: 0, bottom: 600, scrollTop: 0, clientHeight: 600, scrollHeight: 600 }, { top: 95, bottom: 95 })
  expect(band).toEqual({ scroll: 95, viewport: 0 })
  expect(printedPagesWindow(papers, band.scroll, band.viewport, 0, 0)).toEqual({ compose: [], keep: [] })
})

test('a 900 pixel visible band composes only the visible papers and its margin', () => {
  const longPapers = Array.from({ length: 200 }, (_, index) => ({ page: index + 1, start: index * 1130, end: (index + 1) * 1130 }))
  const composeMargin = 1
  const viewport = 900
  const window = printedPagesWindow(longPapers, 0, viewport, viewport * composeMargin, viewport * 3)
  expect(window.compose.length).toBeLessThanOrEqual(Math.ceil((viewport * (1 + 2 * composeMargin)) / 1130) + 1)
  expect(window.compose.length).toBeLessThan(200)
})

test('facing pairing puts an LTR recto at inline-end', () => {
  expect(printedPageSpreads(4)).toEqual([{ inlineEnd: 1 }, { inlineStart: 2, inlineEnd: 3 }, { inlineStart: 4, inlineEnd: undefined }])
})

test('fit and zoom scale paper geometry', () => {
  expect(printedPagesScale('width', { inline: 400, block: 600 }, { inline: 200, block: 150 }, 1.5)).toBe(0.75)
  expect(printedPagesScale('page', { inline: 400, block: 600 }, { inline: 200, block: 150 }, 2)).toBe(0.5)
  expect(printedPagesScale('none', { inline: 400, block: 600 }, { inline: 200, block: 150 }, 1.25)).toBe(1.25)
})

test('the reading line selects the paper that contains it', () => {
  expect(currentPrintedPage(papers, 205)).toBe(3)
  expect(currentPrintedPage(papers, 195)).toBe(3)
})

test('an identical srcdoc reuses the shown paper', () => {
  expect(shouldReusePrintedPageSrcdoc('same', 'same')).toBe(true)
  expect(shouldReusePrintedPageSrcdoc('old', 'new')).toBe(false)
})
