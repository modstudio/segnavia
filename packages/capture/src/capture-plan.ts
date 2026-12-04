import { DEVICE_SIZES, type Device, type Manifest, type PixelSize, type Shot } from '@segnavia/format'

export interface CapturePlanEntry<Flow> {
  flow: Flow
  device: Device
  viewport: PixelSize
}

export interface DeviceFlowShots {
  device: Device
  shots: Shot[]
}

export function capturePlan<Flow>(flows: readonly Flow[], devices: readonly Device[], desktopViewport: PixelSize): CapturePlanEntry<Flow>[] {
  return flows.flatMap((flow) =>
    devices.map((device) => ({
      flow,
      device,
      viewport: device === 'desktop' ? desktopViewport : DEVICE_SIZES[device],
    })),
  )
}

export function assembleManifest(manifest: Manifest, results: readonly DeviceFlowShots[]): Manifest {
  const assembled: Manifest = {
    ...manifest,
    shots: { ...manifest.shots },
    ...(manifest.deviceShots
      ? {
          deviceShots: {
            ...(manifest.deviceShots.tablet ? { tablet: { ...manifest.deviceShots.tablet } } : {}),
            ...(manifest.deviceShots.phone ? { phone: { ...manifest.deviceShots.phone } } : {}),
          },
        }
      : {}),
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
