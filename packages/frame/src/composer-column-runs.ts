import type { MeasuredLineBox } from './composer-measure.ts'

export interface AuthorColumnRun {
  start: number
  end: number
  columns: number
  sharedColumnStart?: number
  sharedColumnEnd?: number
}

export interface Box {
  top: number
  bottom: number
}

export function measuredAuthorColumnRuns(
  lines: readonly MeasuredLineBox[],
  container: Box,
  spanners: readonly Box[],
  columns: number,
): AuthorColumnRun[] {
  const indexes = lines.flatMap((line, index) => {
    const middle = (line.top + line.bottom) / 2
    const inside = middle >= container.top - 0.5 && middle <= container.bottom + 0.5
    const spanning = spanners.some((box) => middle >= box.top - 0.5 && middle <= box.bottom + 0.5)
    return inside && !spanning ? [index] : []
  })
  const runs: AuthorColumnRun[] = []
  for (const index of indexes) {
    const previous = runs.at(-1)
    if (previous?.end === index) previous.end = index + 1
    else runs.push({ start: index, end: index + 1, columns })
  }
  return runs
}
