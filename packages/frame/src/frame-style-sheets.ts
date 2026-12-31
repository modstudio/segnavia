import {
  type BrandLogo,
  brandLogo,
  cssVarInvalidMessage,
  type PreflightEntry,
  type PreflightProfile,
  Refusal,
  type StyleSets,
  type StyleSheet,
  TEXT_STYLE_PROPERTIES,
} from '@segnavia/format'
import { type CssPreflightFinding, compileStyleSheet, DIRECTION_COLUMNS_CSS } from '@segnavia/html'
import { FIELD_BASE_CSS } from './field-style.ts'

// Blocks without an explicit direction read from their first strong letter,
// while :where() keeps the library default at zero specificity.
export const BLOCK_DIRECTION_CSS =
  ':where(:is(p,li,dt,dd,h1,h2,h3,h4,h5,h6,blockquote,figcaption,caption,td,th,summary,label,pre,div,section,article,aside,address):not([dir="ltr" i],[dir="rtl" i],[dir="auto" i])){unicode-bidi:plaintext}'

export class StyleSheetRefusedError extends Refusal {
  constructor(message: string) {
    super('style-sheet', message)
    this.name = 'StyleSheetRefusedError'
  }
}

export function frameBrandLogo(document: {
  style?: StyleSheet | undefined
  brand?: StyleSheet | undefined
  brandName?: string | undefined
}): {
  logo: BrandLogo | undefined
  owner: string
} {
  return {
    logo: brandLogo(document.style, document.brand),
    owner: document.style?.logo
      ? "the document's style"
      : document.brandName
        ? `brand ${JSON.stringify(document.brandName)}`
        : "the document's brand",
  }
}

export function cssPreflightEntries(findings: readonly CssPreflightFinding[]): PreflightEntry[] {
  return findings.map((finding) => ({
    ...finding,
    message:
      finding.check === 'css-var-invalid'
        ? cssVarInvalidMessage(finding.subject)
        : `CSS URL ${finding.subject} requires the network; replace it with an embedded or supplied asset to clear it.`,
  }))
}

export function frameStyleSheets(
  document: StyleSheet | undefined,
  brand: StyleSheet | undefined,
  baseCss = '',
  options?: { profile?: PreflightProfile | undefined; entries?: PreflightEntry[] | undefined; styleSets?: StyleSets | undefined },
): string[] {
  const { profile, entries, styleSets } = options ?? {}
  const findings: CssPreflightFinding[] | undefined = profile && entries ? [] : undefined
  const compiled = compileStyleSheet({
    brand,
    styleSets,
    document: document ?? {},
    baseCss: `${FIELD_BASE_CSS}${BLOCK_DIRECTION_CSS}${DIRECTION_COLUMNS_CSS}:where([data-align]){${TEXT_STYLE_PROPERTIES.pieceGap.cssProperty}:1em}${baseCss}`,
    preflight: findings,
  })
  if (!compiled.ok) throw new StyleSheetRefusedError(compiled.refusal)
  if (profile && entries && findings) entries.push(...cssPreflightEntries(findings).filter((entry) => profile[entry.check] !== 'off'))
  return compiled.sheets
}
