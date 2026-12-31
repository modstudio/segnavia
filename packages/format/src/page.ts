import { z } from 'zod'
import { AsOf } from './as-of.ts'
import { closedObject } from './closed-object.ts'
import { PixelSize } from './deck.ts'
import { Deliveries } from './delivery.ts'
import { Direction } from './direction.ts'
import { Imposition } from './imposition-schema.ts'
import { DocumentLimitsValue } from './limits.ts'
import { Print } from './print.ts'
import { PrintedPages, pagePrintedPagesIssues } from './printed-pages.ts'
import { Scripts } from './scripts.ts'
import { Slots } from './slots.ts'
import { refineStyleSets } from './style-sets.ts'
import { Brand, StyleSheet } from './style-sheet.ts'

// A page is designed for the screen at whatever size it needs: a flowing
// measure, a fixed sheet, or an exact width that grows with its content.
export const PAGE_WIDTHS = { standard: 1024, wide: 1440 } as const
export const FULL_PAGE_SIZE = { width: 'full', height: 'auto' } as const

export const FlowingWidth = z.union([z.literal('full'), z.literal('standard'), z.literal('wide'), z.number().int().positive()])
export type FlowingWidth = z.infer<typeof FlowingWidth>

const pageWidth = (name: 'standard' | 'wide') =>
  z
    .number({
      error: `options.pageWidths.${name} needs to be a positive number; change pageWidths.${name} or omit it to clear this refusal.`,
    })
    .positive({
      error: `options.pageWidths.${name} needs to be a positive number; change pageWidths.${name} or omit it to clear this refusal.`,
    })
    .optional()
export const PageWidths = closedObject({ standard: pageWidth('standard'), wide: pageWidth('wide') })
export type PageWidths = z.infer<typeof PageWidths>

const FlowingPageSize = closedObject({ width: FlowingWidth, height: z.literal('auto') })
const LegacyFluidPageSize = z.literal('fluid').transform(() => FULL_PAGE_SIZE)

export const PageSize = z.union([LegacyFluidPageSize, PixelSize, FlowingPageSize])
export type PageSize = z.infer<typeof PageSize>

export interface ResolvedPageWidth {
  measure?: number
  viewportWidth: number
}

export const PageBody = z.union([
  closedObject({ html: z.string(), markdown: z.string().optional() }),
  closedObject({ markdown: z.string() }),
])
export type PageBody = z.infer<typeof PageBody>

export function resolvePageWidth(size: PageSize, overrides: PageWidths = {}): ResolvedPageWidth {
  const width = size.width
  if (typeof width === 'number') return { measure: width, viewportWidth: width }
  if (width === 'full') return { viewportWidth: overrides.standard ?? PAGE_WIDTHS.standard }
  const measure = overrides[width] ?? PAGE_WIDTHS[width]
  return { measure, viewportWidth: measure }
}

const PageShape = closedObject({
  brand: Brand.optional(),
  brandName: z.string().optional(),
  id: z.string().optional(),
  body: PageBody.optional(),
  html: z.string().optional(),
  markdown: z.string().optional(),
  size: PageSize.default(FULL_PAGE_SIZE),
  scripts: Scripts.default('refuse'),
  dir: Direction.optional(),
  lang: z.string().optional(),
  asOf: AsOf.optional(),
  print: Print.optional(),
  imposition: Imposition.optional(),
  printedPages: PrintedPages.optional(),
  limits: DocumentLimitsValue.optional(),
  slots: Slots.optional(),
  style: StyleSheet.optional(),
  deliveries: Deliveries.optional(),
}).superRefine((page, ctx) => {
  const fields = bodyChoices(page).map(({ field }) => field)
  const sections = page.printedPages?.sections
  refineStyleSets({ ...page, styleSets: page.printedPages?.styleSets }, sections ?? [], ctx)
  if (fields.length === 0 && !sections) {
    ctx.addIssue({ code: 'custom', path: ['body'], message: 'body, html or markdown is required; provide exactly one page body' })
  }
  if (fields.length > 0 && sections) {
    ctx.addIssue({
      code: 'custom',
      path: ['printedPages', 'sections'],
      message: 'page body and printedPages.sections were both given; remove the body or sections to clear this refusal',
    })
  }
  if (fields.length > 1) {
    const names = fields.join(', ')
    for (const field of fields)
      ctx.addIssue({ code: 'custom', path: [field], message: `${names} were all given; provide exactly one of body, html or markdown` })
  }
  for (const issue of pagePrintedPagesIssues(page)) ctx.addIssue({ code: 'custom', ...issue })
})

const BODY_SHORTHANDS = [
  { field: 'html', body: (value: string) => ({ html: value }) },
  { field: 'markdown', body: (value: string) => ({ markdown: value }) },
] as const

function bodyChoices(page: {
  body?: PageBody | undefined
  html?: string | undefined
  markdown?: string | undefined
}): { field: 'body' | 'html' | 'markdown'; body: PageBody }[] {
  return [
    ...(page.body === undefined ? [] : [{ field: 'body' as const, body: page.body }]),
    ...BODY_SHORTHANDS.flatMap(({ field, body }) => (page[field] === undefined ? [] : [{ field, body: body(page[field]) }])),
  ]
}

export const Page = PageShape.transform(({ html, markdown, ...page }) => {
  const body = bodyChoices({ ...page, html, markdown })[0]?.body
  return {
    ...page,
    // A sectioned printed page carries no body, and resolvePageHtml refuses it in favor of the printed resolver.
    ...(body === undefined ? {} : { body }),
  }
})
export type Page = z.infer<typeof Page>
