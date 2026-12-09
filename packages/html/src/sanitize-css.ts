import { cssNetworkUrls, FETCH_AT_KEYWORD_SET, FETCH_AT_KEYWORDS, FETCH_FUNCTION_SET, FETCH_FUNCTIONS } from './css-preflight-network.ts'
import { type CssToken, cssEscape, cssTokens } from './css-tokens.ts'
import { libraryCustomProperty } from './library-custom-properties.ts'
import { type CssRemovedUnit, type CssSanitizeResult, recordCssRemoved } from './sanitize-css-removed.ts'

export interface CssPreflightFinding {
  check: 'css-var-invalid' | 'css-url-network'
  subject: string
}

const DATA_IMAGE = /^data:image\//i
const DATA_FONT = /^data:(?:font\/[^;,]+|application\/(?:x-)?font-[^;,]+)(?:[;,])/i
const DECLARATION_AT_RULES = new Set(['counter-style', 'font-face', 'font-palette-values', 'page', 'property'])
const FETCH_CONSTRUCT = new RegExp(`@(?:${FETCH_AT_KEYWORDS.join('|')})|(?:${FETCH_FUNCTIONS.join('|')})\\(`, 'gi')

function normalizedUrl(value: string, decodeEscapes = true): string {
  let normalized = ''
  for (let at = 0; at < value.length; ) {
    if (value.startsWith('/*', at)) {
      const close = value.indexOf('*/', at + 2)
      at = close < 0 ? value.length : close + 2
    } else if (decodeEscapes && value[at] === '\\') {
      const escaped = cssEscape(value, at)
      normalized += escaped[0]
      at = escaped[1]
    } else normalized += value[at++] ?? ''
  }
  normalized = normalized.trim()
  if ((normalized[0] === '"' || normalized[0] === "'") && normalized.at(-1) === normalized[0]) normalized = normalized.slice(1, -1)
  return [...normalized]
    .filter((character) => character.charCodeAt(0) > 0x20 && character.charCodeAt(0) !== 0x7f)
    .join('')
    .toLowerCase()
}

function decodedCss(source: string): string {
  return decodedCssValue(source).toLowerCase()
}

function decodedCssValue(source: string): string {
  let decoded = ''
  for (let at = 0; at < source.length; ) {
    if (source[at] === '\\') {
      const escaped = cssEscape(source, at)
      decoded += escaped[0]
      at = escaped[1]
    } else decoded += source[at++] ?? ''
  }
  return decoded.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '').replace(/\s+/g, ' ')
}

function functionArgument(value: string): string {
  let depth = 1
  let quote = ''
  for (let at = 0; at < value.length; at++) {
    const character = value[at] ?? ''
    if (quote) {
      if (character === quote) quote = ''
      continue
    }
    if (character === '"' || character === "'") quote = character
    else if (character === '(') depth++
    else if (character === ')' && --depth === 0) return value.slice(0, at)
  }
  return value
}

function imageSetItems(value: string): string[] {
  const items: string[] = []
  let start = 0
  let depth = 0
  let quote = ''
  for (let at = 0; at < value.length; at++) {
    const character = value[at] ?? ''
    if (quote) {
      if (character === quote) quote = ''
      continue
    }
    if (character === '"' || character === "'") quote = character
    else if (character === '(') depth++
    else if (character === ')') depth--
    else if (character === ',' && depth === 0) {
      items.push(value.slice(start, at))
      start = at + 1
    }
  }
  items.push(value.slice(start))
  return items
}

