import { describe, expect, test } from 'bun:test'
import { videoLayout } from './video-layout.ts'

describe('video layout', () => {
  test.each([
    [{ width: 1080, height: 1920 }, 390, 1080 / 390, { width: 390, height: 694 }],
    [{ width: 1640, height: 2360 }, 820, 2, { width: 820, height: 1180 }],
    [{ width: 1920, height: 1080 }, 1280, 1.5, { width: 1280, height: 720 }],
    [{ width: 640, height: 360 }, 1280, 0.5, { width: 1280, height: 720 }],
  ])('lays out %o at device width %i', (size, layoutWidth, scale, viewport) => {
    const result = videoLayout(size, layoutWidth)
    expect(result.scale).toBe(scale)
    expect(result.viewport).toEqual(viewport)
    expect(result.layout).toEqual({ width: layoutWidth, height: size.height / scale })
    expect(result.viewport.height * result.scale).toBeGreaterThanOrEqual(size.height)
  })
})
