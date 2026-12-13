import type { Measurements, PlanPage } from '@segnavia/format'
import { pageBlockRange } from './page-block-range.ts'

interface MarkedRange {
  first?: string
  last?: string
}

export function markAtLine(
  flows: readonly Measurements['flows'][number][],
  point: NonNullable<PlanPage['start']>,
  fromEnd: boolean,
): string | undefined {
  const flow = flows.find((candidate) => candidate.id === point.flow)
  if (!flow || flow.kind === 'fixed') return point.id
  const block = flow.blocks[point.block]
  if (!block) return point.id
  const covering = (block.marks ?? []).filter((mark) => mark.first <= point.line && mark.last >= point.line)
  const selected = fromEnd
    ? covering.at(-1)
    : covering.find((mark, index) => {
        const successor = covering[index + 1]
        return successor === undefined || successor.depth <= mark.depth
      })
  return selected?.id ?? block.id
}

export function pageMarkRange(flows: readonly Measurements['flows'][number][], page: Pick<PlanPage, 'windows'>): MarkedRange {
  const range = pageBlockRange(flows, page)
  const first = range.first === undefined ? undefined : markAtLine(flows, range.first, false)
  const last = range.last === undefined ? undefined : markAtLine(flows, range.last, true)
  return { ...(first === undefined ? {} : { first }), ...(last === undefined ? {} : { last }) }
}
