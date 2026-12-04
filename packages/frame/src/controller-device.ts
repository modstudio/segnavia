import type { Device } from '@segnavia/format'
import type { ContentRefreshResult } from './controller-refresh.ts'
import type { ControllerOptions, ResolvedContent } from './controller-types.ts'

export function controllerDevice(options: ControllerOptions): Device {
  return options.device ?? 'desktop'
}

export function changeControllerDevice(
  options: ControllerOptions,
  value: Device,
  prefetched: Map<string, Promise<ResolvedContent>>,
  hasSlide: () => boolean,
  refresh: () => Promise<ContentRefreshResult>,
  emit: () => void,
): void {
  if (value === controllerDevice(options)) return
  options.device = value
  prefetched.clear()
  if (!hasSlide()) return
  void refresh().then((result) => {
    if (result === 'refreshed' && controllerDevice(options) === value) emit()
  })
}
