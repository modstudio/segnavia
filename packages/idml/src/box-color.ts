// The one painted color of a box edge or ground: a swatch with its tint mixed into white.
import type { ReportCollector } from './report.ts'
import { resolveSwatchColor } from './swatch-color.ts'
import type { IdmlSwatch } from './types.ts'

interface BoxColorSource {
  swatches: IdmlSwatch[]
  report: ReportCollector
  location: string
  property: string
}

function channels(color: string): number[] | undefined {
  const rgb = /^rgb\((\d+) (\d+) (\d+)\)$/.exec(color)
  if (rgb) return rgb.slice(1).map(Number)
  if (color === '#000') return [0, 0, 0]
  return color === '#fff' ? [255, 255, 255] : undefined
}

export function boxColor(id: string | undefined, tint: string | undefined, source: BoxColorSource): string | undefined {
  if (!id) return undefined
  const { swatches, report, location, property } = source
  const color = resolveSwatchColor(id, swatches, report, location, 'text', property)
  const parts = color === undefined ? undefined : channels(color)
  const percent = Number(tint)
  const share = tint !== undefined && percent >= 0 && percent < 100 ? percent / 100 : 1
  if (!parts || (share === 1 && color?.startsWith('#'))) return color
  const mixed = parts.map((part) => Math.min(255, Math.max(0, Math.round(part * share + 255 * (1 - share)))))
  return `#${mixed.map((part) => part.toString(16).padStart(2, '0')).join('')}`
}
