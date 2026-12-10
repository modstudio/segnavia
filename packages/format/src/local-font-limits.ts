import { type LimitExceeded, limitExceeded, type ResolvedLimits } from './limits.ts'

export interface LocalFontLimitFace {
  family: string
  bytes: number
}

export function localFontLimitExceeded(
  faces: readonly LocalFontLimitFace[],
  limits: ResolvedLimits['localFonts'],
): LimitExceeded | undefined {
  if (faces.length > limits.count) {
    const options = { where: JSON.stringify(faces[limits.count]?.family ?? 'unknown family') }
    return limitExceeded('localFonts.count', faces.length, limits.count, options)
  }
  let bytes = 0
  for (const face of faces) {
    bytes += face.bytes
    if (bytes > limits.bytes) return limitExceeded('localFonts.bytes', bytes, limits.bytes, { where: JSON.stringify(face.family) })
  }
  return undefined
}

export function localFontLimitRefusal(faces: readonly LocalFontLimitFace[], limits: ResolvedLimits['localFonts']): string | undefined {
  return localFontLimitExceeded(faces, limits)?.message
}
