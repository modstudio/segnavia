import type { Deck } from './deck.ts'
import type { PixelSize } from './geometry.ts'

export const DEVICES = ['desktop', 'tablet', 'phone'] as const
export type Device = (typeof DEVICES)[number]

export type DeviceShotDevice = Exclude<Device, 'desktop'>
export const DEVICE_SHOT_DEVICES: readonly DeviceShotDevice[] = DEVICES.filter((device): device is DeviceShotDevice => device !== 'desktop')

export const DEVICE_SIZES = {
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
} as const satisfies Readonly<Record<DeviceShotDevice, PixelSize>>

export function deviceStageSize(deck: Pick<Deck, 'size'>, device: Device): Deck['size'] {
  return device === 'desktop' ? deck.size : DEVICE_SIZES[device]
}

const DEVICE_ORDER: readonly Device[] = [...DEVICES].reverse()

export function deviceForWidth(width: number, offered: readonly Device[]): Device {
  const first = offered[0]
  if (first === undefined) throw new Error('At least one device must be offered; offer desktop, tablet, or phone to clear this refusal.')
  const preferred: Device = width < 600 ? 'phone' : width < 1024 ? 'tablet' : 'desktop'
  const preferredIndex = DEVICE_ORDER.indexOf(preferred)
  return (
    [...new Set(offered)].sort((left, right) => {
      const leftIndex = DEVICE_ORDER.indexOf(left)
      const rightIndex = DEVICE_ORDER.indexOf(right)
      return Math.abs(leftIndex - preferredIndex) - Math.abs(rightIndex - preferredIndex) || leftIndex - rightIndex
    })[0] ?? first
  )
}

export interface DeviceSlideRef {
  readonly index: number
  readonly id: string
}

export interface DeviceShotFallbacks {
  readonly fallbacks: Readonly<Record<DeviceShotDevice, readonly DeviceSlideRef[]>>
  readonly unresolved: readonly DeviceSlideRef[]
}

export function deviceShotFallbacks(deck: Pick<Deck, 'slides'>): DeviceShotFallbacks {
  const fallbacks: Record<DeviceShotDevice, DeviceSlideRef[]> = { tablet: [], phone: [] }
  const unresolved: DeviceSlideRef[] = []
  deck.slides.forEach((slide, index) => {
    if (!('kind' in slide.content)) return
    const reference = { index, id: slide.id }
    if (slide.content.kind === 'shot-ref') {
      unresolved.push(reference)
      return
    }
    if (slide.content.kind !== 'shot') return
    for (const device of DEVICE_SHOT_DEVICES) {
      if (!slide.content.deviceShots?.[device]) fallbacks[device].push(reference)
    }
  })
  return { fallbacks, unresolved }
}
