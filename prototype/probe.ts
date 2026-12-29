// After bun run build, run bun prototype/probe.ts from the repository root.
import { openRenderer } from '@segnavia/render'
import { chromiumPath } from '../scripts/chromium-path.ts'
import { authorColumnDocument } from '../scripts/verify/book-window-placement-author-columns.ts'

const types = ['action', 'do', 'thought']
const directions = types.map((type) => {
  const lines = Array.from({ length: 40 }, (_, index) => `${type}-${String(index + 1).padStart(2, '0')}`)
  return `<p data-segnavia-role="direction" data-segnavia-type="${type}">${lines.join('<br>')}</p>`
})

const { document: book } = authorColumnDocument({ scale: false, hebrew: false, direct: true })
book.metadata = { title: 'Direction columns' }
book.style = { css: 'p{margin:0;font:16px/30px Arial;orphans:1;widows:1}' }
book.children = [{
  type: 'division',
  name: 'body',
  children: [{
    type: 'section',
    title: 'Directions',
    children: [{ type: 'flow', html: `<section data-columns="3">${directions.join('')}</section>` }],
  }],
}]

// Letter minus two 18 mm margins gives about 920 CSS px, or 30 full lines.
const expected = [
  'Each range is inclusive, top to bottom. Each label must appear exactly once.',
  'Page 1: left action-01 to action-30, middle do-01 to do-30, right thought-01 to thought-30.',
  'Page 2: left action-31 to action-40, middle do-31 to do-40, right thought-31 to thought-40.',
]
await Bun.write(`${import.meta.dir}/expected.txt`, expected.join('\n') + '\n')
const renderer = await openRenderer({ executablePath: chromiumPath() })
try {
  await Bun.write(`${import.meta.dir}/probe.pdf`, await renderer.bookPdf(book, { effects: false }))
} finally {
  await renderer.close()
}
