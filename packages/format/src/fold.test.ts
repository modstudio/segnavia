import { describe, expect, test } from 'bun:test'
import { FOLD_TUCK_IN_MM, foldPanelMap, Imposition, type ImpositionPlacement, impose, MAX_IMPOSITION_CELLS } from './index.ts'

const foldInput = (overrides: Record<string, unknown> = {}) => ({
  paper: { width: 300, height: 100, unit: 'mm' as const },
  orientation: 'landscape' as const,
  cell: { height: 100 },
  ...overrides,
})

const parseFold = (overrides: Record<string, unknown> = {}) => Imposition.parse(foldInput(overrides))

const byColumn = (placements: ImpositionPlacement[], side: ImpositionPlacement['side']) =>
  placements.filter((placement) => placement.side === side).sort((left, right) => left.column - right.column)

function placementAt(placements: ImpositionPlacement[], index: number): ImpositionPlacement {
  const placement = placements[index]
  expect(placement === undefined).toBe(false)
  if (placement === undefined) throw new Error(`the fold fixture needs placement ${String(index)}`)
  return placement
}

function numberAt(values: readonly number[], index: number): number {
  const value = values[index]
  expect(value === undefined).toBe(false)
  if (value === undefined) throw new Error(`the fold fixture needs number ${String(index)}`)
  return value
}

function panelWidths(value: Imposition): number[] {
  expect(value.panels === undefined).toBe(false)
  if (value.panels === undefined) throw new Error('the fold fixture needs panels')
  return value.panels
}

function ordered(first: number, second: number, direction: Imposition['dir']): boolean {
  return direction === 'ltr' ? first < second : first > second
}

function issueMessages(result: ReturnType<typeof Imposition.safeParse>): string {
  expect(result.success).toBe(false)
  if (result.success) throw new Error('expected the imposition to be refused')
  return result.error.issues.map((issue) => issue.message).join(' ')
}

function issuePaths(result: ReturnType<typeof Imposition.safeParse>): PropertyKey[][] {
  expect(result.success).toBe(false)
  if (result.success) throw new Error('expected the imposition to be refused')
  return result.error.issues.map((issue) => issue.path)
}

describe('foldPanelMap', () => {
  test.each([
    ['half', 2, { front: [4, 1], back: [2, 3] }],
    ['letter', 3, { front: [5, 6, 1], back: [2, 3, 4] }],
    ['z', 3, { front: [5, 6, 1], back: [2, 3, 4] }],
    ['gate', 3, { front: [2, 6, 1], back: [3, 4, 5] }],
    ['custom', 4, { front: [6, 7, 8, 1], back: [2, 3, 4, 5] }],
  ] as const)('%s lists author pages in logical column order', (fold, columns, map) => {
    expect(foldPanelMap(fold, columns)).toEqual({ front: [...map.front], back: [...map.back] })
  })
})

