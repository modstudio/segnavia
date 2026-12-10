import type { PaginateVariable, TextVariable } from '@segnavia/format'
import type { PaginateUnit } from './paginate-types.ts'

export function nullPrototypeRecord<Value>(): Record<string, Value> {
  const record: Record<string, Value> = {}
  Object.setPrototypeOf(record, null)
  return record
}

export interface PaginateVariableValues {
  start: string
  first: string
  last: string
}

export interface ContinuousVariableSetPoint {
  name: string
  value: string
  atStart: boolean
}

export interface ContinuousVariablePage {
  blank: boolean
  flow: string
  setPoints: readonly ContinuousVariableSetPoint[]
}

function continuousUnits(page: ContinuousVariablePage): PaginateUnit[] {
  const units: PaginateUnit[] = []
  const atStart = page.setPoints.filter((point) => point.atStart)
  if (atStart.length > 0) units.push(continuousUnit(0, atStart))
  else units.push(continuousUnit(0))
  for (const [offset, point] of page.setPoints.filter((candidate) => !candidate.atStart).entries())
    units.push(continuousUnit(offset + 1, [point]))
  return units
}

function continuousUnit(index: number, points: readonly ContinuousVariableSetPoint[] = []): PaginateUnit {
  return {
    flowId: '',
    index,
    top: index,
    bottom: index + 1,
    refs: [],
    block: {
      kind: 'text',
      tag: 'span',
      position: { chapter: 0, block: index },
      lines: [{ top: index, bottom: index + 1 }],
      ...(points.length > 0 ? { variables: points.map((point) => ({ name: point.name, value: point.value, line: index })) } : {}),
    },
  }
}

export function continuousPageVariables(
  pages: readonly ContinuousVariablePage[],
  declarations: readonly TextVariable[],
): Record<string, string>[] {
  return resolveVariablesAcrossPages(pages, continuousUnits, declarations)
}

export function pageSetPoints(placed: PaginateUnit[]): Record<string, (PaginateVariable & { firstLine: boolean })[]> {
  const setOnPage = nullPrototypeRecord<(PaginateVariable & { firstLine: boolean })[]>()
  const firstUnit = placed[0]
  for (const unit of placed) {
    for (const setPoint of unit.block.variables ?? []) {
      if (setPoint.line !== unit.index) continue
      const values = setOnPage[setPoint.name] ?? []
      values.push({ ...setPoint, firstLine: unit === firstUnit })
      setOnPage[setPoint.name] = values
    }
  }
  return setOnPage
}

export function paginateVariables(
  placed: PaginateUnit[],
  carried: Record<string, Pick<PaginateVariable, 'value' | 'scope'>>,
  declarations: readonly TextVariable[],
): { values: Record<string, PaginateVariableValues>; carried: Record<string, Pick<PaginateVariable, 'value' | 'scope'>> } {
  const setOnPage = pageSetPoints(placed)
  const values = nullPrototypeRecord<PaginateVariableValues>()
  const next = Object.assign(nullPrototypeRecord<Pick<PaginateVariable, 'value' | 'scope'>>(), carried)
  for (const declaration of declarations) {
    const onPage = setOnPage[declaration.name] ?? []
    const carriedValue = carried[declaration.name]?.value ?? ''
    const first = onPage[0]?.value ?? carriedValue
    const last = onPage.at(-1)?.value ?? carriedValue
    const firstLine = onPage.find((setPoint) => setPoint.firstLine)
    values[declaration.name] = { start: firstLine?.value ?? carriedValue, first, last }
    const final = onPage.at(-1)
    if (final) next[declaration.name] = { value: final.value, ...(final.scope === undefined ? {} : { scope: final.scope }) }
  }
  return { values, carried: next }
}

export function resolveVariablesAcrossPages<Page extends { blank: boolean; flow: string }>(
  pages: readonly Page[],
  unitsForPage: (page: Page) => PaginateUnit[],
  declarations: readonly TextVariable[],
): Record<string, string>[] {
  let carried = nullPrototypeRecord<Pick<PaginateVariable, 'value' | 'scope'>>()
  let previousFlow: string | undefined
  return pages.map((page) => {
    if (page.flow !== previousFlow) {
      const retained = nullPrototypeRecord<Pick<PaginateVariable, 'value' | 'scope'>>()
      for (const [name, value] of Object.entries(carried)) if (value.scope !== 'flow') retained[name] = value
      carried = retained
    }
    previousFlow = page.flow
    if (page.blank) return {}
    const resolved = paginateVariables(unitsForPage(page), carried, declarations)
    carried = resolved.carried
    return Object.fromEntries(
      declarations.flatMap((declaration) => {
        const value = resolved.values[declaration.name]?.[declaration.pick]
        return value ? [[declaration.name, value]] : []
      }),
    )
  })
}
