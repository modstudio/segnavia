import { expect, test } from 'bun:test'
import type { AppFont, FontFace } from '@segnavia/format'
import { FontRefusedError, resolveFonts } from './page-fonts.ts'

test('a host face without a family refuses at the FontSource edge', async () => {
  const face: FontFace = { family: 'Body Serif', data: new Uint8Array([0]), format: 'truetype' }
  Reflect.deleteProperty(face, 'family')
  const font: AppFont = { family: 'Body Serif', faces: [face] }
  const failure: unknown = await resolveFonts({ body: { faces: [{}] } }, { source: { font: () => Promise.resolve(font) } }).catch(
    (error: unknown) => error,
  )

  expect(failure).toHaveProperty('name', FontRefusedError.name)
  expect(failure).toHaveProperty(
    'message',
    'fonts app font "body" face 0 does not have a non-empty family field; ' +
      'return a non-empty family for every face from FontSource to clear this refusal.',
  )
})
