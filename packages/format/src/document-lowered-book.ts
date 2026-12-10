import { z } from 'zod'
import { ResolvedBook, refineBookPolicies } from './book.ts'
import { partDepthIssues } from './book-structure-policy.ts'
import { withoutFields } from './closed-object.ts'

const DepthCheckedDocumentBook = z.preprocess((value, ctx) => {
  for (const issue of partDepthIssues(value)) ctx.addIssue({ code: 'custom', ...issue })
  return value
}, ResolvedBook.superRefine(refineBookPolicies))

export const DocumentLoweredBook = DepthCheckedDocumentBook.transform((book) => withoutFields(book, ['bodyKey']))
