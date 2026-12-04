import { expect, test } from 'bun:test'
import { Deck, PublishedShot, type Shot } from '@segnavia/format'
import { assertPublishedShotAnnotations, resolvedPublishedShot } from './controller-options.ts'
import { resolveFreshContent } from './controller-resolution.ts'

test('a hosted url slide with cues requires a bridged resolution', async () => {
  const slide = Deck.parse({
    title: 'T',
    slides: [
      {
        id: 'served',
        content: { kind: 'url', src: 'served.html', annotationCount: 1 },
        narration: {
          text: 'choose it',
          words: [
            { text: 'choose', startMs: 0, endMs: 100 },
            { text: 'it', startMs: 100, endMs: 200 },
          ],
          durationMs: 200,
          audio: null,
          live: false,
          cues: [{ word: 0, annotation: 0 }],
        },
      },
    ],
  }).slides[0]
  if (!slide) throw new Error('The test slide did not parse.')
  const resolve = (bridge: boolean) =>
    resolveFreshContent(
      slide,
      0,
      () => ({ kind: 'url', src: 'served.html', ...(bridge ? { bridge: true as const } : {}) }),
      (path) => path,
      new Map(),
      undefined,
      1280,
      new AbortController().signal,
    )
  await expect(resolve(false)).rejects.toThrow('Resolve it with bridge: true')
  await expect(resolve(true)).resolves.toMatchObject({ bridge: true })
})

const shot = (key: string, annotations = 0): Shot => ({
  key,
  title: key,
  description: null,
  tags: [],
  file: `${key}.png`,
  annotatedFile: null,
  size: { width: 100, height: 100 },
  scale: 1,
  dir: 'ltr',
  annotations: Array.from({ length: annotations }, () => ({ ring: null, badge: null, arrow: null })),
  capturedAt: 'now',
  meta: {},
})

test('a published shot resolves device sources and refuses mismatched annotation counts', () => {
  const slide = Deck.parse({ title: 'Reference', slides: [{ id: 'ref', content: { kind: 'shot-ref', href: 'published.json' } }] }).slides[0]
  if (!slide || !('kind' in slide.content) || slide.content.kind !== 'shot-ref') throw new Error('The shot reference did not parse.')
  const published = PublishedShot.parse({
    src: 'desktop.png',
    shot: shot('desktop', 1),
    deviceShots: { phone: { src: 'phone.png', shot: shot('phone', 1) } },
  })
  assertPublishedShotAnnotations(slide, published)
  expect(resolvedPublishedShot('https://example.test/shots/published.json', published, slide.content)).toMatchObject({
    src: 'https://example.test/shots/desktop.png',
    deviceShots: { phone: { src: 'https://example.test/shots/phone.png' } },
  })
  const mismatched = PublishedShot.parse({ ...published, deviceShots: { phone: { src: 'phone.png', shot: shot('phone', 0) } } })
  expect(() => assertPublishedShotAnnotations(slide, mismatched)).toThrow('Slide "ref" device phone has 0 annotations')
})
