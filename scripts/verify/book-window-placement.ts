import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DocumentInput } from '@segnavia/format'
import type { Renderer } from '@segnavia/render'

type Check = (what: string, ok: boolean, detail?: string) => void

interface MarkerPosition {
  page: number
  x: number
  y: number
  width: number
}

function markerPositions(file: string, markers: string[]): Map<string, MarkerPosition> {
  const xml = execFileSync('pdftotext', ['-bbox-layout', file, '-'], { encoding: 'utf8' })
  const positions = new Map<string, MarkerPosition>()
  for (const [pageIndex, page] of [...xml.matchAll(/<page width="([\d.]+)"[^>]*>([\s\S]*?)<\/page>/g)].entries()) {
    const width = Number(page[1])
    for (const word of (page[2] ?? '').matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)"[^>]*>([^<]+)<\/word>/g)) {
      const marker = word[3] ?? ''
      if (markers.includes(marker)) positions.set(marker, { page: pageIndex, x: Number(word[1]), y: Number(word[2]), width })
    }
  }
  return positions
}

export async function verifyBookWindowPlacement(renderer: Renderer, work: string, check: Check): Promise<void> {
  const wrapped = 'AAA'
  const later = Array.from({ length: 8 }, (_, index) => `P${index}`)
  const document: DocumentInput = {
    type: 'document',
    kind: 'book',
    metadata: { title: 'Window placement' },
    mode: 'paginated',
    page: { paper: 'letter', margin: { blockStart: 16, blockEnd: 16, inlineStart: 18, inlineEnd: 12 } },
    children: [
      {
        type: 'division',
        name: 'body',
        children: [
          {
            type: 'section',
            title: 'One',
            children: [
              {
                type: 'flow',
                html: `<div><p>${wrapped}</p></div>${later.map((marker) => `<p>${marker}</p>`).join('')}`,
              },
            ],
          },
        ],
      },
    ],
  }
  const bytes = await renderer.bookPdf(document, { effects: false })
  const file = path.join(work, 'book-window-placement.pdf')
  writeFileSync(file, bytes)
  const text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' })
  const missing = later.filter((marker) => !text.includes(marker))
  check(
    'a wrapper with a collapsing child margin keeps every later paragraph in its window',
    missing.length === 0,
    JSON.stringify({ missing, text }),
  )
  await verifyScaledWrapperWindows(renderer, work, check)
  await verifyAuthorColumnWindows(renderer, work, check)
  await verifyAuthorColumnPruning(renderer, work, check)
}

