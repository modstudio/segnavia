import { DEVICES, type Deck, type Device, deviceForWidth, deviceStageSize } from '@segnavia/format'
import type { DeckController } from './controller.ts'
import type { SegnaviaDevice } from './device-control.ts'
import { configurePlayerRail } from './player-rail.ts'
import type { SegnaviaRail } from './rail.ts'
import type { SegnaviaStage } from './stage.ts'

interface PlayerDeviceHost extends HTMLElement {
  readonly controller: DeckController
  readonly rail: boolean
  authoringRail(): SegnaviaRail
}

export function playerDevices(value: string | null): readonly Device[] {
  if (value === null) return ['desktop']
  const devices = [...new Set(value.split(/\s+/).filter((item): item is Device => DEVICES.includes(item as Device)))]
  return devices.length > 0 ? devices : ['desktop']
}

export function selectedPlayerDevice(width: number, offered: readonly Device[], requested: string | null): Device {
  if (requested && offered.includes(requested as Device)) return requested as Device
  return deviceForWidth(width, offered)
}

export class PlayerDeviceView {
  private control: SegnaviaDevice

  private host: PlayerDeviceHost
  private root: ShadowRoot
  private stage: SegnaviaStage

  constructor(host: PlayerDeviceHost, root: ShadowRoot, stage: SegnaviaStage) {
    this.host = host
    this.root = root
    this.stage = stage
    this.control = root.querySelector('segnavia-device') as SegnaviaDevice
    this.control.addEventListener('change', this.onChange)
  }

  sync(width: number): Device {
    const offered = playerDevices(this.host.getAttribute('devices'))
    const device = selectedPlayerDevice(width, offered, this.host.getAttribute('device'))
    if (offered.length !== this.control.devices.length || offered.some((item, index) => item !== this.control.devices[index])) {
      this.control.devices = offered
    }
    if (this.control.device !== device) this.control.device = device
    if (this.stage.device !== device) {
      this.stage.device = device
      configurePlayerRail(this.host, device)
    }
    this.updateRatio(this.host.controller.state.deck, device)
    return device
  }

  attributeChanged(name: string, width: number): boolean {
    if (name === 'rail') {
      configurePlayerRail(this.host, this.stage.device)
      return true
    }
    if (name !== 'devices' && name !== 'device') return false
    this.sync(width)
    return true
  }

  size(deck: Pick<Deck, 'size'>): Deck['size'] {
    return deviceStageSize(deck, this.stage.device)
  }

  private updateRatio(deck: Deck | null, device: Device) {
    if (!deck) return
    const size = deviceStageSize(deck, device)
    ;(this.root.querySelector('.screen') as HTMLElement).style.setProperty('--ratio', String(size.width / size.height))
  }

  private onChange = (event: Event) => {
    const device = (event as CustomEvent<Device>).detail
    if (device === this.stage.device) return
    this.host.setAttribute('device', device)
    this.host.dispatchEvent(new CustomEvent<Device>('devicechange', { detail: device }))
  }
}
