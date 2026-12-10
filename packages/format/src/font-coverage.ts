export interface FontCoverageDeclaration {
  weight?: number | readonly [number, number] | undefined
  style?: 'normal' | 'italic' | undefined
  unicodeRange?: string | undefined
}

export interface FontCoverageFace {
  weight?: number | string | readonly [number, number] | undefined
  style?: string | undefined
  unicodeRange?: string | undefined
}

export interface FontCoverageGap {
  weight: number | [number, number]
  style?: 'normal' | 'italic'
  unicodeRange?: string
}

type FontRange = [number, number]

function formatFontRanges(value: readonly FontRange[]): string {
  const point = (codePoint: number): string => codePoint.toString(16).toUpperCase().padStart(4, '0')
  return value.map(([start, end]) => (start === end ? `U+${point(start)}` : `U+${point(start)}-${point(end)}`)).join(',')
}

function isFontRange(value: unknown): value is FontRange {
  return Array.isArray(value) && value.length === 2 && value.every((entry) => typeof entry === 'number')
}

function coverageGap(
  declaration: FontCoverageDeclaration,
  fullRange: FontRange,
  slice: { weight: FontRange; ranges: FontRange[] },
): FontCoverageGap {
  const { weight, ranges: uncovered } = slice
  return {
    weight: weight[0] === weight[1] ? weight[0] : weight,
    ...(declaration.style === undefined ? {} : { style: declaration.style }),
    ...(declaration.unicodeRange === undefined &&
    uncovered.length === 1 &&
    uncovered.at(0)?.[0] === 0 &&
    uncovered.at(0)?.[1] === fullRange[1]
      ? {}
      : { unicodeRange: formatFontRanges(uncovered) }),
  }
}

function fontCoverageAdjacentRange(cuts: readonly number[], index: number): [number, number] | undefined {
  const [start, after] = cuts.slice(index, index + 2)
  return start === undefined || after === undefined ? undefined : [start, after - 1]
}

function fontCoverageTextWeight(weight: string): [number, number] | null {
  const match = /^([1-9]\d{0,2}|1000)(?: ([1-9]\d{0,2}|1000))?$/.exec(weight)
  if (!match?.[1]) return null
  const range: [number, number] = [Number(match[1]), Number(match[2] ?? match[1])]
  return range[0] <= range[1] ? range : null
}

function fontCoverageParseRange(raw: string, fullRange: FontRange): FontRange | null {
  const match = /^\s*U\+([\dA-F?]{1,6})(?:-([\dA-F]{1,6}))?\s*$/i.exec(raw)
  const source = match?.[1]
  if (!source || (source.includes('?') && match[2] !== undefined)) return null
  const start = Number.parseInt(source.replace(/\?/g, '0'), 16)
  const end = Number.parseInt(match[2] ?? source.replace(/\?/g, 'F'), 16)
  return start <= end && end <= fullRange[1] ? [start, end] : null
}

function fontCoverageWeightRange(weight: FontCoverageDeclaration['weight'] | FontCoverageFace['weight']): FontRange | null {
  const checked = (start: number, end: number): FontRange | null =>
    Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end <= 1000 && start <= end ? [start, end] : null
  if (weight === undefined || weight === 'normal') return [400, 400]
  if (weight === 'bold') return [700, 700]
  if (typeof weight === 'number') return checked(weight, weight)
  if (isFontRange(weight)) return checked(weight[0], weight[1])
  return typeof weight === 'string' ? fontCoverageTextWeight(weight) : null
}

function fontCoverageRanges(value: string | undefined, fullRange: FontRange): FontRange[] | null {
  if (value === undefined) return [fullRange]
  const parsed: FontRange[] = []
  for (const raw of value.split(',')) {
    const range = fontCoverageParseRange(raw, fullRange)
    if (range === null) return null
    parsed.push(range)
  }
  parsed.sort((left, right) => left[0] - right[0] || left[1] - right[1])
  const merged: FontRange[] = []
  for (const range of parsed) {
    const previous = merged[merged.length - 1]
    if (previous && range[0] <= previous[1] + 1) previous[1] = Math.max(previous[1], range[1])
    else merged.push([...range])
  }
  return merged.length > 0 ? merged : null
}

