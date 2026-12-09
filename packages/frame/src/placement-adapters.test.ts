import { expect, test } from 'bun:test'
import { Deck, Document, type DocumentInput, type Media } from '@segnavia/format'
import { placementPlaceholderSource, SoundPrintRefusedError } from '@segnavia/html'
import { boardItemFrom } from './board-resolutions.ts'
import { DeckController } from './controller.ts'
import { preparedDeckValuePrint } from './print.ts'
import { resolveDeckMedia, resolveMediaContent } from './print-document.ts'
import { slotAssetFrom } from './slot-render.ts'

const media: Media = { format: 'png', size: { width: 40, height: 20 } }
const src = 'data:image/png;base64,AA=='

test('slotAssetFrom maps an asset reference to a media placement', async () => {
  const calls: unknown[] = []
  const resolveAsset = slotAssetFrom(async (placement, context) => {
    calls.push({ placement, purpose: context.purpose, width: context.width })
    return { kind: 'media', media, src }
  })
  expect(await resolveAsset('logo', { signal: new AbortController().signal })).toBe(src)
  expect(calls).toEqual([{ placement: { kind: 'media', address: 'logo' }, purpose: 'screen', width: undefined }])
})

test('slotAssetFrom passes caller context and otherwise omits an unknown width', async () => {
  const contexts: unknown[] = []
  const resolver = async (_placement: unknown, context: unknown) => {
    contexts.push(context)
    return { kind: 'media' as const, media, src }
  }
  await slotAssetFrom(resolver)('default', { signal: new AbortController().signal })
  await slotAssetFrom(resolver, { purpose: 'print', width: 240 })('print', { signal: new AbortController().signal })
  expect(contexts).toEqual([
    { purpose: 'screen', signal: expect.any(AbortSignal) },
    { purpose: 'print', width: 240, signal: expect.any(AbortSignal) },
  ])
})

test('boardItemFrom maps fixed pages, refuses fluid pages, and passes through other assets', async () => {
  const fixedDocument = Document.parse({
    type: 'document',
    id: 'fixed-document',
    kind: 'page',
    size: { width: 320, height: 200 },
    settings: { scripts: 'refuse' },
    children: [{ type: 'page', id: 'fixed-page', body: { html: '<p data-segnavia-id="fixed-block">Fixed</p>' } }],
  })
  const fluid = { type: 'document', kind: 'page', children: [{ type: 'page', body: { html: '<p>Fluid</p>' } }] } satisfies DocumentInput
  const boardPage = { id: 'page', kind: 'page' as const, address: 'page', x: 0, y: 0, width: 120 }
  await expect(boardItemFrom(async () => ({ kind: 'page', page: fixedDocument }))(boardPage)).resolves.toEqual({
    kind: 'page',
    page: fixedDocument,
    size: { width: 320, height: 200 },
  })
  await expect(boardItemFrom(async () => ({ kind: 'page', page: fluid }))(boardPage)).rejects.toThrow('has no fixed size')
  const shot = { kind: 'shot' as const, src, width: 40, height: 20 }
  await expect(boardItemFrom(async () => shot)({ id: 'shot', kind: 'shot', address: 'shot', x: 0, y: 0, width: 120 })).resolves.toBe(shot)
})

test('boardItemFrom refuses an unsafe media source', async () => {
  const resolveItem = boardItemFrom(async () => ({ kind: 'media', media, src: 'https://example.com/image.png' }))
  await expect(resolveItem({ id: 'logo', kind: 'media', address: 'logo', x: 0, y: 0, width: 120 })).rejects.toThrow('could not be resolved')
})

test('boardItemFrom maps media answers to the unchanged board image answer', async () => {
  const calls: unknown[] = []
  const resolveItem = boardItemFrom(async (placement, context) => {
    calls.push({ placement, purpose: context.purpose, width: context.width })
    return { kind: 'media', media, src }
  })
  await expect(resolveItem({ id: 'logo', kind: 'media', address: 'logo', x: 0, y: 0, width: 120 })).resolves.toEqual({
    kind: 'image',
    src,
    width: 40,
    height: 20,
  })
  expect(calls).toEqual([{ placement: { kind: 'media', address: 'logo' }, purpose: 'screen', width: 120 }])
})

test('boardItemFrom keeps a resolved sound for its board face', async () => {
  const sound = { format: 'mp3' as const, durationMs: 1_000, title: { text: 'Theme' } }
  const resolved = { kind: 'sound' as const, sound, src: 'theme.mp3' }
  await expect(boardItemFrom(async () => resolved)({ id: 'theme', kind: 'sound', address: 'theme', x: 0, y: 0, width: 120 })).resolves.toBe(
    resolved,
  )
})

test('deck media content resolves through placements as existing image content', async () => {
  const controller = new DeckController({
    placements: { resolve: async () => ({ kind: 'media', media, src }) },
    hash: null,
    persist: false,
  })
  await controller.loadDeckValue({
    title: 'Placed',
    size: { width: 640, height: 360 },
    slides: [{ id: 'a', content: { media: { kind: 'media', address: 'logo' } } }],
  })
  expect(controller.state.content).toEqual({ kind: 'image', src, alt: '', fit: undefined })
  controller.destroy()
})

