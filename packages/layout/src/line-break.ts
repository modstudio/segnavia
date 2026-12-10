export interface Box {
  type: 'box'
  width: number
}
export interface Glue {
  type: 'glue'
  width: number
  stretch: number
  shrink: number
}
export interface Penalty {
  type: 'penalty'
  width: number
  penalty: number
  flagged?: boolean | undefined
}
type Item = Box | Glue | Penalty
interface Breakpoint {
  index: number
  penalty: number
  flagged: boolean
  forced: boolean
}
interface Node {
  breakpoint: Breakpoint
  previous?: Node | undefined
  line: number
  ratio: number
  demerits: number
  fitness: number
}
interface Options {
  minRatio?: number | undefined
  maxRatio?: number | undefined
  emergencyStretch?: number | undefined
  linePenalty?: number | undefined
  flaggedDemerits?: number | undefined
  fitnessDemerits?: number | undefined
}

type Settings = Required<Options>

interface Pass {
  hyphens: boolean
  settings: Settings
  enforceLimits: boolean
}

const CHUNK_ITEMS = 2_000
const INFINITE_BADNESS = 10_000

function breakpoints(items: readonly Item[]): Breakpoint[] {
  const points: Breakpoint[] = []
  for (let index = 0; index < items.length; index++) {
    const item = items[index]
    if (!item) continue
    if (item.type === 'glue' && items[index - 1]?.type === 'box') {
      points.push({ index, penalty: 0, flagged: false, forced: false })
    } else if (item.type === 'penalty' && item.penalty < Number.POSITIVE_INFINITY) {
      points.push({ index, penalty: item.penalty, flagged: item.flagged === true, forced: item.penalty === Number.NEGATIVE_INFINITY })
    }
  }
  const last = points.at(-1)
  if (!last?.forced || last.index < items.length - 1) {
    points.push({ index: items.length, penalty: Number.NEGATIVE_INFINITY, flagged: false, forced: true })
  }
  return points
}

function prefixes(items: readonly Item[]) {
  const width = [0]
  const stretch = [0]
  const shrink = [0]
  const forced = [0]
  for (const item of items) {
    width.push((width.at(-1) ?? 0) + (item.type === 'penalty' ? 0 : item.width))
    stretch.push((stretch.at(-1) ?? 0) + (item.type === 'glue' ? item.stretch : 0))
    shrink.push((shrink.at(-1) ?? 0) + (item.type === 'glue' ? item.shrink : 0))
    forced.push((forced.at(-1) ?? 0) + (item.type === 'penalty' && item.penalty === Number.NEGATIVE_INFINITY ? 1 : 0))
  }
  return { width, stretch, shrink, forced }
}

function lineStart(items: readonly Item[], previous: Breakpoint): number {
  let start = previous.index + 1
  while (true) {
    const item = items[start]
    if (item === undefined) return start
    if (item.type !== 'glue' && (item.type !== 'penalty' || item.penalty === Number.NEGATIVE_INFINITY)) return start
    start++
  }
}

function breakpointStarts(items: readonly Item[], points: readonly Breakpoint[], startPoint: Breakpoint): number[] {
  const starts: number[] = []
  starts[startPoint.index + 1] = lineStart(items, startPoint)
  for (const point of points) starts[point.index + 1] = lineStart(items, point)
  return starts
}

function adjustment(
  ...args: [
    items: readonly Item[],
    sums: ReturnType<typeof prefixes>,
    start: number,
    current: Breakpoint,
    target: number,
    emergencyStretch: number,
    infiniteBadness: number,
  ]
): { ratio: number; badness: number } {
  const [items, sums, start, current, target, emergencyStretch, infiniteBadness] = args
  const end = current.index
  const penaltyWidth = end < items.length && items[end]?.type === 'penalty' ? items[end].width : 0
  const natural = (sums.width[end] ?? 0) - (sums.width[start] ?? 0) + penaltyWidth
  const difference = target - natural
  if (difference === 0) return { ratio: 0, badness: 0 }
  if (difference > 0) {
    const stretch = (sums.stretch[end] ?? 0) - (sums.stretch[start] ?? 0) + emergencyStretch
    if (stretch > 0) return adjustmentForRatio(difference / stretch)
    return { ratio: Number.POSITIVE_INFINITY, badness: overflowBadness(difference, target, infiniteBadness) }
  }
  const shrink = (sums.shrink[end] ?? 0) - (sums.shrink[start] ?? 0)
  if (shrink > 0) return adjustmentForRatio(difference / shrink)
  return { ratio: Number.NEGATIVE_INFINITY, badness: overflowBadness(difference, target, infiniteBadness) }
}

