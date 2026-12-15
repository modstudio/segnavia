import { execFileSync, spawnSync } from 'node:child_process'
import type { DocumentInput } from '@segnavia/format'
import { openRenderer, type RenderProgress } from '@segnavia/render'
import { z } from 'zod'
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

interface PeakResult {
  nodeMb: number
  chromiumMb: number
  totalMb: number
  bytes: number
  memory: Record<string, number>
}

const PeakResult = z.object({
  nodeMb: z.number(),
  chromiumMb: z.number(),
  totalMb: z.number(),
  bytes: z.number(),
  memory: z.record(z.string(), z.number()),
})

function parsePeakResult(value: unknown): PeakResult {
  return PeakResult.parse(value)
}

async function peak(label: string, work: (stage: (name: string) => void) => Promise<unknown>): Promise<PeakResult> {
  const ownRss = () =>
    Number(
      execFileSync('ps', ['-o', 'rss=', '-p', String(process.pid)])
        .toString()
        .trim(),
    )
  const baseOwn = ownRss()
  const baseTotal = treeRssKb(process.pid)
  const baseChromium = baseTotal - baseOwn
  let ownTop = baseOwn
  let chromiumTop = baseChromium
  let totalTop = baseTotal
  const baseMemory = process.memoryUsage()
  const memoryTop = { ...baseMemory }
  const sample = () => {
    const all = treeRssKb(process.pid)
    const own = ownRss()
    ownTop = Math.max(ownTop, own)
    chromiumTop = Math.max(chromiumTop, all - own)
    totalTop = Math.max(totalTop, all)
    const memory = process.memoryUsage()
    memoryTop.rss = Math.max(memoryTop.rss, memory.rss)
    memoryTop.heapUsed = Math.max(memoryTop.heapUsed, memory.heapUsed)
    memoryTop.heapTotal = Math.max(memoryTop.heapTotal, memory.heapTotal)
    memoryTop.external = Math.max(memoryTop.external, memory.external)
    memoryTop.arrayBuffers = Math.max(memoryTop.arrayBuffers, memory.arrayBuffers)
  }
  const stage = (name: string) => {
    sample()
    const memory = process.memoryUsage()
    console.log(
      `${label} stage ${name}: rss ${((memory.rss - baseMemory.rss) / 1024 / 1024).toFixed(0)} MB, ` +
        `heapUsed ${((memory.heapUsed - baseMemory.heapUsed) / 1024 / 1024).toFixed(0)} MB, ` +
        `heapTotal ${((memory.heapTotal - baseMemory.heapTotal) / 1024 / 1024).toFixed(0)} MB, ` +
        `external ${((memory.external - baseMemory.external) / 1024 / 1024).toFixed(0)} MB, ` +
        `arrayBuffers ${((memory.arrayBuffers - baseMemory.arrayBuffers) / 1024 / 1024).toFixed(0)} MB`,
    )
  }
  const timer = setInterval(sample, 50)
  const started = performance.now()
  try {
    const result = await work(stage)
    sample()
    const nodeMb = (ownTop - baseOwn) / 1024
    const chromiumMb = (chromiumTop - baseChromium) / 1024
    const bytes = typeof result === 'object' && result !== null && 'byteLength' in result ? Number(result.byteLength) : 0
    const memory = {
      rss: (memoryTop.rss - baseMemory.rss) / 1024 / 1024,
      heapUsed: (memoryTop.heapUsed - baseMemory.heapUsed) / 1024 / 1024,
      heapTotal: (memoryTop.heapTotal - baseMemory.heapTotal) / 1024 / 1024,
      external: (memoryTop.external - baseMemory.external) / 1024 / 1024,
      arrayBuffers: (memoryTop.arrayBuffers - baseMemory.arrayBuffers) / 1024 / 1024,
    }
    return { nodeMb, chromiumMb, totalMb: (totalTop - baseTotal) / 1024, bytes, memory }
  } finally {
    clearInterval(timer)
    sample()
    console.log(
      `${label}: over own idle Node ${((ownTop - baseOwn) / 1024).toFixed(0)} MB, ` +
        `Chromium ${((chromiumTop - baseChromium) / 1024).toFixed(0)} MB, ` +
        `${String(Math.round(performance.now() - started))} ms`,
    )
    console.log(
      `Node memoryUsage over idle: rss ${((memoryTop.rss - baseMemory.rss) / 1024 / 1024).toFixed(0)} MB, ` +
        `heapUsed ${((memoryTop.heapUsed - baseMemory.heapUsed) / 1024 / 1024).toFixed(0)} MB, ` +
        `heapTotal ${((memoryTop.heapTotal - baseMemory.heapTotal) / 1024 / 1024).toFixed(0)} MB, ` +
        `external ${((memoryTop.external - baseMemory.external) / 1024 / 1024).toFixed(0)} MB, ` +
        `arrayBuffers ${((memoryTop.arrayBuffers - baseMemory.arrayBuffers) / 1024 / 1024).toFixed(0)} MB`,
    )
  }
}

