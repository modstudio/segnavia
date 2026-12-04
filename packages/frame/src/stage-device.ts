import { DEVICES, type Deck, type Device, deviceStageSize } from '@segnavia/format'
import type { FittedSize } from './fit.ts'
import { measureStage } from './stage-measure.ts'
import type { StageReserve } from './stage-reserve.ts'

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

export class StageDeviceView {
  private measured: FittedSize | null = null
  private ownsViewportBlockSize = false

  get fitted(): FittedSize | null {
    return this.measured
  }

  size(deck: Pick<Deck, 'size'>, device: Device): Deck['size'] {
    return deviceStageSize(deck, device)
  }

  render(host: HTMLElement, deck: Pick<Deck, 'size'>, device: Device): { device: Device; size: Deck['size'] } {
    const size = this.size(deck, device)
    host.style.setProperty('--segnavia-aspect', `${size.width} / ${size.height}`)
    return { device, size }
  }

  change(stage: HTMLElement, value: string | null, controller: { device: Device } | null, rebuild: () => void, measure: () => void): void {
    const device = readStageDeviceAttribute(stage, value)
    if (controller) controller.device = device
    rebuild()
    measure()
  }

  measure(host: HTMLElement, deck: Deck, device: Device, room: StageReserve, fit: 'box' | 'viewport'): void {
    const measured = measureStage(host, deck, this.size(deck, device), room, fit, this.ownsViewportBlockSize)
    if (!measured) return
    this.ownsViewportBlockSize = measured.ownsViewportBlockSize
    const { fitted } = measured
    if (this.measured?.scale === fitted.scale && this.measured.width === fitted.width && this.measured.height === fitted.height) return
    this.measured = fitted
    host.dispatchEvent(new CustomEvent('segnavia-fit', { detail: fitted }))
  }
}

const deviceViews = new WeakMap<object, StageDeviceView>()

export function stageDeviceView(stage: object): StageDeviceView {
  let view = deviceViews.get(stage)
  if (!view) {
    view = new StageDeviceView()
    deviceViews.set(stage, view)
  }
  return view
}
