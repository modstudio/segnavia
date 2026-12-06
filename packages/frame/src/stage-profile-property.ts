import { fingerprintValue, type PreflightProfileInput } from '@segnavia/format'
import { surfacePreflightFor } from './surface-preflight.ts'

export function defineStageProfileProperty(prototype: object, changed: (stage: HTMLElement) => void): void {
  const keys = new WeakMap<HTMLElement, string>()
  Object.defineProperty(prototype, 'profile', {
    configurable: true,
    get(this: HTMLElement): PreflightProfileInput {
      return surfacePreflightFor(this).profile
    },
    set(this: HTMLElement, value: PreflightProfileInput) {
      const surface = surfacePreflightFor(this)
      const current = keys.get(this) ?? fingerprintValue(surface.profile)
      const key = fingerprintValue(value)
      if (current === key) return
      keys.set(this, key)
      surface.profile = value
      changed(this)
    },
  })
}
