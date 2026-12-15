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
}

const MAX_BOOK_PLAN_TARGETS = 10_000

function BookPlanTargets(pageLimit: number) {
  return z
    .record(
      z.string().max(256),
      z.object({ page: z.number().int().positive().max(pageLimit), division: z.enum(['frontMatter', 'body']) }),
    )
    .refine((targets) => Object.keys(targets).length <= MAX_BOOK_PLAN_TARGETS, {
      message: `A composed Book may publish at most ${String(MAX_BOOK_PLAN_TARGETS)} page targets.`,
    })
}

// A chapter can author its own plan carrier, so the composer's published one is the last.
export function lastBookCarrierText(selector: string, root?: ParentNode): string | null | undefined {
  return Array.from((root ?? document).querySelectorAll(selector)).at(-1)?.textContent
}

export function parseBookPlanTargets(text: string | null | undefined, pageLimit: number): Record<string, BookPlanTarget> {
  return BookPlanTargets(pageLimit).parse(JSON.parse(text ?? 'null'))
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
  const [plan, targetText] = await Promise.all([
    composedPlanFromTab(tab, limits),
    tab.evaluate(lastBookCarrierText, 'script[data-segnavia-targets]'),
  ])
  try {
    return { plan, targets: parseBookPlanTargets(targetText, limits.pages) }
  } catch (error) {
    throw new RenderRefusedError(
      `The composed Book published invalid page targets: ${error instanceof Error ? error.message : String(error)} ` +
        'shorten the Book or compute a new plan to clear this refusal.',
    )
  }
}