function allowedAuditData(value: string, dataFonts: boolean): boolean {
  let argument = value.trimStart()
  if (/^url\(/i.test(argument)) argument = functionArgument(argument.slice(argument.indexOf('(') + 1)).trimStart()
  argument = argument.replace(/^["']/, '')
  return DATA_IMAGE.test(argument) || (dataFonts && DATA_FONT.test(argument))
}

export function lexicalFindings(source: string, dataFonts: boolean): string[] {
  const text = decodedCss(source)
  const found: string[] = []
  for (const match of text.matchAll(FETCH_CONSTRUCT)) {
    const construct = match[0].toLowerCase()
    const after = text.slice((match.index ?? 0) + construct.length)
    if (construct.startsWith('@')) {
      if (!allowedAuditData(after, dataFonts)) found.push(construct)
      continue
    }
    const name = construct.slice(0, -1)
    const argument = functionArgument(after)
    const allowed =
      name === 'image-set' || name === '-webkit-image-set'
        ? imageSetItems(argument).every((item) => allowedAuditData(item, dataFonts))
        : allowedAuditData(argument, dataFonts)
    if (!allowed) found.push(`${name === '-webkit-image-set' ? 'image-set' : name}()`)
  }
  return [...new Set(found)]
}

function matchingClose(list: CssToken[], open: number, limit = list.length): number {
  let depth = 1
  for (let at = open + 1; at < limit; at++) {
    if (list[at]?.kind === 'open' || list[at]?.kind === 'function') depth++
    if (list[at]?.kind === 'close' && --depth === 0) return at
  }
  return limit
}

function hasTopLevelComma(source: string, list: CssToken[], start: number, close: number): boolean {
  let depth = 0
  for (let at = start; at < close; at++) {
    const token = list[at]
    if (token?.kind === 'function' || token?.kind === 'open') depth++
    else if (token?.kind === 'close') depth--
    else if (depth === 0 && source.slice(token?.start, token?.end) === ',') return true
  }
  return false
}

function definedCustomProperties(list: readonly CssToken[]): Set<string> {
  const definitions = new Set<string>()
  for (let at = 0; at < list.length - 1; at++) {
    const token = list[at]
    if (token?.kind === 'word' && token.value.startsWith('--') && list[at + 1]?.value === ':') definitions.add(token.value)
  }
  return definitions
}

export function cssCustomPropertyDefinitions(source: string): Set<string> {
  return definedCustomProperties(cssTokens(source))
}

function invalidVariable(source: string, list: CssToken[], at: number, definitions: ReadonlySet<string>): string | undefined {
  const token = list[at]
  if (token?.kind !== 'function' || token.value !== 'var') return undefined
  const close = matchingClose(list, at)
  const name = list[at + 1]
  if (name?.kind !== 'word' || !name.value.startsWith('--')) return undefined
  return hasTopLevelComma(source, list, at + 1, close) || definitions.has(name.value) ? undefined : name.value
}

export function cssPreflightFindings(
  source: string,
  list: CssToken[] = cssTokens(source),
  definitions: ReadonlySet<string> = definedCustomProperties(list),
): CssPreflightFinding[] {
  const findings = new Map<string, CssPreflightFinding>()
  for (let at = 0; at < list.length; at++) {
    const variable = invalidVariable(source, list, at, definitions)
    if (variable) findings.set(`css-var-invalid:${variable}`, { check: 'css-var-invalid', subject: variable })
    for (const url of cssNetworkUrls(list, at)) findings.set(`css-url-network:${url}`, { check: 'css-url-network', subject: url })
  }
  return [...findings.values()]
}

function unsafeImageSet(list: CssToken[], start: number, close: number): boolean {
  let depth = 0
  for (let at = start + 1; at < close; at++) {
    const token = list[at]
    if (token?.kind === 'function' || token?.kind === 'open') depth++
    else if (token?.kind === 'close') depth--
    else if (token?.kind === 'string' && depth === 0 && !DATA_IMAGE.test(normalizedUrl(token.value, false))) return true
  }
  return false
}

function urlFinding(value: string, dataFonts: boolean, fontFace: boolean, finding = 'url()'): string | undefined {
  if (DATA_IMAGE.test(value)) return undefined
  if (fontFace && DATA_FONT.test(value)) return dataFonts ? undefined : 'data font'
  return finding
}

function functionFinding(
  source: string,
  list: CssToken[],
  at: number,
  end: number,
  dataFonts: boolean,
  fontFace: boolean,
): string | undefined {
  const token = list[at]
  if (token?.kind === 'bad-url') return 'url()'
  if (token?.kind === 'url') return urlFinding(token.value, dataFonts, fontFace)
  if (token?.kind !== 'function') return undefined
  const close = matchingClose(list, at, end)
  if (!FETCH_FUNCTION_SET.has(token.value)) return undefined
  if (token.value === 'image-set' || token.value === '-webkit-image-set') return unsafeImageSet(list, at, close) ? 'image-set()' : undefined
  const value = normalizedUrl(source.slice(token.end, close < end ? list[close]?.start : source.length))
  return urlFinding(value, dataFonts, fontFace, `${token.value}()`)
}

function findings(source: string, list: CssToken[], start: number, end: number, dataFonts: boolean, fontFace: boolean): string[] {
  const found: string[] = []
  for (let at = start; at < end; at++) {
    const token = list[at]
    if (token?.kind === 'at' && FETCH_AT_KEYWORD_SET.has(token.value)) found.push(`@${token.value}`)
    const finding = functionFinding(source, list, at, end, dataFonts, fontFace)
    if (finding) found.push(finding)
  }
  return [...new Set(found)]
}

function boundary(list: CssToken[], start: number, end: number): number {
  let depth = 0
  for (let at = start; at < end; at++) {
    const token = list[at]
    if (!token) continue
    if (depth === 0 && (token.kind === 'semicolon' || (token.kind === 'open' && token.value === '{'))) return at
    if (token.kind === 'function' || token.kind === 'open') depth++
    else if (token.kind === 'close') depth--
  }
  return end
}

interface CleanUnit {
  character: number
  next: number
  text: string
}

function cleanStatement(
  source: string,
  list: CssToken[],
  start: number,
  edge: number,
  dataFonts: boolean,
  removed: CssRemovedUnit[],
): CleanUnit {
  const first = list[start]
  const delimiter = list[edge]
  if (!first || !delimiter) return { character: source.length, next: edge, text: '' }
  const unsafe = first.kind === 'at' && first.value === 'import' ? ['@import'] : findings(source, list, start, edge + 1, dataFonts, false)
  if (unsafe.length > 0) recordCssRemoved(removed, unsafe, source.slice(first.start, delimiter.end))
  return { character: delimiter.end, next: edge + 1, text: unsafe.length === 0 ? source.slice(first.start, delimiter.end) : '' }
}

function cleanBlockRule(
  source: string,
  list: CssToken[],
  start: number,
  edge: number,
  end: number,
  dataFonts: boolean,
  removed: CssRemovedUnit[],
): CleanUnit {
  const first = list[start]
  const delimiter = list[edge]
  if (!first || !delimiter) return { character: source.length, next: end, text: '' }
  const close = matchingClose(list, edge, end)
  const ruleName = first.kind === 'at' ? first.value : ''
  const fontFace = ruleName === 'font-face'
  const unsafe = findings(source, list, start, edge, dataFonts, false)
  if (fontFace) unsafe.push(...findings(source, list, edge + 1, close, dataFonts, true))
  const finish = close < end ? (list[close]?.end ?? delimiter.end) : source.length
  if (unsafe.length > 0) recordCssRemoved(removed, unsafe, source.slice(first.start, finish))
  let text = ''
  if (unsafe.length === 0) {
    const body =
      first.kind !== 'at' || DECLARATION_AT_RULES.has(ruleName)
        ? cleanDeclarations(source, list, edge + 1, close, dataFonts, removed, fontFace)
        : cleanRules(source, list, edge + 1, close, dataFonts, removed)
    text = source.slice(first.start, delimiter.end) + body
    if (close < end) text += source.slice(list[close]?.start, list[close]?.end)
  }
  return {
    character: close < end ? (list[close]?.end ?? delimiter.end) : source.length,
    next: close < end ? close + 1 : end,
    text,
  }
}

function cleanRuleUnit(
  source: string,
  list: CssToken[],
  start: number,
  end: number,
  dataFonts: boolean,
  removed: CssRemovedUnit[],
): CleanUnit {
  const first = list[start]
  if (!first) return { character: source.length, next: end, text: '' }
  const edge = boundary(list, start, end)
  const delimiter = list[edge]
  if (edge >= end && delimiter?.kind === 'close') {
    const unsafe = findings(source, list, start, end, dataFonts, false)
    if (unsafe.length > 0) recordCssRemoved(removed, unsafe, source.slice(first.start, delimiter.start))
    return { character: delimiter.start, next: end, text: unsafe.length === 0 ? source.slice(first.start, delimiter.start) : '' }
  }
  if (!delimiter) {
    const unsafe = findings(source, list, start, end, dataFonts, false)
    if (unsafe.length > 0) recordCssRemoved(removed, unsafe, source.slice(first.start))
    return { character: source.length, next: end, text: unsafe.length === 0 ? source.slice(first.start) : '' }
  }
  return delimiter.kind === 'semicolon'
    ? cleanStatement(source, list, start, edge, dataFonts, removed)
    : cleanBlockRule(source, list, start, edge, end, dataFonts, removed)
}

function cleanRules(source: string, list: CssToken[], start: number, end: number, dataFonts: boolean, removed: CssRemovedUnit[]): string {
  let output = ''
  let character = start === 0 ? 0 : (list[start - 1]?.end ?? source.length)
  let at = start
  while (at < end) {
    const first = list[at]
    if (!first) break
    output += source.slice(character, first.start)
    const unit = cleanRuleUnit(source, list, at, end, dataFonts, removed)
    output += unit.text
    character = unit.character
    at = unit.next
  }
  const rangeEnd = end < list.length ? (list[end]?.start ?? source.length) : source.length
  return output + source.slice(character, rangeEnd)
}

function cleanDeclarationSegment(
  source: string,
  list: CssToken[],
  start: number,
  end: number,
  character: number,
  dataFonts: boolean,
  fontFace: boolean,
  removed: CssRemovedUnit[],
): [string, number] {
  const delimiter = list[end]
  const hasSemicolon = delimiter?.kind === 'semicolon'
  const segmentEnd = hasSemicolon ? end + 1 : end
  const finish = hasSemicolon ? delimiter.end : end < list.length ? (delimiter?.start ?? source.length) : source.length
  const unsafe = findings(source, list, start, segmentEnd, dataFonts, fontFace)
  const name = list[start]?.value
  const property = name ? libraryCustomProperty(name) : undefined
  if (property) {
    const colon = list[start + 1]
    const authored = source.slice(colon?.end ?? source.length, hasSemicolon ? delimiter.start : finish).trim()
    const authoredValue = authored.replace(/\s*!important\s*$/i, '').trim()
    const value = decodedCssValue(authoredValue).trim()
    if (!property.accepts(value)) unsafe.push(`${name}: ${authoredValue}; the accepted values are ${property.accepted}`)
  }
  if (unsafe.length === 0) return [source.slice(character, finish), finish]
  recordCssRemoved(removed, unsafe, source.slice(list[start]?.start ?? finish, finish))
  return [source.slice(character, list[start]?.start ?? finish), finish]
}

function declarationEnd(list: CssToken[], start: number, end: number): number {
  let depth = 0
  for (let at = start; at < end; at++) {
    const token = list[at]
    if (depth === 0 && token?.kind === 'semicolon') return at
    if (token?.kind === 'function' || token?.kind === 'open') depth++
    else if (token?.kind === 'close') depth--
  }
  return end
}

function isDeclaration(list: CssToken[], start: number): boolean {
  return list[start]?.value.startsWith('--') === true && list[start + 1]?.value === ':'
}

function cleanDeclarations(
  source: string,
  list: CssToken[],
  start: number,
  end: number,
  dataFonts: boolean,
  removed: CssRemovedUnit[],
  fontFace = false,
): string {
  let output = ''
  let character = start === 0 ? 0 : (list[start - 1]?.end ?? source.length)
  let at = start
  while (at < end) {
    const first = list[at]
    if (!first) break
    output += source.slice(character, first.start)
    const edge = boundary(list, at, end)
    if (list[edge]?.kind === 'open' && !isDeclaration(list, at)) {
      const unit = cleanBlockRule(source, list, at, edge, end, dataFonts, removed)
      output += unit.text
      character = unit.character
      at = unit.next
    } else {
      const finish = declarationEnd(list, at, end)
      const cleaned = cleanDeclarationSegment(source, list, at, finish, first.start, dataFonts, fontFace, removed)
      output += cleaned[0]
      character = cleaned[1]
      at = finish < end ? finish + 1 : end
    }
  }
  const rangeEnd = end < list.length ? (list[end]?.start ?? source.length) : source.length
  return output + source.slice(character, rangeEnd)
}

export function sanitizeCss(
  source: string,
  declarations: boolean,
  dataFonts: boolean,
  preflight?: CssPreflightFinding[],
  definitions?: ReadonlySet<string>,
): CssSanitizeResult {
  const list = cssTokens(source)
  preflight?.push(...cssPreflightFindings(source, list, definitions))
  const removed: CssRemovedUnit[] = []
  const css = declarations
    ? cleanDeclarations(source, list, 0, list.length, dataFonts, removed)
    : cleanRules(source, list, 0, list.length, dataFonts, removed)
  const auditRemoved = lexicalFindings(css, dataFonts)
  if (auditRemoved.length > 0) recordCssRemoved(removed, auditRemoved, css)
  return { css: auditRemoved.length > 0 ? '' : css, removed }
}
