import { describe, expect, test } from 'bun:test'
import type { Device, Manifest, Shot } from '@segnavia/format'
import { assembleManifest, capturePlan, DEFAULT_DEVICES, resolveDevices } from './capture-plan.ts'

function shot(key: string): Shot {
  return {
    key,
    title: key,
    description: null,
    tags: [],
    file: `${key}.png`,
    annotatedFile: null,
    size: { width: 1280, height: 720 },
    scale: 1,
    dir: 'ltr',
    annotations: [],
    capturedAt: 'now',
    meta: {},
  }
}

describe('capture plan', () => {
  test('defaults a missing device list to desktop', () => {
    expect(resolveDevices(undefined)).toBe(DEFAULT_DEVICES)
    expect(resolveDevices(undefined)).toEqual(['desktop'])
  })

  test.each([
    [[], 'The device list is empty.'],
    [['phone', 'phone'], 'The device "phone" is repeated.'],
    [['watch'], 'The device "watch" is not listed.'],
  ])('refuses invalid devices %#', (devices, message) => {
    expect(() => resolveDevices(devices)).toThrow(
      `${message} List desktop, tablet or phone once each, or omit devices for the desktop-only run.`,
    )
  })

  test('runs every flow at the selected device viewport', () => {
    const one = { name: 'one' }
    const two = { name: 'two' }
    const flows = [one, two]
    expect(capturePlan(flows, ['desktop', 'phone'], { width: 1440, height: 900 })).toEqual([
      { flow: one, device: 'desktop', viewport: { width: 1440, height: 900 } },
      { flow: one, device: 'phone', viewport: { width: 390, height: 844 } },
      { flow: two, device: 'desktop', viewport: { width: 1440, height: 900 } },
      { flow: two, device: 'phone', viewport: { width: 390, height: 844 } },
    ])
  })
})

describe('capture manifest assembly', () => {
  test('keeps desktop shots primary and groups other shots by device', () => {
    const existing = shot('existing')
    const manifest: Manifest = { shots: { existing }, updatedAt: 'before' }
    const results: Array<{ device: Device; shots: Shot[] }> = [
      { device: 'desktop', shots: [shot('one')] },
      { device: 'phone', shots: [shot('one'), shot('two')] },
    ]

    expect(assembleManifest(manifest, results)).toEqual({
      shots: { existing, one: shot('one') },
      deviceShots: { phone: { one: shot('one'), two: shot('two') } },
      updatedAt: 'before',
    })
    expect(manifest).toEqual({ shots: { existing }, updatedAt: 'before' })
  })

  test('does not add deviceShots to a desktop-only manifest', () => {
    expect(assembleManifest({ shots: {}, updatedAt: 'before' }, [{ device: 'desktop', shots: [shot('one')] }])).toEqual({
      shots: { one: shot('one') },
      updatedAt: 'before',
    })
  })

  test('carries forward existing device shots without sharing their records', () => {
    const tablet = { existing: shot('existing') }
    const phone = { other: shot('other') }
    const manifest: Manifest = { shots: {}, deviceShots: { tablet, phone }, updatedAt: 'before' }
    const assembled = assembleManifest(manifest, [])

    expect(assembled.deviceShots).toEqual({ tablet, phone })
    expect(assembled.deviceShots?.tablet).not.toBe(tablet)
    expect(assembled.deviceShots?.phone).not.toBe(phone)
  })
})
