import type { ParagraphLine, ParagraphToken } from './composer-paragraph.ts'

export const COMPOSITION_IDENTITY_ATTRIBUTE = 'data-segnavia-composition-identity'
export const COMPOSITION_CONTINUATION_ATTRIBUTE = 'data-segnavia-composition-continuation'
export const COMPOSITION_VARIABLE_VALUE_ATTRIBUTE = 'data-segnavia-composition-variable-value'

export function setRangeStart(range: Range, token: ParagraphToken): void {
  if (token.node?.nodeType === 3 && token.start !== undefined) range.setStart(token.node, token.start)
  else if (token.node) range.setStartBefore(token.node)
}

export function setRangeEnd(range: Range, token: ParagraphToken): void {
  if (token.node?.nodeType === 3 && token.end !== undefined) range.setEnd(token.node, token.end)
  else if (token.node) range.setEndAfter(token.node)
}

export function lineFragment(
  tokens: readonly ParagraphToken[],
  line: ParagraphLine,
  { doc, range, paragraph }: { doc: Document; range: Range; paragraph: Element | null },
): DocumentFragment {
  const first = tokens[line.start]
  const last = tokens[line.end - 1]
  const fragment = doc.createDocumentFragment()
  if (line.blank) {
    fragment.append(doc.createElement('br'))
    return fragment
  }
  if (!first?.node || !last?.node) return fragment
  let content: Node
  let ancestor: Element | null
  if (first.node === last.node && first.node.nodeType === 3 && first.start !== undefined && last.end !== undefined) {
    content = doc.createTextNode((first.node as Text).data.slice(first.start, last.end))
    ancestor = first.node.parentElement
  } else {
    setRangeStart(range, first)
    setRangeEnd(range, last)
    content = range.cloneContents()
    const common = range.commonAncestorContainer
    ancestor = common.nodeType === 1 ? (common as Element) : common.parentElement
  }
  while (ancestor && ancestor !== paragraph) {
    const wrapper = ancestor.cloneNode(false)
    wrapper.appendChild(content)
    content = wrapper
    ancestor = ancestor.parentElement
  }
  fragment.append(content)
  return fragment
}

export function markCompositionIdentities(paragraph: Element, identityAttribute: string, variableValueAttribute: string): () => void {
  const elements = paragraph.querySelectorAll('[data-variable],.segnavia-note-ref > a,[data-segnavia-line-note]')
  for (let index = 0; index < elements.length; index++) {
    const element = elements[index]
    element?.setAttribute(identityAttribute, String(index))
    if (element?.hasAttribute('data-variable')) element.setAttribute(variableValueAttribute, element.textContent ?? '')
  }
  return () => {
    for (const element of elements) {
      element.removeAttribute(identityAttribute)
      element.removeAttribute(variableValueAttribute)
    }
  }
}

export function markCompositionContinuations(
  fragments: readonly ParentNode[],
  identityAttribute: string,
  continuationAttribute: string,
): void {
  const seen = new Set<string>()
  for (const fragment of fragments) {
    for (const element of fragment.querySelectorAll(`[${identityAttribute}]`)) {
      const identity = element.getAttribute(identityAttribute) ?? ''
      element.removeAttribute(identityAttribute)
      if (seen.has(identity)) {
        element.setAttribute(continuationAttribute, '')
      } else seen.add(identity)
    }
  }
}

export function removeContinuationIds(fragments: readonly ParentNode[]): void {
  const seen = new Set<string>()
  for (const fragment of fragments) {
    for (const element of fragment.querySelectorAll('[id]')) {
      const id = element.getAttribute('id') ?? ''
      if (seen.has(id)) element.removeAttribute('id')
      else seen.add(id)
    }
  }
}

export function paragraphLineNodes(
  paragraph: Element,
  tokens: readonly ParagraphToken[],
  lines: readonly ParagraphLine[],
  doc: Document,
  direction: string,
  attributes: { identity: string; continuation: string; variableValue: string; textAlignLast?: string },
  range: Range,
): HTMLElement[] {
  const { identity: identityAttribute, continuation: continuationAttribute, variableValue: variableValueAttribute } = attributes
  const { textAlignLast = 'auto' } = attributes
  const clearIdentities = markCompositionIdentities(paragraph, identityAttribute, variableValueAttribute)
  const fragments = lines.map((line) => lineFragment(tokens, line, { doc, range, paragraph }))
  clearIdentities()
  removeContinuationIds(fragments)
  markCompositionContinuations(fragments, identityAttribute, continuationAttribute)
  return lines.map((line, index) => {
    const span = doc.createElement('span')
    span.setAttribute('data-segnavia-line', '')
    span.dir = direction
    const fillsMeasure = index < lines.length - 1 && !line.forced
    // As in CSS, a line ended by a forced break counts as a last line.
    const endsText = index === lines.length - 1 || line.forced
    const alignment = endsText && textAlignLast !== 'auto' ? textAlignLast : 'start'
    span.style.cssText = [
      'display:block',
      'text-wrap-mode:nowrap',
      `text-align:${fillsMeasure ? 'justify' : alignment}`,
      `text-align-last:${fillsMeasure ? 'justify' : alignment}`,
      ...(fillsMeasure ? [`word-spacing:${String(line.wordSpacing)}px`] : []),
      ...(index > 0 ? ['text-indent:0'] : []),
    ].join(';')
    const fragment = fragments[index]
    if (fragment) span.append(fragment)
    if (line.hyphen) {
      const marker = doc.createElement('span')
      marker.setAttribute('data-segnavia-hyphen', '')
      marker.setAttribute('aria-hidden', 'true')
      marker.textContent = '-'
      span.append(marker)
    }
    return span
  })
}

export function rewriteParagraph(
  paragraph: Element,
  tokens: readonly ParagraphToken[],
  lines: readonly ParagraphLine[],
  doc: Document,
  direction: string,
  attributes: { identity: string; continuation: string; variableValue: string },
  range: Range,
): void {
  const output = paragraphLineNodes(paragraph, tokens, lines, doc, direction, attributes, range)
  paragraph.replaceChildren(...output)
}
