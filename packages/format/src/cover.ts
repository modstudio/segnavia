import { z } from 'zod'
import { bytesToHex } from './bytes-to-hex.ts'
import { DocumentField } from './document.ts'
import { pageFromDocument } from './document-lowering.ts'
import { COVER_DRAWING_VERSION } from './drawing-version.ts'
import type { Motif } from './motif.ts'
import type { Page as PageValue } from './page.ts'
import { sheetMm } from './paper.ts'
import { Print } from './print.ts'

export const COVER_SHEET = { width: 160, height: 100 } as const

const COVER_PRINT = {
  paper: { width: COVER_SHEET.width, height: COVER_SHEET.height, unit: 'mm' as const },
  orientation: 'landscape' as const,
}

const CoverPage = DocumentField.superRefine((document, ctx) => {
  if (document.brand !== undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['brand'],
      message: `cover page brand ${JSON.stringify(document.brand)} is not supported; remove the brand from the cover page`,
    })
  }
})
  .transform((document) => pageFromDocument(document))
  .superRefine((page, ctx) => {
    if (page.body === undefined || !('html' in page.body)) {
      ctx.addIssue({
        code: 'custom',
        path: ['body'],
        message:
          'a cover page body must be stored HTML in body.html; pass the Document through @segnavia/html parseDocument first, ' +
          'or give the page an html body, to clear this refusal',
      })
    }
  })
  .transform((page) => {
    const body = page.body
    if (body === undefined || !('html' in body)) throw new Error('a refined cover page unexpectedly has no stored HTML body')
    return { ...page, body }
  })

const CoverShape = z.object({
  page: CoverPage,
  id: z.string().optional(),
  name: z.string().optional(),
})

export const Cover = CoverShape.transform((cover) => ({
  ...cover,
  page: { ...cover.page, print: cover.page.print ?? Print.parse(COVER_PRINT) },
})).superRefine((cover, ctx) => {
  const print = cover.page.print
  if (print.bleed !== 0) {
    ctx.addIssue({ code: 'custom', path: ['page', 'print', 'bleed'], message: 'page.print.bleed must be 0; remove bleed from the cover' })
  }
  if (print.safe !== 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['page', 'print', 'safe'],
      message: 'page.print.safe must be 0; remove the safe area from the cover',
    })
  }
  if (print.marks) {
    ctx.addIssue({
      code: 'custom',
      path: ['page', 'print', 'marks'],
      message: 'page.print.marks must be false; remove marks from the cover',
    })
  }
  if (cover.page.scripts !== 'refuse') {
    ctx.addIssue({ code: 'custom', path: ['page', 'scripts'], message: "page.scripts must be 'refuse'; refuse scripts on the cover" })
  }
})
export type Cover = z.infer<typeof Cover>
export type CoverInput = z.input<typeof Cover>

export interface CoverDigestMaterial {
  page: PageValue
  sheet: { width: number; height: number }
  drawingVersion: number
  stamp: string
  fonts: readonly string[]
  motifs: readonly Motif[]
}

export interface CoverDigestOptions {
  stamp: string
  fonts?: readonly string[] | undefined
  motifs?: readonly Motif[] | undefined
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((item) => item !== undefined).map(canonicalValue)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => compareText(left, right))
      .map(([key, entry]) => [key, canonicalValue(entry)]),
  )
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalValue(value))
}

function orderedMotifs(motifs: readonly Motif[]): Motif[] {
  return [...motifs].sort(
    (left, right) =>
      compareText(left.key, right.key) ||
      compareText(left.revision, right.revision) ||
      compareText(canonicalJson(left), canonicalJson(right)),
  )
}

export async function digestCoverMaterial(material: CoverDigestMaterial): Promise<string> {
  const runtimeCrypto: unknown = Reflect.get(globalThis, 'crypto')
  const runtimeSubtle: unknown =
    runtimeCrypto === null || typeof runtimeCrypto !== 'object' ? undefined : Reflect.get(runtimeCrypto, 'subtle')
  if (runtimeSubtle === undefined) {
    throw new Error(
      'SHA-256 needs crypto.subtle, which a browser exposes only in a secure context; call coverDigest on a server or over https.',
    )
  }
  const subtle = globalThis.crypto.subtle
  const page = { ...material.page }
  delete page.id
  const canonical = canonicalJson({
    ...material,
    page,
    fonts: [...material.fonts].sort(),
    motifs: orderedMotifs(material.motifs),
  })
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(canonical))
  return bytesToHex(new Uint8Array(digest))
}

export function coverDigestMaterial(cover: Cover, options: CoverDigestOptions): CoverDigestMaterial {
  return {
    page: cover.page,
    sheet: sheetMm(cover.page.print),
    drawingVersion: COVER_DRAWING_VERSION,
    stamp: options.stamp,
    fonts: options.fonts ?? [],
    motifs: options.motifs ?? [],
  }
}

export async function coverDigest(cover: CoverInput, options: CoverDigestOptions): Promise<string> {
  return digestCoverMaterial(coverDigestMaterial(Cover.parse(cover), options))
}
