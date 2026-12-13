import { expect, test } from 'bun:test'
import {
  currentPrintedPage,
  printedPageSpreads,
  printedPagesBlockCap,
  printedPagesFitBlock,
  printedPagesGoverningBox,
  printedPagesScale,
  printedPagesScrollDelta,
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
  expect(printedPagesVisibleBand('band', { top: 0, scrollTop: 0, clientHeight: 40_000, scrollHeight: 40_000 }, screen)).toEqual({
    scroll: 0,
    viewport: 900,
  })
  expect(printedPagesVisibleBand('band', { top: -12_000, scrollTop: 0, clientHeight: 40_000, scrollHeight: 40_000 }, screen)).toEqual({
    scroll: 12_000,
    viewport: 900,
  })
  expect(printedPagesVisibleBand('own', { top: 0, scrollTop: 2400, clientHeight: 900, scrollHeight: 40_000 }, screen)).toEqual({
    scroll: 2400,
    viewport: 900,
  })
})

test('the governing box follows whether content growth changes the host height', () => {
  expect(printedPagesGoverningBox({ hostScrolls: false, clientHeight: 700, grownClientHeight: 700 })).toBe('own')
  expect(printedPagesGoverningBox({ hostScrolls: false, clientHeight: 700, grownClientHeight: 4700 })).toBe('band')
  expect(printedPagesGoverningBox({ hostScrolls: false, clientHeight: 1000, grownClientHeight: 4800 })).toBe('band')
  expect(printedPagesGoverningBox({ hostScrolls: true, clientHeight: 700, grownClientHeight: 4700 })).toBe('own')
})

test('content growth reveals an uncapped or capped host block size', () => {
  expect(printedPagesBlockCap({ clientHeight: 700, grownClientHeight: 4700, sentinel: 4000, padding: 20 })).toBeUndefined()
  expect(printedPagesGoverningBox({ hostScrolls: false, clientHeight: 500, grownClientHeight: 620 })).toBe('band')
  expect(printedPagesBlockCap({ clientHeight: 500, grownClientHeight: 620, sentinel: 4000, padding: 20 })).toBe(600)
  expect(printedPagesFitBlock(900, 600)).toBe(600)
})

test('band fitting stays stable when refit changes the content-sized host height', () => {
  const refit = (clientHeight: number) => {
    const governing = printedPagesGoverningBox({ hostScrolls: false, clientHeight, grownClientHeight: 5000 })
    const cap = printedPagesBlockCap({ clientHeight, grownClientHeight: 5000, sentinel: 3000, padding: 20 })
    return { governing, block: printedPagesFitBlock(900, cap) }
  }
  expect(refit(700)).toEqual({ governing: 'band', block: 900 })
  expect(refit(800)).toEqual(refit(700))
})

test('band navigation aligns after scroll padding', () => {
  expect(printedPagesScrollDelta(725, 100, 25)).toBe(600)
})

test('off-screen hosts compose and keep papers inside their margins', () => {
  const below = printedPagesVisibleBand(
    'band',
    { top: 1000, scrollTop: 0, clientHeight: 40_000, scrollHeight: 40_000 },
    { top: 0, bottom: 900 },
  )
  expect(below).toEqual({ scroll: -1000, viewport: 900 })
  expect(printedPagesWindow(papers, below.scroll, below.viewport, 100, 0).compose).toEqual([1])

  const past = printedPagesVisibleBand(
    'band',
    { top: -1000, scrollTop: 0, clientHeight: 40_000, scrollHeight: 40_000 },
    { top: 0, bottom: 900 },
  )
  expect(past).toEqual({ scroll: 1000, viewport: 900 })
  expect(printedPagesWindow(papers, past.scroll, past.viewport, 0, 900)).toEqual({ compose: [], keep: [2, 3, 4, 5, 6] })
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
