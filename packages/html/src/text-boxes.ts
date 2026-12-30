import { flattenTextStyle, isPaddingSides, languageDirection, type MergedStyleSheet, PADDING_SIDES, type TextStyle } from '@segnavia/format'
import { type Element, isComment, isTag, isText } from 'domhandler'
import { headingTextBlock } from './book/dom.ts'
import { textStyleClass } from './style-names.ts'

export const joinedStart = 'data-segnavia-box-start'
export const joinedEnd = 'data-segnavia-box-end'

type Size = NonNullable<TextStyle['border']>['width'] | undefined

interface Box {
  shading?: string | undefined
  border?: string | undefined
  padding?: string | undefined
  boxWidth?: TextStyle['boxWidth']
}

const NO_PADDING = PADDING_SIDES.map(() => '0').join(' ')

// One size and the same size named on every side make the same box.
function paddingSizes(padding: NonNullable<TextStyle['padding']>, size: (value: Size) => string): string {
  return PADDING_SIDES.map((side) => size(isPaddingSides(padding) ? padding[side] : padding)).join(' ')
}

function boxSettings(style: TextStyle, sheet: MergedStyleSheet): Box {
  const color = (value: TextStyle['color']) => {
    const hex = (typeof value === 'object' ? sheet.tokens.colors[value.token]?.value : value)?.toLowerCase()
    return hex?.length === 4 ? hex.replace(/[0-9a-f]/g, (digit) => digit.repeat(2)) : hex
  }
  const size = (value: Size) => {
    const dimension = value && 'token' in value ? sheet.tokens.dimensions[value.token]?.value : value
    return dimension?.value ? `${String(dimension.value)}${dimension.unit}` : '0'
  }
  const { border, shading, padding, boxWidth } = style
  return {
    ...(shading && { shading: color(shading) }),
    ...(border && { border: JSON.stringify([color(border.color), size(border.width), size(border.radius)]) }),
    ...(padding && { padding: paddingSizes(padding, size) }),
    ...(boxWidth && { boxWidth }),
  }
}

interface BoxStyle {
  name: string
  settings: Box
  order: number
}

export function textBoxes(sheet: MergedStyleSheet): Map<string, BoxStyle> {
  const boxes = new Map<string, BoxStyle>()
  const entries = Object.entries(sheet.textStyles)
  if (!entries.some(([, { value }]) => value.shading ?? value.border ?? value.padding ?? value.boxWidth)) return boxes
  for (const origin of ['brand', 'document']) {
    for (const [name, entry] of entries) {
      if (entry.origin !== origin) continue
      const style = flattenTextStyle(entry.value, (parent) => sheet.textStyles[parent]?.value)
      boxes.set(textStyleClass(name), { name, settings: boxSettings(style, sheet), order: boxes.size })
    }
  }
  return boxes
}

function previousBlock(node: Element): Element | undefined {
  let previous = node.prev
  while (previous && (isComment(previous) || (isText(previous) && !previous.data.trim()))) previous = previous.prev
  return previous && isTag(previous) ? previous : undefined
}

function resolvedBox(node: Element, boxes: Map<string, BoxStyle>) {
  const classes = node.attribs['class']?.split(/\s+/) ?? []
  const styles = classes.flatMap((name) => boxes.get(name) ?? []).sort((a, b) => a.order - b.order)
  const box: Box = {}
  for (const style of styles) Object.assign(box, style.settings)
  const { shading, border, padding, boxWidth } = box
  return {
    fitted: boxWidth === 'text',
    key: shading || border || padding ? JSON.stringify([shading, border, padding ?? NO_PADDING]) : undefined,
    names: styles.map(({ name }) => name).join(' '),
  }
}

// Mark the source edges before pagination copies individual blocks into clipped windows.
export function joinTextBoxes(nodes: Element[], boxes: Map<string, BoxStyle>): boolean {
  const keys = new Map<Element, ReturnType<typeof resolvedBox>>()
  let changed = false
  for (const node of nodes) {
    if (!headingTextBlock(node)) continue
    const box = resolvedBox(node, boxes)
    if (box.fitted) {
      if (!node.attribs['dir']) {
        node.attribs['dir'] = languageDirection(node.attribs['lang']) ?? 'auto'
        changed = true
      }
      continue
    }
    if (!box.key) continue
    keys.set(node, box)
    const previous = previousBlock(node)
    const prior = previous && keys.get(previous)
    if (!previous || prior?.key !== box.key) continue
    previous.attribs[joinedEnd] = ''
    node.attribs[joinedStart] = prior.names
    changed = true
  }
  return changed
}
