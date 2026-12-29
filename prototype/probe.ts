import { strict as assert } from 'node:assert'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DocumentInput } from '@segnavia/format'
import { openRenderer } from '@segnavia/render'
import { compact, pagesText } from '../scripts/verify/book-text.ts'

const title = 'Kadesh'
const book: DocumentInput = {
  type: 'document',
  kind: 'book',
  metadata: { title: 'Heading probe' },
  mode: 'paginated',
  settings: { lang: 'en', dir: 'ltr' },
  page: { paper: 'a5', margin: { blockStart: 14, blockEnd: 14, inlineStart: 14, inlineEnd: 14 } },
  children: [
    { type: 'division', name: 'front', children: [{ type: 'contents', id: 'toc', title: 'Contents' }] },
    {
      type: 'division',
      name: 'body',
      children: [
        {
          type: 'section',
          id: 'siman',
          title,
          children: [{
            type: 'flow',
            html: `<h1 class="opener">${title}</h1><p>Opening</p><p style="break-before:page">Continuation</p>`,
          }],
        },
      ],
    },
  ],
}

// Keep the heading in flow and paint an opaque artwork sample over its text.
const css = `
  h1.opener { position: relative; margin: 0; font: bold 24px/48px serif; }
  h1.opener::after {
    content: ""; position: absolute; inset: 0;
    background: linear-gradient(90deg, navy, teal);
  }
`
const renderer = await openRenderer({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const file = join(mkdtempSync(join(tmpdir(), 'siman-')), 'probe.pdf')
  await Bun.write(file, await renderer.bookPdf(book, { css, newId: () => crypto.randomUUID() }))
  console.log(file)
  const pages = pagesText(file)
  pages.forEach((page, index) => console.log(`Page ${index + 1}\n${page}`))
  for (const marker of ['Contents', 'Opening', 'Continuation']) {
    const page = pages.find((text) => text.includes(marker))
    assert.ok(page, `Missing ${marker} page`)
    assert.ok(compact(page).includes(title), `Missing ${title} on ${marker} page`)
  }
} finally {
  await renderer.close()
}