function overflowBadness(difference: number, target: number, infiniteBadness: number): number {
  return infiniteBadness * (1 + Math.abs(difference) / Math.max(1, Math.abs(target)))
}

function fitnessClass(ratio: number): number {
  if (ratio < -0.5) return 0
  if (ratio <= 0.5) return 1
  if (ratio <= 1) return 2
  return 3
}

function adjustmentForRatio(ratio: number): { ratio: number; badness: number } {
  return { ratio, badness: 100 * Math.abs(ratio) ** 3 }
}

function lineDemerits(
  ...args: [previous: Node, point: Breakpoint, ratio: number, adjustmentBadness: number, settings: Settings]
): number {
  const [previous, point, ratio, adjustmentBadness, settings] = args
  const base = (settings.linePenalty + adjustmentBadness) ** 2
  const penalty = point.forced ? 0 : Math.sign(point.penalty) * point.penalty ** 2
  const flagged = previous.breakpoint.flagged && point.flagged ? settings.flaggedDemerits : 0
  const fitness = Math.abs(previous.fitness - fitnessClass(ratio)) > 1 ? settings.fitnessDemerits : 0
  return Math.max(0, base + penalty) + flagged + fitness
}

function hasSkippedForced(sums: ReturnType<typeof prefixes>, start: number, current: Breakpoint): boolean {
  start = Math.min(start, current.index)
  return (sums.forced[current.index] ?? 0) - (sums.forced[start] ?? 0) > 0
}

function overfullPastShrink(sums: ReturnType<typeof prefixes>, start: number, current: Breakpoint, target: number): boolean {
  const end = current.index
  const natural = (sums.width[end] ?? 0) - (sums.width[start] ?? 0)
  const shrink = (sums.shrink[end] ?? 0) - (sums.shrink[start] ?? 0)
  return natural - shrink > target
}

function candidateNode(
  ...args: [
    items: readonly Item[],
    sums: ReturnType<typeof prefixes>,
    widths: readonly number[],
    widthOffset: number,
    settings: Settings,
    enforceLimits: boolean,
    previous: Node,
    point: Breakpoint,
    start: number,
    infiniteBadness: number,
  ]
): Node | undefined {
  const [items, sums, widths, widthOffset, settings, enforceLimits, previous, point, start, infiniteBadness] = args
  if (hasSkippedForced(sums, start, point)) return undefined
  const widthIndex = widthOffset + previous.line
  const target = widths[widthIndex] ?? widths.at(-1) ?? 0
  const measured = adjustment(items, sums, start, point, target, settings.emergencyStretch, infiniteBadness)
  if (enforceLimits && (measured.ratio < settings.minRatio || measured.ratio > settings.maxRatio)) return undefined
  const fitness = fitnessClass(measured.ratio)
  return {
    breakpoint: point,
    previous,
    line: previous.line + 1,
    ratio: measured.ratio,
    demerits: previous.demerits + lineDemerits(previous, point, measured.ratio, measured.badness, settings),
    fitness,
  }
}

function candidatesAtPoint(
  ...args: [
    items: readonly Item[],
    sums: ReturnType<typeof prefixes>,
    widths: readonly number[],
    widthOffset: number,
    settings: Settings,
    enforceLimits: boolean,
    singleMeasure: boolean,
    nodes: readonly Node[],
    point: Breakpoint,
    starts: readonly number[],
    infiniteBadness: number,
  ]
): Node[] {
  const [items, sums, widths, widthOffset, settings, enforceLimits, singleMeasure, nodes, point, starts, infiniteBadness] = args
  const best: (Node | undefined)[] = []
  for (const previous of nodes) {
    const start = starts[previous.breakpoint.index + 1] ?? 0
    const candidate = candidateNode(items, sums, widths, widthOffset, settings, enforceLimits, previous, point, start, infiniteBadness)
    if (!candidate) continue
    const key = singleMeasure ? candidate.fitness : candidate.line * 4 + candidate.fitness
    const held = best[key]
    if (!held || candidate.demerits < held.demerits) best[key] = candidate
  }
  return best.filter((node): node is Node => node !== undefined)
}

