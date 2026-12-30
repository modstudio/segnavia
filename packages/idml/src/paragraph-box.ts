// The CSS box of an IDML paragraph: its spacing and indents, and the shading and border round it.
import { boxColor } from './box-color.ts'
import { boxNumber, enabled, type ParagraphBorder, type ParagraphBoxOptions, paragraphBorder } from './paragraph-border.ts'
import { formatRoundedNumber, logicalCornerRadii } from './positioned-box.ts'

/** The IDML setting group whose offsets and corners give the box its edge. */
type BoxShape = 'ParagraphShading' | 'ParagraphBorder'

const PHYSICAL_CORNERS = ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'] as const

function points(output: string[], property: string, value: number): void {
  output.push(`${property}:${formatRoundedNumber(value)}pt`)
}

function optionalPoints(output: string[], property: string, value: number | undefined, scale = 1): void {
  if (value !== undefined) points(output, property, value * scale)
}

function combinedPoints(output: string[], property: string, base: number | undefined, adjustment: number | undefined, scale = 1): void {
  if (base === undefined && adjustment === undefined) return
  points(output, property, (base ?? 0) + (adjustment ?? 0) * scale)
}

function padding(
  options: ParagraphBoxOptions,
  output: string[],
  property: string,
  base: number | undefined,
  offset: number | undefined,
  offsetName: string,
): void {
  if (base === undefined && offset === undefined) return
  const value = (base ?? 0) + (offset ?? 0)
  if (value < 0) options.report.add(options.unsupported, offsetName, options.location)
  points(output, property, Math.max(0, value))
}

/** The space a box takes from the paragraph's space after. */
export function boxBottomOffset(values: Record<string, string>): number {
  const shape = enabled(values['ParagraphShadingOn'])
    ? 'ParagraphShading'
    : enabled(values['ParagraphBorderOn'])
      ? 'ParagraphBorder'
      : undefined
  const value = shape === undefined ? 0 : Number(values[`${shape}BottomOffset`])
  return Number.isFinite(value) ? value : 0
}

interface BoxSides {
  before: number | undefined
  after: number | undefined
  startIndent: number | undefined
  endIndent: number | undefined
}

function paragraphSides({ values, mapped, direction }: ParagraphBoxOptions): BoxSides {
  return {
    before: boxNumber(values, mapped, 'SpaceBefore'),
    after: boxNumber(values, mapped, 'SpaceAfter'),
    startIndent: boxNumber(values, mapped, direction === 'rtl' ? 'RightIndent' : 'LeftIndent'),
    endIndent: boxNumber(values, mapped, direction === 'rtl' ? 'LeftIndent' : 'RightIndent'),
  }
}

function alignment({ values, direction }: ParagraphBoxOptions): 'start' | 'center' | 'end' {
  if (values['Justification'] === 'CenterAlign') return 'center'
  return values['Justification'] === (direction === 'rtl' ? 'LeftAlign' : 'RightAlign') ? 'end' : 'start'
}

// A box that fits its text is placed by the margin its alignment leaves free, so only the other one
// takes the outward offset. Centred, unequal offsets move the box and leave the text where it was.
function textBoxMargins(options: ParagraphBoxOptions, output: string[], start: number, end: number): void {
  const side = alignment(options)
  if (side === 'start') points(output, 'margin-inline-start', -start)
  else output.push('margin-inline-start:auto')
  if (side === 'end') points(output, 'margin-inline-end', -end)
  else output.push('margin-inline-end:auto')
  if (side !== 'center' || start === end) return
  output.push('position:relative')
  points(output, 'inset-inline-start', (end - start) / 2)
}

function resetGeometry(options: ParagraphBoxOptions, output: string[]): void {
  const { before, after, startIndent, endIndent } = paragraphSides(options)
  points(output, 'margin-block-start', before ?? 0)
  points(output, 'margin-block-end', after ?? 0)
  points(output, 'padding-block-start', 0)
  points(output, 'padding-block-end', 0)
  points(output, 'padding-inline-start', Math.max(0, startIndent ?? 0))
  points(output, 'padding-inline-end', Math.max(0, endIndent ?? 0))
  points(output, 'margin-inline-start', 0)
  points(output, 'margin-inline-end', 0)
}

function boxGeometry(options: ParagraphBoxOptions, shape: BoxShape | undefined, textWidth: boolean, output: string[]): void {
  const { values, mapped, direction } = options
  const reset = options.resetShading || options.resetBorder
  if (reset && !shape) {
    resetGeometry(options, output)
    return
  }
  const { before, after, startIndent, endIndent } = paragraphSides(options)
  const offset = (side: string) =>
    shape === undefined ? undefined : (boxNumber(values, mapped, `${shape}${side}Offset`) ?? (reset ? 0 : undefined))
  const [startSide, endSide] = direction === 'rtl' ? (['Right', 'Left'] as const) : (['Left', 'Right'] as const)
  const top = offset('Top')
  const bottom = offset('Bottom')
  const startOffset = offset(startSide)
  const endOffset = offset(endSide)
  const name = (side: string) => `${shape ?? ''}${side}Offset`

  combinedPoints(output, 'margin-block-start', before, top, -1)
  combinedPoints(output, 'margin-block-end', after, bottom, -1)
  padding(options, output, 'padding-block-start', undefined, top, name('Top'))
  padding(options, output, 'padding-block-end', undefined, bottom, name('Bottom'))
  padding(options, output, 'padding-inline-start', startIndent, startOffset, name(startSide))
  padding(options, output, 'padding-inline-end', endIndent, endOffset, name(endSide))
  if (textWidth) textBoxMargins(options, output, startOffset ?? 0, endOffset ?? 0)
  else {
    optionalPoints(output, 'margin-inline-start', startOffset, -1)
    optionalPoints(output, 'margin-inline-end', endOffset, -1)
  }
}

