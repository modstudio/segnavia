import { expect, test } from 'bun:test'
import { parseRenderCallOptions } from './render-call-options.ts'

test("bookPdf accepts chunks 'parts' and refuses chunks with slots at the option edge", () => {
  expect(parseRenderCallOptions('bookPdf', { chunks: 'parts' })).toMatchObject({ chunks: 'parts' })
  expect(() =>
    parseRenderCallOptions('bookPdf', {
      chunks: 'parts',
      slots: { fill: { id: 'host', values: { title: 'Filled' } } },
    }),
  ).toThrow('bookPdf options.chunks does not take slots; remove slots or chunks to clear this refusal')
})
