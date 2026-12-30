import type { TextDirection } from '@segnavia/format'
import { applyTransform, itemState, itemTransform, onLayer, placementBounds, pointValue } from './placements.ts'
import { formatRoundedNumber, logicalCornerRadii } from './positioned-box.ts'
import { flattenedStyle } from './styles.ts'
import { paintsNothing } from './swatch-color.ts'
import type { IdmlAnchoredFrame, IdmlStory, IdmlStyle, IdmlTextNode, ItemState } from './types.ts'
import { SHAPE_ELEMENTS } from './unsupported-elements.ts'

function descendants(node: IdmlTextNode): IdmlTextNode[] {
  return node.children.flatMap((child) => [child, ...descendants(child)])
}

function width(node: IdmlTextNode): number | undefined {
  const transform = itemTransform(node.attributes.ItemTransform)
  const anchors = descendants(node).flatMap((child) => {
    const point = pointValue(child.attributes.Anchor)
    return point ? [applyTransform(transform, point)] : []
  })
  const bounds = placementBounds(anchors)
  if (!bounds) return undefined
  const value = bounds.right - bounds.left
  return value > 0 ? value : undefined
}

interface AnchoredNode {
  node: IdmlTextNode
  state: ItemState & { hidden: boolean }
}

const PAGE_ITEMS: ReadonlySet<string> = new Set(['Group', 'TextFrame', ...SHAPE_ELEMENTS])

// A group or shape passes its layer and visibility to the frames inside it, as on a spread.
function anchoredNodes(parent: IdmlTextNode, inherited: AnchoredNode['state']): AnchoredNode[] {
  return parent.children.flatMap((node) => {
    const state = PAGE_ITEMS.has(node.name) ? itemState(node.attributes, inherited) : inherited
    return [...(node.name === 'TextFrame' ? [{ node, state }] : []), ...anchoredNodes(node, state)]
  })
}

const finite = (value: string | undefined): number | undefined => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function corner(values: Record<string, string>, name: 'TopLeft' | 'TopRight' | 'BottomLeft' | 'BottomRight'): number | undefined {
  const option = values[`${name}CornerOption`] ?? values.CornerOption
  const radius = finite(values[`${name}CornerRadius`] ?? values.CornerRadius)
  return option && !option.endsWith('None') && radius && radius > 0 ? radius : undefined
}

function anchoredFrame({ node, state }: AnchoredNode, styles: IdmlStyle[]): IdmlAnchoredFrame | undefined {
  const story = node.attributes.ParentStory
  if (!story) return undefined
  const setting = node.children
    .find((child) => child.name === 'Properties')
    ?.children.find((child) => child.name === 'AnchoredObjectSetting')
  const style = flattenedStyle(styles, node.attributes.AppliedObjectStyle, 'object')
  const values = { ...style, ...node.attributes }
  const strokeWeight = finite(values.StrokeWeight)
  const strokeColor = values.StrokeColor
  const corners = {
    topLeft: corner(values, 'TopLeft'),
    topRight: corner(values, 'TopRight'),
    bottomLeft: corner(values, 'BottomLeft'),
    bottomRight: corner(values, 'BottomRight'),
  }
  const { layer, hidden } = state
  const anchorYoffset = finite(setting?.attributes.AnchorYoffset)
  return {
    story,
    location: node.location,
    ...onLayer(layer),
    ...(hidden ? { hidden } : {}),
    width: width(node),
    position: setting?.attributes.AnchoredPosition ?? 'InlinePosition',
    ...(anchorYoffset === undefined ? {} : { anchorYoffset }),
    ...(values.FillColor && !paintsNothing(values.FillColor) ? { fill: values.FillColor } : {}),
    ...(strokeWeight && strokeWeight > 0 && strokeColor && !paintsNothing(strokeColor)
      ? { stroke: { color: strokeColor, weight: strokeWeight } }
      : {}),
    ...(Object.values(corners).some((value) => value !== undefined) ? { corners } : {}),
  }
}

export function parseAnchoredFrames(stories: IdmlStory[], styles: IdmlStyle[]): IdmlAnchoredFrame[] {
  return stories.flatMap((story) =>
    story.root ? anchoredNodes(story.root, { hidden: false }).flatMap((found) => anchoredFrame(found, styles) ?? []) : [],
  )
}

function cornerDeclarations(frame: IdmlAnchoredFrame, direction: TextDirection): string[] {
  const corners = frame.corners
  if (!corners) return []
  return Object.entries(logicalCornerRadii(corners, direction)).flatMap(([property, value]) =>
    value === undefined ? [] : [`${property}:${formatRoundedNumber(value)}pt`],
  )
}

export function anchoredFrameStyle(
  frame: IdmlAnchoredFrame,
  resolveColor: (color: string) => string | undefined,
  direction: TextDirection,
): string {
  const output = [`display:inline-block`, `inline-size:${formatRoundedNumber(frame.width ?? 0)}pt`, `vertical-align:baseline`]
  const fill = frame.fill ? resolveColor(frame.fill) : undefined
  if (fill && fill !== 'none') output.push(`background:${fill}`)
  const stroke = frame.stroke ? resolveColor(frame.stroke.color) : undefined
  if (stroke && stroke !== 'none' && frame.stroke) output.push(`border:${formatRoundedNumber(frame.stroke.weight)}pt solid ${stroke}`)
  output.push(...cornerDeclarations(frame, direction))
  return output.join(';')
}
