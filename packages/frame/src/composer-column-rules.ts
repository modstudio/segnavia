import { embedFunction } from '@segnavia/html'
import type { AuthorColumnPlacement } from './composer-column-geometry.ts'
import { paintDirectionRule, placeBalancedDirectionRules } from './composer-directions.ts'

export interface AuthorColumnRule {
  color: string
  style: string
  width: number
}

export function authorColumnRule(
  style: Pick<CSSStyleDeclaration, 'columnRuleColor' | 'columnRuleStyle' | 'columnRuleWidth'>,
): AuthorColumnRule | undefined {
  const width = Number.parseFloat(style.columnRuleWidth) || 0
  if (style.columnRuleStyle === 'none' || width <= 0) return undefined
  return { color: style.columnRuleColor, style: style.columnRuleStyle, width }
}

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

interface ColumnRuleRecord {
  flow: { getAttribute(name: string): string | null }
  rule?: AuthorColumnRule | undefined
  scale: number
}

type ColumnDefaults = readonly [textWidth: number, gap: number]

export interface ColumnRuleFacts<Geometry extends ColumnRuleRecord> {
  records: readonly Geometry[]
  geometryForWindow(records: readonly Geometry[], flow: Geometry['flow'], window: ColumnRuleWindow): Geometry | undefined
  place(records: readonly Geometry[], flow: Geometry['flow'], window: ColumnRuleWindow, defaults: ColumnDefaults): AuthorColumnPlacement
}

// A row is a run of windows of one flow and column count whose column index keeps rising; its windows
// settle a few pixels apart, so a row is found by that order rather than by equal tops.
function columnRuleRows(windows: readonly ColumnRuleWindow[]): ColumnRuleWindow[][] {
  const rows: ColumnRuleWindow[][] = []
  let row: ColumnRuleWindow[] = []
  for (const window of windows) {
    const previous = row.at(-1)
    const continues = previous?.flow === window.flow && previous.columns === window.columns && window.column > previous.column
    if (!continues && row.length > 0) rows.push(row)
    if (!continues) row = []
    if (window.columns > 1) row.push(window)
  }
  if (row.length > 0) rows.push(row)
  return rows
}

export function columnRuleSegments(
  windows: readonly ColumnRuleWindow[],
  placement: AuthorColumnPlacement,
  rule: AuthorColumnRule,
): ColumnRuleSegment[] {
  const segments: ColumnRuleSegment[] = []
  for (const row of columnRuleRows(windows)) {
    const columns = new Set(row.map((window) => window.column))
    const blockStart = Math.min(...row.map((window) => window.top))
    const blockEnd = Math.max(...row.map((window) => window.top + window.end - window.start))
    for (let column = 0; column < (row[0]?.columns ?? 1) - 1; column += 1) {
      if (!columns.has(column) || !columns.has(column + 1)) continue
      segments.push({
        blockSize: blockEnd - blockStart,
        blockStart,
        inlineStart: placement.offset + (column + 1) * (placement.width + placement.gap) - placement.gap / 2 - rule.width / 2,
      })
    }
  }
  return segments
}

export function placeColumnRules<Geometry extends ColumnRuleRecord>(
  area: ColumnRuleArea,
  page: ColumnRulePage,
  defaults: ColumnDefaults,
  facts: ColumnRuleFacts<Geometry>,
): void {
  for (const record of facts.records) {
    if (!record.rule) continue
    const windows = page.windows.filter(
      (window) =>
        record.flow.getAttribute('data-segnavia-flow') === window.flow &&
        facts.geometryForWindow(facts.records, record.flow, window) === record,
    )
    const first = windows[0]
    if (!first) continue
    const placement = facts.place(facts.records, record.flow, first, defaults)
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
    embedFunction('columnRuleRows', columnRuleRows),
    embedFunction('paintDirectionRule', paintDirectionRule),
    embedFunction('placeBalancedDirectionRules', placeBalancedDirectionRules),
    embedFunction('columnRuleSegments', columnRuleSegments),
    embedFunction('placeColumnRulesWithRecords', placeColumnRules),
    'var placeColumnRules=function(area,page,textArea,geometry){placeColumnRulesWithRecords(' +
      'area,page,[textArea.width,geometry.columnGap],' +
      '{records:cFacts,geometryForWindow:authorColumnGeometryForWindow,place:placeColumns});' +
      'for(var row of columnRuleRows(page.windows)){var first=row[0];' +
      "var flow=document.querySelector('[data-segnavia-flow=\"'+first.flow+'\"]');" +
      'if(flow)placeBalancedDirectionRules(area,row,flow,placeColumns(cFacts,flow,first,[textArea.width,geometry.columnGap]));}}',
    // Column rules and repeated table headers sit above a page's filled windows, so the page places them in one step.
    'var placeAbove=function(area,page,textArea,geometry){placeColumnRules(area,page,textArea,geometry);' +
      'placeHeader(area,page,textArea,geometry);};',
  ].join('\n')
}
