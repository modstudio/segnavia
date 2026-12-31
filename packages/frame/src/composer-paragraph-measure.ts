import { embedFunction } from '@segnavia/html'
import { logicalExtent } from './composer-axis-policy.ts'

export function unbrokenMeasurementStyle(): string {
  return 'text-wrap-mode:nowrap!important;text-align:start!important;text-align-last:auto!important'
}

// A grapheme after a native hyphenation break has two client rects, while
// justification stretches spaces. Measure the whole subtree without either.
export function measureUnbrokenLayout<T>(node: Node, measure: () => T): T {
  function isElement(value: Node): value is Element {
    return value.nodeType === 1
  }
  const root = isElement(node) ? node : node.parentElement
  if (!root) return measure()
  const elements = [root, ...Array.from(root.querySelectorAll('*'))]
  const styles = elements.map((element) => element.getAttribute('style'))
  for (let index = 0; index < elements.length; index++) {
    const element = elements[index]
    if (element) element.setAttribute('style', `${styles[index] ?? ''};${unbrokenMeasurementStyle()}`)
  }
  try {
    return measure()
  } finally {
    for (let index = 0; index < elements.length; index++) {
      const element = elements[index]
      if (!element) continue
      const style = styles[index]
      if (style === null) element.removeAttribute('style')
      else if (style !== undefined) element.setAttribute('style', style)
    }
  }
}

export interface ParagraphToken {
  kind: 'text' | 'space' | 'atomic' | 'forced'
  /** A line may not break at or inside this token. */
  kept?: true
  text: string
  width: number
  node?: Text | Element
  start?: number
  end?: number
}

export function wordRanges(tokens: readonly ParagraphToken[]): { start: number; end: number; text: string }[] {
  const words: { start: number; end: number; text: string }[] = []
  let start = 0
  while (start < tokens.length) {
    if (tokens[start]?.kind !== 'text') {
      start++
      continue
    }
    let end = start + 1
    while (end < tokens.length && tokens[end]?.kind === 'text') end++
    words.push({
      start,
      end,
      text: tokens
        .slice(start, end)
        .map((token) => token.text)
        .join(''),
    })
    start = end
  }
  return words
}

export function tokenForOffset(tokens: readonly ParagraphToken[], start: number, point: number): number | undefined {
  let offset = 0
  for (let index = start; index < tokens.length && tokens[index]?.kind === 'text'; index++) {
    offset += tokens[index]?.text.length ?? 0
    if (offset === point) return index
    if (offset > point) return undefined
  }
  return undefined
}

export function graphemes(text: string): { text: string; start: number; end: number }[] {
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    return [...segmenter.segment(text)].map((part) => ({ text: part.segment, start: part.index, end: part.index + part.segment.length }))
  }
  let index = 0
  return Array.from(text, (part) => {
    const held = { text: part, start: index, end: index + part.length }
    index += part.length
    return held
  })
}

export function measurementStyleKey(node: Node, styleFor: typeof getComputedStyle): string {
  const element = node.nodeType === 1 ? (node as Element) : (node.parentElement ?? (node.parentNode as Element))
  const style = styleFor(element)
  return [
    style.font,
    style.fontKerning,
    style.fontFeatureSettings,
    style.fontVariationSettings,
    style.letterSpacing,
    style.textTransform,
    style.fontVariantCaps,
    element.closest('[lang]')?.getAttribute('lang'),
  ].join('|')
}

export function appendTextTokens(
  node: Text,
  tokens: ParagraphToken[],
  cache: Map<string, number>,
  styleFor: typeof getComputedStyle,
  writingMode: string,
  range: Range,
): void {
  // This and appendMeasuredTokens require measureUnbrokenLayout around the
  // measured subtree so native wrapping cannot distort Range rectangles.
  const styleKey = measurementStyleKey(node, styleFor)
  for (const part of graphemes(node.data)) {
    const breakable = /^[ \t\n\f\r\u200b]+$/u.test(part.text)
    const key = `${writingMode}|${styleKey}|${part.text}`
    let width = breakable ? undefined : cache.get(key)
    if (width === undefined) {
      range.setStart(node, part.start)
      range.setEnd(node, part.end)
      width = logicalExtent(range.getBoundingClientRect(), writingMode, 'inline')
      if (!breakable) cache.set(key, width)
    }
    tokens.push({
      kind: breakable ? 'space' : 'text',
      text: part.text,
      width: part.text === '\u200b' ? 0 : width,
      node,
      start: part.start,
      end: part.end,
    })
  }
}

/** What an inline element adds to the tokens measured inside it. */
export function applyInlineFacts(element: Element, inside: ParagraphToken[], styleFor: typeof getComputedStyle): void {
  if (element.matches('[data-segnavia-keep-last-words]')) for (const token of inside) token.kept = true
  const first = inside[0]
  const last = inside.at(-1)
  if (!first || !last) return
  // Text ranges exclude the surrounding inline box's padding and borders.
  const style = styleFor(element)
  first.width += (Number.parseFloat(style.paddingInlineStart) || 0) + (Number.parseFloat(style.borderInlineStartWidth) || 0)
  last.width += (Number.parseFloat(style.paddingInlineEnd) || 0) + (Number.parseFloat(style.borderInlineEndWidth) || 0)
}

export function appendMeasuredTokens(
  parent: ParentNode,
  tokens: ParagraphToken[],
  cache: Map<string, number>,
  styleFor: typeof getComputedStyle,
  writingMode: string,
  range: Range,
): void {
  for (const node of parent.childNodes) {
    if (node.nodeType === 3) {
      appendTextTokens(node as Text, tokens, cache, styleFor, writingMode, range)
      continue
    }
    if (node.nodeType !== 1) continue
    const element = node as Element
    if (element.matches('script,style,template,[data-segnavia-line]')) continue
    if (element.tagName === 'BR') tokens.push({ kind: 'forced', text: '', width: 0, node: element })
    else if (!element.textContent || element.matches('[data-segnavia-paragraph-marker]')) {
      tokens.push({ kind: 'atomic', text: '', width: logicalExtent(element.getBoundingClientRect(), writingMode, 'inline'), node: element })
    } else {
      const start = tokens.length
      appendMeasuredTokens(element, tokens, cache, styleFor, writingMode, range)
      applyInlineFacts(element, tokens.slice(start), styleFor)
    }
  }
}

export function measuredTokens(
  paragraph: Element,
  cache: Map<string, number>,
  styleFor: typeof getComputedStyle,
  range: Range,
): ParagraphToken[] {
  const writingMode = styleFor(paragraph).writingMode
  return measureUnbrokenLayout(paragraph, () => {
    const tokens: ParagraphToken[] = []
    appendMeasuredTokens(paragraph, tokens, cache, styleFor, writingMode, range)
    return tokens
  })
}

/** The token measurement functions as page script, in the order they call each other. */
export function measuredTokensScript(): string {
  return [
    embedFunction('appendTextTokens', appendTextTokens),
    embedFunction('applyInlineFacts', applyInlineFacts),
    embedFunction('appendMeasuredTokens', appendMeasuredTokens),
    embedFunction('measuredTokens', measuredTokens),
  ].join('\n')
}
