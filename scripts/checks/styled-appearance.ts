import type { Finding } from './rules.ts'

export const APPEARANCE_PROPERTIES = [
  'background',
  'border',
  'border-radius',
  'box-shadow',
  'color',
  'color-scheme',
  'filter',
  'fill',
  'font',
  'mask',
  'opacity',
  'outline',
  'stroke',
  'text-align',
  'text-decoration',
  'text-shadow',
  'transition',
] as const

export const APPEARANCE_EXCEPTIONS = [
  { property: 'outline', value: '2px solid currentColor', reason: 'keyboard focus must remain visible without host CSS' },
  { property: 'outline-offset', value: '2px', reason: 'keyboard focus must remain distinct from the focused control' },
  { property: 'background', value: 'currentColor', reason: 'the drag insertion marker must remain visible without host CSS' },
  { property: 'opacity', value: '0', reason: 'opacity zero hides auto-hidden controls and rail menus without changing layout' },
  { property: 'opacity', value: '1', reason: 'opacity one reveals rail menus without changing layout' },
  { property: 'border', value: '0', reason: 'embedded frames and fieldsets reset browser chrome rather than paint library chrome' },
  {
    property: 'font-size',
    value: 'var(--segnavia-caption-size,clamp(15px,1.5vw + 8px,20px))',
    reason: 'caption size determines the reserved caption line geometry',
  },
] as const

export interface StyledAppearanceSource {
  path: string
  text: string
}

function appearanceProperty(property: string): string | null {
  return APPEARANCE_PROPERTIES.find((name) => property === name || property.startsWith(`${name}-`)) ?? null
}

function internalTokenDefinitions(sources: readonly StyledAppearanceSource[]): Set<string> {
  return new Set(
    sources.flatMap((source) => [
      ...[...source.text.matchAll(/(--_[a-z][a-z-]*)\s*:/g)].map((match) => match[1] ?? ''),
      ...[...source.text.matchAll(/setProperty\(\s*['"](--_[a-z][a-z-]*)['"]/g)].map((match) => match[1] ?? ''),
    ]),
  )
}

function tokenReadFindings(
  source: StyledAppearanceSource,
  internalDefinitions: Set<string>,
  allowedPublicProperties: Set<string>,
): Finding[] {
  const findings: Finding[] = []
  for (const match of source.text.matchAll(/var\((--(?:_|segnavia-)[a-z][a-z-]*)/g)) {
    const property = match[1] ?? ''
    if (property.startsWith('--_') ? internalDefinitions.has(property) : allowedPublicProperties.has(property)) continue
    findings.push({
      rule: 'styled-appearance',
      path: source.path,
      message: `${property} is read but is not defined or an allowed public geometry property.`,
    })
  }
  return findings
}

export function checkStyledAppearance(sources: readonly StyledAppearanceSource[], publicProperties: readonly string[] = []): Finding[] {
  const findings: Finding[] = []
  const internalDefinitions = internalTokenDefinitions(sources)
  const allowedPublicProperties = new Set(publicProperties)
  for (const source of sources) {
    for (const match of source.text.matchAll(/(?:^|[;{])\s*([a-z][a-z-]*)\s*:\s*([^;}\n]+)/gm)) {
      const property = match[1] ?? ''
      const appearance = appearanceProperty(property)
      if (!appearance) continue
      const value = (match[2] ?? '').trim().replace(/['"`]$/, '')
      if (APPEARANCE_EXCEPTIONS.some((exception) => exception.property === property && exception.value === value)) continue
      findings.push({
        rule: 'styled-appearance',
        path: source.path,
        message: `${property}:${value} declares library appearance; move it to host CSS.`,
      })
    }
    findings.push(...tokenReadFindings(source, internalDefinitions, allowedPublicProperties))
  }
  return findings
}
