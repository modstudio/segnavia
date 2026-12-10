import { isRecord } from './closed-object.ts'
import type { LimitMeasure, PageLimitSource } from './limits.ts'

export interface LimitText {
  subject: string
  unit: string
  clearing?: string
}

export function isLimitTextMap(value: unknown): value is Record<LimitMeasure, LimitText> {
  return (
    isRecord(value) &&
    Object.values(value).every((text) => isRecord(text) && typeof text['subject'] === 'string' && typeof text['unit'] === 'string')
  )
}

export const PAGE_CLEAR: Record<PageLimitSource, string> = {
  document: 'declare a higher limits.pages on the document, or shorten the content',
  default: 'declare a higher limits.pages on the document, or shorten the content',
  host: "raise the host's limits.pages, or shorten the content",
}
