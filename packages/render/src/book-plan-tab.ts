import type { ResolvedLimits, Plan as SavedPlan } from '@segnavia/format'
import type { Page as Tab } from 'playwright-core'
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

// A chapter can author its own plan carrier, so the composer's published one is the last.
// The tab evaluates this function's source, so the zero-argument overload is the one it calls.
export function lastBookPlanText(): string | null | undefined
export function lastBookPlanText(root: ParentNode): string | null | undefined
export function lastBookPlanText(root: ParentNode = document): string | null | undefined {
  return Array.from(root.querySelectorAll('script[data-segnavia-plan]')).at(-1)?.textContent
}

interface ComposedTargetElement {
  id: string
  closest(selector: string): { getAttribute(name: string): string | null } | null
}

interface ComposedTargetRoot {
  querySelectorAll(selector: string): Iterable<ComposedTargetElement>
}

export function composedBookTargets(root: ComposedTargetRoot | undefined): Record<string, BookPlanTarget> {
  const source = root ?? document
  const targets: Record<string, BookPlanTarget> = {}
  for (const element of source.querySelectorAll('[data-segnavia-pages] [id]')) {
    const id = element.id
    const page = element.closest('[data-segnavia-book-page]')
    const number = Number(page?.getAttribute('data-segnavia-book-page'))
    if (!id || !Number.isInteger(number) || number < 1 || Object.hasOwn(targets, id)) continue
    targets[id] = { page: number, folio: page?.getAttribute('data-segnavia-folio') ?? '' }
  }
  return targets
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
  const [plan, targets] = await Promise.all([composedPlanFromTab(tab, limits), tab.evaluate(composedBookTargets, undefined)])
  return { plan, targets }
}
