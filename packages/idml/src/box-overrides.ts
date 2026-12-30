// What a local override of a shaded or bordered paragraph has to restate. The box's parts add up, so
// a change to one is written with the values it composes with.
import { textWidthBox } from './paragraph-border.ts'
import { boxProperties } from './style-mappings.ts'
import { disabled, enabled } from './xml.ts'

const PAINTED = ['LeftIndent', 'RightIndent', ...boxProperties('paragraph-shading'), ...boxProperties('paragraph-border')]
const BOX_PROPERTIES = ['SpaceBefore', 'SpaceAfter', ...PAINTED]

export interface BoxOverride {
  changed: Record<string, string>
  resetShading: boolean
  resetBorder: boolean
  resetTextBox: boolean
  /** The override changes what a boxed style paints. Neighbours join by the style, so it may still join one. */
  mayJoin: boolean
}

export function boxOverride(changed: Record<string, string>, values: Record<string, string>, base: Record<string, string>): BoxOverride {
  const resolved = { ...base, ...values }
  const turnedOff = (name: string) => enabled(base[name]) && disabled(values[name])
  const boxed = (style: Record<string, string>) => enabled(style['ParagraphShadingOn']) || enabled(style['ParagraphBorderOn'])
  const names = Object.keys(changed)
  const reset = {
    resetShading: turnedOff('ParagraphShadingOn'),
    resetBorder: turnedOff('ParagraphBorderOn'),
    resetTextBox: textWidthBox(base),
    mayJoin: boxed(base) && names.some((name) => PAINTED.includes(name)),
  }
  // Alignment and direction place a box that fits its text, so they are among that box's parts.
  const fitted = textWidthBox(resolved) || textWidthBox(base)
  const properties = fitted ? [...BOX_PROPERTIES, 'Justification', 'ParagraphDirection'] : BOX_PROPERTIES
  if (!(boxed(base) || boxed(resolved)) || !names.some((name) => properties.includes(name))) return { changed, ...reset }
  const output = { ...changed }
  for (const name of properties) {
    if (resolved[name] !== undefined) output[name] = resolved[name]
  }
  return { changed: output, ...reset }
}
