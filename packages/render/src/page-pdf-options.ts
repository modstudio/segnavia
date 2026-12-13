import type { PageList } from '@segnavia/format'
import { type ComposedRenderOptions, innerLimits } from './options.ts'
import type { ComposedPreflight } from './preflight.ts'

type PreparedPageOptions = Omit<ComposedRenderOptions, 'preflight'> & {
  preflight?: ComposedPreflight | undefined
}

export function innerPagePdfOptions(
  options: PreparedPageOptions,
  pageList: PageList | undefined,
): ComposedRenderOptions & { pageList?: PageList } {
  const { limits: authoredLimits, preflight, ...rest } = options
  delete rest.overflow
  delete rest.press
  const limits = innerLimits(authoredLimits)
  return {
    ...rest,
    ...(limits ? { limits } : {}),
    ...(preflight ? { preflight } : {}),
    ...(pageList ? { pageList } : {}),
  }
}
