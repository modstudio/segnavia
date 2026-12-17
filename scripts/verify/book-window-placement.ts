import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DocumentInput } from '@segnavia/format'
import type { Renderer } from '@segnavia/render'

type Check = (what: string, ok: boolean, detail?: string) => void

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
