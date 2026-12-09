import type { Host } from './host.ts'
import type { CaptureConfig, CaptureRun, capture, Flow } from './index.ts'

type Assert<T extends true> = T

interface DeclaredExtras {
  token: string
}

interface HostWithoutExtras {
  open(): Promise<Record<string, never>>
}

type DefaultCapture = (host: HostWithoutExtras, flows: Flow<Record<string, never>>[], config: CaptureConfig) => Promise<CaptureRun>
type DeclaredCapture = (host: Host<DeclaredExtras>, flows: Flow<DeclaredExtras>[], config: CaptureConfig) => Promise<CaptureRun>
type DefaultHostIsAccepted = Assert<typeof capture extends DefaultCapture ? true : false>
type DeclaredHostIsAccepted = Assert<typeof capture extends DeclaredCapture ? true : false>
type DeclaredExtrasAreRequired = Assert<HostWithoutExtras extends Host<DeclaredExtras> ? false : true>

export type HostTypecheck = [DefaultHostIsAccepted, DeclaredHostIsAccepted, DeclaredExtrasAreRequired]
