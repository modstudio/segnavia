import type { PreflightProfileInput } from '@segnavia/format'
import { sameValue } from './content-value.ts'
import { surfacePreflightFor } from './surface-preflight.ts'

export function defineStageProfileProperty(prototype: object, changed: (stage: HTMLElement) => void): void {
  Object.defineProperty(prototype, 'profile', {
    configurable: true,
    get(this: HTMLElement): PreflightProfileInput {
      return surfacePreflightFor(this).profile
    },
    set(this: HTMLElement, value: PreflightProfileInput) {
      const surface = surfacePreflightFor(this)
      const equal = sameValue(surface.profile, value)
      surface.profile = value
      if (equal) return
      changed(this)
    },
  })
}
