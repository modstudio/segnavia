import { expect, test } from 'bun:test'
import { type Brand, type BrandSource, deckFromDocument, deckFromSlides } from '@segnavia/format'
import { parseDocument, resolveEdition } from '@segnavia/html'
import { comparableContent } from './content-value.ts'
import { DeckController } from './controller.ts'
import { deckPreservesNotes, isInternalDeck, parseDeckLoad, preserveNotesForLoad, resolveDeckLoad } from './deck-load-origin.ts'

const input = () => ({ title: 'T', slides: [{ id: 'a', content: { kind: 'html' as const, html: '' } }] })
const documentInput = () => ({
  type: 'document' as const,
  kind: 'deck' as const,
  title: 'T',
  children: [{ type: 'slide' as const, id: 'a', content: { kind: 'html' as const, html: '' } }],
})

test('internal load provenance belongs only to the marked parsed deck', () => {
  const internalInput = input()
  const hostInput = documentInput()

  const hostDeck = parseDeckLoad(hostInput)
  const internalDeck = parseDeckLoad(internalInput, undefined, true)

  expect(isInternalDeck(hostDeck)).toBe(false)
  expect(isInternalDeck(internalDeck)).toBe(true)
})

test('a failed internal parse leaves no provenance on its input', () => {
  const deckInput: Record<string, unknown> = {}
  expect(() => parseDeckLoad(deckInput, undefined, true)).toThrow()
  Object.assign(deckInput, input())

  expect(isInternalDeck(parseDeckLoad(documentInput()))).toBe(false)
})

test('notes preservation is scoped to the guarded load promise', () => {
  const guarded = Promise.resolve()
  preserveNotesForLoad(guarded, 'a')

  expect(deckPreservesNotes(parseDeckLoad(input(), guarded, true), 'a')).toBe(true)
  expect(deckPreservesNotes(parseDeckLoad(documentInput()), 'a')).toBe(false)
})

test('resolved document loads use the shared provenance record', async () => {
  const guarded = Promise.resolve()
  preserveNotesForLoad(guarded, 'a')
  const deck = await resolveDeckLoad(documentInput(), undefined, new AbortController().signal, guarded)

  expect(deckPreservesNotes(deck, 'a')).toBe(true)
  expect(isInternalDeck(deck)).toBe(false)
})

const editionDocument = () => ({
  ...documentInput(),
  conditions: [{ type: 'condition' as const, name: 'teacher' }],
  editions: [
    { type: 'edition' as const, name: 'student', conditions: [] },
    { type: 'edition' as const, name: 'teacher', conditions: ['teacher'] },
  ],
  defaultEdition: 'student',
  children: [
    {
      type: 'slide' as const,
      id: 'a',
      content: {
        kind: 'html' as const,
        html: '<p data-segnavia-id="question">Question<span data-segnavia-id="answer" data-segnavia-condition="teacher"> Answer</span></p>',
      },
    },
  ],
})

test('frame deck loading resolves the same document edition as the render edge', async () => {
  const input = editionDocument()
  const expected = deckFromDocument(resolveEdition(parseDocument(input), 'teacher'))
  const actual = await resolveDeckLoad(input, undefined, new AbortController().signal, undefined, false, 'teacher')

  expect(actual).toEqual(expected)
  expect(JSON.stringify(actual)).toContain('Answer')
})

test('changing a controller edition re-resolves its retained document and reports an unknown edition', async () => {
  const controller = new DeckController({ hash: null, edition: 'student' })
  await controller.load(editionDocument())
  expect(JSON.stringify(controller.state.deck)).not.toContain('Answer')

  const changed = new Promise<void>((resolve) => {
    const listen = () => {
      if (!JSON.stringify(controller.state.deck).includes('Answer')) return
      controller.removeEventListener('change', listen)
      resolve()
    }
    controller.addEventListener('change', listen)
  })
  controller.edition = 'teacher'
  await changed
  expect(JSON.stringify(controller.state.deck)).toContain('Answer')

  const refused = new Promise<ErrorEvent>((resolve) =>
    controller.addEventListener('error', (event) => resolve(event as ErrorEvent), { once: true }),
  )
  controller.edition = 'missing'
  expect((await refused).error.message).toContain('requested edition "missing" is unknown')
})

test('changing an edition replays the retained watched seed', async () => {
  const controller = new DeckController({ hash: null, edition: 'student' })
  await controller.load(editionDocument(), { watched: [{ slideId: 'a', reached: true, watchedThrough: true }] })
  expect(controller.state.watched.complete).toBe(true)

  const changed = new Promise<void>((resolve) => controller.addEventListener('change', () => resolve(), { once: true }))
  controller.edition = 'teacher'
  await changed

  expect(controller.state.watched.complete).toBe(true)
})

test('host deck inputs are never mutated for load provenance', async () => {
  const frozen = Object.freeze(input())
  const deletionRefusing = new Proxy(input(), {
    deleteProperty: () => false,
  })
  const oldInternalKey = Symbol.for('@segnavia/frame/internal-deck-input')
  const forged = Object.defineProperty(input(), oldInternalKey, { value: true })

  const controller = new DeckController({ hash: null })
  await expect(controller.loadDeckValue(frozen)).resolves.toBeUndefined()
  await expect(controller.loadDeckValue(deletionRefusing)).resolves.toBeUndefined()
  expect(() => parseDeckLoad(forged)).toThrow()
})

