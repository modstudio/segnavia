import { expect, test } from 'bun:test'
import { parseRenderCallOptions } from './render-call-options.ts'

test('requires merge metadata', () => {
  expect(() => parseRenderCallOptions('mergePdfs', {} as never)).toThrow('mergePdfs metadata is required')
})

test.each([
  [
    { metadata: { title: 'Merged' }, boundMs: -1 },
    'mergePdfs boundMs needs to be a non-negative finite number; pass a valid boundMs to clear this refusal.',
  ],
  [
    { metadata: { title: 'Merged' }, skipRefused: 'yes' },
    'mergePdfs skipRefused needs to be a boolean; pass true, false, or omit it to clear this refusal.',
  ],
  [{ metadata: { title: 'Merged' }, extra: true }, 'mergePdfs options.extra: unknown option "extra"; remove it to clear this refusal'],
] as const)('keeps the mergePdfs option refusal for %#', (options, message) => {
  expect(() => parseRenderCallOptions('mergePdfs', options as never)).toThrow(message)
})