function fontCoverageSubtract(source: readonly FontRange[], covered: readonly FontRange[]): FontRange[] {
  let remaining = source.map((range): FontRange => [...range])
  for (const cover of covered) {
    const next: FontRange[] = []
    for (const range of remaining) {
      if (cover[1] < range[0] || cover[0] > range[1]) {
        next.push(range)
        continue
      }
      if (cover[0] > range[0]) next.push([range[0], cover[0] - 1])
      if (cover[1] < range[1]) next.push([cover[1] + 1, range[1]])
    }
    remaining = next
  }
  return remaining
}

function fontCoverageUnreadableGap(
  declaration: FontCoverageDeclaration,
  weight: FontRange | null,
  parsedRanges: FontRange[] | null,
): FontCoverageGap {
  const gapWeight: FontCoverageGap['weight'] = weight === null ? [1, 1000] : weight[0] === weight[1] ? weight[0] : weight
  const unicodeRange =
    declaration.unicodeRange === undefined ? undefined : parsedRanges === null ? declaration.unicodeRange : formatFontRanges(parsedRanges)
  return {
    weight: gapWeight,
    ...(declaration.style === undefined ? {} : { style: declaration.style }),
    ...(unicodeRange === undefined ? {} : { unicodeRange }),
  }
}

export const FONT_COVERAGE_HELPER_FUNCTIONS = [
  formatFontRanges,
  isFontRange,
  coverageGap,
  fontCoverageAdjacentRange,
  fontCoverageTextWeight,
  fontCoverageParseRange,
  fontCoverageWeightRange,
  fontCoverageRanges,
  fontCoverageSubtract,
  fontCoverageUnreadableGap,
] as const

/**
 * Its source text is embedded in frames by declaredFontLoadExpression, so this function must remain self-contained.
 * An unreadable declaration fails closed as one gap over its whole declared region.
 */
export function fontCoverageGaps(declaration: FontCoverageDeclaration, faces: readonly FontCoverageFace[]): FontCoverageGap[] {
  type Range = FontRange
  const fullRange: Range = [0, 0x10ffff]
  const declaredWeight = fontCoverageWeightRange(declaration.weight)
  const declaredRanges = fontCoverageRanges(declaration.unicodeRange, fullRange)
  if (declaredWeight === null || declaredRanges === null) return [fontCoverageUnreadableGap(declaration, declaredWeight, declaredRanges)]
  const candidates = faces.flatMap((face) => {
    const faceWeight = fontCoverageWeightRange(face.weight)
    const faceRanges = fontCoverageRanges(face.unicodeRange, fullRange)
    return faceWeight !== null && faceRanges !== null && (face.style ?? 'normal') === (declaration.style ?? 'normal')
      ? [{ weight: faceWeight, ranges: faceRanges }]
      : []
  })
  const boundaries = new Set([declaredWeight[0], declaredWeight[1] + 1])
  for (const candidate of candidates) {
    const start = Math.max(declaredWeight[0], candidate.weight[0])
    const end = Math.min(declaredWeight[1], candidate.weight[1])
    if (start <= end) {
      boundaries.add(start)
      boundaries.add(end + 1)
    }
  }
  const cuts = [...boundaries].sort((left, right) => left - right)
  const slices: { weight: Range; ranges: Range[] }[] = []
  for (let index = 0; index < cuts.length - 1; index++) {
    const weight = fontCoverageAdjacentRange(cuts, index)
    if (weight === undefined) continue
    const covered = candidates.flatMap((candidate) =>
      candidate.weight[0] <= weight[0] && candidate.weight[1] >= weight[1] ? candidate.ranges : [],
    )
    const uncovered = fontCoverageSubtract(declaredRanges, covered)
    if (uncovered.length === 0) continue
    const previous = slices[slices.length - 1]
    if (previous && previous.weight[1] + 1 === weight[0] && formatFontRanges(previous.ranges) === formatFontRanges(uncovered))
      previous.weight[1] = weight[1]
    else slices.push({ weight, ranges: uncovered })
  }
  return slices.map((slice) => coverageGap(declaration, fullRange, slice))
}