const input = book()
const childMode = process.env['SEGNA_CHUNK_MEMORY_CHILD']
if (childMode) {
  const renderer = await openRenderer({ executablePath: chromiumPath() })
  try {
    const result = await peak(childMode, (stage) => {
      let compositions = 0
      const progress = {
        report(event: RenderProgress) {
          if (event.stage === 'compose' && event.done === event.total) {
            compositions += 1
            stage(childMode.includes('chunks') && compositions === 1 ? 'planning composed' : `composition ${String(compositions)} complete`)
          }
          if (event.stage === 'set') stage('assembly complete')
          if (event.stage === 'finish') stage(`finish ${String(event.done)} of ${String(event.total)}`)
        },
      }
      if (childMode === 'planning tab') return renderer.bookPlan(input, { progress })
      if (childMode === 'single bookPdf') return renderer.bookPdf(input, { progress })
      return renderer.bookPdf(input, { chunks: 'parts', progress })
    })
    console.log(`SEGNA_CHUNK_MEMORY_RESULT=${JSON.stringify(result)}`)
  } finally {
    await renderer.close()
  }
} else {
  console.log(
    `child runtime Node with --conditions=@segnavia/source; ` +
      `html bytes ~${(JSON.stringify(input).length / 1024).toFixed(0)} KiB, parts ${String(PARTS)}`,
  )
  const run = (mode: string): PeakResult => {
    const args = ['--conditions=@segnavia/source', '--experimental-strip-types', '--no-warnings', import.meta.filename]
    const child = spawnSync('node', args, {
      encoding: 'utf8',
      env: { ...process.env, SEGNA_CHUNK_MEMORY_CHILD: mode },
      stdio: ['inherit', 'pipe', 'inherit'],
    })
    process.stdout.write(child.stdout)
    if (child.status !== 0) throw new Error(`${mode} child exited ${String(child.status)}.`)
    const line = child.stdout.split('\n').find((entry) => entry.startsWith('SEGNA_CHUNK_MEMORY_RESULT='))
    if (!line) throw new Error(`${mode} child did not report its peak.`)
    return parsePeakResult(JSON.parse(line.slice('SEGNA_CHUNK_MEMORY_RESULT='.length)))
  }
  const planning = run('planning tab')
  const single = run('single bookPdf')
  const chunked = run("bookPdf chunks 'parts'")
  console.log(
    `result over own idle: planning ${planning.totalMb.toFixed(0)} MB, single ${single.totalMb.toFixed(0)} MB, ` +
      `chunked ${chunked.totalMb.toFixed(0)} MB; PDFs ${(single.bytes / 1024 / 1024).toFixed(1)} / ` +
      `${(chunked.bytes / 1024 / 1024).toFixed(1)} MB`,
  )
  if (chunked.totalMb >= single.totalMb) throw new Error('The chunked peak was not lower than the single-render peak.')
  if (chunked.totalMb > planning.totalMb * 1.1)
    throw new Error('The chunked peak was more than 10% above the whole-Book planning-tab peak.')
}
