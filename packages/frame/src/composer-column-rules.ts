import { embedFunction } from '@segnavia/html'
import type { AuthorColumnGeometry, AuthorColumnRule } from './composer-column-containers.ts'

export interface ColumnRuleWindow {
  column: number
  columns: number
  end: number
  flow: string
  start: number
  top: number
}

export interface ColumnRuleSegment {
  blockSize: number
  blockStart: number
  inlineStart: number
}

interface ColumnRulePlacement {
  gap: number
  offset: number
  width: number
}

interface ColumnRuleElement {
  setAttribute(name: string, value: string): void
  style: { cssText: string }
}

interface ColumnRuleArea {
  append(element: ColumnRuleElement): void
  ownerDocument: { createElement(tag: string): ColumnRuleElement }
}

interface ColumnRulePage {
  windows: readonly ColumnRuleWindow[]
}

interface ColumnRuleDependencies {
  geometryForWindow(
    records: readonly AuthorColumnGeometry[],
    flow: Element,
    window: ColumnRuleWindow,
  ): AuthorColumnGeometry | undefined
  place(
    records: readonly AuthorColumnGeometry[],
    flow: Element,
    window: ColumnRuleWindow,
    defaults: readonly [textWidth: number, gap: number],
  ): ColumnRulePlacement
}

function sameColumnRow(left: ColumnRuleWindow, right: ColumnRuleWindow): boolean {
  return left.flow === right.flow && left.top === right.top && left.columns === right.columns
}

export function columnRuleSegments(
  windows: readonly ColumnRuleWindow[],
  placement: ColumnRulePlacement,
  rule: AuthorColumnRule,
): ColumnRuleSegment[] {
  const rows: ColumnRuleWindow[][] = []
  for (const window of windows) {
    if (window.columns <= 1) continue
    const row = rows.find((held) => held[0] !== undefined && sameColumnRow(held[0], window))
    if (row) row.push(window)
    else rows.push([window])
  }
  const segments: ColumnRuleSegment[] = []
  for (const row of rows) {
    const columns = new Set(row.map((window) => window.column))
    const blockSize = Math.max(...row.map((window) => window.end - window.start))
    for (let column = 0; column < (row[0]?.columns ?? 1) - 1; column += 1) {
      if (!columns.has(column) || !columns.has(column + 1)) continue
      segments.push({
        blockSize,
        blockStart: row[0]?.top ?? 0,
        inlineStart:
          placement.offset + (column + 1) * (placement.width + placement.gap) - placement.gap / 2 - rule.width / 2,
      })
    }
  }
  return segments
}

export function placeColumnRules(
  area: ColumnRuleArea,
  page: ColumnRulePage,
  textArea: { width: number },
  geometry: { columnGap: number },
  records: readonly AuthorColumnGeometry[],
  dependencies: ColumnRuleDependencies,
): void {
  for (const record of records) {
    if (!record.rule) continue
    const windows = page.windows.filter(
      (window) =>
        record.flow.getAttribute('data-segnavia-flow') === window.flow &&
        dependencies.geometryForWindow(records, record.flow, window) === record,
    )
    const first = windows[0]
    if (!first) continue
    const placement = dependencies.place(records, record.flow, first, [textArea.width, geometry.columnGap])
    const rule = { ...record.rule, width: record.rule.width * record.scale }
    for (const segment of columnRuleSegments(windows, placement, rule)) {
      const element = area.ownerDocument.createElement('div')
      element.setAttribute('data-segnavia-column-rule', '')
      element.style.cssText =
        `position:absolute;pointer-events:none;inset-block-start:${String(segment.blockStart)}px;` +
        `inset-inline-start:${String(segment.inlineStart)}px;inline-size:0;block-size:${String(segment.blockSize)}px;` +
        `border-inline-start:${String(rule.width)}px ${rule.style} ${rule.color}`
      area.append(element)
    }
  }
}

export function embeddedComposerColumnRuleFunctions(): string {
  return [
    embedFunction('sameColumnRow', sameColumnRow),
    embedFunction('columnRuleSegments', columnRuleSegments),
    embedFunction('placeColumnRulesWithRecords', placeColumnRules),
    'var placeColumnRules=function(area,page,textArea,geometry){return placeColumnRulesWithRecords(' +
      'area,page,textArea,geometry,cFacts,{geometryForWindow:authorColumnGeometryForWindow,place:placeColumns});};',
  ].join('\n')
}
