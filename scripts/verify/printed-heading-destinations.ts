import type { DocumentInput } from '@segnavia/format'
import type { Renderer } from '@segnavia/render'
import { PDFDocument } from 'pdf-lib'
import { pdfOutlineItems } from './book-pdf-readback.ts'

type Check = (what: string, ok: boolean, detail?: string) => void

const document: DocumentInput = {
  type: 'document',
  kind: 'printed',
  settings: { lang: 'en' },
  style: {
    css: 'body{font:12pt/18px serif}article{box-sizing:border-box;height:188mm;border:1.2mm solid;padding:5mm}h1,p{margin:0}',
  },
  print: { paper: 'letter', orientation: 'landscape' },
  limits: { pages: 1 },
  parentPages: [
    {
      type: 'parentPage',
      name: 'body',
      geometry: { margin: { blockStart: 12, blockEnd: 12, inlineStart: 12, inlineEnd: 12 } },
    },
  ],
  parentRules: [{ parent: 'body' }],
  children: [
    {
      type: 'page',
      body: {
        html: '<article><h1>Completion</h1><p>This neutral certificate fixture ends close to the printable area.</p></article>',
      },
    },
  ],
}

export async function verifyPrintedHeadingDestinations(renderer: Renderer, check: Check): Promise<void> {
  const pdf = await PDFDocument.load(await renderer.pagePdf(document, { effects: false }))
  const outline = pdfOutlineItems(pdf)
  check(
    'a printed heading near the flow end composes one paper and keeps its outline destination',
    pdf.getPageCount() === 1 && outline.some((item) => item.title === 'Completion' && item.page === 1),
    `pages=${pdf.getPageCount()}, outline=${JSON.stringify(outline)}`,
  )
}
