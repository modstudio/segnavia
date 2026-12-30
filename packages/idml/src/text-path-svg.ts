// A story set on its path as SVG: `<path>` and `<text><textPath>`, one line.
import { ABSOLUTE_PX, resolveDirection, type TextDirection } from '@segnavia/format'
import serialize from 'dom-serializer'
import { type AnyNode, Element, isTag, isText, Text } from 'domhandler'
import { parseDocument } from 'htmlparser2'
import type { PathDrawing } from './placed-art.ts'
import { formatRoundedNumber } from './positioned-box.ts'
import type { StoryHtmlResult } from './stories.ts'
import { paragraphRanges, rangeAttributes } from './story-tokens.ts'
import type { StyleMapper } from './styles.ts'
import { pathData } from './svg-path.ts'
import { bracketRange, pathLength, pathRun } from './text-path-geometry.ts'
import type { IdmlBounds, IdmlPathPoint, IdmlPoint, IdmlStory, IdmlTextNode, IdmlTextPath } from './types.ts'

// The drawing's user unit is a CSS pixel, so a text style's point size is its true size.
const PX_PER_PT = Number(ABSOLUTE_PX['pt'])
const DEFAULT_POINT_SIZE = 12
const BASELINES: Record<string, string> = {
  BaselineTextAlignment: 'alphabetic',
  CenterTextAlignment: 'central',
  AscenderTextAlignment: 'text-before-edge',
  DescenderTextAlignment: 'text-after-edge',
}
type Side = 'left' | 'center' | 'right'
const SIDES: Record<string, Side> = {
  LeftAlign: 'left',
  LeftJustified: 'left',
  CenterAlign: 'center',
  CenterJustified: 'center',
  RightAlign: 'right',
  RightJustified: 'right',
}

export interface PathLine {
  points: IdmlPathPoint[]
  open: boolean
  length: number
  start: number
  end: number
  /** The bounds of the outline's points. */
  bounds: IdmlBounds
}

const numberOf = (value: string | undefined): number | undefined => (value === undefined ? undefined : Number(value))

// A flipped line runs the outline the other way, so its range is measured from the other end.
function flipped(line: PathLine): PathLine {
  const { points, open, length, start, end } = line
  const reversed = [...points].reverse().map(({ anchor, left, right }) => ({ anchor, left: right, right: left }))
  const from = open ? length - end : (((length - end) % length) + length) % length
  return { ...line, points: reversed, start: from, end: from + (end - start) }
}

/** The one outline the text runs along, or why the item gives none. */
export function pathLine(path: IdmlTextPath): PathLine | string {
  const [outline, ...others] = path.paths
  const { bounds } = path
  if (!(outline && bounds) || outline.points.length < 2) return 'no path'
  if (others.length > 0) return 'compound path'
  if (path.transform !== 'rigid') return `${path.transform} item`
  const points = pathRun(outline)
  const length = pathLength(points)
  const { StartBracket, EndBracket } = path.settings
  const range = bracketRange(length, outline.open, { start: numberOf(StartBracket), end: numberOf(EndBracket) })
  if (!range) return 'brackets'
  const line = { points, open: outline.open, length, bounds, ...range }
  return path.settings['FlipPathEffect'] === 'Flipped' ? flipped(line) : line
}

export interface PathSettings {
  baseline: string
  /** Settings the drawing goes without. */
  ignored: string[]
}

/** The settings the drawing takes, or the one that changes it past drawing. */
export function pathSettings({ settings, strokeWeight }: IdmlTextPath): PathSettings | string {
  const { PathEffect = 'RainbowPathEffect' } = settings
  const { PathAlignment = 'CenterPathAlignment', TextAlignment = 'BaselineTextAlignment', PathSpacing = '0' } = settings
  if (PathEffect !== 'RainbowPathEffect') return `PathEffect:${PathEffect}`
  // Without a stroke weight the top, bottom and centre of the path are one line.
  if (PathAlignment !== 'CenterPathAlignment' && strokeWeight > 0) return `PathAlignment:${PathAlignment}`
  const baseline = BASELINES[TextAlignment]
  if (!baseline) return `TextAlignment:${TextAlignment}`
  return { baseline, ignored: Number(PathSpacing) === 0 ? [] : [`PathSpacing:${PathSpacing}`] }
}

export interface PathText {
  runs: (Element | Text)[]
  direction: TextDirection
  side: Side
  /** The largest point size, the room the letters need around the path. */
  size: number
  ignored: string[]
}

const blank = (nodes: AnyNode[]): boolean =>
  nodes.every((node) => (isText(node) ? !node.data.trim() : isTag(node) && (node.name === 'br' || blank(node.children))))

// Styled runs become spans of the line; anything that is not running text has no place on it.
function run(node: AnyNode): Element | Text | undefined {
  if (isText(node)) return new Text(node.data)
  if (!isTag(node) || node.name !== 'span' || node.attribs['class']?.split(' ').includes('idml-anchored')) return undefined
  const children = runsOf(node.children)
  return children && new Element('tspan', { ...node.attribs }, children)
}

function runsOf(nodes: AnyNode[]): (Element | Text)[] | undefined {
  const runs = nodes.flatMap((node) => run(node) ?? [])
  return runs.length === nodes.length ? runs : undefined
}

