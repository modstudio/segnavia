import { DEVICES, type Device } from '@segnavia/format'

const values = new WeakMap<object, Device>()

export function defineStageDeviceProperty<T extends HTMLElement>(prototype: T): void {
  Object.defineProperty(prototype, 'device', {
    configurable: true,
    get(this: T): Device {
      return values.get(this) ?? 'desktop'
    },
    set(this: T, value: Device) {
      if (typeof this.setAttribute === 'function') this.setAttribute('device', value)
      else values.set(this, value)
    },
  })
}

export function readStageDeviceAttribute(stage: object, value: string | null): Device {
  const device = DEVICES.includes(value as Device) ? (value as Device) : 'desktop'
  values.set(stage, device)
  return device
}
