import { describe, expect, test } from 'bun:test'
import {
  annotationCueIssues,
  DEFAULT_TRANSITION_DURATION_MS,
  Deck,
  type Direction,
  MAX_TRANSITION_DURATION_MS,
  type Narration,
  parsePlayback,
} from './index.ts'

const shot = {
  key: 'a.b',
  title: 'A',
  file: 'a.b.png',
  size: { width: 1280, height: 720 },
  scale: 2,
  capturedAt: 'now',
  annotations: [{ ring: null, badge: null, arrow: null }],
}
const narration = (cues: Narration['cues']): Narration => ({
  text: 'Hi there',
  words: [
    { text: 'Hi', startMs: 0, endMs: 100 },
    { text: 'there', startMs: 200, endMs: 300 },
  ],
  durationMs: 500,
  audio: null,
  live: false,
  cues,
})

describe('deck', () => {
  test('accepts media placements from the table and refuses other asset kinds', () => {
    expect(
      Deck.parse({ title: 'Placed', slides: [{ id: 'a', content: { media: { kind: 'media', address: 'art/logo' } } }] }).slides[0]?.content,
    ).toEqual({
      media: { kind: 'media', address: 'art/logo' },
    })
    expect(() =>
      Deck.parse({ title: 'Placed', slides: [{ id: 'a', content: { media: { kind: 'page', address: 'pages/one' } } }] }),
    ).toThrow('deck does not accept page')
  })
  test('defaults image fit and frame at the deck and keeps slide overrides', () => {
    const parsed = Deck.parse({
      title: 'Fits',
      fit: 'cover',
      frame: true,
      slides: [
        { id: 'plain', content: { kind: 'image', src: 'plain.png', alt: 'Plain', frame: false } },
        { id: 'override', content: { kind: 'image', src: 'override.png', alt: 'Override', fit: 'width' } },
        { id: 'reference', content: { kind: 'shot-ref', href: 'shot.json', fit: 'focus', frame: true } },
      ],
    })
    expect(parsed.fit).toBe('cover')
    expect(parsed.frame).toBe(true)
    expect(parsed.slides[0]?.content).toEqual({ kind: 'image', src: 'plain.png', alt: 'Plain', frame: false })
    expect(parsed.slides[1]?.content).toEqual({ kind: 'image', src: 'override.png', alt: 'Override', fit: 'width' })
    expect(parsed.slides[2]?.content).toEqual({ kind: 'shot-ref', href: 'shot.json', fit: 'focus', frame: true })
    const defaults = Deck.parse({
      title: 'Default',
      slides: [{ id: 'shot', content: { kind: 'shot-ref', href: 'shot.json', frame: true } }],
    })
    expect(defaults.fit).toBe('contain')
    expect(defaults.frame).toBe(false)
  })

  test('slide timing is finite, bounded and belongs to the matching slide kind', () => {
    const base = { title: 'T', slides: [{ id: 's', content: { kind: 'html' as const, html: '' } }] }
    for (const field of ['beforeMs', 'afterMs'] as const) {
      const wrong = Deck.safeParse({ ...base, slides: [{ ...base.slides[0], [field]: 1 }] })
      expect(wrong.error?.issues[0]?.path).toEqual(['slides', 0, field])
      expect(Deck.safeParse({ ...base, slides: [{ ...base.slides[0], narration: narration([]), [field]: 600_000 }] }).success).toBe(true)
      expect(Deck.safeParse({ ...base, slides: [{ ...base.slides[0], narration: narration([]), [field]: 600_001 }] }).success).toBe(false)
    }
    const narratedHold = Deck.safeParse({ ...base, slides: [{ ...base.slides[0], narration: narration([]), holdMs: 1 }] })
    expect(narratedHold.error?.issues[0]?.path).toEqual(['slides', 0, 'holdMs'])
    for (const value of [-1, Number.POSITIVE_INFINITY, Number.NaN]) {
      expect(Deck.safeParse({ ...base, slides: [{ ...base.slides[0], holdMs: value }] }).success).toBe(false)
    }
  })

  test('playback, captions and timing remain absent when omitted', () => {
    const parsed = Deck.parse({ title: 'T', slides: [{ id: 's', content: { kind: 'html', html: '' } }] })
    expect(parsed).not.toHaveProperty('playback')
    expect(parsed).not.toHaveProperty('captions')
    expect(parsed.slides[0]).not.toHaveProperty('holdMs')
    expect(parsed.slides[0]).not.toHaveProperty('printAtMs')
  })

  test('a slide can name a nonnegative print moment', () => {
    const base = { title: 'T', slides: [{ id: 's', content: { kind: 'html' as const, html: '' } }] }
    expect(Deck.parse({ ...base, slides: [{ ...base.slides[0], printAtMs: 500 }] }).slides[0]?.printAtMs).toBe(500)
    expect(Deck.safeParse({ ...base, slides: [{ ...base.slides[0], printAtMs: -1 }] }).success).toBe(false)
  })

  test('a deck saved with the earlier step playback reads as segmented', () => {
    const slides = [{ id: 's', content: { kind: 'html', html: '' } }]
    expect(Deck.parse({ title: 'T', playback: 'step', slides }).playback).toBe('segmented')
    expect(Deck.parse({ title: 'T', playback: 'segmented', slides }).playback).toBe('segmented')
    expect(Deck.safeParse({ title: 'T', playback: 'paged', slides }).success).toBe(false)
  })

  test('a playback value from outside a deck reads the same way', () => {
    expect(parsePlayback('step')).toBe('segmented')
    expect(parsePlayback('continuous')).toBe('continuous')
    expect(parsePlayback('paged')).toBeUndefined()
    expect(parsePlayback(null)).toBeUndefined()
  })

  test('a cue naming an annotation the shot lacks is refused when the deck is read', () => {
    const result = Deck.safeParse({
      title: 'T',
      slides: [{ id: 's', content: { kind: 'shot', src: 'a.png', shot }, narration: narration([{ word: 0, annotation: 1 }]) }],
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toContain('names annotation 1, but the slide has 1')
  })

  test('annotation cue issues use the resolved annotation count', () => {
    expect(annotationCueIssues(narration([{ word: 0, annotation: 1 }]), 1)).toEqual(['a cue names annotation 1, but the slide has 1'])
    expect(annotationCueIssues(narration([{ word: 20, annotation: 0 }]), 1)).toEqual([])
  })

  test('url slide cues are checked against their declared annotation count', () => {
    const slide = (annotationCount: number, annotation = 1) => ({
      id: 'served',
      content: { kind: 'url' as const, src: 'served.html', annotationCount },
      narration: narration([{ word: 0, annotation }]),
    })
    const slideWithoutCount = {
      id: 'served',
      content: { kind: 'url' as const, src: 'served.html' },
      narration: narration([{ word: 0, annotation: 1 }]),
    }
    expect(Deck.safeParse({ title: 'T', slides: [slide(2)] }).success).toBe(true)
    expect(Deck.safeParse({ title: 'T', slides: [slide(1)] }).error?.issues[0]?.message).toContain(
      'names annotation 1, but the slide has 1',
    )
    expect(Deck.safeParse({ title: 'T', slides: [slideWithoutCount] }).error?.issues[0]?.message).toContain(
      'declare annotationCount on the url slide',
    )
  })

  test('a url slide annotation count is an integer from zero through 256', () => {
    const deck = (annotationCount: number) => ({
      title: 'T',
      slides: [{ id: 'served', content: { kind: 'url', src: 'served.html', annotationCount } }],
    })
    expect(Deck.safeParse(deck(0)).success).toBe(true)
    expect(Deck.safeParse(deck(256)).success).toBe(true)
    for (const annotationCount of [-1, 1.5, 257]) expect(Deck.safeParse(deck(annotationCount)).success).toBe(false)
  })

  test('a cue past the last word is refused', () => {
    const result = Deck.safeParse({
      title: 'T',
      slides: [{ id: 's', content: { kind: 'shot', src: 'a.png', shot }, narration: narration([{ word: 2, annotation: 0 }]) }],
    })
    expect(result.success).toBe(false)
  })

  test('a deck defaults to a 1280 by 720 canvas with scripts refused', () => {
    const deck = Deck.parse({ title: 'T', slides: [{ id: 's', content: { kind: 'html', html: '<p>x</p>' } }] })
    expect(deck).toEqual({
      title: 'T',
      size: { width: 1280, height: 720 },
      layout: 'fixed',
      fit: 'contain',
      frame: false,
      scripts: 'refuse',
      slides: [{ id: 's', content: { kind: 'html', html: '<p>x</p>' } }],
    })
  })

  test('deck layout defaults to fixed and accepts only fixed or responsive', () => {
    const input = { title: 'T', slides: [{ id: 's', content: { kind: 'html' as const, html: '' } }] }
    expect(Deck.parse(input).layout).toBe('fixed')
    expect(Deck.parse({ ...input, layout: 'fixed' }).layout).toBe('fixed')
    expect(Deck.parse({ ...input, layout: 'responsive' }).layout).toBe('responsive')
    expect(Deck.safeParse({ ...input, layout: 'fluid' }).success).toBe(false)
  })

  test('a transition defaults its duration and validates the millisecond bounds', () => {
    const input = { title: 'T', slides: [{ id: 's', content: { kind: 'html', html: '' } }] }
    expect(Deck.parse({ ...input, transition: { kind: 'fade' } }).transition).toEqual({
      kind: 'fade',
      duration: DEFAULT_TRANSITION_DURATION_MS,
    })
    expect(Deck.parse({ ...input, transition: { kind: 'slide', duration: 0 } }).transition).toEqual({ kind: 'slide', duration: 0 })
    expect(Deck.parse({ ...input, transition: { kind: 'slide', duration: MAX_TRANSITION_DURATION_MS } }).transition).toEqual({
      kind: 'slide',
      duration: MAX_TRANSITION_DURATION_MS,
    })
    expect(Deck.safeParse({ ...input, transition: { kind: 'fade', duration: -1 } }).success).toBe(false)
    expect(Deck.safeParse({ ...input, transition: { kind: 'fade', duration: MAX_TRANSITION_DURATION_MS + 1 } }).success).toBe(false)
    expect(Deck.safeParse({ ...input, transition: { kind: 'fade', duration: 1.5 } }).success).toBe(false)
  })
})

import { deckLimitsExceeded, exceedsLimits, shotsUsed } from './index.ts'

describe('limits', () => {
  test('a deck over a host ceiling says which ceiling and by how much', () => {
    const deck = Deck.parse({
      title: 'T',
      slides: [
        { id: 'a', content: { kind: 'html', html: 'xxxx' } },
        { id: 'b', content: { kind: 'html', html: 'x' } },
      ],
    })
    expect(exceedsLimits(deck, { slides: 1, slideBytes: 3 })).toEqual([
      "The deck is 2 slides, above the slides limit of 1; raise the host's limits.slides, or reduce the content to clear this refusal.",
      "The slide for slide 1 is 4 UTF-8 bytes, above the slideBytes limit of 3; raise the host's limits.slideBytes, or reduce the " +
        'content to clear this refusal.',
    ])
    expect(deckLimitsExceeded(deck, { slides: 1, slideBytes: 3 })).toEqual([
      {
        measure: 'slides',
        limit: 1,
        actual: 2,
        message:
          "The deck is 2 slides, above the slides limit of 1; raise the host's limits.slides, or reduce the content to clear this refusal.",
      },
      {
        measure: 'slideBytes',
        limit: 3,
        actual: 4,
        where: 'slide 1',
        message:
          "The slide for slide 1 is 4 UTF-8 bytes, above the slideBytes limit of 3; raise the host's limits.slideBytes, or reduce " +
          'the content to clear this refusal.',
      },
    ])
  })

  test('a deck whose notes exceed the host ceiling is refused', () => {
    const deck = Deck.parse({
      title: 'T',
      slides: [
        { id: 'a', content: { kind: 'html', html: 'x' }, notes: 'four' },
        { id: 'b', content: { kind: 'html', html: 'x' }, notes: 'שלום' },
      ],
    })
    expect(exceedsLimits(deck, { notesBytes: 5 })).toEqual([
      "The slide notes for slide 2 is 8 UTF-8 bytes, above the notesBytes limit of 5; raise the host's limits.notesBytes, or " +
        'reduce the content to clear this refusal.',
    ])
    expect(deckLimitsExceeded(deck, { notesBytes: 5 })[0]).toMatchObject({ measure: 'notesBytes', limit: 5, actual: 8, where: 'slide 2' })
  })

  test('shots used lists embedded and referenced shots alike', () => {
    const deck = Deck.parse({
      title: 'T',
      slides: [
        { id: 'a', content: { kind: 'shot', src: 'a.png', shot } },
        { id: 'b', content: { kind: 'shot-ref', href: '/s/SS-1.json' } },
      ],
    })
    expect(shotsUsed(deck)).toEqual([
      { slide: 'a', key: 'a.b' },
      { slide: 'b', href: '/s/SS-1.json' },
    ])
  })

  test('a slide id used twice is refused', () => {
    expect(
      Deck.safeParse({
        title: 'T',
        slides: [
          { id: 'a', content: { kind: 'html', html: '' } },
          { id: 'a', content: { kind: 'html', html: '' } },
        ],
      }).success,
    ).toBe(false)
  })
})

import { evaluateScript } from './evaluate-script.test-helper.ts'
import { firstStrongDirection, languageDirection, resolveDirection, textDirection } from './index.ts'

async function embeddedDirection() {
  const { textDirection: embedded } = await evaluateScript(textDirection.toString(), { textDirection })
  return (dir: Direction | undefined, lang: string | undefined, sample: string): string => {
    const result: unknown = Reflect.apply(embedded, undefined, [dir, lang, sample])
    if (result === null || result === undefined) return 'ltr'
    if (typeof result !== 'string') throw new Error('the direction script returned an invalid value')
    return result
  }
}

describe('direction', () => {
  test('the first strong letter decides; digits and punctuation do not', () => {
    expect(firstStrongDirection('12, "שלום" world')).toBe('rtl')
    expect(firstStrongDirection('— 3 Create כיתה')).toBe('ltr')
    expect(firstStrongDirection('مرحبا')).toBe('rtl')
    expect(firstStrongDirection('123 …')).toBeNull()
  })

  test('a declared direction wins, then the language, then the text', () => {
    expect(resolveDirection('ltr', 'he', 'שלום')).toBe('ltr')
    expect(resolveDirection('auto', 'he-IL', 'Hello')).toBe('rtl')
    expect(resolveDirection(undefined, undefined, 'שלום')).toBe('rtl')
    expect(resolveDirection(undefined, undefined, '42')).toBe('ltr')
  })

  test('textDirection is self-contained for script embedding', async () => {
    expect(languageDirection('')).toBeNull()
    expect(languageDirection('yi')).toBe('rtl')
    const run = await embeddedDirection()
    expect(run('ltr', 'he', 'שלום')).toBe(resolveDirection('ltr', 'he', 'שלום'))
    expect(run('auto', 'he-IL', 'Hello')).toBe(resolveDirection('auto', 'he-IL', 'Hello'))
    expect(run(undefined, undefined, 'שלום')).toBe(resolveDirection(undefined, undefined, 'שלום'))
    expect(run(undefined, undefined, '42')).toBe(resolveDirection(undefined, undefined, '42'))
  })
})