function survivingNodes(
  ...args: [
    active: Node[],
    point: Breakpoint,
    sums: ReturnType<typeof prefixes>,
    starts: readonly number[],
    widths: readonly number[],
    widthOffset: number,
    enforceLimits: boolean,
  ]
): Node[] {
  const [active, point, sums, starts, widths, widthOffset, enforceLimits] = args
  if (point.forced) return []
  const removed: Node[] = []
  const surviving: Node[] = []
  const finalWidth = widths.at(-1) ?? 0
  for (const node of active) {
    const target = widths[widthOffset + node.line] ?? finalWidth
    const start = starts[node.breakpoint.index + 1] ?? 0
    if (overfullPastShrink(sums, start, point, target)) removed.push(node)
    else surviving.push(node)
  }
  if (!enforceLimits && surviving.length === 0 && removed.length > 0) {
    surviving.push(removed.reduce((best, node) => (node.demerits < best.demerits ? node : best)))
  }
  return surviving
}

function solve(
  ...args: [
    items: readonly Item[],
    widths: readonly number[],
    widthOffset: number,
    pass: Pass,
    initial: { flagged: boolean; fitness: number },
    infiniteBadness: number,
  ]
): Node | undefined {
  const [items, widths, widthOffset, pass, initial, infiniteBadness] = args
  const sums = prefixes(items)
  const points = breakpoints(items)
  const singleMeasure = widths.length === 1
  const terminalIndex = points.at(-1)?.index
  const startPoint: Breakpoint = { index: -1, penalty: 0, flagged: initial.flagged, forced: true }
  const starts = breakpointStarts(items, points, startPoint)
  let active: Node[] = [{ breakpoint: startPoint, line: 0, ratio: 0, demerits: 0, fitness: initial.fitness }]
  let endings: Node[] = []

  for (const point of points) {
    if (point.flagged && !pass.hyphens && !point.forced) continue
    const atPoint = candidatesAtPoint(
      items,
      sums,
      widths,
      widthOffset,
      pass.settings,
      pass.enforceLimits,
      singleMeasure,
      active,
      point,
      starts,
      infiniteBadness,
    )
    active = [...survivingNodes(active, point, sums, starts, widths, widthOffset, pass.enforceLimits), ...atPoint]
    if (point.index === terminalIndex) endings = atPoint
  }
  return endings.reduce<Node | undefined>((best, node) => (!best || node.demerits < best.demerits ? node : best), undefined)
}

function chunkEnds(items: readonly Item[], chunkItems: number): number[] {
  if (items.length <= chunkItems) return [items.length - 1]
  const candidates = breakpoints(items).map((point) => point.index)
  const ends: number[] = []
  let start = 0
  while (items.length - start > chunkItems) {
    const limit = start + chunkItems
    const before = candidates.filter((index) => index > start && index <= limit).at(-1)
    const after = candidates.find((index) => index > limit)
    const end = Math.min(before ?? after ?? items.length - 1, items.length - 1)
    ends.push(end)
    start = end + 1
  }
  if (start < items.length) ends.push(items.length - 1)
  return ends
}

function chosenNodes(end: Node): Node[] {
  const lines: Node[] = []
  let node: Node | undefined = end
  while (node.previous) {
    lines.push(node)
    node = node.previous
  }
  return lines.reverse()
}

function breakPasses(options: Options): { base: Settings; passes: Pass[] } {
  const settings: Settings = {
    minRatio: options.minRatio ?? -1,
    maxRatio: options.maxRatio ?? 3,
    emergencyStretch: options.emergencyStretch ?? 0,
    linePenalty: options.linePenalty ?? 10,
    flaggedDemerits: options.flaggedDemerits ?? 100,
    fitnessDemerits: options.fitnessDemerits ?? 3_000,
  }
  const base: Settings = { ...settings, emergencyStretch: 0 }
  return {
    base,
    passes: [
      { hyphens: false, settings: base, enforceLimits: true },
      { hyphens: true, settings: base, enforceLimits: true },
      { hyphens: true, settings, enforceLimits: true },
      { hyphens: true, settings, enforceLimits: false },
    ],
  }
}

