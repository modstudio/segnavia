import type { PixelSize } from '@segnavia/format'

const bridges = new WeakMap<object, boolean>()
const sizes = new WeakMap<object, PixelSize>()

export function defineStageRenderProperties<T extends object>(prototype: T, changed: (stage: T) => void): void {
  Object.defineProperties(prototype, {
    bridgeForHost: {
      configurable: true,
      get(this: T) {
        return bridges.get(this) ?? false
      },
      set(this: T, value: boolean) {
        if (value === (bridges.get(this) ?? false)) return
        bridges.set(this, value)
        changed(this)
      },
    },
    renderSize: {
      configurable: true,
      get(this: T) {
        return sizes.get(this)
      },
      set(this: T, value: PixelSize | undefined) {
        if (value === undefined) sizes.delete(this)
        else sizes.set(this, value)
        changed(this)
      },
    },
  })
}
