import { describe, expect, test } from 'bun:test'
import { Document, deckFromDocument, deckFromSlides, type Narration, type Shot, SlideContent } from './index.ts'

const shot: Shot = {
  key: 'cover',
  title: 'Cover',
  description: null,
  tags: [],
  file: 'cover.png',
  annotatedFile: null,
  size: { width: 1280, height: 720 },
  scale: 1,
  dir: 'ltr',
  annotations: [],
  capturedAt: 'now',
  meta: {},
}

const narration: Narration = {
  text: 'Hello',
  words: [{ text: 'Hello', startMs: 0, endMs: 500 }],
  durationMs: 500,
  audio: null,
  live: false,
  cues: [],
}

describe('deckFromSlides', () => {
  test('uses a supplied root id and otherwise keeps minting one per document', () => {
    const rows = [{ id: 'intro', kind: 'html' as const, html: '<h1>Hello</h1>' }]
    const firstGenerated = deckFromSlides(rows, { title: 'Generated' }).id
    const secondGenerated = deckFromSlides(rows, { title: 'Generated' }).id

    expect(deckFromSlides(rows, { title: 'Rooted', id: 'deck-1' })).toHaveProperty('id', 'deck-1')
    expect(firstGenerated).toBeString()
    expect(firstGenerated).not.toBe('')
    expect(secondGenerated).not.toBe(firstGenerated)
  })

  test('maps HTML and shot rows and carries deck options', () => {
    const deck = deckFromSlides(
      [
        { id: 'intro', kind: 'html', html: '<h1>Hello</h1>', notes: 'Private', narration, beforeMs: 100, afterMs: 200, printAtMs: 250 },
        { id: 'cover', kind: 'shot', src: 'cover.png', shot, holdMs: 900 },
      ],
      {
        title: 'Talk',
        size: { width: 1920, height: 1080 },
        layout: 'responsive',
        settings: { scripts: 'sandboxed', dir: 'rtl', lang: 'he' },
        playback: 'continuous',
        captions: 'viewer',
      },
    )

    expect(deck.children[0]).toEqual({
      type: 'slide',
      id: 'intro',
      content: { kind: 'html', html: '<h1>Hello</h1>' },
      notes: 'Private',
      narration,
      beforeMs: 100,
      afterMs: 200,
      printAtMs: 250,
    })
    expect(deck.children[1]).toMatchObject({ type: 'slide', content: { kind: 'shot', src: 'cover.png', shot } })
    expect(deck).toMatchObject({
      title: 'Talk',
      size: { width: 1920, height: 1080 },
      layout: 'responsive',
      settings: { scripts: 'sandboxed', dir: 'rtl', lang: 'he' },
      playback: 'continuous',
      captions: 'viewer',
    })
  })

  test('carries optional device shots into shot content', () => {
    const deviceShots = {
      tablet: { src: 'cover-tablet.png', shot: { ...shot, key: 'cover-tablet', file: 'cover-tablet.png' } },
      phone: { src: 'cover-phone.png', shot: { ...shot, key: 'cover-phone', file: 'cover-phone.png' } },
    }
    const deck = deckFromSlides(
      [
        { id: 'with-devices', kind: 'shot', src: 'cover.png', shot, deviceShots },
        { id: 'without-devices', kind: 'shot', src: 'cover.png', shot },
      ],
      { title: 'Responsive shots' },
    )

    expect(deck.children[0]).toHaveProperty('content.deviceShots', deviceShots)
    expect(deck.children[1]).not.toHaveProperty('content.deviceShots')
  })

  test('carries every optional shot content key', () => {
    const deviceShots = {
      tablet: { src: 'cover-tablet.png', shot: { ...shot, key: 'cover-tablet', file: 'cover-tablet.png' } },
      phone: { src: 'cover-phone.png', shot: { ...shot, key: 'cover-phone', file: 'cover-phone.png' } },
    }
    const optionalValues = { deviceShots, fit: 'cover', frame: true } as const
    const directContent = SlideContent.options[0]
    const shotContent = directContent.options.find((option) => option.shape.kind.value === 'shot')
    if (!shotContent) throw new Error('the slide content schema needs a shot variant')
    const optionalKeys = Object.entries(shotContent.shape)
      .filter(([, schema]) => schema.isOptional())
      .map(([key]) => key)

    expect(optionalKeys.sort()).toEqual(Object.keys(optionalValues).sort())
    const deck = deckFromSlides([{ id: 'cover', kind: 'shot', src: 'cover.png', shot, ...optionalValues }], {
      title: 'Optional shot content',
    })
    for (const key of optionalKeys)
      expect(deck.children[0]).toHaveProperty(`content.${key}`, optionalValues[key as keyof typeof optionalValues])
  })

  test('can omit notes for a public projection', () => {
    const deck = deckFromSlides([{ id: 'intro', kind: 'html', html: '', notes: 'Private' }], { title: 'Public', omitNotes: true })
    expect(deck.children[0]).not.toHaveProperty('notes')
  })

  test('keeps a slide title and omits it when absent', () => {
    const document = deckFromSlides(
      [
        { id: 'intro', title: 'Introduction', kind: 'html', html: '<h1>Hello</h1>' },
        { id: 'cover', kind: 'shot', src: 'cover.png', shot },
      ],
      { title: 'Talk' },
    )

    expect(document.children[0]).toHaveProperty('title', 'Introduction')
    expect(document.children[1]).not.toHaveProperty('title')
    expect(deckFromDocument(document).slides[0]).toHaveProperty('title', 'Introduction')
    expect(deckFromDocument(document).slides[1]).not.toHaveProperty('title')
  })

  test('renders a style like the same directly parsed document', () => {
    const style = {
      tokens: { colors: { accent: '#663399' } },
      css: ':where(h1){color:var(--segnavia-color-accent)}',
    }
    const fromSlides = deckFromSlides([{ id: 'intro', kind: 'html', html: '<h1>Hello</h1>' }], { title: 'Styled', style })
    const direct = Document.parse({
      type: 'document',
      kind: 'deck',
      title: 'Styled',
      style,
      children: [{ type: 'slide', id: 'intro', content: { kind: 'html', html: '<h1>Hello</h1>' } }],
    })

    expect(deckFromDocument(fromSlides)).toEqual(deckFromDocument(direct))
  })

  test('passes narration, shot and timing validation through Deck', () => {
    expect(() => deckFromSlides([{ id: 'intro', kind: 'html', html: '', holdMs: 1, narration }], { title: 'Bad' })).toThrow()
    expect(() =>
      deckFromSlides([{ id: 'intro', kind: 'shot', src: 'cover.png', shot: { ...shot, key: 'not valid' } }], { title: 'Bad' }),
    ).toThrow()
    expect(() => deckFromSlides([{ id: 'intro', kind: 'html', html: '', holdMs: 600_001 }], { title: 'Bad' })).toThrow()
  })
})
