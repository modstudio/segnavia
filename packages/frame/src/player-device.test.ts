import { describe, expect, test } from 'bun:test'
import type { Device } from '@segnavia/format'
import { PlayerDeviceView, playerDevices, selectedPlayerDevice } from './player-device.ts'

describe('player devices', () => {
  test('defaults to desktop and parses valid offered devices once', () => {
    expect(playerDevices(null)).toEqual(['desktop'])
    expect(playerDevices('desktop tablet phone tablet other')).toEqual(['desktop', 'tablet', 'phone'])
    expect(playerDevices('other')).toEqual(['desktop'])
  })

  test('selects from available width unless an offered device overrides it', () => {
    const devices = playerDevices('desktop tablet phone')
    expect(selectedPlayerDevice(500, devices, null)).toBe('phone')
    expect(selectedPlayerDevice(800, devices, null)).toBe('tablet')
    expect(selectedPlayerDevice(1200, devices, null)).toBe('desktop')
    expect(selectedPlayerDevice(500, devices, 'desktop')).toBe('desktop')
    expect(selectedPlayerDevice(500, devices, 'other')).toBe('phone')
  })

  test('forwards a changed device to the stage and rail and updates the screen ratio', () => {
    let controlDevices: readonly Device[] = []
    let controlDevice: Device = 'desktop'
    let devicesAssigned = 0
    let deviceAssigned = 0
    const control = Object.defineProperties(new EventTarget(), {
      devices: {
        get: () => controlDevices,
        set: (value: readonly Device[]) => {
          controlDevices = value
          devicesAssigned++
        },
      },
      device: {
        get: () => controlDevice,
        set: (value: Device) => {
          controlDevice = value
          deviceAssigned++
        },
      },
    })
    let ratio = ''
    const screen = { style: { setProperty: (_name: string, value: string) => (ratio = value) } }
    const root = {
      querySelector: (selector: string) => (selector === 'segnavia-device' ? control : screen),
    } as unknown as ShadowRoot
    let railDevice: Device = 'desktop'
    let refreshed = 0
    const rail = {
      controller: null,
      clearItems() {},
      refresh: () => refreshed++,
      get device() {
        return railDevice
      },
      set device(value: Device) {
        railDevice = value
      },
    }
    const attributes = new Map([['devices', 'desktop tablet phone']])
    let view: PlayerDeviceView
    const host = Object.assign(new EventTarget(), {
      controller: { state: { deck: { size: { width: 1280, height: 720 } } } },
      rail: true,
      authoringRail: () => rail,
      getAttribute: (name: string) => attributes.get(name) ?? null,
      setAttribute: (name: string, value: string) => {
        attributes.set(name, value)
        view?.attributeChanged(name, 500)
      },
    })
    const stage = { device: 'desktop' as Device }
    view = new PlayerDeviceView(host as never, root, stage as never)

    expect(view.sync(500)).toBe('phone')
    expect(stage.device).toBe('phone')
    expect(railDevice as Device).toBe('phone')
    expect(refreshed).toBe(1)
    expect(ratio).toBe(String(390 / 844))
    expect([devicesAssigned, deviceAssigned]).toEqual([1, 1])

    expect(view.sync(500)).toBe('phone')
    expect([devicesAssigned, deviceAssigned]).toEqual([1, 1])

    let changes = 0
    host.addEventListener('devicechange', () => changes++)
    control.dispatchEvent(new CustomEvent('change', { detail: 'tablet' }))
    expect(stage.device).toBe('tablet')
    expect(attributes.get('device')).toBe('tablet')
    expect(changes).toBe(1)
  })
})
