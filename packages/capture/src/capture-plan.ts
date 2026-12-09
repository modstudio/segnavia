import { DEVICE_SHOT_DEVICES, DEVICE_SIZES, DEVICES, type Device, type Manifest, type PixelSize, type Shot } from '@segnavia/format'

export const DEFAULT_DEVICES: readonly Device[] = ['desktop']

const DEVICE_REFUSAL = 'List desktop, tablet or phone once each, or omit devices for the desktop-only run.'

export function resolveDevices(devices: readonly unknown[] | undefined): readonly Device[] {
  if (devices === undefined) return DEFAULT_DEVICES
  if (devices.length === 0) throw new Error(`The device list is empty. ${DEVICE_REFUSAL}`)
  const resolved: Device[] = []
  for (const device of devices) {
    if (!DEVICES.includes(device as Device)) throw new Error(`The device ${JSON.stringify(device)} is not listed. ${DEVICE_REFUSAL}`)
    if (resolved.includes(device as Device)) throw new Error(`The device ${JSON.stringify(device)} is repeated. ${DEVICE_REFUSAL}`)
    resolved.push(device as Device)
  }
  return resolved
}

export interface CapturePlanEntry<Flow> {
  flow: Flow
  device: Device
  viewport: PixelSize
}

export interface DeviceFlowShots {
  device: Device
  shots: Shot[]
}

export function capturePlan<Flow>(
  flows: readonly Flow[],
  devices: readonly Device[],
  desktopViewport: PixelSize,
): CapturePlanEntry<Flow>[] {
  return flows.flatMap((flow) =>
    devices.map((device) => ({
      flow,
      device,
      viewport: device === 'desktop' ? desktopViewport : DEVICE_SIZES[device],
    })),
  )
}

export function assembleManifest(manifest: Manifest, results: readonly DeviceFlowShots[]): Manifest {
  const deviceShots = Object.fromEntries(
    DEVICE_SHOT_DEVICES.flatMap((device) => (manifest.deviceShots?.[device] ? [[device, { ...manifest.deviceShots[device] }]] : [])),
  ) as NonNullable<Manifest['deviceShots']>
  const assembled: Manifest = {
    ...manifest,
    shots: { ...manifest.shots },
    ...(Object.keys(deviceShots).length > 0 ? { deviceShots } : {}),
  }
  for (const result of results) {
    for (const shot of result.shots) {
      if (result.device === 'desktop') assembled.shots[shot.key] = shot
      else {
        assembled.deviceShots ??= {}
        assembled.deviceShots[result.device] = { ...assembled.deviceShots[result.device], [shot.key]: shot }
      }
    }
  }
  return assembled
}
