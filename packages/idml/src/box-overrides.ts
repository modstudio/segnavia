// What a local override of a shaded or bordered paragraph has to restate. The box's parts add up, so
// a change to one is written with the values it composes with.
import { enabled, textWidthBox } from './paragraph-border.ts'
import { STYLE_PROPERTY_MAPPINGS } from './style-mappings.ts'

const BOX_PROPERTIES = [
  'SpaceBefore',
  'SpaceAfter',
  'LeftIndent',
  'RightIndent',
  ...Object.keys(STYLE_PROPERTY_MAPPINGS).filter((name) => /^Paragraph(Shading|Border)/.test(name)),
]

export interface BoxOverride {
  changed: Record<string, string>
  resetShading: boolean
  resetBorder: boolean
}

export function boxOverride(changed: Record<string, string>, values: Record<string, string>, base: Record<string, string>): BoxOverride {
  const resolved = { ...base, ...values }
  const turnedOff = (name: string) => enabled(base[name]) && values[name]?.trim().toLowerCase() === 'false'
  const reset = { resetShading: turnedOff('ParagraphShadingOn'), resetBorder: turnedOff('ParagraphBorderOn') }
  // Alignment places a box that fits its text, so it is one of that box's parts.
  const properties = textWidthBox(resolved) || textWidthBox(base) ? [...BOX_PROPERTIES, 'Justification'] : BOX_PROPERTIES
  const boxed = [base, resolved].some((style) => enabled(style['ParagraphShadingOn']) || enabled(style['ParagraphBorderOn']))
  if (!boxed || !Object.keys(changed).some((name) => properties.includes(name))) return { changed, ...reset }
  const output = { ...changed }
  for (const name of properties) {
    if (resolved[name] !== undefined) output[name] = resolved[name]
  }
  return { changed: output, ...reset }
}