function cornerRadius(options: ParagraphBoxOptions, shape: BoxShape, corner: string): number | undefined {
  const { values, mapped, report, unsupported, location } = options
  const optionName = `${shape}${corner}CornerOption`
  const option = values[optionName]
  if (!option || option === 'None' || option.endsWith('/None')) return undefined
  if (option !== 'RoundedCorner' && !option.endsWith('/RoundedCorner')) {
    report.add(unsupported, optionName, location)
    return undefined
  }
  return boxNumber(values, mapped, `${shape}${corner}CornerRadius`)
}

function cornerDeclarations(options: ParagraphBoxOptions, shape: BoxShape | undefined, output: string[]): void {
  const fallback = options.resetShading || options.resetBorder ? 0 : undefined
  const radius = (corner: string) => (shape === undefined ? undefined : cornerRadius(options, shape, corner)) ?? fallback
  const [topLeft, topRight, bottomLeft, bottomRight] = PHYSICAL_CORNERS.map(radius)
  const corners = { topLeft, topRight, bottomLeft, bottomRight }
  for (const [property, value] of Object.entries(logicalCornerRadii(corners, options.direction))) {
    if (value !== undefined) points(output, property, value)
  }
}

// One CSS box has one edge and one width. Where the shading gives them, a border that differs is reported.
function reportSecondEdge(options: ParagraphBoxOptions, border: ParagraphBorder): void {
  const { values, report, unsupported, location } = options
  const differs = (suffix: string) => Number(values[`ParagraphBorder${suffix}`] ?? 0) !== Number(values[`ParagraphShading${suffix}`] ?? 0)
  for (const side of ['Top', 'Bottom', 'Left', 'Right']) {
    if (differs(`${side}Offset`)) report.add(unsupported, `ParagraphBorder${side}Offset`, location)
  }
  for (const corner of PHYSICAL_CORNERS) {
    const rounded = (shape: BoxShape) => cornerRadius(options, shape, corner) ?? 0
    if (rounded('ParagraphBorder') !== rounded('ParagraphShading')) {
      report.add(unsupported, `ParagraphBorder${corner}CornerRadius`, location)
    }
  }
  if (border.textWidth && values['ParagraphShadingWidth'] !== 'TextWidth') report.add(unsupported, 'ParagraphShadingWidth', location)
}

function reportShadingOptions(options: ParagraphBoxOptions, textWidth: boolean): void {
  const { values, report, unsupported, location } = options
  const width = values['ParagraphShadingWidth']
  if (width && !['ColumnWidth', 'Column'].includes(width) && !(textWidth && width === 'TextWidth')) {
    report.add(unsupported, 'ParagraphShadingWidth', location)
  }
  if (values['ParagraphShadingTopOrigin'] && !['Ascent', 'AscentTopOrigin'].includes(values['ParagraphShadingTopOrigin'])) {
    report.add(unsupported, 'ParagraphShadingTopOrigin', location)
  }
  if (values['ParagraphShadingBottomOrigin'] && !['Descent', 'DescentBottomOrigin'].includes(values['ParagraphShadingBottomOrigin'])) {
    report.add(unsupported, 'ParagraphShadingBottomOrigin', location)
  }
  if (enabled(values['ParagraphShadingClipToFrame'])) report.add(unsupported, 'ParagraphShadingClipToFrame', location)
  if (enabled(values['ParagraphShadingSuppressPrinting'])) report.add(unsupported, 'ParagraphShadingSuppressPrinting', location)
}

function groundDeclarations(options: ParagraphBoxOptions, textWidth: boolean, output: string[]): void {
  const { values, swatches, report, unsupported, location } = options
  if (!values['ParagraphShadingColor']) report.add(unsupported, 'ParagraphShadingColor', location)
  const source = { swatches, report, location, property: 'ParagraphShadingColor' }
  const color = boxColor(values['ParagraphShadingColor'], values['ParagraphShadingTint'], source)
  if (color) output.push(`background-color:${color}`)
  reportShadingOptions(options, textWidth)
}

export function paragraphBoxDeclarations(options: ParagraphBoxOptions): string[] {
  const shaded = enabled(options.values['ParagraphShadingOn'])
  const border = paragraphBorder(options)
  const shape = shaded ? 'ParagraphShading' : border ? 'ParagraphBorder' : undefined
  const textWidth = border?.textWidth ?? false
  const output: string[] = []
  boxGeometry(options, shape, textWidth, output)
  if (options.resetShading) output.push('background-color:transparent')
  if (options.resetBorder) output.push('border-width:0pt', 'inline-size:auto')
  cornerDeclarations(options, shape, output)
  if (shaded) groundDeclarations(options, textWidth, output)
  if (border) output.push(...border.declarations)
  if (shaded && border) reportSecondEdge(options, border)
  return output
}
