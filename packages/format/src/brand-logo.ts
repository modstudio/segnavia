import { z } from 'zod'
import { closedObject } from './closed-object.ts'
import { StyleName } from './style-values.ts'

export const DATA_IMAGE_MEDIA_TYPES = String.raw`(?:png|jpeg|gif|webp|svg\+xml)`
const LOGO_DATA_IMAGE = new RegExp(`^data:image/${DATA_IMAGE_MEDIA_TYPES}(?:[;,])`, 'i')

const LogoSource = z.string().refine(
  (src) => {
    if (LOGO_DATA_IMAGE.test(src.trim())) return true
    try {
      return new URL(src).protocol === 'https:'
    } catch {
      return false
    }
  },
  { error: 'logo src must be a safe data:image/ or an absolute https URL' },
)

const LogoText = {
  alt: z.string(),
  lang: z.string().optional(),
  dir: z.enum(['ltr', 'rtl']).optional(),
} as const

export const LogoVersion = closedObject({ src: LogoSource, ...LogoText }).partial({ alt: true })
export type LogoVersion = z.infer<typeof LogoVersion>

export const BrandLogo = closedObject({ src: LogoSource, ...LogoText, versions: z.record(StyleName, LogoVersion).optional() })
export type BrandLogo = z.infer<typeof BrandLogo>
