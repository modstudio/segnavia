import { describe, expect, test } from 'bun:test'
import { Deck } from './deck.ts'
import { DEVICE_SHOT_DEVICES, DEVICE_SIZES, DEVICES, deviceForWidth, deviceShotFallbacks, deviceStageSize } from './device.ts'

const shot = (key: string) => ({
  key,
  title: key,
  file: `${key}.png`,
  size: { width: 1280, height: 720 },
  scale: 1,
  annotations: [],
  capturedAt: 'now',
})

describe('device stage policy', () => {
  test('names the three devices and gives non-desktop devices fixed sizes', () => {
    expect(DEVICES).toEqual(['desktop', 'tablet', 'phone'])
    expect(DEVICE_SHOT_DEVICES).toEqual(DEVICES.filter((device) => device !== 'desktop'))
    expect(Object.keys(DEVICE_SIZES)).toEqual([...DEVICE_SHOT_DEVICES])
    expect(DEVICE_SIZES).toEqual({ tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } })
  })

  test('uses the deck size for desktop, including a non-default size', () => {
    const deck = Deck.parse({
      title: 'Custom',
      size: { width: 1440, height: 900 },
      slides: [{ id: 'one', content: { kind: 'html', html: '' } }],
    })
    expect(deviceStageSize(deck, 'desktop')).toEqual({ width: 1440, height: 900 })
    expect(deviceStageSize(deck, 'tablet')).toEqual({ width: 820, height: 1180 })
    expect(deviceStageSize(deck, 'phone')).toEqual({ width: 390, height: 844 })
  })

  test('chooses threshold devices and the nearest offered device', () => {
    expect([599, 600, 1023, 1024].map((width) => deviceForWidth(width, DEVICES))).toEqual(['phone', 'tablet', 'tablet', 'desktop'])
    expect(deviceForWidth(599, ['tablet', 'desktop'])).toBe('tablet')
    expect(deviceForWidth(600, ['phone', 'desktop'])).toBe('phone')
    expect(deviceForWidth(1024, ['phone', 'tablet'])).toBe('tablet')
    expect(deviceForWidth(800, ['desktop'])).toBe('desktop')
    expect(() => deviceForWidth(800, [])).toThrow('At least one device must be offered')
  })
})

describe('deviceShotFallbacks', () => {
  test('lists missing shot devices, reports references as unresolved, and ignores other slides', () => {
    const deck = Deck.parse({
      title: 'Coverage',
      slides: [
        { id: 'html', content: { kind: 'html', html: '' } },
        { id: 'both-missing', content: { kind: 'shot', src: 'one.png', shot: shot('one') } },
        {
          id: 'phone-native',
          content: {
            kind: 'shot',
            src: 'two.png',
            shot: shot('two'),
            deviceShots: { phone: { src: 'two-phone.png', shot: shot('two-phone') } },
          },
        },
        { id: 'remote', content: { kind: 'shot-ref', href: 'remote.json' } },
        {
          id: 'both-native',
          content: {
            kind: 'shot',
            src: 'three.png',
            shot: shot('three'),
            deviceShots: {
              tablet: { src: 'three-tablet.png', shot: shot('three-tablet') },
              phone: { src: 'three-phone.png', shot: shot('three-phone') },
            },
          },
        },
      ],
    })
    expect(deviceShotFallbacks(deck)).toEqual({
      fallbacks: {
        tablet: [
          { index: 1, id: 'both-missing' },
          { index: 2, id: 'phone-native' },
        ],
        phone: [{ index: 1, id: 'both-missing' }],
      },
      unresolved: [{ index: 3, id: 'remote' }],
    })
  })
})
