import { expect, test } from 'bun:test'
import type { AppFont, FontFace } from '@segnavia/format'
import { FontRefusedError, resolveFonts } from './page-fonts.ts'

async function resolveHostFont(font: AppFont): Promise<unknown> {
  return resolveFonts({ body: { faces: [{}] } }, { source: { font: () => Promise.resolve(font) } }).catch((error: unknown) => error)
}

test('a host app font without a family refuses at the FontSource edge', async () => {
  const font: AppFont = { family: 'Body Serif', faces: [] }
  Reflect.deleteProperty(font, 'family')
  const failure = await resolveHostFont(font)

  expect(failure).toHaveProperty('name', FontRefusedError.name)
  expect(failure).toHaveProperty(
    'message',
    'fonts app font "body" does not have a non-empty family field; ' + 'return a non-empty family from FontSource to clear this refusal.',
  )
})

test('a host app font without a faces array refuses at the FontSource edge', async () => {
  const font: AppFont = { family: 'Body Serif', faces: [] }
  Reflect.deleteProperty(font, 'faces')
  const failure = await resolveHostFont(font)

  expect(failure).toHaveProperty('name', FontRefusedError.name)
  expect(failure).toHaveProperty(
    'message',
    'fonts app font "body" does not have a faces array; return an array of faces from FontSource to clear this refusal.',
  )
})

test('a host face without a family refuses at the FontSource edge', async () => {
  const face: FontFace = { family: 'Body Serif', data: new Uint8Array([0]), format: 'truetype' }
  Reflect.deleteProperty(face, 'family')
  const font: AppFont = { family: 'Body Serif', faces: [face] }
  const failure = await resolveHostFont(font)

  expect(failure).toHaveProperty('name', FontRefusedError.name)
  expect(failure).toHaveProperty(
    'message',
    'fonts app font "body" face 0 does not have a non-empty family field; ' +
      'return a non-empty family for every face from FontSource to clear this refusal.',
  )
})

test('a non-object host face refuses at the FontSource edge', async () => {
  const font: AppFont = { family: 'Body Serif', faces: [] }
  Reflect.set(font.faces, 0, null)
  const failure = await resolveHostFont(font)

  expect(failure).toHaveProperty('name', FontRefusedError.name)
  expect(failure).toHaveProperty(
    'message',
    'fonts app font "body" face 0 does not have a non-empty family field; ' +
      'return a non-empty family for every face from FontSource to clear this refusal.',
  )
})
