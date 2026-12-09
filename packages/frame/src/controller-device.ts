import type { Device } from '@segnavia/format'
import type { ControllerOptions, ResolvedContent } from './controller-types.ts'

export function controllerDevice(options: ControllerOptions): Device {
  return options.device ?? 'desktop'
}

export function changeControllerDevice(
  options: ControllerOptions,
  value: Device,
  prefetched: Map<string, Promise<ResolvedContent>>,
): boolean {
  if (value === controllerDevice(options)) return false
  options.device = value
  prefetched.clear()
  return true
}