describe('folded imposition', () => {
  test.each(['ltr', 'rtl'] as const)('letter, z, gate, half and custom pair a0 with b-last in %s', (dir) => {
    const folds = [
      ['half', {}],
      ['letter', {}],
      ['z', {}],
      ['gate', {}],
      ['custom', { panels: [40, 80, 80, 100] }],
    ] as const
    for (const [fold, overrides] of folds) {
      const value = parseFold({ fold, dir, ...overrides })
      const map = foldPanelMap(fold, value.columns)
      const imposed = impose(value, value.columns * 2)
      const fronts = byColumn(imposed.placements, 'front')
      const backs = byColumn(imposed.placements, 'back')
      expect(fronts.map((placement) => placement.page + 1)).toEqual(map.front)
      expect(placementAt(backs, 0).page).toBe(numberAt(map.back, map.back.length - 1) - 1)
      expect(backs.map((placement) => placement.page + 1)).toEqual([...map.back].reverse())
      expect(placementAt(fronts, 0).column).toBe(0)
      expect(placementAt(backs, 0).column).toBe(0)
      expect(placementAt(fronts, 0).trim.x).toBe(placementAt(backs, 0).trim.x)
      expect(ordered(placementAt(fronts, 0).trim.x, placementAt(fronts, 1).trim.x, dir)).toBe(true)
    }
  })

  test('a letter fold narrows the tuck-in panel by the allowance', () => {
    const value = parseFold({ fold: 'letter' })
    expect(value.columns).toBe(3)
    expect(value.sides).toBe('two')
    expect(value.rows).toBe(1)
    expect(value.panels).toHaveLength(3)
    const panels = panelWidths(value)
    const tuck = numberAt(panels, 0)
    const middle = numberAt(panels, 1)
    const end = numberAt(panels, 2)
    expect(tuck).toBeCloseTo(300 / 3 - FOLD_TUCK_IN_MM)
    expect(middle + end + tuck).toBeCloseTo(300)
    expect(tuck).toBeLessThan(middle)
    const trims = byColumn(impose(value, 6).placements, 'front').map((placement) => placement.trim.width)
    expect(trims[0]).toBeCloseTo(tuck)
    expect(trims[1]).toBeCloseTo(middle)
    expect(trims[2]).toBeCloseTo(end)
  })

  test('a gate fold narrows both outer flaps', () => {
    const value = parseFold({ fold: 'gate' })
    const panels = panelWidths(value)
    const left = numberAt(panels, 0)
    const center = numberAt(panels, 1)
    const right = numberAt(panels, 2)
    expect(left).toBe(right)
    expect(left).toBeCloseTo(300 / 4 - FOLD_TUCK_IN_MM)
    expect(left + center + right).toBeCloseTo(300)
    expect(center).toBeGreaterThan(left * 2)
    const trims = byColumn(impose(value, 6).placements, 'front').map((placement) => placement.trim.width)
    expect(trims[0]).toBeCloseTo(left)
    expect(trims[1]).toBeCloseTo(center)
    expect(trims[2]).toBeCloseTo(right)
  })

  test('a letter fold in inches still fills the sheet', () => {
    const value = Imposition.parse({
      paper: 'letter',
      orientation: 'landscape',
      unit: 'in',
      fold: 'letter',
      cell: { height: 8.5 },
    })
    expect(value.panels?.reduce((sum, width) => sum + width, 0)).toBeCloseTo(11)
  })

  test('z and half folds keep equal panels', () => {
    expect(parseFold({ fold: 'z' }).panels).toEqual([100, 100, 100])
    expect(parseFold({ fold: 'half' }).panels).toEqual([150, 150])
  })

  test('a host panel override is kept when it fills the paper', () => {
    const value = parseFold({ fold: 'letter', panels: [90, 110, 100] })
    expect(value.panels).toEqual([90, 110, 100])
    expect(byColumn(impose(value, 6).placements, 'front').map((placement) => placement.trim.width)).toEqual([90, 110, 100])
  })

  test('refuses a fold over the panel ceiling', () => {
    const result = Imposition.safeParse(foldInput({ fold: 'custom', panels: Array.from({ length: MAX_IMPOSITION_CELLS + 1 }, () => 0.01) }))
    expect(result.success).toBe(false)
    expect(result.error?.issues).toHaveLength(1)
    expect(result.error?.issues[0]?.message).toContain('the fold has')
    expect(result.error?.issues[0]?.message).toContain(`${String(MAX_IMPOSITION_CELLS + 1)} panels`)
    expect(result.error?.issues[0]?.message).toContain(`ceiling is ${String(MAX_IMPOSITION_CELLS)}`)
  })

  test('parse refuses panels without fold', () => {
    const result = Imposition.safeParse({
      paper: { width: 300, height: 100, unit: 'mm' },
      orientation: 'landscape',
      columns: 2,
      rows: 1,
      cell: { width: 100, height: 100 },
      panels: [100, 100],
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ['panels'], message: 'panels needs fold; set fold or remove panels' }),
    ])
  })

  test('a grid over the panel ceiling does not name a fold', () => {
    const result = Imposition.safeParse({
      paper: { width: 10, height: 10, unit: 'mm' },
      columns: 1,
      rows: 1,
      cell: { width: 10, height: 10 },
      panels: Array.from({ length: MAX_IMPOSITION_CELLS + 1 }, () => 0.01),
    })
    expect(result.success).toBe(false)
    const messages = issueMessages(result)
    expect(messages).toContain('panels needs fold; set fold or remove panels')
    expect(messages).not.toContain('the fold has')
  })

  test('parse refuses a fold taller than the paper with the fold height remedy', () => {
    const result = Imposition.safeParse(foldInput({ fold: 'letter', cell: { height: 120 } }))
    expect(result.success).toBe(false)
    expect(result.error?.issues).toHaveLength(1)
    expect(result.error?.issues[0]).toMatchObject({ path: ['cell', 'height'] })
    expect(result.error?.issues[0]?.message).toContain('the folded piece')
    expect(result.error?.issues[0]?.message).toContain('reduce the vertical margins or cell height')
    expect(result.error?.issues[0]?.message).not.toContain('grid')
    expect(result.error?.issues[0]?.message).not.toContain('row gap')
  })

  test('parse refuses a fold whose horizontal margins leave no width', () => {
    const result = Imposition.safeParse(foldInput({ fold: 'letter', margin: { top: 0, right: 200, bottom: 0, left: 200 } }))
    expect(result.success).toBe(false)
    expect(result.error?.issues).toHaveLength(1)
    expect(result.error?.issues[0]).toMatchObject({
      path: ['margin'],
      message: 'the horizontal margins leave -100mm of the 300mm paper; reduce them',
    })
    expect(result.error?.issues[0]?.message).not.toContain('override panels')
  })

  test('parse refuses an over-wide fold with one width issue', () => {
    const result = Imposition.safeParse(foldInput({ fold: 'letter', panels: [120, 120, 120] }))
    expect(result.success).toBe(false)
    expect(result.error?.issues).toHaveLength(1)
    expect(result.error?.issues[0]).toMatchObject({ path: ['panels'] })
    expect(result.error?.issues[0]?.message).toContain('sum to 360mm')
  })

  test('impose refuses a folded piece with the wrong page count', () => {
    const value = parseFold({ fold: 'letter' })
    expect(() => impose(value, 5)).toThrow('this letter fold has 5 pages and needs 6 (2 × 3 panels); pass 6 pages to clear this refusal')
    expect(() => impose(value, 0)).toThrow('needs 6')
  })

  test('parse refuses a contradicting fold shape by name', () => {
    const rows = Imposition.safeParse(foldInput({ fold: 'letter', rows: 2 }))
    expect(rows.error?.issues[0]).toMatchObject({ path: ['rows'] })
    expect(rows.error?.issues[0]?.message).toContain('one row')
    const sides = Imposition.safeParse(foldInput({ fold: 'letter', sides: 'one' }))
    expect(sides.error?.issues[0]?.message).toContain('two-sided')
    const fill = Imposition.safeParse(foldInput({ fold: 'letter', fill: 'repeat' }))
    expect(fill.error?.issues[0]?.message).toContain('sequence')
    const skip = Imposition.safeParse(foldInput({ fold: 'letter', skip: 1 }))
    expect(skip.error?.issues[0]?.message).toContain('skip is 1')
    const gap = Imposition.safeParse(foldInput({ fold: 'letter', gap: { column: 2 } }))
    expect(gap.error?.issues[0]?.message).toContain('panels touch')
    const columns = Imposition.safeParse(foldInput({ fold: 'letter', columns: 4 }))
    expect(columns.error?.issues[0]?.message).toContain('3 panels')
  })

  test('parse refuses panel width mistakes by name', () => {
    const custom = Imposition.safeParse(foldInput({ fold: 'custom' }))
    expect(custom.error?.issues[0]?.message).toContain('at least two widths')
    const count = Imposition.safeParse(foldInput({ fold: 'letter', panels: [150, 150] }))
    expect(count.error?.issues[0]?.message).toContain('3 widths')
    const sum = Imposition.safeParse(foldInput({ fold: 'letter', panels: [90, 90, 90] }))
    expect(sum.error?.issues[0]?.message).toContain('sum to 270mm')
    expect(sum.error?.issues[0]?.message).toContain('300mm')
  })

  test('a grid still requires columns, rows and cell.width', () => {
    const paths = issuePaths(Imposition.safeParse({ paper: 'a4', cell: { height: 20 } }))
    expect(paths).toContainEqual(['columns'])
    expect(paths).toContainEqual(['rows'])
    expect(paths).toContainEqual(['cell', 'width'])
  })
})