async function verifyAuthorColumnPruning(renderer: Renderer, work: string, check: Check): Promise<void> {
  for (const entryTag of ['h3', 'p'] as const) {
    const groups = authorColumnPruningGroups(entryTag)
    const document: DocumentInput = {
      type: 'document',
      kind: 'book',
      metadata: { title: 'Author column pruning' },
      mode: 'paginated',
      page: { paper: 'letter', margin: { blockStart: 18, blockEnd: 18, inlineStart: 20, inlineEnd: 20 } },
      style: {
        css:
          '.columns{column-count:2;column-gap:24px;counter-reset:n}.span{column-span:all;margin:8px 0 4px}' +
          '.group{break-inside:avoid;line-height:18px}.entry{margin:14px 0 0;font-size:12px;counter-increment:n}' +
          '.entry::after{content:" #" counter(n)}',
      },
      children: [
        {
          type: 'division',
          name: 'body',
          children: [
            {
              type: 'section',
              title: 'Columns',
              children: [{ type: 'flow', html: `<section><div class="columns">${groups}</div></section>` }],
            },
          ],
        },
      ],
    }
    let text = ''
    let refusal = ''
    try {
      const file = path.join(work, `book-window-placement-pruning-${entryTag}.pdf`)
      writeFileSync(file, await renderer.bookPdf(document, { effects: false }))
      text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' })
    } catch (error) {
      refusal = error instanceof Error ? error.message : String(error)
    }
    const printed = [...text.matchAll(/ENTRY_(\d{3})\s+#(\d+)/g)].map((match) => [Number(match[1]), Number(match[2])])
    const correct = printed.length === 160 && printed.every(([entry, counter], index) => entry === index + 1 && counter === entry)
    check(
      `author columns preserve collapsing margins and counters for ${entryTag} entries`,
      !refusal && correct,
      JSON.stringify({ refusal, printed }),
    )
  }
}

function authorColumnPruningGroups(entryTag: 'h3' | 'p'): string {
  return Array.from({ length: 160 }, (_, index) => {
    const number = String(index + 1).padStart(3, '0')
    const headingTag = entryTag === 'h3' ? 'h2' : 'div'
    const heading = index % 40 === 0 ? `<${headingTag} class="span">HEADING_${String(index / 40 + 1)}</${headingTag}>` : ''
    return `${heading}<div class="group"><${entryTag} class="entry">ENTRY_${number}</${entryTag}><div>detail</div></div>`
  }).join('')
}

function authorColumnHtml(contents: string, nested: boolean, direct: boolean): string {
  if (nested) return '<section><div class="columns"><div class="columns">nested</div></div></section>'
  if (direct) return `<section class="columns">${contents}</section>`
  return `<section class="wrapper"><div class="columns" data-columns="2">${contents}</div></section>`
}

function authorColumnDocument(
  scale: boolean,
  hebrew: boolean,
  nested = false,
  direct = false,
): { document: DocumentInput; markers: string[]; headings: string[] } {
  const markers = Array.from({ length: 80 }, (_, index) => `ENTRY_${String(index + 1).padStart(3, '0')}`)
  const headings = ['HEADING_1', 'HEADING_2', 'HEADING_3', 'HEADING_4']
  const contents = markers
    .map((marker, index) => {
      const heading = index % 20 === 0 ? `<h2>${headings[index / 20] ?? ''}</h2>` : ''
      return `${heading}<div class="group"><div>${marker}</div><div>kept detail ${String(index + 1)}</div></div>`
    })
    .join('')
  const scaleRule = scale ? 'inline-size:121.565%;transform:scale(0.8226);transform-origin:top left;' : ''
  const document: DocumentInput = {
    type: 'document',
    kind: 'book',
    metadata: { title: 'Author column windows' },
    mode: 'paginated',
    ...(hebrew ? { settings: { lang: 'he' } } : {}),
    page: { paper: 'letter', margin: { blockStart: 18, blockEnd: 18, inlineStart: 20, inlineEnd: 20 } },
    style: {
      css:
        `.wrapper{${scaleRule}}.columns{column-count:2;column-gap:24px}` +
        '.columns h2{column-span:all;margin:8px 0 4px;background:#000;color:#fff}.group{break-inside:avoid;line-height:18px}',
    },
    children: [
      {
        type: 'division',
        name: 'body',
        children: [
          {
            type: 'section',
            title: 'Columns',
            children: [
              {
                type: 'flow',
                html: authorColumnHtml(contents, nested, direct),
              },
            ],
          },
        ],
      },
    ],
  }
  return { document, markers, headings }
}

async function verifyAuthorColumnCase(
  renderer: Renderer,
  work: string,
  check: Check,
  options: { scale: boolean; hebrew: boolean },
): Promise<void> {
  const fixture = authorColumnDocument(options.scale, options.hebrew)
  const name = `book-window-placement-author-columns${options.scale ? '-scaled' : ''}${options.hebrew ? '-hebrew' : ''}`
  const file = path.join(work, `${name}.pdf`)
  writeFileSync(file, await renderer.bookPdf(fixture.document, { effects: false }))
  const text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' })
  const counts = fixture.markers.map((marker) => text.split(marker).length - 1)
  const positions = fixture.markers.map((marker) => text.indexOf(marker))
  const ordered = positions.every((position, index) => position >= 0 && (index === 0 || position > (positions[index - 1] ?? -1)))
  const headings = fixture.headings.filter((heading) => text.split(heading).length - 1 !== 1)
  const markerGeometry = options.hebrew ? markerPositions(file, fixture.markers) : new Map<string, MarkerPosition>()
  const rtlGroups = Array.from({ length: fixture.headings.length }, (_, group) => fixture.markers.slice(group * 20, (group + 1) * 20))
  const rtlOrdered =
    !options.hebrew ||
    rtlGroups.every((group) => {
      const held = group.map((marker) => markerGeometry.get(marker))
      return (
        held.every((position) => position) &&
        held.every((position, index) => {
          const previous = held[index - 1]
          if (!previous || !position) return true
          if (position.page !== previous.page) return position.page > previous.page
          const column = position.x > position.width / 2 ? 0 : 1
          const previousColumn = previous.x > previous.width / 2 ? 0 : 1
          return column > previousColumn || (column === previousColumn && position.y > previous.y)
        })
      )
    })
  const rtlStartsRight =
    !options.hebrew ||
    rtlGroups.every((group) => {
      const first = markerGeometry.get(group[0] ?? '')
      return first !== undefined && first.x > first.width / 2
    })
  const description = `${options.scale ? 'scaled ' : ''}${options.hebrew ? 'Hebrew ' : ''}author columns`
  check(
    `${description} print every entry once in reading order with spanning headings`,
    counts.every((count) => count === 1) && (options.hebrew ? rtlOrdered && rtlStartsRight : ordered) && headings.length === 0,
    JSON.stringify({ wrong: fixture.markers.filter((_, index) => counts[index] !== 1), ordered, rtlOrdered, rtlStartsRight, headings }),
  )
}

async function verifyDirectAuthorColumnFlowChild(renderer: Renderer, work: string, check: Check): Promise<void> {
  const fixture = authorColumnDocument(false, false, false, true)
  const file = path.join(work, 'book-window-placement-author-columns-direct.pdf')
  writeFileSync(file, await renderer.bookPdf(fixture.document, { effects: false }))
  const text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' })
  const positions = fixture.markers.map((marker) => text.indexOf(marker))
  const wrong = fixture.markers.filter((marker, index) => text.split(marker).length - 1 !== 1 || positions[index] === -1)
  const ordered = positions.every((position, index) => index === 0 || position > (positions[index - 1] ?? -1))
  check(
    'a direct flow child with CSS column-count and no data-columns prints every entry once in reading order',
    wrong.length === 0 && ordered,
    JSON.stringify({ wrong, ordered }),
  )
}

async function verifyAuthorColumnWindows(renderer: Renderer, work: string, check: Check): Promise<void> {
  await verifyAuthorColumnCase(renderer, work, check, { scale: false, hebrew: false })
  await verifyAuthorColumnCase(renderer, work, check, { scale: true, hebrew: false })
  await verifyAuthorColumnCase(renderer, work, check, { scale: false, hebrew: true })
  await verifyDirectAuthorColumnFlowChild(renderer, work, check)
  const nested = authorColumnDocument(false, false, true).document
  let refusal = ''
  try {
    await renderer.bookPdf(nested, { effects: false })
  } catch (error) {
    refusal = error instanceof Error ? error.message : String(error)
  }
  check(
    'nested author columns refuse with the inner element and column-count remedy',
    refusal.includes('div.columns has column-count: 2 inside div.columns') && refusal.includes('remove the inner column-count'),
    refusal,
  )
}

// A scaled wrapper lays out taller than it paints. Printing must not fragment a window's clone
// at a sheet edge by that taller box, which would drop the bottom of every page after the first.
async function verifyScaledWrapperWindows(renderer: Renderer, work: string, check: Check): Promise<void> {
  const markers = Array.from({ length: 150 }, (_, index) => `M${String(index + 1).padStart(3, '0')}`)
  const document: DocumentInput = {
    type: 'document',
    kind: 'book',
    metadata: { title: 'Scaled wrapper windows' },
    mode: 'paginated',
    page: { paper: 'letter', margin: { blockStart: 19, blockEnd: 19, inlineStart: 24, inlineEnd: 16 } },
    style: { css: '.scaled { width: 125%; transform: scale(0.8); transform-origin: top left }' },
    children: [
      {
        type: 'division',
        name: 'body',
        children: [
          {
            type: 'section',
            title: 'Scaled',
            children: [{ type: 'flow', html: `<section class="scaled">${markers.map((marker) => `<p>${marker}</p>`).join('')}</section>` }],
          },
        ],
      },
    ],
  }
  const bytes = await renderer.bookPdf(document, { effects: false })
  const file = path.join(work, 'book-window-placement-scaled.pdf')
  writeFileSync(file, bytes)
  const text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' })
  const printed = markers.map((marker) => text.split(marker).length - 1)
  const wrong = markers.filter((_, index) => printed[index] !== 1)
  check('a scaled wrapper prints every paragraph exactly once across its windows', wrong.length === 0, JSON.stringify({ wrong }))
}
