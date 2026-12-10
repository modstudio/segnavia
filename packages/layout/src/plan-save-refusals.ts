import type { Measurements, PlanPage } from '@segnavia/format'
import type { ReplayPlanResult } from './plan-save.ts'
import { flowingFlow } from './plan-save-fingerprint.ts'

export function blockName(measurements: Measurements, start: NonNullable<PlanPage['start']>): string {
  const flow = flowingFlow(measurements, start.flow)
  return flow?.blocks[start.block]?.id ?? `${start.flow} block ${String(start.block)}`
}

export function pageRefusal(page: number, block: string): ReplayPlanResult {
  const clearance = 'compute a new plan to clear this refusal'
  return {
    ok: false,
    page,
    refusal: `page ${String(page)} no longer matches the plan: block ${block} laid out differently; ${clearance}`,
  }
}

export function fieldRefusal(page: number, path: string, problem: string): ReplayPlanResult {
  return {
    ok: false,
    page,
    refusal: `pages.${String(page - 1)}.${path} ${problem}; compute a new plan to clear this refusal`,
  }
}

export function noteRefusal(page: number, id: string): ReplayPlanResult {
  const clearance = 'compute a new plan to clear this refusal'
  return {
    ok: false,
    page,
    refusal: `page ${String(page)} no longer matches the plan: note ${id} laid out differently; ${clearance}`,
  }
}

export function variableRefusal(page: number, name: string): ReplayPlanResult {
  return {
    ok: false,
    page,
    refusal:
      `page ${String(page)} no longer matches the plan: variable ${JSON.stringify(name)} resolved differently; ` +
      'compute a new plan to clear this refusal',
  }
}

export function firstDifferingVariable(saved: Record<string, string>, actual: Record<string, string>): string | undefined {
  return [...new Set([...Object.keys(saved), ...Object.keys(actual)])].find((name) => saved[name] !== actual[name])
}
