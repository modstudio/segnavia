import { DEVICES, type Device } from '@segnavia/format'
import { DEVICE_CONTROL_CSS, deviceKeyStep } from './device-control-values.ts'
import { upgradeProperties } from './element-properties.ts'
import { ENGLISH_LABELS, type PlayerLabels, playerLabels } from './labels.ts'

export class SegnaviaDevice extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' })
  private words: PlayerLabels = ENGLISH_LABELS
  private offered: readonly Device[] = ['desktop']
  private selected: Device = 'desktop'

  constructor() {
    super()
    this.root.innerHTML = `<style>${DEVICE_CONTROL_CSS}</style><div role="radiogroup" part="device-group"></div>`
    this.root.addEventListener('click', this.onClick)
    this.root.addEventListener('keydown', this.onKey as EventListener)
    this.hidden = true
    upgradeProperties(this)
    this.render()
  }

  get labels(): PlayerLabels {
    return this.words
  }

  set labels(labels: Partial<PlayerLabels>) {
    this.words = playerLabels(labels)
    this.render()
  }

  get devices(): readonly Device[] {
    return this.offered
  }

  set devices(devices: readonly Device[]) {
    if (devices.length === this.offered.length && devices.every((device, index) => device === this.offered[index])) return
    this.offered = devices
    this.hidden = devices.length < 2
    this.render()
  }

  get device(): Device {
    return this.selected
  }

  set device(device: Device) {
    if (device === this.selected) return
    this.selected = device
    this.render()
  }

  private render() {
    const group = this.root.querySelector<HTMLElement>('[role="radiogroup"]')
    if (!group) return
    group.setAttribute('aria-label', this.words.device)
    group.innerHTML = this.offered
      .map(
        (device) =>
          `<button type="button" role="radio" part="device-option device-${device}" data-device="${device}">${this.words[device]}</button>`,
      )
      .join('')
    for (const button of group.querySelectorAll<HTMLButtonElement>('[data-device]')) {
      const checked = button.dataset.device === this.selected
      button.setAttribute('aria-checked', String(checked))
      button.part.toggle('device-option-checked', checked)
      button.tabIndex = checked ? 0 : -1
    }
  }

  private choose(device: Device, focus: boolean) {
    if (device === this.selected) return
    this.selected = device
    this.render()
    if (focus) this.radio(device)?.focus()
    this.dispatchEvent(new CustomEvent<Device>('change', { detail: device }))
  }

  private radio(device: Device): HTMLButtonElement | null {
    return this.root.querySelector<HTMLButtonElement>(`[data-device="${device}"]`)
  }

  private onClick = (event: Event) => {
    const device = (event.target as HTMLElement).closest<HTMLElement>('[data-device]')?.dataset.device as Device | undefined
    if (device && DEVICES.includes(device)) this.choose(device, true)
  }

  private onKey = (event: KeyboardEvent) => {
    const current = (event.target as HTMLElement).closest<HTMLElement>('[data-device]')?.dataset.device as Device | undefined
    if (!current) return
    if (event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault()
      this.choose(current, true)
      return
    }
    const direction = getComputedStyle(this).direction === 'rtl' ? 'rtl' : 'ltr'
    const step = deviceKeyStep(event.key, direction)
    if (step === 0) return
    event.preventDefault()
    const index = this.offered.indexOf(current)
    const next = this.offered[(index + step + this.offered.length) % this.offered.length]
    if (next) this.choose(next, true)
  }
}
