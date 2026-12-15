import type { BookNumberingDivision, ResolvedLimits, Plan as SavedPlan } from '@segnavia/format'
import type { Page as Tab } from 'playwright-core'
import { z } from 'zod'
import { parseBookRenderPlan } from './book-plan-parse.ts'
import { RenderRefusedError } from './errors.ts'

export interface BookPlanTarget {
  page: number
  division: BookNumberingDivision
}

export interface ComposedBookPlan {
  plan: SavedPlan
  targets: Record<string, BookPlanTarget>
  flowPixelPhases: Record<string, number>
}

const MAX_BOOK_PLAN_TARGETS = 10_000

const BookFlowPixelPhases = z
  .record(
    z.string().max(256),
    z
      .number()
      .min(0)
      .refine((phase) => phase < 1),
  )
  .refine((phases) => Object.keys(phases).length <= MAX_BOOK_PLAN_TARGETS, {
    error: `A composed Book may publish at most ${String(MAX_BOOK_PLAN_TARGETS)} flow pixel phases.`,
  })

function BookPlanTargets(pageLimit: number) {
  return z
    .record(z.string().max(256), z.object({ page: z.number().int().positive().max(pageLimit), division: z.enum(['frontMatter', 'body']) }))
    .refine((targets) => Object.keys(targets).length <= MAX_BOOK_PLAN_TARGETS, {
      error: `A composed Book may publish at most ${String(MAX_BOOK_PLAN_TARGETS)} page targets.`,
    })
}

// A chapter can author its own plan carrier, so the composer's published one is the last.
export function lastBookCarrierText(selector: string, root?: ParentNode): string | null | undefined {
  return Array.from((root ?? document).querySelectorAll(selector)).at(-1)?.textContent
}

export function parseBookPlanTargets(text: string | null | undefined, pageLimit: number): Record<string, BookPlanTarget> {
  return BookPlanTargets(pageLimit).parse(JSON.parse(text ?? 'null'))
}

export function parseBookFlowPixelPhases(text: string | null | undefined): Record<string, number> {
  return BookFlowPixelPhases.parse(JSON.parse(text ?? '{}'))
}

export async function composedPlanFromTab(tab: Tab, limits: Pick<ResolvedLimits, 'pages' | 'pagesSource'>): Promise<SavedPlan> {
  const text = await tab.evaluate(lastBookCarrierText, 'script[data-segnavia-plan]')
  try {
    return parseBookRenderPlan(JSON.parse(text ?? 'null'), limits)
  } catch (error) {
    if (error instanceof RenderRefusedError) throw error
    throw new RenderRefusedError(error instanceof Error ? error.message : String(error))
  }
}

export async function composedBookPlanFromTab(tab: Tab, limits: Pick<ResolvedLimits, 'pages' | 'pagesSource'>): Promise<ComposedBookPlan> {
  const [plan, targetText, phaseText] = await Promise.all([
    composedPlanFromTab(tab, limits),
    tab.evaluate(lastBookCarrierText, 'script[data-segnavia-targets]'),
    tab.evaluate(lastBookCarrierText, 'script[data-segnavia-flow-pixel-phases]'),
  ])
  try {
    return { plan, targets: parseBookPlanTargets(targetText, limits.pages), flowPixelPhases: parseBookFlowPixelPhases(phaseText) }
  } catch (error) {
    throw new RenderRefusedError(
      `The composed Book published invalid chunk planning facts: ${error instanceof Error ? error.message : String(error)} ` +
        'shorten the Book or compute a new plan to clear this refusal.',
    )
  }
}