test('deck media resolution passes the established day to placements', async () => {
  const day = { date: '2026-11-14', zone: 'UTC', kind: 'fixed' as const }
  let received: unknown
  const deck = Deck.parse({
    title: 'Placed',
    size: { width: 640, height: 360 },
    slides: [{ id: 'a', content: { media: { kind: 'media', address: 'logo' } } }],
  })
  await resolveDeckMedia(
    deck,
    {
      resolve: async (_placement, context) => {
        received = context.day
        return undefined
      },
    },
    'print',
    new AbortController().signal,
    day,
  )
  expect(received).toEqual(day)
})

test('deck print resolution collects sound placements in slide order', async () => {
  const deck = Deck.parse({
    title: 'Placed sounds',
    size: { width: 640, height: 360 },
    slides: [
      { id: 'a', content: { media: { kind: 'sound', address: 'opening' } } },
      { id: 'b', content: { media: { kind: 'sound', address: 'closing' } } },
    ],
  })
  let calls = 0
  const work = resolveDeckMedia(
    deck,
    {
      resolve: async () => {
        calls++
        return undefined
      },
    },
    'print',
    new AbortController().signal,
  )
  try {
    await work
    throw new Error('expected sound print refusal')
  } catch (error) {
    expect(error).toBeInstanceOf(SoundPrintRefusedError)
    expect((error as SoundPrintRefusedError).placements).toEqual(['opening', 'closing'])
  }
  expect(calls).toBe(0)
})

test('declared deck sound refuses print without placements while screen keeps its placeholder', async () => {
  const content = { media: { kind: 'sound' as const, address: 'theme' } }
  await expect(resolveMediaContent(content, undefined, 'print', 640, new AbortController().signal)).rejects.toBeInstanceOf(
    SoundPrintRefusedError,
  )
  await expect(resolveMediaContent(content, undefined, 'screen', 640, new AbortController().signal)).resolves.toMatchObject({
    kind: 'image',
    src: placementPlaceholderSource(),
  })
})

test('deck media reports each unusable resolver answer and keeps the placeholder', async () => {
  const cases = [
    { reason: 'missing', resolve: async () => undefined },
    {
      reason: 'invalid',
      resolve: async () => ({
        kind: 'page' as const,
        page: { type: 'document' as const, kind: 'page' as const, children: [{ type: 'page' as const, body: { html: '<p>Page</p>' } }] },
      }),
    },
    { reason: 'refused-src', resolve: async () => ({ kind: 'media' as const, media, src: 'https://example.com/image.png' }) },
    {
      reason: 'failed',
      resolve: async () => {
        throw new Error('unavailable')
      },
    },
  ] as const
  for (const entry of cases) {
    const reports: Array<{ reason: string }> = []
    const controller = new DeckController({
      placements: { resolve: entry.resolve, report: (report) => reports.push(report) },
      hash: null,
      persist: false,
    })
    await controller.loadDeckValue({
      title: 'Placed',
      size: { width: 640, height: 360 },
      slides: [{ id: 'a', content: { media: { kind: 'media', address: 'logo' } } }],
    })
    expect(controller.state.content).toMatchObject({ kind: 'image', src: placementPlaceholderSource() })
    expect(reports).toEqual([expect.objectContaining({ reason: entry.reason })])
    controller.destroy()
  }
})

test('changing controller placements re-resolves the shown media slide', async () => {
  const first = 'data:image/png;base64,AA=='
  const second = 'data:image/png;base64,AQ=='
  const controller = new DeckController({
    placements: { resolve: async () => ({ kind: 'media', media, src: first }) },
    hash: null,
    persist: false,
  })
  await controller.loadDeckValue({
    title: 'Placed',
    size: { width: 640, height: 360 },
    slides: [{ id: 'a', content: { media: { kind: 'media', address: 'logo' } } }],
  })
  const shown = new Promise<void>((resolve) => controller.addEventListener('slide', () => resolve(), { once: true }))
  controller.placements = { resolve: async () => ({ kind: 'media', media, src: second }) }
  await shown
  expect(controller.state.content).toMatchObject({ kind: 'image', src: second })
  controller.destroy()
})

test('deck print preparation resolves media and uses the placeholder when no resolver is supplied', async () => {
  const deck = Deck.parse({
    title: 'Placed',
    size: { width: 640, height: 360 },
    slides: [{ id: 'a', content: { media: { kind: 'media' as const, address: 'logo' } } }],
  })
  const resolved = await preparedDeckValuePrint(deck, { placements: { resolve: async () => ({ kind: 'media', media, src }) } })
  expect(resolved.html).toContain(src)
  const missing = await preparedDeckValuePrint(deck, {})
  expect(missing.html).toContain(placementPlaceholderSource())
})
