import type { ResolvedLimits, Plan as SavedPlan } from '@segnavia/format'
import type { Page as Tab } from 'playwright-core'
import { parseBookRenderPlan } from './book-plan-parse.ts'
import { RenderRefusedError } from './errors.ts'

// A chapter can author its own plan carrier, so the composer's published one is the last.
// The tab evaluates this function's source, so the zero-argument overload is the one it calls.
export function lastBookPlanText(): string | null | undefined
export function lastBookPlanText(root: ParentNode): string | null | undefined
export function lastBookPlanText(root: ParentNode = document): string | null | undefined {
  return Array.from(root.querySelectorAll('script[data-segnavia-plan]')).at(-1)?.textContent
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
