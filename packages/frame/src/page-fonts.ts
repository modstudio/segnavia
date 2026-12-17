import {
  APP_FONT_NAME,
  type AppFont,
  type BookView,
  type FontCoverageGap,
  type FontDeclaration,
  type FontFace,
  type FontFailure,
  type FontManifest,
  type FontReference,
  type FontSource,
  fontCoverageGaps,
  fontManifestReferences,
  fontManifestWithReferences,
  type LimitExceeded,
  matchFaces,
  type OriginApproval,
  type Page,
  Refusal,
  type RefusalOptions,
} from '@segnavia/format'
import { fontCss } from '@segnavia/html'
import { FONT_FAILURE_LIMIT } from './font-load.ts'

export interface FontsOptions {
  source: FontSource
  local?: FontFace[]
}

export interface ResolveFontsOptions extends FontsOptions {
  signal?: AbortSignal
  origins?: Iterable<OriginApproval>
}

export { fontManifestReferences, fontManifestWithReferences }

export interface ResolvedFonts {
  css: string
  failures: FontFailure[]
}

export const EMPTY_RESOLVED_FONTS: ResolvedFonts = { css: '', failures: [] }

export class FontRefusedError extends Refusal {
  readonly exceeded?: readonly LimitExceeded[]

  constructor(message: string, exceeded?: readonly LimitExceeded[], options: RefusalOptions = {}) {
    super('font', message, {
      ...options,
      refusals: options.refusals ?? exceeded?.map((entry) => ({ code: 'limit', subject: entry.measure, message: entry.message })),
    })
    this.name = 'FontRefusedError'
    this.exceeded = exceeded
  }
}

export function uniqueFontReferences(references: FontReference[]): FontReference[] {
  const seen = new Set<string>()
  const unique: FontReference[] = []
  for (const ref of references) {
    const key = JSON.stringify(ref)
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(ref)
  }
  return unique
}

export function appNames(references: FontReference[]): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const ref of references) {
    const name = 'app' in ref ? ref.app : ref.fallback
    if (seen.has(name)) continue
    seen.add(name)
    names.push(name)
  }
  return names
}

export function refuseMissingFontSource(fonts: FontManifest, undeclared: readonly string[], place: string): void {
  const references = fontManifestReferences(fonts, undeclared)
  const name = appNames(references)[0]
  if (!name) return
  throw new FontRefusedError(`${place} could not establish app font ${JSON.stringify(name)}; supply a FontSource to clear this refusal.`)
}

export function requireAppFontName(name: string, place: string): void {
  if (APP_FONT_NAME.test(name)) return
  throw new FontRefusedError(
    `${place} could not establish an app font name matching ${APP_FONT_NAME} (${JSON.stringify(name)}); use a lowercase name of letters, digits and hyphens to clear this refusal.`,
  )
}

function requireAppFontFields(name: string, font: AppFont, place: string): void {
  if (typeof font.family !== 'string' || font.family.length === 0) {
    throw new FontRefusedError(
      `${place} app font ${JSON.stringify(name)} does not have a non-empty family field; ` +
        'return a non-empty family from FontSource to clear this refusal.',
    )
  }
  if (!Array.isArray(font.faces)) {
    throw new FontRefusedError(
      `${place} app font ${JSON.stringify(name)} does not have a faces array; ` +
        'return an array of faces from FontSource to clear this refusal.',
    )
  }
  for (const [index, face] of font.faces.entries()) {
    const value: unknown = face
    if (typeof value === 'object' && value !== null && 'family' in value && typeof value.family === 'string' && value.family.length > 0) {
      continue
    }
    throw new FontRefusedError(
      `${place} app font ${JSON.stringify(name)} face ${String(index)} does not have a non-empty family field; ` +
        'return a non-empty family for every face from FontSource to clear this refusal.',
    )
  }
}

function unsupplied(font: string, family: string, gaps: readonly FontCoverageGap[]): FontFailure[] {
  return gaps.map((gap) => ({ font, family, ...gap, reason: 'unsupplied' as const }))
}

function declarationGaps(faces: readonly FontDeclaration[]): FontCoverageGap[] {
  return faces.flatMap((face) => fontCoverageGaps(face, []))
}

function matchedFaces(declaration: { faces: FontDeclaration[] } | undefined, font: AppFont) {
  if (font.present) return { faces: [], unsupplied: [] }
  if (!declaration) return { faces: font.faces, unsupplied: [] }
  return matchFaces(declaration.faces, font.faces)
}

function unusablePresentFailures(
  name: string,
  declaration: { faces: FontDeclaration[] } | undefined,
  font: AppFont,
  targetDocumentCanUsePresentFaces: boolean,
): FontFailure[] {
  if (!font.present || targetDocumentCanUsePresentFaces) return []
  return declaration
    ? unsupplied(name, font.family, declarationGaps(declaration.faces))
    : [{ font: name, family: font.family, reason: 'unsupplied' }]
}

