import type { FitStrategy } from '@segnavia/format'

export interface FitSearchStrategy {
  strategy: FitStrategy
  authored: number
  min: number
  max?: number | undefined
  step?: number | undefined
}

export interface FitSearchResult {
  values: Readonly<Partial<Record<FitStrategy, number>>>
  stopped?: { strategy: FitStrategy; bound: number; excess: number } | undefined
}

export type FitProbe = (values: Readonly<Partial<Record<FitStrategy, number>>>) => { fits: boolean; excess: number }

function searchEntry(
  entry: FitSearchStrategy,
  values: Partial<Record<FitStrategy, number>>,
  probe: FitProbe,
): { best: number; measured: ReturnType<FitProbe> } {
  const step = entry.step ?? 0.01
  let low = entry.min
  let high = entry.max ?? entry.authored
  let best = low
  let measured = probe(values)
  while (high - low > step) {
    const raw = (low + high) / 2
    const stepped = entry.min + Math.floor((raw - entry.min) / step) * step
    const candidate = entry.step ? (stepped <= low ? low + step : stepped) : raw
    values[entry.strategy] = candidate
    measured = probe(values)
    if (measured.fits) {
      best = candidate
      low = candidate
    } else high = candidate
  }
  return { best, measured }
}

// Helpers fitSearch calls, which a script that embeds fitSearch must embed beside it.
export const FIT_SEARCH_HELPER_FUNCTIONS = [searchEntry]

export function fitSearch(strategies: readonly FitSearchStrategy[], probe: FitProbe): FitSearchResult {
  const values: Partial<Record<FitStrategy, number>> = {}
  for (const entry of strategies) values[entry.strategy] = entry.max ?? entry.authored
  let measured = probe(values)
  if (measured.fits) return { values }

  for (const entry of strategies) {
    values[entry.strategy] = entry.min
    const atBound = probe(values)
    if (!atBound.fits) {
      measured = atBound
      continue
    }
    const searched = searchEntry(entry, values, probe)
    values[entry.strategy] = searched.best
    return { values }
  }
  const last = strategies.at(-1)
  return last ? { values, stopped: { strategy: last.strategy, bound: last.min, excess: measured.excess } } : { values }
}

export function reduceFitGroups<T extends { group?: string; values: Readonly<Record<string, number>> }>(results: readonly T[]): T[] {
  const minima = new Map<string, Record<string, number>>()
  for (const result of results) {
    if (!result.group) continue
    const held = minima.get(result.group) ?? {}
    for (const [strategy, value] of Object.entries(result.values)) held[strategy] = Math.min(held[strategy] ?? value, value)
    minima.set(result.group, held)
  }
  return results.map((result) => {
    if (!result.group) return result
    const shared = minima.get(result.group) ?? {}
    const values = Object.fromEntries(Object.keys(result.values).map((strategy) => [strategy, shared[strategy] ?? result.values[strategy]]))
    return { ...result, values }
  })
}
