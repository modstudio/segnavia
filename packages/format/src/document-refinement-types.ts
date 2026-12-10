import type { z } from 'zod'
import type { DocumentKind } from './document-profile.ts'

export interface NamedFieldsRefinement {
  kind: DocumentKind
  subject: 'metadata' | 'style'
  ctx: z.RefinementCtx
}