export async function resolveFontReferences(
  declarations: FontManifest,
  undeclared: readonly string[],
  fonts: ResolveFontsOptions,
  signal: AbortSignal,
  place: string,
  targetDocumentCanUsePresentFaces = true,
): Promise<ResolvedFonts> {
  const app = new Map<string, AppFont>()
  const failures: FontFailure[] = []
  const appDeclarations = new Map<string, { faces: FontDeclaration[]; generic?: AppFont['generic'] } | undefined>()
  for (const [name, declaration] of Object.entries(declarations)) {
    if ('faces' in declaration) appDeclarations.set(name, declaration)
    else if (!appDeclarations.has(declaration.fallback)) appDeclarations.set(declaration.fallback, undefined)
  }
  for (const name of undeclared) if (!appDeclarations.has(name)) appDeclarations.set(name, undefined)
  for (const [name, declaration] of appDeclarations) {
    requireAppFontName(name, place)
    const font = await fonts.source.font(name, { signal })
    signal.throwIfAborted()
    if (!font) {
      failures.push(
        ...(declaration
          ? unsupplied(name, name, declarationGaps(declaration.faces))
          : [{ font: name, family: name, reason: 'unsupplied' as const }]),
      )
      continue
    }
    requireAppFontFields(name, font, place)
    failures.push(...unusablePresentFailures(name, declaration, font, targetDocumentCanUsePresentFaces))
    const matched = matchedFaces(declaration, font)
    if (declaration) failures.push(...unsupplied(name, font.family, matched.unsupplied))
    app.set(name, { ...font, faces: matched.faces, generic: declaration?.generic ?? font.generic })
  }
  return { css: fontCss({ app, local: fonts.local ?? [], origins: fonts.origins }), failures: failures.slice(0, FONT_FAILURE_LIMIT) }
}

export function resolveFonts(fonts: FontManifest | undefined, options: ResolveFontsOptions): Promise<ResolvedFonts> {
  const signal = options.signal ?? new AbortController().signal
  return resolveFontReferences(fonts ?? {}, [], options, signal, 'fonts')
}

export async function resolvePageFonts(
  page: Pick<Page, 'id' | 'style'>,
  motifFonts: FontReference[],
  fonts: ResolveFontsOptions,
  signal: AbortSignal,
): Promise<ResolvedFonts> {
  const place = page.id ? `page ${JSON.stringify(page.id)}` : 'page'
  const { manifest, undeclared } = fontManifestWithReferences(page.style?.fonts, motifFonts)
  return resolveFontReferences(manifest, undeclared, fonts, signal, place)
}

export async function pageFontCss(
  page: Pick<Page, 'id' | 'style'>,
  motifFonts: FontReference[],
  fonts: ResolveFontsOptions | undefined,
  signal: AbortSignal,
): Promise<ResolvedFonts> {
  const place = page.id ? `page ${JSON.stringify(page.id)}` : 'page'
  const { manifest, undeclared } = fontManifestWithReferences(page.style?.fonts, motifFonts)
  if (!fonts) {
    refuseMissingFontSource(manifest, undeclared, place)
    return EMPTY_RESOLVED_FONTS
  }
  return resolveFontReferences(manifest, undeclared, fonts, signal, place)
}

export async function expandedPagesFontCss(
  expanded: readonly { page: Pick<Page, 'style'>; fonts: FontReference[] }[],
  fonts: ResolveFontsOptions | undefined,
  signal: AbortSignal,
  place = 'page',
): Promise<ResolvedFonts> {
  let declarations: FontManifest = {}
  const undeclared = new Set<string>()
  for (const item of expanded) {
    const merged = fontManifestWithReferences({ ...declarations, ...item.page.style?.fonts }, item.fonts)
    declarations = merged.manifest
    for (const name of merged.undeclared) undeclared.add(name)
  }
  for (const name of Object.keys(declarations)) undeclared.delete(name)
  if (!fonts) {
    refuseMissingFontSource(declarations, [...undeclared], place)
    return EMPTY_RESOLVED_FONTS
  }
  return resolveFontReferences(declarations, [...undeclared], fonts, signal, place)
}

export async function expandedBookFontCss(
  expanded: { book: BookView; fonts: FontReference[] },
  fonts: ResolveFontsOptions | undefined,
  signal: AbortSignal,
): Promise<ResolvedFonts> {
  const place = expanded.book.title ? `book ${JSON.stringify(expanded.book.title)}` : 'book'
  const { manifest, undeclared } = fontManifestWithReferences(expanded.book.style?.fonts, expanded.fonts)
  if (!fonts) {
    refuseMissingFontSource(manifest, undeclared, place)
    return EMPTY_RESOLVED_FONTS
  }
  return resolveFontReferences(manifest, undeclared, fonts, signal, place)
}

export const DEFAULT_NOTES_FONT_FAMILY = 'sans-serif'
export const NOTES_FONT_PLACE = 'notes'

export function notesSheetFontFamily(name: string | undefined): string {
  if (name === undefined) return DEFAULT_NOTES_FONT_FAMILY
  requireAppFontName(name, NOTES_FONT_PLACE)
  return `var(--segnavia-font-${name})`
}

export async function resolveNotesFontCss(
  name: string | undefined,
  fonts: FontsOptions | undefined,
  signal: AbortSignal,
): Promise<{ family: string; css: string; failures: FontFailure[] }> {
  if (name === undefined) return { family: DEFAULT_NOTES_FONT_FAMILY, css: '', failures: [] }
  requireAppFontName(name, NOTES_FONT_PLACE)
  if (!fonts) {
    refuseMissingFontSource({}, [name], NOTES_FONT_PLACE)
    return { family: notesSheetFontFamily(name), css: '', failures: [] }
  }
  return { family: notesSheetFontFamily(name), ...(await resolveFontReferences({}, [name], fonts, signal, NOTES_FONT_PLACE, false)) }
}
