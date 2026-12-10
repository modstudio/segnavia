import type { Measurements } from '@segnavia/format'
import type { BookPlan } from './plan-book.ts'
import { planBook } from './plan-book.ts'
import type { ReplayPlanResult } from './plan-save.ts'

export function defined<T>(value: T | undefined, message = 'Expected fixture value.'): T {
  if (value === undefined) throw new Error(message)
  return value
}

export function flowingAt(
  measurements: Measurements,
  index: number,
): Exclude<Measurements['flows'][number], { kind: 'fixed' }> {
  const flow = measurements.flows[index]
  if (flow === undefined || flow.kind === 'fixed') throw new Error('Expected a flowing fixture.')
  return flow
}

export function successfulPlan(result: ReturnType<typeof planBook>): BookPlan {
  if (!result.ok) throw new Error(result.refusals[0]?.message)
  return result.plan
}

export function failedReplay(result: ReplayPlanResult): Extract<ReplayPlanResult, { ok: false }> {
  if (result.ok) throw new Error('Expected replay refusal.')
  return result
}

export function successfulReplay(result: ReplayPlanResult): BookPlan {
  if (!result.ok) throw new Error(result.refusal)
  return result.plan
}
