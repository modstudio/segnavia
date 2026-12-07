import type { Finding } from './rules.ts'

const TABLE_START = '<!-- styled-parts:start -->'
const TABLE_END = '<!-- styled-parts:end -->'
const TEMPLATE_OPEN = `\${`
const DEVICE_TEMPLATE = `\${device}`
const DEVICE_EXPORT_TEMPLATE = `\${DEVICE_EXPORT_PARTS}`

export interface StyledPartSource {
  path: string
  text: string
}

export interface StyledPartsInput {
  docsPath: string
  documentation: string
  elements: readonly string[]
  devices: readonly string[]
  sources: Readonly<Record<string, StyledPartSource>>
}

function names(value: string): string[] {
  return value
    .split(/\s+/)
    .map((name) => name.trim())
    .filter(Boolean)
}

function exportedNames(value: string): string[] {
  return value
    .split(',')
    .map((mapping) => mapping.trim().split(':').at(-1)?.trim() ?? '')
    .filter(Boolean)
}

function resolvedAttribute(value: string, devices: readonly string[]): string[] | null {
  if (!value.includes(TEMPLATE_OPEN)) return [value]
  if (value.includes(DEVICE_TEMPLATE)) return devices.map((device) => value.replaceAll(DEVICE_TEMPLATE, device))
  if (value === DEVICE_EXPORT_TEMPLATE) return [`device-option,${devices.map((device) => `device-${device}`).join(',')}`]
  return null
}

function dynamicParts(source: StyledPartSource): { names: string[]; understood: number } {
  const found: string[] = []
  let understood = 0
  const caption = /setAttribute\(\s*['"]part['"]\s*,\s*`word\$\{mark\s*\?\s*` word-\$\{mark\}`\s*:\s*''\}`\s*\)/g
  for (const _match of source.text.matchAll(caption)) {
    found.push('word', 'word-spoken', 'word-current')
    understood += 1
  }
  const thumbnail = /setAttribute\(\s*['"]part['"]\s*,\s*current\s*\?\s*['"]thumbnail thumbnail-current['"]\s*:\s*['"]thumbnail['"]\s*\)/g
  for (const _match of source.text.matchAll(thumbnail)) {
    found.push('thumbnail', 'thumbnail-current')
    understood += 1
  }
  return { names: found, understood }
}

function sourceParts(source: StyledPartSource, devices: readonly string[]): { parts: Set<string>; errors: Finding[] } {
  const parts = new Set<string>()
  const errors: Finding[] = []
  const attributes = /(?:^|\s)(part|exportparts)="([^"]*)"/g
  for (const match of source.text.matchAll(attributes)) {
    const values = resolvedAttribute(match[2] ?? '', devices)
    if (!values) {
      errors.push({
        rule: 'styled-parts',
        path: source.path,
        message: `cannot resolve the ${match[1]} value ${JSON.stringify(match[2])}; teach checkStyledParts how this public part is formed.`,
      })
      continue
    }
    for (const value of values) {
      for (const part of match[1] === 'exportparts' ? exportedNames(value) : names(value)) parts.add(part)
    }
  }
  const dynamic = dynamicParts(source)
  for (const part of dynamic.names) parts.add(part)
  const dynamicCalls = [...source.text.matchAll(/setAttribute\(\s*['"]part['"]\s*,/g)].length
  if (dynamicCalls !== dynamic.understood) {
    errors.push({
      rule: 'styled-parts',
      path: source.path,
      message: 'cannot resolve a dynamic part value; teach checkStyledParts how this public part is formed.',
    })
  }
  return { parts, errors }
}

function documentedParts(input: StyledPartsInput): { rows: Map<string, Set<string>>; error: Finding | null } {
  const start = input.documentation.indexOf(TABLE_START)
  const end = input.documentation.indexOf(TABLE_END, start + TABLE_START.length)
  if (start === -1 || end === -1) {
    return {
      rows: new Map(),
      error: {
        rule: 'styled-parts',
        path: input.docsPath,
        message: `is missing the parts table markers ${TABLE_START} and ${TABLE_END}.`,
      },
    }
  }
  const rows = new Map<string, Set<string>>()
  const table = input.documentation.slice(start + TABLE_START.length, end)
  for (const line of table.split('\n')) {
    const match = /^\|\s*`(segnavia-[^`]+)`\s*\|\s*(.*?)\s*\|$/.exec(line)
    if (!match) continue
    const parts = new Set([...(match[2] ?? '').matchAll(/`([^`]+)`/g)].map((part) => part[1] ?? '').filter(Boolean))
    rows.set(match[1] ?? '', parts)
  }
  return { rows, error: null }
}

function difference(left: Set<string>, right: Set<string>): string[] {
  return [...left].filter((name) => !right.has(name)).sort()
}

export function checkStyledParts(input: StyledPartsInput): Finding[] {
  const findings: Finding[] = []
  const documented = documentedParts(input)
  if (documented.error) return [documented.error]
  const expectedElements = new Set(input.elements)
  for (const element of documented.rows.keys()) {
    if (!expectedElements.has(element))
      findings.push({ rule: 'styled-parts', path: input.docsPath, message: `${element} is listed in the parts table but is not a styled element.` })
  }
  for (const element of input.elements) {
    const source = input.sources[element]
    if (!source) {
      findings.push({ rule: 'styled-parts', path: input.docsPath, message: `${element} has no source registered with checkStyledParts.` })
      continue
    }
    const actual = sourceParts(source, input.devices)
    findings.push(...actual.errors)
    const listed = documented.rows.get(element)
    if (!listed) {
      findings.push({ rule: 'styled-parts', path: input.docsPath, message: `${element} is missing from the parts table.` })
      continue
    }
    const missing = difference(actual.parts, listed)
    const stale = difference(listed, actual.parts)
    if (missing.length > 0 || stale.length > 0) {
      const details = [missing.length > 0 ? `add ${missing.join(', ')}` : '', stale.length > 0 ? `remove ${stale.join(', ')}` : ''].filter(Boolean).join('; ')
      findings.push({ rule: 'styled-parts', path: input.docsPath, message: `${element} parts differ from its source: ${details}.` })
    }
  }
  return findings
}

export function styledElementNames(source: string): string[] {
  const object = source.slice(source.indexOf('STYLED_ELEMENTS'), source.indexOf('} as const'))
  return [...object.matchAll(/:\s*'(segnavia-[^']+)'/g)].map((match) => match[1] ?? '').filter(Boolean)
}

export function styledDeviceNames(source: string): string[] {
  const declaration = /DEVICES\s*=\s*\[([^\]]*)\]/.exec(source)?.[1] ?? ''
  return [...declaration.matchAll(/['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '').filter(Boolean)
}

export function styledElementSource(source: string, className: string): string {
  const start = source.indexOf(`export class ${className} `)
  if (start === -1) return ''
  const end = source.indexOf('\nexport class ', start + 1)
  return source.slice(start, end === -1 ? source.length : end)
}
