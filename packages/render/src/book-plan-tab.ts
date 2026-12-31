import type { ResolvedLimits, Plan as SavedPlan } from '@segnavia/format'
import type { Page as Tab } from 'playwright-core'
import { parseBookRenderPlan } from './book-plan-parse.ts'
import { RenderRefusedError } from './errors.ts'

// A chapter can author its own plan carrier, so the composer's published one is the last.
export function lastBookCarrierText(selector: string, root?: ParentNode): string | null | undefined {
  return Array.from((root ?? document).querySelectorAll(selector)).at(-1)?.textContent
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
