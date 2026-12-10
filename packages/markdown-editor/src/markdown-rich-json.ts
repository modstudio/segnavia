export interface RichJsonAttrs extends Record<string, unknown> {
  checked?: boolean | undefined
  colspan?: number | undefined
  dir?: string | undefined
  display?: string | undefined
  href?: string | undefined
  label?: string | null | undefined
  language?: string | undefined
  level?: number | undefined
  loose?: boolean | undefined
  parentAttrs?: RichJsonAttrs | undefined
  rowspan?: number | undefined
  source?: string | undefined
  sourceBulletMarker?: string | null | undefined
  sourceClosingFence?: string | undefined
  sourceColumns?: number | undefined
  sourceDelimiter?: string | undefined
  sourceEmphasisDelimiter?: string | undefined
  sourceFence?: string | undefined
  sourceHardBreak?: string | undefined
  sourceHeadingStyle?: string | undefined
  sourceInfoAfter?: string | undefined
  sourceInfoBefore?: string | undefined
  sourceKeepWrittenNumbers?: boolean | undefined
  sourceNumber?: string | null | undefined
  sourceOrderedDelimiter?: string | null | undefined
  sourceOrderedNumbers?: (string | undefined)[] | undefined
  sourceRow?: string | null | undefined
  sourceSetextUnderline?: string | null | undefined
  sourceSignature?: string | undefined
  sourceStrongDelimiter?: string | undefined
  sourceTitleQuote?: string | null | undefined
  start?: number | undefined
  title?: string | undefined
  typeMarker?: string | undefined
}

function isRichJsonAttrs(value: unknown): value is RichJsonAttrs {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function richJsonAttrs(value: unknown): RichJsonAttrs {
  return isRichJsonAttrs(value) ? value : {}
}

export function richJsonAttr(attrs: RichJsonAttrs, name: string): unknown {
  return Object.entries(attrs).find(([key]) => key === name)?.[1]
}
