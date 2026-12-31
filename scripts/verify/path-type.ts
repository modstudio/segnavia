import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { inkArcs, inkNames, type PathTypeLine, readPathTypeLines } from '../build-path-type-demo.ts'
import { type Harness, ROOT, SITE } from './harness.ts'

declare global {
  interface Window {
    pathTypeReport?: Record<string, string>
  }
}

const printedLines = z.array(z.object({ positions: z.array(z.tuple([z.number(), z.number()])) }))

// PDF readers break a curved line apart, so only the letters themselves are compared.
const letters = (text: string): string =>
  Array.from(text.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, ''))
    .sort()
    .join('')

type Positions = Pick<PathTypeLine, 'positions'>

/** The farthest any character sits in the print tab from where the preview set it. */
function farthest(lines: Positions[], printed: Positions[]): number {
  const apart = lines.flatMap((each, index) =>
    each.positions.map(([x, y], at) => {
      const other = printed[index]?.positions[at]
      return other ? Math.hypot(x - other[0], y - other[1]) : Number.POSITIVE_INFINITY
    }),
  )
  return Math.max(...apart)
}

const bookPrint = z.object({
  lines: z.array(z.object({ positions: z.array(z.tuple([z.number(), z.number()])) })),
  report: z.object({ slots: z.record(z.string(), z.string()) }),
})

// A composed book keeps its source beside the page copies, so every copy of a line is checked.
async function checkBook(h: Harness): Promise<void> {
  await h.page.goto(h.url('path-type-book.html'))
  const frame = await (await h.page.$('iframe'))?.contentFrame()
  if (!frame) throw new Error('The path type book frame did not load.')
  await h.page.waitForFunction(() => window.pathTypeReport !== undefined)
  const report = await h.page.evaluate(() => window.pathTypeReport ?? {})
  const lines = await frame.evaluate(readPathTypeLines)
  const paged = await frame.locator('[data-segnavia-book-page] textPath').count()
  const seen = JSON.stringify({ report, paged, lines })
  h.check('a composed book reports the shrunk and the too-long name', report['tight'] === 'shrunk' && report['long'] === 'overflowed', seen)
  h.check(
    'every character of every path line in a composed book is drawn, on its pages too',
    paged === 2 && lines.every((each) => each.positions.every(([x, y]) => x !== 0 || y !== 0)),
    seen,
  )
  const printed = bookPrint.parse(JSON.parse(readFileSync(path.join(SITE, 'path-type-book-print.json'), 'utf8')))
  h.check(
    'the server book PDF reports the same and sets every character as the preview does',
    printed.report.slots['tight'] === 'shrunk' &&
      printed.report.slots['long'] === 'overflowed' &&
      printed.lines.length === lines.length &&
      farthest(lines, printed.lines) < 1,
    JSON.stringify(printed),
  )
  const pdf = execFileSync('pdftotext', [path.join(ROOT, 'out/path-type-book.pdf'), '-'], { encoding: 'utf8' })
  h.check(
    'the server book PDF keeps every letter of both names',
    lines.every((each) => Array.from(letters(each.text)).every((letter) => letters(pdf).includes(letter))),
    pdf,
  )
  await h.evidence('path-type-book.png')
}

/**
 * How far one drawn name reaches above and below its circular path, in font
 * sizes, read from the pixels of its screenshot.
 */
async function inkRoom({ png, centre, radius, outward }: { png: string; centre: number; radius: number; outward: number }) {
  const image = new Image()
  image.src = `data:image/png;base64,${png}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The ink of a line could not be read without a canvas context.')
  context.drawImage(image, 0, 0)
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  let above = Number.NEGATIVE_INFINITY
  let below = Number.NEGATIVE_INFINITY
  for (let at = 0; at < data.length; at += 4) {
    if ((data[at] ?? 255) >= 128) continue
    const x = ((at / 4) % canvas.width) + 0.5
    const y = Math.floor(at / 4 / canvas.width) + 0.5
    const out = (Math.hypot(x - 400, y - centre) - radius) * outward
    above = Math.max(above, out)
    below = Math.max(below, -out)
  }
  return { above: above / 96, below: below / 96 }
}

async function checkInk(h: Harness): Promise<void> {
  await h.page.goto(h.url('path-ink.html'))
  await h.page.waitForFunction(() => document.documentElement.hasAttribute('data-segnavia-ink-centered'))
  const svgs = await h.page.locator('svg').all()
  const rooms = []
  for (const [index, svg] of svgs.entries()) {
    const arc = inkArcs[Math.floor(index / inkNames.length)]
    if (!arc) break
    const png = (await svg.screenshot()).toString('base64')
    rooms.push(await h.page.evaluate(inkRoom, { png, ...arc }))
  }
  // The middle of the ink stays within 2% of the size of the path. A flat letter's
  // corners stand off a curve on the outer side, so the two rooms differ a little more than on a straight line.
  h.check(
    'ink-centred names have their ink centred on the path, on top and bottom arcs',
    rooms.length === inkNames.length * inkArcs.length && rooms.every(({ above, below }) => above > 0 && Math.abs(above - below) / 2 < 0.02),
    JSON.stringify(rooms),
  )
  const preview = await h.page.evaluate(readPathTypeLines)
  const printed = printedLines.parse(JSON.parse(readFileSync(path.join(SITE, 'path-ink-print.json'), 'utf8')))
  const apart = farthest(preview, printed)
  h.check('the server PDF centres the marked names where the preview does', printed.length === preview.length && apart < 1, String(apart))
  await h.evidence('path-ink.png')
}

export async function verifyPathType(h: Harness): Promise<void> {
  await checkBook(h)
  await checkInk(h)
}