function appendLineResults(
  output: { breaks: number[]; ratios: number[]; violations: boolean[] },
  ...args: [
    chunk: readonly Item[],
    lines: readonly Node[],
    widths: readonly number[],
    widthOffset: number,
    itemOffset: number,
    base: Settings,
    infiniteBadness: number,
  ]
): void {
  const [chunk, lines, widths, widthOffset, itemOffset, base, infiniteBadness] = args
  const sums = prefixes(chunk)
  for (const [index, line] of lines.entries()) {
    const target = widths[widthOffset + index] ?? widths.at(-1) ?? 0
    const previous = line.previous?.breakpoint ?? { index: -1, penalty: 0, flagged: false, forced: true }
    const measured = adjustment(chunk, sums, lineStart(chunk, previous), line.breakpoint, target, 0, infiniteBadness)
    output.breaks.push(itemOffset + line.breakpoint.index)
    output.ratios.push(measured.ratio)
    output.violations.push(measured.ratio < base.minRatio || measured.ratio > base.maxRatio)
  }
}

/**
 * Chooses total-fit line breaks. Paragraphs over 2,000 items are independently
 * optimized in chunks ending at the last available breakpoint within the cap.
 * When no ratio-limited pass succeeds, a least-bad pass returns and flags the
 * best set without ratio limits.
 */
function breakLinesWith(
  ...args: [items: readonly Item[], widths: readonly number[], options: Options, chunkItems: number, infiniteBadness: number]
): { breaks: number[]; ratios: number[]; violations: boolean[] } {
  const [items, widths, options, chunkItems, infiniteBadness] = args
  if (items.length === 0) return { breaks: [], ratios: [], violations: [] }
  const { base, passes } = breakPasses(options)
  const output: { breaks: number[]; ratios: number[]; violations: boolean[] } = { breaks: [], ratios: [], violations: [] }
  let itemOffset = 0
  let widthOffset = 0
  let prior = { flagged: false, fitness: 1 }

  for (const chunkEnd of chunkEnds(items, chunkItems)) {
    const chunk = items.slice(itemOffset, chunkEnd + 1)
    if (chunkEnd < items.length - 1) {
      const boundary = chunk.at(-1)
      chunk[chunk.length - 1] = penaltyBoundary(boundary)
    }
    const end = passes.map((pass) => solve(chunk, widths, widthOffset, pass, prior, infiniteBadness)).find(Boolean)
    if (!end) break
    const lines = chosenNodes(end)
    appendLineResults(output, chunk, lines, widths, widthOffset, itemOffset, base, infiniteBadness)
    widthOffset += lines.length
    const last = lines.at(-1)
    if (last) prior = { flagged: last.breakpoint.flagged, fitness: last.fitness }
    itemOffset = chunkEnd + 1
  }
  return output
}

export function breakLines(
  items: readonly Item[],
  widths: readonly number[],
  options: Options = {},
): { breaks: number[]; ratios: number[]; violations: boolean[] } {
  return breakLinesWith(items, widths, options, CHUNK_ITEMS, INFINITE_BADNESS)
}

function penaltyBoundary(item: Item | undefined): Penalty {
  const flagged = item?.type === 'penalty' ? item.flagged : undefined
  return {
    type: 'penalty',
    width: item?.type === 'penalty' ? item.width : 0,
    penalty: Number.NEGATIVE_INFINITY,
    ...(flagged === undefined ? {} : { flagged }),
  }
}

/** Embeds the total-fit breaker in an author-document frame. */
export function breakLinesScript(): string {
  return `var CHUNK_ITEMS=${String(CHUNK_ITEMS)};var INFINITE_BADNESS=${String(INFINITE_BADNESS)};
${breakpoints.toString()}
${prefixes.toString()}
${lineStart.toString()}
${breakpointStarts.toString()}
${adjustment.toString()}
${overflowBadness.toString()}
${fitnessClass.toString()}
${adjustmentForRatio.toString()}
${lineDemerits.toString()}
${hasSkippedForced.toString()}
${overfullPastShrink.toString()}
${candidateNode.toString()}
${candidatesAtPoint.toString()}
${survivingNodes.toString()}
${solve.toString()}
${chunkEnds.toString()}
${chosenNodes.toString()}
${breakPasses.toString()}
${appendLineResults.toString()}
${penaltyBoundary.toString()}
${breakLinesWith.toString()}
var breakLines=function(items,widths,options){return ${breakLinesWith.name}(items,widths,options||{},CHUNK_ITEMS,INFINITE_BADNESS)};`
}
