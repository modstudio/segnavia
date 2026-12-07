import type { Finding } from './rules.ts'

export const APPEARANCE_PROPERTIES = [
  'background',
  'border',
  'border-radius',
  'box-shadow',
  'color',
  'color-scheme',
  'filter',
  'font',
  'mask',
  'opacity',
  'outline',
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

export function checkStyledAppearance(sources: readonly StyledAppearanceSource[]): Finding[] {
  const findings: Finding[] = []
  for (const source of sources) {
    for (const match of source.text.matchAll(/(?:^|[;{])\s*([a-z][a-z-]*)\s*:\s*([^;}\n]+)/gm)) {
      const property = match[1] ?? ''
      const appearance = appearanceProperty(property)
      if (!appearance) continue
      const value = (match[2] ?? '').trim()
      if (APPEARANCE_EXCEPTIONS.some((exception) => exception.property === property && exception.value === value)) continue
      findings.push({ rule: 'styled-appearance', path: source.path, message: `${property}:${value} declares library appearance; move it to host CSS.` })
    }
  }
  return findings
}
