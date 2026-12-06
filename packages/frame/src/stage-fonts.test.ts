import { expect, test } from 'bun:test'
import type { Deck, FontFailure } from '@segnavia/format'
import { resolvedStageFonts, stageFonts } from './stage-fonts.ts'

const missingFonts = { missing: { faces: [{ weight: 400 }] } }
const deckWithMissingFont = () => ({ style: { fonts: missingFonts } }) as unknown as Deck
const missingFailure: FontFailure = { font: 'missing', family: 'missing', weight: 400, reason: 'unsupplied' }

function fontFailures(host: EventTarget): FontFailure[][] {
  const received: FontFailure[][] = []
  host.addEventListener('fontfailure', (event) => received.push((event as CustomEvent<{ failures: FontFailure[] }>).detail.failures))
  return received
}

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

test('a rejected resolution is reused for its load and retried for the next load', async () => {
  const host = {}
  const first = deckWithMissingFont()
  const reloaded = deckWithMissingFont()
  let resolutions = 0
  const input = {
    source: {
      async font() {
        resolutions += 1
        throw new Error('font source unavailable')
      },
    },
  }
  let failed = 0
  const call = (deck: Deck) =>
    stageFonts(
      host,
      deck,
      input,
      undefined,
      () => true,
      () => {},
      () => {
        failed += 1
      },
    )

  expect(call(first)).toBeUndefined()
  await Bun.sleep(0)
  expect(call(first)).toBeDefined()
  expect(resolutions).toBe(1)
  expect(failed).toBe(1)

  expect(call(reloaded)).toBeUndefined()
  await Bun.sleep(0)
  expect(resolutions).toBe(2)
  expect(failed).toBe(2)
})

test('a rejected resolution that settles while not current is retried when current', async () => {
  const host = {}
  const deck = deckWithMissingFont()
  let resolutions = 0
  const input = {
    source: {
      async font() {
        resolutions += 1
        throw new Error('font source unavailable')
      },
    },
  }
  let current = false
  let failed = 0
  const call = () =>
    stageFonts(
      host,
      deck,
      input,
      undefined,
      () => current,
      () => {},
      () => {
        failed += 1
      },
    )

  expect(call()).toBeUndefined()
  await Bun.sleep(0)
  expect(failed).toBe(0)

  current = true
  expect(call()).toBeUndefined()
  await Bun.sleep(0)
  expect(resolutions).toBe(2)
  expect(failed).toBe(1)
})

test('a successful resolution that settles while not current reports its cached failures when current', async () => {
  const host = new EventTarget()
  const received = fontFailures(host)
  const deck = deckWithMissingFont()
  const input = { source: { font: async () => undefined } }
  let current = false
  const call = () =>
    resolvedStageFonts(
      host,
      deck,
      input,
      undefined,
      () => current,
      () => {},
      () => {},
    )

  expect(call()).toBeUndefined()
  await Bun.sleep(0)
  expect(received).toEqual([])

  current = true
  expect(call()).toBeDefined()
  expect(received).toEqual([[missingFailure]])
  expect(call()).toBeDefined()
  expect(received).toEqual([[missingFailure]])
})

test('an equal-font reload reports cached failures once for the new load', async () => {
  const host = new EventTarget()
  const received = fontFailures(host)
  const first = deckWithMissingFont()
  const reloaded = deckWithMissingFont()
  const input = { source: { font: async () => undefined } }
  const call = (deck: Deck) =>
    resolvedStageFonts(
      host,
      deck,
      input,
      undefined,
      () => true,
      () => {},
      () => {},
    )

  expect(call(first)).toBeUndefined()
  await Bun.sleep(0)
  expect(received).toEqual([[missingFailure]])
  received.length = 0

  expect(call(reloaded)).toBeDefined()
  expect(received).toEqual([[missingFailure]])
  expect(call(reloaded)).toBeDefined()
  expect(received).toEqual([[missingFailure]])
})
