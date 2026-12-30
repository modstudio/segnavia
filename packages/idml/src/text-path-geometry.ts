// Lengths along a path, and the part of it InDesign's brackets give the text.
import type { IdmlPathPoint, IdmlPoint } from './types.ts'

const STEPS = 64
// InDesign writes the end bracket of a whole closed path one point past its start.
const MEETING = 1.001

function bezier([a, b, c, d]: [IdmlPoint, IdmlPoint, IdmlPoint, IdmlPoint], t: number): IdmlPoint {
  const u = 1 - t
  const at = (axis: 0 | 1) => u * u * u * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t * t * t * d[axis]
  return [at(0), at(1)]
}

function segmentLength(from: IdmlPathPoint, to: IdmlPathPoint): number {
  let total = 0
  let previous = from.anchor
  for (let step = 1; step <= STEPS; step += 1) {
    const next = bezier([from.anchor, from.right, to.left, to.anchor], step / STEPS)
    total += Math.hypot(next[0] - previous[0], next[1] - previous[1])
    previous = next
  }
  return total
}

/** The points a path runs through in order, returning to the first where it is closed. */
export function pathRun(path: { open: boolean; points: IdmlPathPoint[] }): IdmlPathPoint[] {
  const [first] = path.points
  return path.open || !first ? path.points : [...path.points, first]
}

export function pathLength(points: IdmlPathPoint[]): number {
  let total = 0
  let previous: IdmlPathPoint | undefined
  for (const point of points) {
    if (previous) total += segmentLength(previous, point)
    previous = point
  }
  return total
}

export interface Brackets {
  start: number
  end: number
}

/**
 * Where the text's range starts and ends, as lengths from the first anchor. On a
 * closed path the range runs forward from the start bracket, past the first
 * anchor where it must, so its end may exceed one turn. Undefined where the
 * brackets leave no range.
 */
export function bracketRange(
  length: number,
  open: boolean,
  brackets: { start: number | undefined; end: number | undefined },
): Brackets | undefined {
  const start = brackets.start ?? 0
  const end = brackets.end ?? (open ? length : start)
  if (!(length > 0 && start >= 0 && start <= length && end >= 0)) return undefined
  if (open) return end > start ? { start, end: Math.min(end, length) } : undefined
  const span = (((end - start) % length) + length) % length
  return { start, end: start + (span <= MEETING ? length : span) }
}
