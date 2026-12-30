// Structures built from tabs that the document has no item for yet.

import type { IdmlWorkaroundPattern } from './report.ts'

export type TabPattern = Extract<IdmlWorkaroundPattern, 'speakerLabel' | 'refrain' | 'alignedPairs' | 'itemRow'>

export interface TabMatch {
  pattern: TabPattern
  index: number
}

const LABEL_LETTERS = 20
const LABEL_WORDS = 3

/** Each line of a paragraph as its tab-separated segments. */
function lines(text: string): string[][] {
  return text.split('\u2028').map((line) => line.split('\t').map((segment) => segment.trim()))
}

function labelName(segment: string): string | undefined {
  const name = segment.replace(/:$/, '')
  const letters = name.normalize('NFD').replace(/\p{M}/gu, '')
  return name && letters.length <= LABEL_LETTERS && name.split(/\s+/).length <= LABEL_WORDS ? name : undefined
}

function labelled(segments: string[]): { name: string; colon: boolean } | undefined {
  const [first, ...rest] = segments
  if (first === undefined || !rest.some(Boolean)) return undefined
  const name = labelName(first)
  return name === undefined ? undefined : { name, colon: first.endsWith(':') }
}

// A speaker is known by a colon somewhere in the story, and then by the same label without one.
function speakers(paragraphs: readonly string[][][]): Set<number> {
  const all = paragraphs.map((paragraph) => paragraph.flatMap((segments) => labelled(segments) ?? []))
  const names = new Set(all.flat().flatMap((label) => (label.colon ? [label.name] : [])))
  return new Set(all.flatMap((labels, index) => (labels.some((label) => names.has(label.name)) ? [index] : [])))
}

function refrainKey(segments: string[]): string | undefined {
  if (segments.length < 2 || !segments[0]) return undefined
  const key = (segments.at(-1) ?? '')
    .normalize('NFD')
    .replace(/[\p{M}\p{P}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  return /\p{L}/u.test(key) ? key : undefined
}

// The same ending after a tab, on two lines or more of consecutive paragraphs.
function refrains(paragraphs: readonly string[][][], taken: ReadonlySet<number>): Set<number> {
  const found = new Set<number>()
  const open = new Map<string, { indexes: number[]; lines: number }>()
  const close = (key: string) => {
    const value = open.get(key)
    if (value && value.lines > 1) for (const index of value.indexes) found.add(index)
    open.delete(key)
  }
  for (const [index, paragraph] of paragraphs.entries()) {
    const keys = taken.has(index) ? [] : paragraph.flatMap((segments) => refrainKey(segments) ?? [])
    for (const key of [...open.keys()]) if (!keys.includes(key)) close(key)
    for (const key of keys) {
      const value = open.get(key) ?? { indexes: [], lines: 0 }
      if (value.indexes.at(-1) !== index) value.indexes.push(index)
      value.lines += 1
      open.set(key, value)
    }
  }
  for (const key of [...open.keys()]) close(key)
  return found
}

const alignedPairs = (paragraph: string[][]) => paragraph.filter((segments) => segments.length === 2 && segments.every(Boolean)).length > 1
const itemRow = (paragraph: string[][]) => paragraph.some((segments) => segments.filter(Boolean).length > 2)

/** At most one pattern a paragraph. An undefined text, such as a table, ends a run of paragraphs. */
export function tabPatterns(texts: readonly (string | undefined)[]): TabMatch[] {
  const paragraphs = texts.map((text) => (text === undefined ? [] : lines(text)))
  const speaking = speakers(paragraphs)
  const repeating = refrains(paragraphs, speaking)
  return paragraphs.flatMap((paragraph, index) => {
    const pattern = speaking.has(index)
      ? 'speakerLabel'
      : repeating.has(index)
        ? 'refrain'
        : alignedPairs(paragraph)
          ? 'alignedPairs'
          : itemRow(paragraph)
            ? 'itemRow'
            : undefined
    return pattern ? [{ pattern, index }] : []
  })
}
