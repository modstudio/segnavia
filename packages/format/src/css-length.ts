export const ABSOLUTE_UNITS = ['px', 'pt', 'pc', 'in', 'cm', 'mm', 'q'] as const
export const ABSOLUTE_PX: Readonly<Record<string, number>> = {
  px: 1,
  pt: 4 / 3,
  pc: 16,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  q: 96 / 101.6,
}

export function parseCssLength(value: string): { value: number; unit: string } | undefined {
  const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))([a-z%]+)?$/i.exec(value.trim())
  return match?.[1] ? { value: Number(match[1]), unit: (match[2] ?? '').toLowerCase() } : undefined
}

export function lengthPx(value: string, table: Readonly<Record<string, number>>): number | undefined {
  const parsed = parseCssLength(value)
  const factor = parsed && table[parsed.unit]
  return parsed && parsed.value > 0 && factor !== undefined ? parsed.value * factor : undefined
}
