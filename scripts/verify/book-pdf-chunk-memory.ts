import { execFileSync } from 'node:child_process'
import type { DocumentInput } from '@segnavia/format'
import { openRenderer } from '@segnavia/render'
import { chromiumPath } from '../chromium-path.ts'

const PARTS = Number(process.env['PARTS'] ?? 3)
const SECTIONS = 3
const ARTICLES = 30
const ARTICLE_BYTES = Number(process.env['ARTICLE_BYTES'] ?? 3_300)

function article(part: number, section: number, index: number): string {
  const number = `${String(part)}.${String(section)}.${String(index)}`
  const sentence = `Article ${number} explains a point of the lesson in plain words for the reader. `
  const paragraph = `<p>${sentence.repeat(6)}</p>`
  let html = `<h3 id="a-${number.replaceAll('.', '-')}">Article ${number}</h3>`
  while (html.length < ARTICLE_BYTES) html += paragraph
  return html
}

function book(): DocumentInput {
  const parts = Array.from({ length: PARTS }, (_, partIndex) => ({
    type: 'part' as const,
    name: 'part',
    title: `Part ${String(partIndex + 1)}`,
    opens: 'recto' as const,
    html: `<h1>Part ${String(partIndex + 1)}</h1>`,
    children: Array.from({ length: SECTIONS * ARTICLES }, (_, index) => ({
      type: 'section' as const,
      title: `Article ${String(partIndex + 1)}.${String(index + 1)}`,
      children: [
        {
          type: 'flow' as const,
          html: article(partIndex + 1, Math.floor(index / ARTICLES) + 1, (index % ARTICLES) + 1),
        },
      ],
    })),
  }))
  return {
    type: 'document',
    kind: 'book',
    metadata: { title: 'Chunk memory probe', authors: ['Probe'] },
    mode: 'paginated',
    settings: { lang: 'en' },
    page: { paper: 'letter', margin: { blockStart: 6.35, blockEnd: 6.35, inlineStart: 6.35, inlineEnd: 6.35 } },
    numbering: { frontMatter: 'roman-lower' },
    rectoOpenings: true,
    limits: { pages: 3000 },
    children: [
      {
        type: 'division',
        name: 'front',
        children: [
          { type: 'section', title: 'Title', children: [{ type: 'flow', html: '<h1>Chunk memory probe</h1>' }] },
          { type: 'contents', title: 'Contents' },
        ],
      },
      { type: 'division', name: 'body', children: parts },
    ],
  }
}

function treeRssKb(root: number): number {
  const rows = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,rss=']).toString().trim().split('\n')
  const children = new Map<number, number[]>()
  const rss = new Map<number, number>()
  for (const row of rows) {
    const values = row.trim().split(/\s+/).map(Number)
    const [pid, ppid, kb] = values
    if (pid === undefined || ppid === undefined || kb === undefined) continue
    rss.set(pid, kb)
    children.set(ppid, [...(children.get(ppid) ?? []), pid])
  }
  let total = 0
  const stack = [root]
  while (stack.length > 0) {
    const pid = stack.pop()
    if (pid === undefined) continue
    total += rss.get(pid) ?? 0
    stack.push(...(children.get(pid) ?? []))
  }
  return total
}

async function peak(label: string, work: () => Promise<Uint8Array>): Promise<{ bytes: Uint8Array; overBaseMb: number }> {
  const base = treeRssKb(process.pid)
  let top = base
  let ownTop = 0
  const sample = () => {
    const all = treeRssKb(process.pid)
    const own = Number(
      execFileSync('ps', ['-o', 'rss=', '-p', String(process.pid)])
        .toString()
        .trim(),
    )
    top = Math.max(top, all)
    ownTop = Math.max(ownTop, own)
  }
  const timer = setInterval(sample, 50)
  const started = performance.now()
  try {
    const bytes = await work()
    return { bytes, overBaseMb: (top - base) / 1024 }
  } finally {
    clearInterval(timer)
    sample()
    console.log(
      `${label}: base ${(base / 1024).toFixed(0)} MB, peak ${(top / 1024).toFixed(0)} MB ` +
        `(bun ${(ownTop / 1024).toFixed(0)}, chromium ${((top - ownTop) / 1024).toFixed(0)}), ` +
        `${String(Math.round(performance.now() - started))} ms`,
    )
  }
}

const input = book()
console.log(`html bytes ~${(JSON.stringify(input).length / 1024).toFixed(0)} KiB, parts ${String(PARTS)}`)
const renderer = await openRenderer({ executablePath: chromiumPath() })
try {
  const single = await peak('single bookPdf', () => renderer.bookPdf(input))
  const chunked = await peak("bookPdf chunks 'parts'", () => renderer.bookPdf(input, { chunks: 'parts' }))
  console.log(
    `result over base: single ${single.overBaseMb.toFixed(0)} MB, chunked ${chunked.overBaseMb.toFixed(0)} MB, ` +
      `saved ${(single.overBaseMb - chunked.overBaseMb).toFixed(0)} MB; PDFs ${(single.bytes.length / 1024 / 1024).toFixed(1)} / ` +
      `${(chunked.bytes.length / 1024 / 1024).toFixed(1)} MB`,
  )
  if (chunked.overBaseMb >= single.overBaseMb) throw new Error('The chunked peak was not lower than the single-render peak.')
} finally {
  await renderer.close()
}
