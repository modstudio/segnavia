import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { bookFromDocument, type DocumentInput, type Fill, PREFLIGHT_PRESETS, type SlotDeclarationInput } from '@segnavia/format'
import { bookValueDocument } from '@segnavia/frame/book-document'
import { frameDocument, newNonce } from '@segnavia/frame/bridge'
import { parseDocument } from '@segnavia/html'
import { filledBook, type Renderer } from '@segnavia/render'
import { fixtureIds } from './build-book-fixture-ids.ts'
import { buildSlotDemo, buildSlotPdf } from './build-slot-demo.ts'

// Each name is a slot on its own path; `tight` and `long` share one drawn path.
const lines = [
  { key: 'top', value: 'ALEXANDRA HALL', d: 'M60 200A240 150 0 0 1 540 200', offset: '50%' },
  { key: 'bottom', value: 'Noah Kim', d: 'M60 230A240 100 0 0 0 540 230', offset: '50%' },
  { key: 'free', value: 'Wavy Avery To', d: 'M20 250C100 200 180 300 280 250', offset: '50%', transform: 'translate(0 170) scale(2 1)' },
  { key: 'hebrew', value: 'שָׁלוֹם בְּרָכָה', d: 'M60 600A240 130 0 0 1 540 600', offset: '50%' },
  { key: 'mixed', value: 'Ari אָרִי 2026', d: 'M60 680A240 70 0 0 1 540 680', offset: '50%' },
  { key: 'tight', value: 'Alexandria Montgomery', d: 'M200 730L400 730', offset: '50%', shape: 'short', lift: -30 },
  { key: 'long', value: 'Alexandria Cassiopeia Montgomery-Worthington', d: '', offset: '50%', shape: 'short' },
  // Paths that CSS scales and moves: each is twice as long as its data, and drawn at y = 775 and 805.
  { key: 'cssFit', value: 'Scaled Ames', d: 'M100 385L200 385', offset: '50%', style: 'scale:2;translate:0 5px' },
  { key: 'cssLong', value: 'Alexandria Montgomery-Worthington', d: 'M100 400L200 400', offset: '50%', style: 'scale:2;translate:0 5px' },
] as const

export const pathTypeKeys = lines.map((line) => line.key)

// Names centred by their ink: bare and pointed, with and without lamed, and mixed, on a top and a bottom arc.
export const inkNames = ['דוד בן ישראל', 'שָׁלוֹם', 'דָּוִד', 'שלום', 'Ari אָרִי Kim']
// Two shallow circles, over and under their centres, so how far ink lies from a path is its distance from the centre.
export const inkArcs = [
  { d: 'M40 200A1200 1200 0 0 1 760 200', centre: 1344.7, radius: 1200, outward: 1 },
  { d: 'M40 100A1200 1200 0 0 0 760 100', centre: -1044.7, radius: 1200, outward: -1 },
]

/** One arc per name and side, each name marked on its `textPath`; the face is the fixture's Noto Serif Hebrew. */
export function inkCenterHtml(font: string): string {
  const rows = inkArcs.flatMap(({ d }, arc) =>
    inkNames.map((name, index) => {
      const id = `ink-${String(arc)}-${String(index)}`
      const line = `<textPath href="#${id}" startOffset="50%" data-path-align="ink-center">${name}</textPath>`
      const drawn = `<path id="${id}" d="${d}" fill="none"/><text text-anchor="middle" dominant-baseline="central">${line}</text>`
      return `<svg width="800" height="300" style="display:block;font:96px Ink,serif;fill:#000">${drawn}</svg>`
    }),
  )
  const style = `@font-face{font-family:Ink;src:url(data:font/ttf;base64,${font})}body{margin:0;background:#fff}`
  return `<!doctype html><html><head><style>${style}</style></head><body>${rows.join('')}</body></html>`
}

