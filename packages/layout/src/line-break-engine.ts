import {
  adjustment,
  breakpoints,
  type Item,
  lineStart,
  type Node,
  type Options,
  type Pass,
  type Penalty,
  prefixes,
  type Settings,
  solve,
} from './line-break.ts'

function penaltyBoundary(item: Item | undefined): Penalty {
  const flagged = item?.type === 'penalty' ? item.flagged : undefined
  return {
    type: 'penalty',
    width: item?.type === 'penalty' ? item.width : 0,
    penalty: Number.NEGATIVE_INFINITY,
    ...(flagged === undefined ? {} : { flagged }),
  }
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
  chunk: readonly Item[],
  lines: readonly Node[],
  context: {
    widths: readonly number[]
    widthOffset: number
    itemOffset: number
    base: Settings
    infiniteBadness: number
  },
): void {
  const { widths, widthOffset, itemOffset, base, infiniteBadness } = context
  const sums = prefixes(chunk)
  for (const [index, line] of lines.entries()) {
    const target = widths[widthOffset + index] ?? widths.at(-1) ?? 0
    const previous = line.previous?.breakpoint ?? { index: -1, penalty: 0, flagged: false, forced: true }
    const measured = adjustment(chunk, sums, line.breakpoint, {
      start: lineStart(chunk, previous),
      target,
      emergencyStretch: 0,
      infiniteBadness,
    })
    output.breaks.push(itemOffset + line.breakpoint.index)
    output.ratios.push(measured.ratio)
    output.violations.push(measured.ratio < base.minRatio || measured.ratio > base.maxRatio)
  }
}

export function breakLinesWith(
  items: readonly Item[],
  widths: readonly number[],
  options: Options,
  limits: { chunkItems: number; infiniteBadness: number },
): { breaks: number[]; ratios: number[]; violations: boolean[] } {
  const { chunkItems, infiniteBadness } = limits
  if (items.length === 0) return { breaks: [], ratios: [], violations: [] }
  const { base, passes } = breakPasses(options)
  const output: { breaks: number[]; ratios: number[]; violations: boolean[] } = { breaks: [], ratios: [], violations: [] }
  let itemOffset = 0
  let widthOffset = 0
  let prior = { flagged: false, fitness: 1 }
  for (const chunkEnd of chunkEnds(items, chunkItems)) {
    const chunk = items.slice(itemOffset, chunkEnd + 1)
    if (chunkEnd < items.length - 1) chunk[chunk.length - 1] = penaltyBoundary(chunk.at(-1))
    const end = passes
      .map((pass) => solve(chunk, widths, pass, { widthOffset, initial: prior, infiniteBadness }))
      .find(Boolean)
    if (!end) break
    const lines = chosenNodes(end)
    appendLineResults(output, chunk, lines, { widths, widthOffset, itemOffset, base, infiniteBadness })
    widthOffset += lines.length
    const last = lines.at(-1)
    if (last) prior = { flagged: last.breakpoint.flagged, fitness: last.fitness }
    itemOffset = chunkEnd + 1
  }
  return output
}

export const LINE_BREAK_ENGINE_FUNCTIONS = [chunkEnds, chosenNodes, breakPasses, appendLineResults, penaltyBoundary, breakLinesWith]
