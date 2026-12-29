import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { type PathTypeLine, pathTypeKeys, readPathTypeLines } from '../build-path-type-demo.ts'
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

async function openPreview(h: Harness): Promise<{ report: Record<string, string>; lines: PathTypeLine[]; drawn: string | null }> {
  await h.page.goto(h.url('path-type.html'))
  const frame = h.page.locator('#path-type iframe').first()
  await frame.contentFrame().locator('textPath').first().waitFor({ state: 'attached' })
  // Headless Chromium can leave a sandboxed frame without layout until the frame
  // itself changes, and the bridge waits for layout before it measures.
  await frame.evaluate((element) => {
    element.setAttribute('style', 'display:none')
    element.getBoundingClientRect()
    element.removeAttribute('style')
  })
  await h.page.waitForFunction(() => Object.values(window.pathTypeReport ?? { pending: 'filled' }).every((state) => state !== 'filled'))
  return {
    report: await h.page.evaluate(() => window.pathTypeReport ?? {}),
    lines: await frame.contentFrame().locator('body').evaluate(readPathTypeLines),
    drawn: await frame.contentFrame().locator('#short').getAttribute('d'),
  }
}

function checkFit(h: Harness, report: Record<string, string>, lines: PathTypeLine[]): void {
  const line = (key: (typeof pathTypeKeys)[number]) => lines[pathTypeKeys.indexOf(key)]
  const seen = JSON.stringify({ report, long: line('long') })
  h.check(
    'names that hold their path report fit',
    ['top', 'bottom', 'free', 'hebrew', 'mixed'].every((key) => report[key] === 'fit'),
    seen,
  )
  h.check('a long name shrinks to its path', report['tight'] === 'shrunk' && line('tight')?.href === '#short', seen)
  h.check(
    'a too-long name stops at the smallest size, reports overflow and takes its own path',
    report['long'] === 'overflowed' && line('long')?.size === 18 && line('long')?.href.startsWith('#segnavia-path-fit-') === true,
    seen,
  )
  // SVG places a character it hides at the origin, which no line here passes through.
  h.check(
    'every character of every path line is drawn',
    lines.length === pathTypeKeys.length && lines.every((each) => each.positions.every(([x, y]) => x !== 0 || y !== 0)),
    JSON.stringify(lines),
  )
}

function checkPrinted(h: Harness, lines: PathTypeLine[]): void {
  const printed = printedLines.parse(JSON.parse(readFileSync(path.join(SITE, 'path-type-print.json'), 'utf8')))
  const apart = lines.flatMap((each, index) =>
    each.positions.map(([x, y], at) => {
      const other = printed[index]?.positions[at]
      return other ? Math.hypot(x - other[0], y - other[1]) : Number.POSITIVE_INFINITY
    }),
  )
  h.check('preview and server PDF set every character in the same place', Math.max(...apart) < 1, String(Math.max(...apart)))
  const pdf = execFileSync('pdftotext', [path.join(ROOT, 'out/path-type.pdf'), '-'], { encoding: 'utf8' })
  h.check('the server PDF keeps every letter as text', letters(pdf) === letters(lines.map((each) => each.text).join('')), pdf)
}

export async function verifyPathType(h: Harness): Promise<void> {
  const { report, lines, drawn } = await openPreview(h)
  checkFit(h, report, lines)
  h.check('the drawn path another line uses stays as authored', drawn === 'M200 730L400 730', String(drawn))
  checkPrinted(h, lines)
  await h.evidence('path-type.png')
}
