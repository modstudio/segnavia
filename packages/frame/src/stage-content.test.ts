import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Deck } from '@segnavia/format'
import type { DeckController, ResolvedContent } from './controller.ts'
import { installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import type { ServedFrameDocument } from './frame-write.ts'
import { fitImage } from './image-fit.ts'
import { LAYOUT_FRAME_ATTRIBUTE } from './layout.ts'
import { shotContentForDevice, stageCanvas } from './stage-content.ts'

let restoreDocument = () => {}
beforeAll(() => {
  restoreDocument = installFramePoolTestDocument()
})
afterAll(() => restoreDocument())

const deck = Deck.parse({
  title: 'Stage frames',
  scripts: 'sandboxed',
  slides: [
    { id: 'html', content: { kind: 'html', html: '<p>HTML</p>' } },
    { id: 'url', content: { kind: 'url', src: 'hosted.html' } },
  ],
})
const controller = { url: (src: string) => `https://example.test/${src}` } as DeckController
const options = { css: '', csp: '', frameTitle: () => '', loaded: () => {}, folio: { number: 1, text: '1', printed: true } }

describe('stageCanvas', () => {
  test('selects a native device shot and leaves desktop as the fallback', () => {
    const shot = {
      kind: 'shot' as const,
      src: 'desktop.png',
      shot: {
        key: 'desktop',
        title: 'Desktop',
        description: null,
        tags: [],
        size: { width: 1280, height: 720 },
        scale: 1,
        dir: 'ltr' as const,
        annotations: [],
        capturedAt: 'now',
        meta: {},
        file: 'desktop.png',
        annotatedFile: null,
      },
      deviceShots: {
        phone: {
          src: 'phone.png',
          shot: {
            key: 'phone',
            title: 'Phone',
            description: null,
            tags: [],
            size: { width: 390, height: 844 },
            scale: 1,
            dir: 'ltr' as const,
            annotations: [],
            capturedAt: 'now',
            meta: {},
            file: 'phone.png',
            annotatedFile: null,
          },
        },
      },
    }
    expect(shotContentForDevice(shot, 'phone')).toMatchObject({ src: 'phone.png', shot: { title: 'Phone' } })
    expect(shotContentForDevice(shot, 'tablet')).toBe(shot)
    expect(shotContentForDevice(shot, 'desktop')).toBe(shot)
  })

  test('fits a missing device shot as a letterboxed desktop fallback', () => {
    const selected = Deck.parse({
      title: 'Fallback',
      slides: [
        {
          id: 'shot',
          content: {
            kind: 'shot',
            src: 'desktop.png',
            shot: {
              key: 'desktop',
              title: 'Desktop',
              file: 'desktop.png',
              size: { width: 1280, height: 720 },
              scale: 1,
              annotations: [],
              capturedAt: 'now',
            },
          },
        },
      ],
    })
    const slide = selected.slides[0]
    if (!slide || !('kind' in slide.content) || slide.content.kind !== 'shot') throw new Error('Expected a shot slide.')
    const fallback = shotContentForDevice(slide.content, 'phone')
    expect(fitImage({ width: 390, height: 844 }, fallback.shot.size, fallback.fit ?? selected.fit)).toEqual({
      scale: 0.3046875,
      x: 0,
      y: 312.3125,
      framed: false,
    })
  })
  test('serves an HTML slide through the controller seam', async () => {
    let received: ServedFrameDocument | undefined
    const servedController = {
      ...controller,
      serveFrame: (document: ServedFrameDocument) => {
        received = document
        return '/frames/slide'
      },
    } as DeckController
    const slide = deck.slides[0]
    if (!slide) throw new Error('Expected the HTML slide.')
    const canvas = stageCanvas(servedController, deck, slide, slide.content as ResolvedContent, {
      ...options,
      serveFrame: servedController.serveFrame,
    })
    await Promise.resolve()
    const iframe = canvas.querySelector('iframe')
    expect(received?.kind).toBe('slide')
    expect(iframe?.src).toBe('https://frames.example/frames/slide')
  })

  test('ignores the mounted about:blank load until the served document is written', async () => {
    let resolve!: (url: string) => void
    let loads = 0
    const slide = deck.slides[0]
    if (!slide) throw new Error('Expected the HTML slide.')
    const canvas = stageCanvas(controller, deck, slide, slide.content as ResolvedContent, {
      ...options,
      loaded: () => loads++,
      serveFrame: () => new Promise((done) => (resolve = done)),
    })
    const iframe = canvas.querySelector('iframe') as HTMLIFrameElement & { dispatch(name: string): void }
    iframe.dispatch('load')
    expect(loads).toBe(0)
    resolve('/frames/real')
    await Promise.resolve()
    iframe.dispatch('load')
    expect(loads).toBe(1)
  })

  test('permits forms only in frame-policy HTML documents', () => {
    const htmlSlide = deck.slides[0]
    const urlSlide = deck.slides[1]
    if (!htmlSlide || !urlSlide) throw new Error('Expected the HTML and URL test slides.')
    const html = stageCanvas(controller, deck, htmlSlide, htmlSlide.content as ResolvedContent, options)
    const url = stageCanvas(controller, deck, urlSlide, urlSlide.content as ResolvedContent, options)
    expect(html.querySelector('iframe')?.getAttribute('sandbox')).toBe('allow-scripts allow-forms')
    expect(url.querySelector('iframe')?.getAttribute('sandbox')).toBe('allow-scripts')
  })

  test('leaves forms out when the host refuses them', () => {
    const slide = deck.slides[0]
    if (!slide) throw new Error('Expected the HTML test slide.')
    const canvas = stageCanvas(controller, deck, slide, slide.content as ResolvedContent, { ...options, forms: 'refuse' })
    expect(canvas.querySelector('iframe')?.getAttribute('sandbox')).toBe('allow-scripts')
  })

  test('reports a style compile refusal without mounting a partial frame', () => {
    const refused = Deck.parse({
      ...deck,
      style: { textStyles: { body: { kind: 'paragraph', basedOn: 'missing' } } },
    })
    const slide = refused.slides[0]
    if (!slide) throw new Error('Expected the HTML slide.')
    const errors: Error[] = []
    const canvas = stageCanvas(controller, refused, slide, slide.content as ResolvedContent, {
      ...options,
      failed: (error) => errors.push(error),
    })
    expect(canvas.querySelector('iframe')).toBeNull()
    expect(errors[0]?.message).toContain('textStyles.body.basedOn')
  })

  test('reports a logo motif refusal without mounting a partial frame', () => {
    const refused = Deck.parse({
      ...deck,
      brandName: 'house',
      slides: [{ id: 'logo', content: { kind: 'html', html: '<div data-motif="segnavia:logo"></div>' } }],
    })
    const slide = refused.slides[0]
    if (!slide) throw new Error('Expected the logo slide.')
    const errors: Error[] = []
    const canvas = stageCanvas(controller, refused, slide, slide.content as ResolvedContent, {
      ...options,
      failed: (error) => errors.push(error),
    })
    expect(canvas.querySelector('iframe')).toBeNull()
    expect(errors[0]?.message).toContain('the logo of brand "house"')
  })

  test('reports an image load failure without exposing its resolved URL', () => {
    const selected = Deck.parse({
      title: 'Image',
      slides: [{ id: 'image', content: { kind: 'image', src: 'missing.png', alt: 'Missing' } }],
    })
    const slide = selected.slides[0]
    if (!slide) throw new Error('Expected the image slide.')
    const errors: Error[] = []
    const canvas = stageCanvas(controller, selected, slide, slide.content as ResolvedContent, {
      ...options,
      failed: (error) => errors.push(error),
    })

    ;(canvas.querySelector('img') as (HTMLImageElement & { dispatch(name: string): void }) | null)?.dispatch('error')

    expect(errors).toHaveLength(1)
    expect(errors[0]?.message).toBe('The image for slide "image" could not be loaded.')
  })

  test('a layout slide waits for the written document load and paints a refusal document when loading fails', async () => {
    const selected = Deck.parse({
      ...deck,
      slides: [{ id: 'layout', content: { kind: 'html', html: '<p data-segnavia-layout="unknown">Layout</p>' } }],
    })
    const slide = selected.slides[0]
    if (!slide) throw new Error('Expected the layout slide.')
    let loads = 0
    const errors: Error[] = []
    const canvas = stageCanvas(controller, selected, slide, slide.content as ResolvedContent, {
      ...options,
      loaded: () => loads++,
      failed: (error) => errors.push(error),
    })
    const iframe = canvas.querySelector('iframe') as (HTMLIFrameElement & { dispatch(name: string): void }) | null
    expect(iframe?.getAttribute(LAYOUT_FRAME_ATTRIBUTE)).toBe('')
    iframe?.dispatch('load')
    expect(loads).toBe(0)
    await Promise.resolve()
    await Promise.resolve()
    expect(errors[0]?.message).toContain('unknown')
    expect(iframe?.srcdoc).toContain('unknown')
    iframe?.dispatch('load')
    expect(loads).toBe(1)
  })
})