test('a host deck load refuses another document kind and names the accepted kind', () => {
  expect(() =>
    parseDeckLoad({
      type: 'document',
      kind: 'book',
      title: 'Book',
      mode: 'continuous',
      children: [{ type: 'flow', title: 'Body', html: '' }],
    }),
  ).toThrow('document kind book is not accepted here; use kind deck to clear this refusal')
})

test('loading the same rooted Document keeps comparable content equal for every slide', () => {
  const host = { ...documentInput(), id: 'deck' }
  const firstChild = host.children[0]
  if (!firstChild) throw new Error('the fixture needs a slide')
  firstChild.content.html = '<h1>Same</h1>'
  host.children.push({ type: 'slide', id: 'b', content: { kind: 'html', html: '<p>Second</p>' } })
  const first = parseDeckLoad(host)
  const second = parseDeckLoad(host)
  const values = (deck: typeof first) =>
    deck.slides.map((slide) => {
      if (!('kind' in slide.content) || slide.content.kind !== 'html') throw new Error('the fixture needs HTML slides')
      return comparableContent(slide.content, (path) => path, deck.scripts, '', '')
    })

  expect(
    first.slides.every(
      (slide) => 'kind' in slide.content && slide.content.kind === 'html' && slide.content.html.includes('data-segnavia-id'),
    ),
  ).toBe(true)
  expect(values(first)).toEqual(values(second))
})

test('deckFromSlides with a root id loads with stable minted block ids', () => {
  const rows = [{ id: 'a', kind: 'html' as const, html: '<p>Minted</p>' }]
  const first = parseDeckLoad(deckFromSlides(rows, { title: 'T', id: 'deck-1' }))
  const second = parseDeckLoad(deckFromSlides(rows, { title: 'T', id: 'deck-1' }))

  expect(second).toEqual(first)
  const content = first.slides[0]?.content
  if (!content || !('kind' in content) || content.kind !== 'html') throw new Error('the fixture needs an HTML slide')
  expect(content.html).toContain('data-segnavia-id')
})

test('rooted Document loads are stable through parsing and brand resolution and keep existing block ids', async () => {
  const host = {
    ...documentInput(),
    id: 'deck',
    children: [
      {
        type: 'slide' as const,
        id: 'a',
        content: { kind: 'html' as const, html: '<p>Minted</p><p data-segnavia-id="kept">Kept</p>' },
      },
    ],
  }

  const parsedFirst = parseDeckLoad(host)
  const parsedSecond = parseDeckLoad(host)
  const resolvedFirst = await resolveDeckLoad(host, undefined, new AbortController().signal)
  const resolvedSecond = await resolveDeckLoad(host, undefined, new AbortController().signal)

  expect(parsedSecond).toEqual(parsedFirst)
  expect(resolvedSecond).toEqual(resolvedFirst)
  expect(parsedFirst.slides[0]?.content).toEqual(resolvedFirst.slides[0]?.content)
  const content = parsedFirst.slides[0]?.content
  if (!content || !('kind' in content) || content.kind !== 'html') throw new Error('the fixture needs an HTML slide')
  expect(content.html).toContain('data-segnavia-id="kept"')
})

test('a Document without a root id still loads with random block ids', () => {
  const host = documentInput()
  const child = host.children[0]
  if (!child) throw new Error('the fixture needs a slide')
  child.content.html = '<p>Random</p>'

  const first = parseDeckLoad(host)
  const second = parseDeckLoad(host)

  expect(first.slides[0]?.content).not.toEqual(second.slides[0]?.content)
})

test('controller resolves a named brand before the first slide', async () => {
  const source: BrandSource = {
    brand: async (name): Promise<Brand | undefined> => (name === 'house' ? { tokens: { colors: { ink: '#123456' } } } : undefined),
  }
  const controller = new DeckController({
    hash: null,
    brands: { source },
  })
  await controller.load({ ...documentInput(), brand: 'house' })
  expect(controller.state.deck?.brand).toEqual({ tokens: { colors: { ink: '#123456' } } })
})

test.each([
  [undefined, /without a BrandSource/],
  [{ source: { brand: async (): Promise<Brand | undefined> => undefined } }, /unknown to the BrandSource/],
  [{ source: { brand: async (): Promise<Brand | undefined> => ({ stray: true }) as never } }, /invalid style sheet.*stray/],
] as const)('controller reports brand refusal %#', async (brands, message) => {
  const controller = new DeckController({ hash: null, brands })
  await expect(controller.load({ ...documentInput(), brand: 'house' })).rejects.toThrow(message)
})

test('the latest overlapping branded load is the only deck that commits', async () => {
  let resolveFirst!: (brand: Brand) => void
  let firstSignal: AbortSignal | undefined
  const firstBrand = new Promise<Brand>((resolve) => {
    resolveFirst = resolve
  })
  const source: BrandSource = {
    brand: async (name, { signal }) => {
      if (name === 'first') {
        firstSignal = signal
        return firstBrand
      }
      return { css: '.second{color:blue}' }
    },
  }
  const controller = new DeckController({ hash: null, brands: { source } })
  const first = controller.load({ ...documentInput(), title: 'First', brand: 'first' })
  await Promise.resolve()
  const second = controller.load({ ...documentInput(), title: 'Second', brand: 'second' })

  await second
  resolveFirst({ css: '.first{color:red}' })
  await expect(first).resolves.toBeUndefined()

  expect(firstSignal?.aborted).toBe(true)
  expect(controller.state.deck?.title).toBe('Second')
})
