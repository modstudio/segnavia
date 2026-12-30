// Paragraphs that start with a number typed by hand, read as the list they stand for.

export type TypedNumberSystem = 'decimal' | 'hebrew'

export interface TypedNumber {
  system: TypedNumberSystem
  value: number
  /** The characters the number and the space or tab after it take. */
  length: number
}

export interface TypedNumberRun {
  indexes: number[]
  system: TypedNumberSystem
  /** Whether the numbers count from one without a gap, over two paragraphs or more. */
  list: boolean
}

const HEBREW_UNITS = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
const HEBREW_TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']

function hebrewNumeral(value: number): string {
  if (value === 15) return 'טו'
  if (value === 16) return 'טז'
  return `${HEBREW_TENS[Math.floor(value / 10)] ?? ''}${HEBREW_UNITS[value % 10] ?? ''}`
}

const HEBREW_VALUES = new Map(Array.from({ length: 99 }, (_, index) => [hebrewNumeral(index + 1), index + 1]))

export function typedNumber(text: string): TypedNumber | undefined {
  const match = /^([1-9]\d{0,2}|[א-ת]{1,2})[ \t]+(?=\S)/.exec(text)
  const written = match?.[1]
  if (!match || !written) return undefined
  const system = /\d/.test(written) ? 'decimal' : 'hebrew'
  const value = system === 'decimal' ? Number(written) : HEBREW_VALUES.get(written)
  return value === undefined ? undefined : { system, value, length: match[0].length }
}

function run(indexes: number[], numbers: TypedNumber[]): TypedNumberRun | undefined {
  const first = numbers[0]
  if (!first) return undefined
  const list = numbers.length > 1 && numbers.every((number, at) => number.value === at + 1)
  // A lone number other than one is ordinary text that happens to start a paragraph.
  return list || numbers.length > 1 || first.value === 1 ? { indexes, system: first.system, list } : undefined
}

/** Groups consecutive numbered paragraphs, starting a new group at each one. */
export function typedNumberRuns(numbers: readonly (TypedNumber | undefined)[]): TypedNumberRun[] {
  const groups: { indexes: number[]; numbers: TypedNumber[] }[] = []
  let open: (typeof groups)[number] | undefined
  for (const [index, number] of numbers.entries()) {
    if (!number) {
      open = undefined
      continue
    }
    if (!open || number.value === 1 || open.numbers[0]?.system !== number.system) {
      open = { indexes: [], numbers: [] }
      groups.push(open)
    }
    open.indexes.push(index)
    open.numbers.push(number)
  }
  return groups.flatMap((group) => run(group.indexes, group.numbers) ?? [])
}
