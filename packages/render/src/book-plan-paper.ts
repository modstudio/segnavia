import { type Book, type Plan, resolveBookPageGeometry } from '@segnavia/format'
import { RenderRefusedError } from './errors.ts'

type PagePaper = NonNullable<ReturnType<typeof resolveBookPageGeometry>>['paper']

/** Resolves the paper of every planned page. */
export function planPapers(book: Book, plan: Pick<Plan, 'pages'>): PagePaper[] {
  return plan.pages.map((page, index) => {
    const geometry = resolveBookPageGeometry(book, page.pageGeometry)
    if (!geometry)
      throw new RenderRefusedError(
        `The plan page ${String(index + 1)} names unknown page geometry ${JSON.stringify(page.pageGeometry)}; ` +
          'compute a new plan to clear this refusal.',
      )
    return geometry.paper
  })
}

/** Says how to clear a printed page whose paper differs from its planned geometry. */
export function planPageSizeRemedy(plan: Pick<Plan, 'pages'>, index: number): string {
  const name = plan.pages[index]?.pageGeometry
  const geometry = name === undefined ? 'the default geometry' : `geometry ${JSON.stringify(name)}`
  return `Plan page ${String(index + 1)} uses ${geometry}; check that geometry's paper or compute a new plan to clear this refusal.`
}
