// The declarations of an imported box, read as the text style's shading, border, padding and width.
import { type Dimension, HexColor, PADDING_SIDES, type TextStyle } from '@segnavia/format'

export interface FieldValue {
  value: unknown
  /** The declarations the value says in full. */
  properties: readonly string[]
}

export interface Field {
  /** The IDML properties that decide these declarations. */
  sources: readonly string[]
  /** The field's value, or undefined when it cannot say exactly what the declarations say. */
  read: (declarations: ReadonlyMap<string, string>) => FieldValue | undefined
}

export function dimension(css: string): Dimension | undefined {
  const match = /^(-?[\d.]+)(pt|em)$/.exec(css)
  const value = Number(match?.[1])
  const unit = match?.[2] === 'em' ? 'em' : 'pt'
  return match && `${String(value)}${unit}` === css ? { value, unit } : undefined
}

const CORNERS = ['start-start', 'start-end', 'end-start', 'end-end'].map((corner) => `border-${corner}-radius`)
const SIDES = ['block-start', 'block-end', 'inline-start', 'inline-end']
const BOX_SIDES = ['Top', 'Bottom', 'Left', 'Right']

const offsets = (group: string) => BOX_SIDES.map((side) => `${group}${side}Offset`)
const GROUND = ['ParagraphShadingOn', 'ParagraphShadingColor', 'ParagraphShadingTint']
const BORDER = [
  'ParagraphBorderOn',
  'ParagraphBorderColor',
  'ParagraphBorderTint',
  ...BOX_SIDES.map((side) => `ParagraphBorder${side}LineWeight`),
  ...['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].flatMap((corner) =>
    ['ParagraphShading', 'ParagraphBorder'].flatMap((group) => [`${group}${corner}CornerOption`, `${group}${corner}CornerRadius`]),
  ),
  'ParagraphDirection',
]

function shading(declarations: ReadonlyMap<string, string>): FieldValue | undefined {
  const value = HexColor.safeParse(declarations.get('background-color')).data
  return value === undefined ? undefined : { value, properties: ['background-color'] }
}

// Differing corners stay CSS; the border field then says only its color and width.
function radius(declarations: ReadonlyMap<string, string>): FieldValue | undefined {
  const [first, ...others] = CORNERS.map((property) => declarations.get(property))
  if (first === undefined || others.some((other) => other !== first)) return undefined
  const value = dimension(first)
  return value && { value, properties: CORNERS }
}

function border(declarations: ReadonlyMap<string, string>): FieldValue | undefined {
  const color = HexColor.safeParse(declarations.get('border-color')).data
  const width = dimension(declarations.get('border-width') ?? '')
  if (declarations.get('border-style') !== 'solid' || color === undefined || !width) return undefined
  const rounded = radius(declarations)
  const properties = ['border-style', 'border-color', 'border-width', ...(rounded?.properties ?? [])]
  return { value: { color, width, ...(rounded && { radius: rounded.value }) }, properties }
}

// Indents alone are not a box, so only a shaded or bordered paragraph's padding is a text style's.
function padding(declarations: ReadonlyMap<string, string>): FieldValue | undefined {
  if (!shading(declarations) && !border(declarations)) return undefined
  const sides: Partial<Record<(typeof PADDING_SIDES)[number], Dimension>> = {}
  const properties: string[] = []
  for (const [index, side] of PADDING_SIDES.entries()) {
    const property = `padding-${SIDES[index] ?? ''}`
    const css = declarations.get(property)
    if (css === undefined) continue
    const value = dimension(css)
    if (!value) return undefined
    sides[side] = value
    properties.push(property)
  }
  if (properties.length === 0) return undefined
  const [first, ...others] = PADDING_SIDES.map((side) => sides[side])
  const uniform = first && others.every((other) => other?.value === first.value && other.unit === first.unit)
  return { value: uniform ? first : sides, properties }
}

function boxWidth(declarations: ReadonlyMap<string, string>): FieldValue | undefined {
  const size = declarations.get('inline-size')
  if (size === 'auto') return { value: 'column', properties: ['inline-size'] }
  if (size !== 'fit-content') return undefined
  return { value: 'text', properties: ['inline-size', 'max-inline-size', 'box-sizing'] }
}

export const BOX_FIELDS = {
  shading: { sources: GROUND, read: shading },
  border: { sources: BORDER, read: border },
  padding: {
    sources: [
      'LeftIndent',
      'RightIndent',
      'ParagraphDirection',
      'ParagraphShadingOn',
      'ParagraphBorderOn',
      ...offsets('ParagraphShading'),
      ...offsets('ParagraphBorder'),
    ],
    read: padding,
  },
  boxWidth: { sources: ['ParagraphBorderOn', 'ParagraphBorderWidth'], read: boxWidth },
} satisfies Partial<Record<keyof TextStyle, Field>>