function largestSize(root: IdmlTextNode | undefined, styles: StyleMapper): number {
  const sizes: number[] = []
  const walk = (node: IdmlTextNode, inherited: number) => {
    let size = inherited
    const kind = node.name === 'ParagraphStyleRange' ? 'paragraph' : node.name === 'CharacterStyleRange' ? 'character' : undefined
    if (kind) {
      const attributes = rangeAttributes(node)
      const style = attributes[kind === 'paragraph' ? 'AppliedParagraphStyle' : 'AppliedCharacterStyle']
      size = Number(attributes['PointSize'] ?? styles.flattened(style, kind)['PointSize'] ?? inherited)
      if (kind === 'character') sizes.push(size)
    }
    for (const child of node.children) walk(child, size)
  }
  if (root) walk(root, DEFAULT_POINT_SIZE)
  return Math.max(DEFAULT_POINT_SIZE, ...sizes.filter(Number.isFinite))
}

function justification(root: IdmlTextNode | undefined, styles: StyleMapper): string | undefined {
  const [range] = root ? paragraphRanges(root) : []
  if (!range) return undefined
  const attributes = rangeAttributes(range)
  return attributes['Justification'] ?? styles.flattened(attributes['AppliedParagraphStyle'], 'paragraph')['Justification']
}

/** The story as the one line a path holds, or why it is not one. */
export function pathText(
  { story, mapped }: { story: IdmlStory; mapped: StoryHtmlResult },
  { styles, bookDirection }: { styles: StyleMapper; bookDirection: TextDirection },
): PathText | string {
  const blocks = parseDocument(mapped.html).children.filter((node) => !isText(node) || node.data.trim())
  const lines = blocks.filter((node) => !blank([node]))
  const [line] = lines
  if (lines.length > 1) return 'multiple paragraphs'
  if (!line || !isTag(line) || line.name !== 'p') return 'unsupported content'
  const runs = runsOf(line.children)
  if (!runs) return 'unsupported content'
  const { dir, ...attributes } = line.attribs
  const direction = dir === 'rtl' || dir === 'ltr' ? dir : bookDirection
  const value = justification(story.root, styles)
  const side = value === undefined ? undefined : SIDES[value]
  return {
    runs: [new Element('tspan', attributes, runs)],
    direction: resolveDirection(direction, undefined, ''),
    side: side ?? (direction === 'rtl' ? 'right' : 'left'),
    size: largestSize(story.root, styles),
    ignored: value !== undefined && side === undefined ? [`Justification:${value}`] : [],
  }
}

// Brackets and alignment are sides of the line as seen; SVG anchors name the text's own start and end.
function anchoring(side: Side, direction: TextDirection, { start, end }: PathLine): { anchor: string; offset: number } {
  if (side === 'center') return { anchor: 'middle', offset: (start + end) / 2 }
  const leading = side === (direction === 'rtl' ? 'right' : 'left')
  return { anchor: leading ? 'start' : 'end', offset: side === 'left' ? start : end }
}

// A closed path is drawn twice over, so text that passes the first anchor runs on.
function drawnPath({ points, open }: PathLine, origin: IdmlPoint): string {
  const scaled = ([x, y]: IdmlPoint): IdmlPoint => [(x - origin[0]) * PX_PER_PT, (y - origin[1]) * PX_PER_PT]
  const turns = open ? points : [...points, ...points.slice(1)]
  const moved = turns.map(({ anchor, left, right }) => ({ anchor: scaled(anchor), left: scaled(left), right: scaled(right) }))
  return pathData({ open: true, points: moved }, [0, 0])
}

const grown = ({ left, top, right, bottom }: IdmlBounds, by: number): IdmlBounds => ({
  left: left - by,
  top: top - by,
  right: right + by,
  bottom: bottom + by,
})

export function textPathSvg(path: IdmlTextPath, line: PathLine, { baseline }: PathSettings, text: PathText): PathDrawing {
  const bounds = grown(line.bounds, text.size)
  const width = bounds.right - bounds.left
  const height = bounds.bottom - bounds.top
  const id = `idml-text-path-${path.id}`
  const { anchor, offset } = anchoring(text.side, text.direction, line)
  const textPath = new Element('textPath', { href: `#${id}`, startOffset: formatRoundedNumber(offset * PX_PER_PT) }, text.runs)
  const label = new Element(
    'text',
    { direction: text.direction, 'text-anchor': anchor, 'dominant-baseline': baseline, fill: 'currentColor' },
    [textPath],
  )
  const outline = new Element('path', { id, d: drawnPath(line, [bounds.left, bounds.top]), fill: 'none' }, [])
  return {
    bounds,
    markup: (style) => {
      const svg = new Element(
        'svg',
        {
          class: 'idml-text-path',
          style,
          viewBox: `0 0 ${formatRoundedNumber(width * PX_PER_PT)} ${formatRoundedNumber(height * PX_PER_PT)}`,
          width: `${formatRoundedNumber(width)}pt`,
          height: `${formatRoundedNumber(height)}pt`,
          xmlns: 'http://www.w3.org/2000/svg',
        },
        [new Element('defs', {}, [outline]), label],
      )
      return serialize(svg, { xmlMode: false, encodeEntities: 'utf8' })
    },
  }
}
