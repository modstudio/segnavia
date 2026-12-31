// The CSS declarations that resolved IDML formatting amounts to.
import type { TextDirection } from '@segnavia/format'
import { compositionStyleDeclarations } from './composition-style.ts'
import { paragraphBoxDeclarations } from './paragraph-box.ts'
import type { ReportCollector } from './report.ts'
import { consumesStyleProperty, stylePropertyMapping } from './style-mappings.ts'
import { resolveSwatchColor } from './swatch-color.ts'
import type { IdmlSwatch } from './types.ts'

export type FontDeclarations = (family: string | undefined, style: string | undefined) => string[]

interface DeclarationInput {
  values: Record<string, string>
  direction: TextDirection
  swatches: IdmlSwatch[]
  fonts: FontDeclarations
  report: ReportCollector
  unsupported: Map<string, number>
  location: string
  resetShading: boolean
  resetBorder: boolean
  resetTextBox: boolean
}

function hasCssMapping(names: Set<string>, css: string): boolean {
  return [...names].some((name) => {
    const mapping = stylePropertyMapping(name)
    return mapping?.kind === 'css' && mapping.css === css
  })
}

function textDeclarations(values: Record<string, string>, mapped: Set<string>, output: string[]): void {
  const capitalization = values['Capitalization']
  if (mapped.has('Capitalization') && (capitalization === 'AllCaps' || capitalization === 'SmallCaps' || capitalization === 'Normal')) {
    output.push(
      capitalization === 'AllCaps' ? 'text-transform:uppercase' : 'text-transform:none',
      capitalization === 'SmallCaps' ? 'font-variant-caps:small-caps' : 'font-variant-caps:normal',
    )
  }
  if (mapped.has('Underline') && (values['Underline'] === 'true' || values['Underline'] === 'Underline'))
    output.push('text-decoration-line:underline')
}

export function idmlDeclarations(input: DeclarationInput): string[] {
  const { values, direction, swatches, report, unsupported, location, resetShading, resetBorder, resetTextBox } = input
  const output: string[] = []
  output.push(...input.fonts(values['AppliedFont'], values['FontStyle']))
  const mapped = new Set(Object.keys(values).filter(consumesStyleProperty))
  const pt = (name: string, property: string) => {
    if (!mapped.has(name)) return
    const value = Number(values[name])
    if (Number.isFinite(value)) output.push(`${property}:${value}pt`)
  }
  pt('PointSize', 'font-size')
  if (mapped.has('Leading') && values['Leading'] === 'Auto')
    output.push(`line-height:${String((Number(values['AutoLeading']) || 120) / 100)}`)
  else pt('Leading', 'line-height')
  const tracking = Number(values['Tracking'])
  if (mapped.has('Tracking') && Number.isFinite(tracking)) output.push(`letter-spacing:${tracking / 1000}em`)
  pt('FirstLineIndent', 'text-indent')
  output.push(
    ...paragraphBoxDeclarations({
      values,
      mapped,
      resetShading,
      resetBorder,
      resetTextBox,
      direction,
      swatches,
      report,
      unsupported,
      location,
    }),
  )
  textDeclarations(values, mapped, output)
  output.push(...compositionStyleDeclarations({ values, mapped, report, unsupported, location }))
  if (mapped.has('Justification')) justification(input, output)
  if (hasCssMapping(mapped, 'keeps')) keeps(values, output)
  if (mapped.has('StartParagraph') && values['StartParagraph'] && values['StartParagraph'] !== 'Anywhere') {
    report.add(unsupported, `StartParagraph:${values['StartParagraph']}`, location)
  }
  const color = mapped.has('FillColor') ? resolveSwatchColor(values['FillColor'], swatches, report, location, 'text') : undefined
  if (color) output.push(`color:${color}`)
  return output
}

function justification({ values, direction, report, unsupported, location }: DeclarationInput, output: string[]): void {
  const value = values['Justification']
  if (!value) return
  const side = (physical: 'left' | 'right') => (physical === (direction === 'rtl' ? 'right' : 'left') ? 'start' : 'end')
  if (value === 'LeftAlign' || value === 'RightAlign') output.push(`text-align:${side(value === 'LeftAlign' ? 'left' : 'right')}`)
  else if (value === 'CenterAlign') output.push('text-align:center')
  else if (value === 'FullyJustified') output.push('text-align:justify', 'text-align-last:justify')
  else if (value.endsWith('Justified')) {
    output.push('text-align:justify')
    if (value.startsWith('Left')) output.push(`text-align-last:${side('left')}`)
    else if (value.startsWith('Right')) output.push(`text-align-last:${side('right')}`)
    else if (value.startsWith('Center')) output.push('text-align-last:center')
  } else if (value === 'ToBindingSide' || value === 'AwayFromBindingSide') {
    report.add(unsupported, `Justification:${value}`, location)
  }
}

function keeps(values: Record<string, string>, output: string[]): void {
  if ((Number(values['KeepWithNext']) || 0) > 0) output.push('break-after:avoid')
  if (values['KeepLinesTogether'] === 'true' && values['KeepAllLinesTogether'] === 'true') output.push('break-inside:avoid')
  else if (values['KeepLinesTogether'] === 'true') {
    const first = Number(values['KeepFirstLines'])
    const last = Number(values['KeepLastLines'])
    if (Number.isInteger(first) && first > 0) output.push(`orphans:${first}`)
    if (Number.isInteger(last) && last > 0) output.push(`widows:${last}`)
  }
}
