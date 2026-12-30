import { z } from 'zod'
import { closedObject } from './closed-object.ts'
import { mergeStyleSheets } from './style-merge.ts'
import type { Brand, StyleSheet } from './style-sheet.ts'

export const OpenerStyles = closedObject({
  title: z.string().optional(),
  kavana: z.string().optional(),
  description: z.string().optional(),
})

export function refineOpenerStyles(
  book: {
    openerStyles?: z.infer<typeof OpenerStyles> | undefined
    brandName?: string | undefined
    brand?: Brand | undefined
    style?: StyleSheet | undefined
  },
  ctx: z.RefinementCtx,
): void {
  if (!book.openerStyles || (book.brandName !== undefined && book.brand === undefined)) return
  const references: [string, string | undefined][] = Object.entries(book.openerStyles)
  if (!references.length) return
  const merged = mergeStyleSheets(book.brand, book.style ?? {})
  if (!merged.ok) {
    ctx.addIssue({ code: 'custom', path: ['openerStyles'], message: merged.refusal })
    return
  }
  for (const [field, name] of references) {
    if (name === undefined) continue
    const style = merged.sheet.textStyles[name]?.value
    if (style?.kind === 'paragraph') continue
    const reason = style ? 'a character style' : 'an unknown text style'
    ctx.addIssue({
      code: 'custom',
      path: ['openerStyles', field],
      message:
        `openerStyles.${field} names ${reason} ${JSON.stringify(name)}.` +
        ' Declare a paragraph style in textStyles or remove the opener style.',
    })
  }
}
