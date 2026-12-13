import { expect, test } from 'bun:test'
import type { DocumentInput } from '@segnavia/format'
import { prepareRenderedPage } from './page-document.ts'
import { refusePagePdfPageList } from './page-pdf-operation.ts'
import { preparePagesPdfInputs } from './pages-pdf-inputs.ts'
import { parseRenderCallOptions } from './render-call-options.ts'

const page: DocumentInput = {
  type: 'document',
  kind: 'page',
  children: [{ type: 'page', body: { html: '<p>Plain</p>' } }],
}
const pageList = { version: 1 as const, pages: [{ first: 'word-1', last: 'word-2' }] }
const signal = new AbortController().signal

test('pagePdf refuses pageList on a page without printedPages', async () => {
  const prepared = await prepareRenderedPage(page, parseRenderCallOptions('pagePdf', {}), undefined, signal)
  expect(() => {
    refusePagePdfPageList(prepared.page, pageList)
  }).toThrow('pageList applies only to a page with printedPages; remove pageList or add printedPages')
})

test('pagesPdf refuses an input pageList on a page without printedPages', async () => {
  const options = parseRenderCallOptions('pagesPdf', {})
  const prepared = await preparePagesPdfInputs([{ page, pageList }], options, signal)
  expect(prepared.refused[0]?.error.message).toContain(
    'pageList applies only to a page with printedPages; remove pageList or add printedPages',
  )
})
