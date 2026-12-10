import { describe, expect, test } from 'bun:test'
import { Deck, Manifest, PublishedShot } from './deck.ts'
import { jsonSchemas } from './json-schemas.ts'

const shot = (key: string, annotations = 1) => ({
  key,
  title: key,
  file: `${key}.png`,
  size: { width: 1280, height: 720 },
  scale: 1,
  annotations: Array.from({ length: annotations }, () => ({ ring: null, badge: null, arrow: null })),
  capturedAt: 'now',
})

function parsedShotContent(deck: Deck) {
  const content = deck.slides[0]?.content
  expect(content === undefined).toBe(false)
  if (content === undefined) throw new Error('expected parsed slide content')
  expect('kind' in content).toBe(true)
  if (!('kind' in content)) throw new Error('expected stored slide content')
  expect(content.kind).toBe('shot')
  if (content.kind !== 'shot') throw new Error('expected a parsed shot slide')
  return content
}

describe('deck device shots', () => {
  test('remain absent when omitted', () => {
    const parsed = Deck.parse({
      title: 'No variants',
      slides: [{ id: 'shot', content: { kind: 'shot', src: 'one.png', shot: shot('one') } }],
    })
    expect(parsed.slides[0]?.content).not.toHaveProperty('deviceShots')
  })

  test('accept tablet and phone shots with the desktop annotation count', () => {
    const parsed = Deck.parse({
      title: 'Variants',
      slides: [
        {
          id: 'shot',
          content: {
            kind: 'shot',
            src: 'one.png',
            shot: shot('one'),
            deviceShots: {
              tablet: { src: 'one-tablet.png', shot: shot('one-tablet') },
              phone: { src: 'one-phone.png', shot: shot('one-phone') },
            },
          },
        },
      ],
    })
    const content = parsedShotContent(parsed)
    expect(content.deviceShots?.tablet?.src).toBe('one-tablet.png')
    expect(content.deviceShots?.tablet?.shot.annotations).toHaveLength(1)
    expect(content.deviceShots?.phone?.src).toBe('one-phone.png')
    expect(content.deviceShots?.phone?.shot.annotations).toHaveLength(1)
  })

  test('refuses a desktop device shot with its slide, device, and remedy', () => {
    const result = Deck.safeParse({
      title: 'Wrong key',
      slides: [
        {
          id: 'hero',
          content: { kind: 'shot', src: 'one.png', shot: shot('one'), deviceShots: { desktop: { src: 'other.png', shot: shot('other') } } },
        },
      ],
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['slides', 0, 'content', 'deviceShots'])
    expect(result.error?.issues[0]?.message).toContain('unknown key "desktop"')
    expect(result.error?.issues[0]?.message).toContain('use src and shot for desktop to clear this refusal')
  })

  test('refuses a mismatched annotation count with its slide, device, and remedies', () => {
    const result = Deck.safeParse({
      title: 'Wrong annotations',
      slides: [
        {
          id: 'hero',
          content: {
            kind: 'shot',
            src: 'one.png',
            shot: shot('one', 2),
            deviceShots: { phone: { src: 'phone.png', shot: shot('phone', 1) } },
          },
        },
      ],
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toContain('slide 1 (index 0, id "hero") device phone')
    expect(result.error?.issues[0]?.message).toContain('recapture the phone shot with 2 annotations or remove it')
    expect(result.error?.issues[0]?.message).toContain('to clear this refusal')
  })
})

describe('published and manifest device shots', () => {
  test('published shots carry optional tablet and phone values', () => {
    expect(PublishedShot.parse({ src: 'one.png', shot: shot('one') })).not.toHaveProperty('deviceShots')
    const published = PublishedShot.parse({
      src: 'one.png',
      shot: shot('one'),
      deviceShots: { phone: { src: 'phone.png', shot: shot('phone') } },
    })
    expect(published.deviceShots?.phone?.src).toBe('phone.png')
    expect(
      PublishedShot.safeParse({
        src: 'one.png',
        shot: shot('one'),
        deviceShots: { desktop: { src: 'desktop.png', shot: shot('desktop') } },
      }).success,
    ).toBe(false)
  })

  test('capture manifests group non-desktop shots by device and shot key', () => {
    expect(Manifest.parse({ shots: { one: shot('one') }, updatedAt: 'now' })).not.toHaveProperty('deviceShots')
    const manifest = Manifest.parse({
      shots: {},
      deviceShots: { tablet: { one: shot('one-tablet') }, phone: { one: shot('one-phone') } },
      updatedAt: 'now',
    })
    expect(manifest.deviceShots?.tablet?.['one']?.key).toBe('one-tablet')
  })

  test('exported JSON schemas include device shots', () => {
    expect(JSON.stringify(jsonSchemas()['manifest'])).toContain('deviceShots')
    expect(JSON.stringify(jsonSchemas()['publishedShot'])).toContain('deviceShots')
  })
})
