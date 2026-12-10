import type { DeviceShotDevice } from './device.ts'

export interface NarrationIssue {
  field?: 'cues'
  message: string
}

export interface DeviceShotAnnotationIssue {
  readonly device: DeviceShotDevice
  readonly actual: number
  readonly expected: number
}
