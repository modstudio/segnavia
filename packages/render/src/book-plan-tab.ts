import type { ResolvedLimits, Plan as SavedPlan } from '@segnavia/format'
import type { Page as Tab } from 'playwright-core'
import { z } from 'zod'
import { parseBookRenderPlan } from './book-plan-parse.ts'
import { RenderRefusedError } from './errors.ts'

export interface BookPlanTarget {
  page: number
  folio: string
}

export interface ComposedBookPlan {
  plan: SavedPlan
  targets: Record<string, BookPlanTarget>
}

const BookPlanTargets = z.record(z.string(), z.object({ page: z.number().int().positive(), folio: z.string() }))

// A chapter can author its own plan carrier, so the composer's published one is the last.
// The tab evaluates this function's source, so the zero-argument overload is the one it calls.
export function lastBookPlanText(): string | null | undefined
export function lastBookPlanText(root: ParentNode): string | null | undefined
export function lastBookPlanText(root: ParentNode = document): string | null | undefined {
  return Array.from(root.querySelectorAll('script[data-segnavia-plan]')).at(-1)?.textContent
}

export function lastBookTargetText(): string | null | undefined
export function lastBookTargetText(root: ParentNode): string | null | undefined
export function lastBookTargetText(root: ParentNode = document): string | null | undefined {
  return Array.from(root.querySelectorAll('script[data-segnavia-targets]')).at(-1)?.textContent
}

export function parseBookPlanTargets(text: string | null | undefined): Record<string, BookPlanTarget> {
  return BookPlanTargets.parse(JSON.parse(text ?? 'null'))
}

export async function composedPlanFromTab(tab: Tab, limits: Pick<ResolvedLimits, 'pages' | 'pagesSource'>): Promise<SavedPlan> {
  const text = await tab.evaluate(lastBookPlanText)
  try {
    return parseBookRenderPlan(JSON.parse(text ?? 'null'), limits)
  } catch (error) {
    if (error instanceof RenderRefusedError) throw error
    throw new RenderRefusedError(error instanceof Error ? error.message : String(error))
  }
}

export async function composedBookPlanFromTab(tab: Tab, limits: Pick<ResolvedLimits, 'pages' | 'pagesSource'>): Promise<ComposedBookPlan> {
  const [plan, targetText] = await Promise.all([composedPlanFromTab(tab, limits), tab.evaluate(lastBookTargetText)])
  return { plan, targets: parseBookPlanTargets(targetText) }
}
