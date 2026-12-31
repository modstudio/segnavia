import type { Device, OriginApproval, PixelSize, PreflightProfile } from '@segnavia/format'
import type { FormsOption } from './bridge.ts'
import type { FrameReadinessOptions } from './frame-entry.ts'
import type { FrameTitle } from './frame-title.ts'
import type { ServeFrame } from './frame-write.ts'
import type { PreparedSlots } from './slot-render.ts'
import type { HostTransition } from './transition.ts'

export interface PoolOptions extends FrameReadinessOptions {
  device?: Device | undefined
  size?: PixelSize | undefined
  neighbors: boolean
  css: string
  csp: string
  forms?: FormsOption | undefined
  origins?: Iterable<OriginApproval> | undefined
  fontCss?: string | undefined
  frameTitle: FrameTitle
  transition?: HostTransition | undefined
  reducedMotion: boolean
  slots?: PreparedSlots | undefined
  preflight?: PreflightProfile | undefined
  serveFrame?: ServeFrame | undefined
  reportLinks?: boolean | undefined
  bridgeForHost?: boolean | undefined
}