function drawnLine(line: (typeof lines)[number]): string {
  const id = 'shape' in line ? line.shape : line.key
  const transform = 'transform' in line ? ` transform="${line.transform}"` : ''
  const style = 'style' in line ? ` style="${line.style}"` : ''
  const shape = line.d ? `<path id="${id}" d="${line.d}" fill="none" stroke="#c9c9c9"${transform}${style}/>` : ''
  const lift = 'lift' in line ? ` dy="${String(line.lift)}"` : ''
  const onPath = `<textPath href="#${id}" startOffset="${line.offset}" data-slot-value="${line.key}">Name</textPath>`
  return `${shape}<text${lift} text-anchor="middle" dominant-baseline="central">${onPath}</text>`
}

const declarations: SlotDeclarationInput[] = lines.map((line) => ({
  key: line.key,
  label: line.key,
  type: 'text',
  overflow: 'shrink',
  minSize: 18,
}))

export const pathTypePage: DocumentInput = {
  type: 'document',
  kind: 'page',
  size: { width: 600, height: 830 },
  data: { slots: declarations },
  children: [
    {
      type: 'page',
      body: {
        html: [
          '<!doctype html><html><body style="margin:0;background:#fff">',
          '<svg width="600" height="830" viewBox="0 0 600 830" style="display:block;font:32px serif;fill:#17324d">',
          ...lines.map(drawnLine),
          '</svg></body></html>',
        ].join(''),
      },
    },
  ],
}

export const pathTypeFill: Fill = {
  id: 'path-names',
  values: Object.fromEntries(lines.map((line) => [line.key, line.value])),
}

export interface PathTypeLine {
  text: string
  size: number
  href: string
  positions: [number, number][]
}

/** Runs inside the author document: where the browser put every character of every line. */
export function readPathTypeLines(): PathTypeLine[] {
  return Array.from(document.querySelectorAll('textPath'), (line) => ({
    text: line.textContent,
    size: Number.parseFloat(getComputedStyle(line).fontSize),
    href: line.getAttribute('href') ?? '',
    positions: Array.from({ length: line.getNumberOfChars() }, (_, index): [number, number] => {
      const point = line.getStartPositionOfChar(index)
      return [point.x, point.y]
    }),
  }))
}

function buildPathTypeDemo(site: string): void {
  writeFileSync(
    path.join(site, 'path-type.html'),
    `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}segnavia-page{display:block;width:600px}</style></head>
    <body><segnavia-page id="path-type"></segnavia-page><script type="module">
      import './segnavia.js'
      await customElements.whenDefined('segnavia-page')
      const element = document.getElementById('path-type')
      const report = ({ slots, lines }) => { window.pathTypeReport = slots; window.pathTypeSizes = lines }
      element.slots = { fill: ${JSON.stringify(pathTypeFill)}, report }
      element.page = ${JSON.stringify(pathTypePage)}
    </script></body></html>`,
  )
}

/** The server PDF of the same page, and the positions its print tab set, for the preview to be held to. */
async function buildPathTypePdf(renderer: Renderer, output: string, site: string): Promise<void> {
  let lines: PathTypeLine[] = []
  const pdf = await renderer.pagePdf(pathTypePage, {
    slots: { fill: pathTypeFill },
    beforeOutput: async (tab) => {
      for (const frame of tab.frames()) {
        const found = await frame.evaluate(readPathTypeLines)
        if (found.length) lines = found
      }
    },
  })
  await buildInkCenter(renderer, output, site)
  writeFileSync(path.join(output, 'path-type.pdf'), pdf)
  writeFileSync(path.join(site, 'path-type-print.json'), JSON.stringify(lines))
}

/** The marked names with no slot, so the server PDF holds only ink centring, and their baselines there. */
async function buildInkCenter(renderer: Renderer, output: string, site: string): Promise<void> {
  const font = readFileSync(path.join(import.meta.dirname, '../fixtures/hebrew-notice/NotoSerifHebrew-Regular.ttf')).toString('base64')
  const html = inkCenterHtml(font)
  writeFileSync(path.join(site, 'path-ink.html'), bookInkFrame(html))
  let printed: PathTypeLine[] = []
  const pdf = await renderer.pagePdf(
    { type: 'document', kind: 'page', size: { width: 800, height: 3000 }, children: [{ type: 'page', body: { html } }] },
    {
      beforeOutput: async (tab) => {
        printed = await tab.evaluate(readPathTypeLines)
      },
    },
  )
  writeFileSync(path.join(output, 'path-ink.pdf'), pdf)
  writeFileSync(path.join(site, 'path-ink-print.json'), JSON.stringify(printed))
}

