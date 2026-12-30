// The border an IDML paragraph draws round its box, and whether that box fits the text.
import type { TextDirection } from '@segnavia/format'
import { boxColor } from './box-color.ts'
import { formatRoundedNumber } from './positioned-box.ts'
import type { ReportCollector } from './report.ts'
import type { IdmlSwatch } from './types.ts'

export interface ParagraphBoxOptions {
  values: Record<string, string>
  mapped: Set<string>
  /** A local override turned the style's shading off. */
  resetShading: boolean
  /** A local override turned the style's border off. */
  resetBorder: boolean
  direction: TextDirection
  swatches: IdmlSwatch[]
  report: ReportCollector
  unsupported: Map<string, number>
  location: string
}

export function enabled(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'true'
}

export function boxNumber(values: Record<string, string>, mapped: Set<string>, name: string): number | undefined {
  if (!mapped.has(name)) return undefined
  const value = Number(values[name])
  return Number.isFinite(value) ? value : undefined
}

export function textWidthBox(values: Record<string, string>): boolean {
  return enabled(values['ParagraphBorderOn']) && values['ParagraphBorderWidth'] === 'TextWidth'
}

export interface ParagraphBorder {
  color: string
  textWidth: boolean
  declarations: string[]
}

function widthDeclarations(options: ParagraphBoxOptions): string[] | undefined {
  const { values, mapped, direction } = options
  const weight = (side: string) => Math.max(0, boxNumber(values, mapped, `ParagraphBorder${side}LineWeight`) ?? 1)
  const [start, end] = direction === 'rtl' ? (['Right', 'Left'] as const) : (['Left', 'Right'] as const)
  const sides = [
    ['block-start', weight('Top')],
    ['block-end', weight('Bottom')],
    ['inline-start', weight(start)],
    ['inline-end', weight(end)],
  ] as const
  if (sides.every(([, width]) => width === 0)) return undefined
  const [first] = sides
  if (sides.every(([, width]) => width === first[1])) return [`border-width:${formatRoundedNumber(first[1])}pt`]
  return sides.map(([side, width]) => `border-${side}-width:${formatRoundedNumber(width)}pt`)
}

function reportBorderOptions(options: ParagraphBoxOptions): void {
  const { values, report, unsupported, location } = options
  const type = values['ParagraphBorderType']
  if (type && !type.endsWith('/Solid') && type !== 'Solid') report.add(unsupported, 'ParagraphBorderType', location)
  if (values['ParagraphBorderTopOrigin'] && !['Ascent', 'AscentTopOrigin'].includes(values['ParagraphBorderTopOrigin'])) {
    report.add(unsupported, 'ParagraphBorderTopOrigin', location)
  }
  if (values['ParagraphBorderBottomOrigin'] && !['Descent', 'DescentBottomOrigin'].includes(values['ParagraphBorderBottomOrigin'])) {
    report.add(unsupported, 'ParagraphBorderBottomOrigin', location)
  }
}

export function paragraphBorder(options: ParagraphBoxOptions): ParagraphBorder | undefined {
  const { values, swatches, report, unsupported, location } = options
  if (!enabled(values['ParagraphBorderOn'])) return undefined
  const widths = widthDeclarations(options)
  if (!widths) return undefined
  const source = values['ParagraphBorderColor']
  if (!source) report.add(unsupported, 'ParagraphBorderColor', location)
  const color = boxColor(source, values['ParagraphBorderTint'], { swatches, report, location, property: 'ParagraphBorderColor' })
  if (!color) return undefined
  reportBorderOptions(options)
  const textWidth = textWidthBox(values)
  const width = textWidth ? ['inline-size:fit-content', 'max-inline-size:100%', 'box-sizing:border-box'] : ['inline-size:auto']
  return { color, textWidth, declarations: ['border-style:solid', ...widths, `border-color:${color}`, ...width] }
}
