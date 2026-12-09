import type { Cover } from '@segnavia/format'
import { pageViewport } from './page-viewport.ts'
import { renderOptionRefusal } from './render-option-errors.ts'
import { CoverImageWidthSchema } from './render-option-schemas.ts'
import type { CoverImageOptions, PageImageOptions } from './renderer.ts'

export const COVER_IMAGE_OMITTED = ['format', 'page', 'proof', 'scale', 'width'] as const
export interface CoverImagePlan {
  height: number
  options: PageImageOptions
}

export function coverImagePlan(cover: Cover, options: CoverImageOptions | null | undefined): CoverImagePlan {
  const parsedWidth = CoverImageWidthSchema.safeParse(options?.width)
  if (!parsedWidth.success) throw renderOptionRefusal(parsedWidth.error)
  const width = parsedWidth.data
  const parsedOptions = { ...options, width }
  const omitted: ReadonlySet<string> = new Set(COVER_IMAGE_OMITTED)
  const rest = Object.fromEntries(Object.entries(parsedOptions).filter(([key]) => !omitted.has(key)))
  const format = parsedOptions.format ?? 'webp'
  const viewport = pageViewport(cover.page)
  return {
    height: Math.round((viewport.height * width) / viewport.width),
    options: { ...rest, format, scale: width / viewport.width },
  }
}
