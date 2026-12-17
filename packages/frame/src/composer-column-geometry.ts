export interface AuthorColumnPlacement {
  offset: number
  width: number
  gap: number
}

export function authorColumnCount(columnCount: string, dataColumns: string | null): number {
  const computed = Number.parseInt(columnCount, 10)
  if (Number.isInteger(computed) && computed > 1) return computed
  return Number.parseInt(dataColumns ?? '', 10)
}

export function authorColumnGap(columnGap: string, fontSize: string): number {
  if (columnGap === 'normal') return Number.parseFloat(fontSize) || 0
  return Number.parseFloat(columnGap) || 0
}

export function authorColumnWidth(contentWidth: number, columns: number, gap: number): number {
  return (contentWidth - (columns - 1) * gap) / columns
}

export function uniformTransformScale(transform: string): number | undefined {
  if (transform === 'none') return 1
  const match = /^matrix\(([^)]+)\)$/.exec(transform)
  if (!match) return undefined
  const values = match[1]?.split(',').map(Number)
  if (values?.length !== 6 || values.some((value) => !Number.isFinite(value))) return undefined
  const [a, b, c, d] = values
  if (a === undefined || b === undefined || c === undefined || d === undefined) return undefined
  if (a <= 0 || Math.abs(a - d) > 0.000_001 || Math.abs(b) > 0.000_001 || Math.abs(c) > 0.000_001) return undefined
  return a
}
