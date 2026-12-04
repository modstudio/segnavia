import { expect, test } from 'bun:test'
import type { Deck } from '@segnavia/format'
import { stageFonts } from './stage-fonts.ts'

test('a reload whose deck has equal fonts reuses the resolved fonts without resolving again', async () => {
  const host = {}
  const input = { source: { font: async () => undefined } }
  const fonts = { body: { family: 'Body' } }
  const first = { style: { fonts } } as unknown as Deck
  const reloaded = { style: { fonts: { body: { family: 'Body' } } } } as unknown as Deck
  let ready = 0
  const call = (deck: Deck) =>
    stageFonts(
      host,
      deck,
      input,
      undefined,
      () => true,
      () => {
        ready += 1
      },
      () => {},
    )

  expect(call(first)).toBeUndefined()
  await Bun.sleep(0)
  expect(ready).toBe(1)

  const resolved = call(reloaded)
  await Bun.sleep(0)
  expect(resolved).toBeDefined()
  expect(ready).toBe(1)
})

test('a reload whose fonts differ resolves the new fonts', async () => {
  const host = {}
  let resolutions = 0
  const input = {
    source: {
      async font() {
        resolutions += 1
        return undefined
      },
    },
  }
  let ready = 0
  const call = (family: string) =>
    stageFonts(
      host,
      { style: { fonts: { body: { family } } } } as unknown as Deck,
      input,
      undefined,
      () => true,
      () => {
        ready += 1
      },
      () => {},
    )

  expect(call('Body')).toBeUndefined()
  await Bun.sleep(0)
  ready = 0
  expect(call('Display')).toBeUndefined()
  await Bun.sleep(0)

  expect(resolutions).toBe(2)
  expect(ready).toBe(1)
})

test('a settled resolution is reused after the stage is current again', async () => {
  const host = {}
  const origins: [] = []
  let resolutions = 0
  const input = {
    source: {
      async font() {
        resolutions += 1
        return undefined
      },
    },
  }
  const deck = (fonts: { body: { family: string } }) => ({ style: { fonts } }) as unknown as Deck
  let current = false
  let ready = 0
  const call = (value: Deck) =>
    stageFonts(
      host,
      value,
      input,
      origins,
      () => current,
      () => {
        ready += 1
      },
      () => {},
    )

  expect(call(deck({ body: { family: 'Body' } }))).toBeUndefined()
  await Bun.sleep(0)
  expect(ready).toBe(0)

  current = true
  expect(call(deck({ body: { family: 'Body' } }))).toBeDefined()
  expect(resolutions).toBe(1)
  expect(ready).toBe(0)
})
