import { isHebrew, type NoteMarkerSource, type NoteMarker as NoteMarkerValue, type NumberSystem, noteMarkerSource } from './numbering.ts'
import { primitiveRoot } from './repeated-mark.ts'

export const ENDNOTE_PREFERRED_MARKER: NoteMarkerValue = 'arabic'
type MarkerConflict = { kind: 'same'; marker: NoteMarkerValue } | { kind: 'shared'; mark: string }
type NumberSource = Extract<NoteMarkerSource, { kind: 'number' }>
type SequenceSource = Extract<NoteMarkerSource, { kind: 'sequence' }>
type FixedSource = Extract<NoteMarkerSource, { kind: 'fixed' }>

const NUMBER_CHARACTERS: Record<NumberSystem, RegExp> = {
  arabic: /^[0-9]+$/u,
  'roman-lower': /^[ivxlcdm]+$/u,
  'roman-upper': /^[IVXLCDM]+$/u,
  hebrew: /^[א-ת׳״]+$/u,
}

function greatestCommonDivisor(left: number, right: number): number {
  let a = left
  let b = right
  while (b !== 0) [a, b] = [b, a % b]
  return a
}

function commonPower(left: string, right: string): string | undefined {
  const root = primitiveRoot(left)
  if (root !== primitiveRoot(right)) return undefined
  const leftPower = left.length / root.length
  const rightPower = right.length / root.length
  return root.repeat((leftPower * rightPower) / greatestCommonDivisor(leftPower, rightPower))
}

function sourceMarks(source: NoteMarkerSource): readonly string[] {
  return source.kind === 'fixed' ? [source.mark] : source.kind === 'sequence' ? source.entries : []
}

function numberSymbolConflict(number: NumberSource, symbolLike: SequenceSource | FixedSource): MarkerConflict | undefined {
  const mark = sourceMarks(symbolLike).find((entry) => NUMBER_CHARACTERS[number.system].test(entry))
  return mark === undefined ? undefined : { kind: 'shared', mark }
}

function fixedSequenceConflict(fixed: FixedSource, sequence: SequenceSource): MarkerConflict | undefined {
  const entry = sequence.entries.find(
    (candidate) => fixed.mark.startsWith(candidate) && candidate.repeat(fixed.mark.length / candidate.length) === fixed.mark,
  )
  return entry === undefined ? undefined : { kind: 'shared', mark: fixed.mark }
}

function sequenceConflict(left: SequenceSource, right: SequenceSource, marker: NoteMarkerValue): MarkerConflict | undefined {
  if (left.entries.length === right.entries.length && left.entries.every((entry, index) => entry === right.entries[index])) {
    return { kind: 'same', marker }
  }
  for (const leftEntry of left.entries) {
    for (const rightEntry of right.entries) {
      const mark = commonPower(leftEntry, rightEntry)
      if (mark !== undefined) return { kind: 'shared', mark }
    }
  }
  return undefined
}

function fixedConflict(left: FixedSource, right: NoteMarkerSource, marker: NoteMarkerValue): MarkerConflict | undefined {
  if (right.kind === 'number') return numberSymbolConflict(right, left)
  if (right.kind === 'fixed') return left.mark === right.mark ? { kind: 'same', marker } : undefined
  return fixedSequenceConflict(left, right)
}

function markerConflictForSources(left: NoteMarkerSource, right: NoteMarkerSource, marker: NoteMarkerValue): MarkerConflict | undefined {
  if (left.kind === 'number') {
    if (right.kind === 'number') return left.system === right.system ? { kind: 'same', marker } : undefined
    return numberSymbolConflict(left, right)
  }
  if (left.kind === 'fixed') return fixedConflict(left, right, marker)
  if (right.kind === 'number') return numberSymbolConflict(right, left)
  if (right.kind === 'fixed') return fixedSequenceConflict(right, left)
  return sequenceConflict(left, right, marker)
}

export function markerConflict(left: NoteMarkerValue, right: NoteMarkerValue): MarkerConflict | undefined {
  return markerConflictForSources(noteMarkerSource(left), noteMarkerSource(right), left)
}

export function noteMarkerDescription(marker: NoteMarkerValue): string {
  const source = noteMarkerSource(marker)
  if (source.kind === 'number') return source.system
  if (source.kind === 'fixed') return `mark ${source.mark}`
  return `symbols ${source.entries.join(' ')}`
}

export function markerOrder(lang: string | undefined): [NoteMarkerValue, ...NoteMarkerValue[]] {
  return isHebrew(lang) ? ['hebrew', 'arabic', 'symbols', 'roman-lower'] : ['symbols', 'arabic', 'roman-lower', 'hebrew']
}

export function unusedMarker(
  preferred: NoteMarkerValue | undefined,
  lang: string | undefined,
  unavailable: NoteMarkerValue[],
): NoteMarkerValue {
  const order = markerOrder(lang)
  const ordered = preferred === undefined ? order : [preferred, ...order.filter((marker) => marker !== preferred)]
  return ordered.find((marker) => unavailable.every((claimed) => markerConflict(marker, claimed) === undefined)) ?? 'symbols'
}
