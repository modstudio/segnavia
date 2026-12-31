import { flattenTextStyle, type MergedStyleSheet } from '@segnavia/format'
import { type Element, isTag, isText, type Text } from 'domhandler'
import { element, headingTextBlock, linkChildren, text } from './book/dom.ts'
import { elements } from './sanitize.ts'
import { textStyleClass } from './style-names.ts'

interface Piece {
  node: Text
  start: number
}

// Count across inline boundaries. A note call belongs to its anchor and its
// generated label does not count as a word.
function collect(parent: Element, pieces: Piece[], content: string[]): number {
  let offset = pieces.at(-1)?.start ?? 0
  const last = pieces.at(-1)
  if (last) offset += last.node.data.length
  for (const child of parent.children) {
    if (isText(child)) {
      pieces.push({ node: child, start: offset })
      content.push(child.data)
      offset += child.data.length
    } else if (isTag(child)) {
      if (child.name === 'br') {
        pieces.length = 0
        content.length = 0
        offset = 0
      } else if (!child.attribs['class']?.split(/\s+/).includes('segnavia-note-ref') && child.attribs['data-note-ref'] === undefined) {
        offset = collect(child, pieces, content)
      }
    }
  }
  return offset
}

function wrapSuffix(paragraph: Element, node: Text, offset: number): void {
  let child: Text | Element = node
  let parent = node.parent
  while (parent && isTag(parent)) {
    const index = parent.children.indexOf(child)
    const suffix = parent.children.splice(index + 1)
    if (child === node) {
      suffix.unshift(text(node.data.slice(offset)))
      node.data = node.data.slice(0, offset)
    }
    if (suffix.length) {
      parent.children.push(
        element(
          'span',
          {
            'data-segnavia-keep-last-words': '',
            style: 'text-wrap-mode:nowrap;hyphens:none',
          },
          suffix,
        ),
      )
    }
    if (parent === paragraph) break
    child = parent
    parent = parent.parent
  }
  linkChildren(paragraph)
}

function keepLastWords(paragraph: Element, count: number): boolean {
  const pieces: Piece[] = []
  const content: string[] = []
  collect(paragraph, pieces, content)
  const words = [...content.join('').matchAll(/[^\s\u200b]+/gu)].filter((word) => /[\p{L}\p{N}]/u.test(word[0]))
  if (words.length <= count) return false
  const start = words.at(-count)?.index
  if (start === undefined) return false
  const piece = pieces.reverse().find(({ start: offset }) => offset <= start)
  if (!piece) return false
  wrapSuffix(paragraph, piece.node, start - piece.start)
  return true
}

export function wordKeeps(sheet: MergedStyleSheet): Map<string, number> {
  const keeps = new Map<string, number>()
  const entries = sheet.textStyles
  for (const [name, entry] of Object.entries(entries)) {
    const style = flattenTextStyle(entry.value, (parent) => entries[parent]?.value)
    if (style.kind === 'paragraph' && style.keepLastWords !== undefined) keeps.set(textStyleClass(name), style.keepLastWords)
  }
  return keeps
}

export function applyWordKeeps(nodes: Element[], keeps: Map<string, number>): boolean {
  let changed = false
  for (const node of nodes) {
    // A container of blocks is not one paragraph; wrapping across it would stop its later blocks from wrapping.
    if (!headingTextBlock(node) || elements(node.children).some(headingTextBlock)) continue
    const count = node.attribs['class']
      ?.split(/\s+/)
      .map((name) => keeps.get(name))
      .find((value) => value !== undefined)
    if (count !== undefined && keepLastWords(node, count)) changed = true
  }
  return changed
}