/** The same document as a host previews it: in a sandboxed frame with the bridge. */
function bookInkFrame(html: string): string {
  return frameDocument(html, { scripts: 'refuse', nonce: newNonce() })
}

// A paginated book takes filled slots and composes copies of its source, so each
// page copy of a path shares its id with the source the composer keeps.
const bookLines = lines.filter((line) => 'shape' in line)

export const pathTypeBook: DocumentInput = {
  type: 'document',
  kind: 'book',
  metadata: { title: 'Path type book' },
  mode: 'paginated',
  settings: { lang: 'en' },
  page: { paper: 'a5', margin: { blockStart: 16, blockEnd: 16, inlineStart: 16, inlineEnd: 16 } },
  data: { slots: declarations.filter((slot) => bookLines.some((line) => line.key === slot.key)) },
  children: [
    {
      type: 'division',
      name: 'body',
      children: [
        {
          type: 'section',
          title: 'Path type',
          children: [
            {
              type: 'flow',
              html: [
                '<svg width="400" height="80" viewBox="100 680 400 80" style="display:block;font:32px serif;fill:#17324d">',
                ...bookLines.map(drawnLine),
                '</svg><p>A paragraph after the names.</p>',
              ].join(''),
            },
          ],
        },
      ],
    },
  ],
}

const bookFill: Fill = {
  id: 'path-book',
  values: Object.fromEntries(bookLines.map((line) => [line.key, line.value])),
}

async function buildPathTypeBook(renderer: Renderer, output: string, site: string): Promise<void> {
  const { value } = await filledBook(bookFromDocument(parseDocument(pathTypeBook, { newId: fixtureIds() })), { fill: bookFill })
  writeFileSync(
    path.join(site, 'path-type-book-frame.html'),
    bookValueDocument(value, { nonce: newNonce(), profile: PREFLIGHT_PRESETS.default }),
  )
  writeFileSync(
    path.join(site, 'path-type-book.html'),
    `<!doctype html><html><head><meta charset="utf-8"><style>iframe{inline-size:600px;block-size:800px;border:0}</style></head>
    <body><iframe sandbox="allow-scripts"></iframe><script>
      addEventListener('message', event => { if (event.data?.type === 'segnavia:slot-fit') window.pathTypeReport = event.data.slots })
      document.querySelector('iframe').src = 'path-type-book-frame.html'
    </script></body></html>`,
  )
  let printed: PathTypeLine[] = []
  let report: unknown
  const pdf = await renderer.bookPdf(pathTypeBook, {
    newId: fixtureIds(),
    slots: {
      fill: bookFill,
      report: (slots) => {
        report = slots
      },
    },
    beforeOutput: async (tab) => {
      for (const frame of tab.frames()) {
        const found = await frame.evaluate(readPathTypeLines)
        if (found.length) printed = found
      }
    },
  })
  writeFileSync(path.join(output, 'path-type-book.pdf'), pdf)
  writeFileSync(path.join(site, 'path-type-book-print.json'), JSON.stringify({ lines: printed, report }))
}

/** The demos of filled slots: cards with box slots, and names set on paths. */
export async function buildSlotDemos(site: string): Promise<void> {
  await buildSlotDemo(site)
  buildPathTypeDemo(site)
}

export async function buildSlotPdfs(renderer: Renderer, output: string, site: string): Promise<void> {
  await buildSlotPdf(renderer, output)
  await buildPathTypePdf(renderer, output, site)
  await buildPathTypeBook(renderer, output, site)
}
