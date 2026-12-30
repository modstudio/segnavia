import type { AuthorColumnPlacement } from './composer-column-geometry.ts'
import type { AuthorColumnCandidate } from './composer-column-refusals.ts'
import type { ColumnRuleWindow } from './composer-column-rules.ts'
import type { MeasuredLineBox } from './composer-measure.ts'

// The enclosing column run owns the layout when a generated set is nested inside it.
export function activeDirectionColumns(block: Element, containers: AuthorColumnCandidate[]): AuthorColumnCandidate[] {
  const outerColumns = Number.parseInt(block.getAttribute('data-columns') ?? '1', 10)
  return containers.filter(
    ({ element }) =>
      !element.hasAttribute('data-segnavia-direction-set') ||
      (outerColumns <= 1 && !containers.some((parent) => parent.element !== element && parent.element.contains(element))),
  )
}

export function unevenDirectionStacks(heights: readonly number[], limit: number): boolean {
  return Math.max(...heights) > Math.min(...heights) * limit
}

export function balanceUnevenDirections(flow: Element): void {
  for (const table of flow.querySelectorAll('table[data-segnavia-uneven-limit]')) {
    const stacks = Array.from(table.querySelectorAll(':scope > tbody > tr > td > div'))
    const heights = stacks.map((stack) => stack.getBoundingClientRect().height)
    const limit = Number(table.getAttribute('data-segnavia-uneven-limit'))
    if (!unevenDirectionStacks(heights, limit)) continue

    const balanced = table.ownerDocument.createElement('div')
    balanced.setAttribute('data-segnavia-direction-set', '')
    balanced.setAttribute('data-columns', table.getAttribute('data-segnavia-balance-columns') ?? '')
    const rules = table.getAttribute('data-segnavia-direction-rules')
    if (rules) {
      balanced.setAttribute('data-segnavia-direction-rules', rules)
      balanced.setAttribute('style', rules)
    }
    for (const item of stacks.flatMap((stack) => Array.from(stack.children))) {
      if (item instanceof HTMLElement) item.style.breakInside = 'avoid'
      balanced.append(item)
    }
    table.replaceWith(balanced)
  }
}

// Each column is a clipped copy of the galley. Paint the set's edges once across
// the row, using the source box to identify the opening and closing fragments.
export function placeBalancedDirectionRules(
  area: HTMLElement,
  row: readonly ColumnRuleWindow[],
  flow: Element,
  placement: AuthorColumnPlacement,
): void {
  const first = row[0]
  const last = row.at(-1)
  if (!first || !last) return
  const origin = flow.getBoundingClientRect().top
  const top = Math.min(...row.map((window) => window.top))
  const span = first.columns * placement.width + (first.columns - 1) * placement.gap
  for (const set of flow.querySelectorAll('[data-segnavia-direction-rules][data-columns]')) {
    const box = set.getBoundingClientRect()
    const start = box.top - origin
    const end = box.bottom - origin
    if (start >= last.end || end <= first.start) continue
    const style = getComputedStyle(set)
    if (start >= first.start) {
      paintDirectionRule(
        area,
        { offset: placement.offset, span, top: top + start - first.start },
        style.borderBlockStartWidth,
        style.borderBlockStartColor,
      )
    }
    if (end <= last.end) {
      const width = style.borderBlockEndWidth
      const gap = Number.parseFloat(style.paddingBlockEnd) || 0
      const closing = last.top + end - last.start - Number.parseFloat(width)
      const tallest = Math.max(...row.slice(0, -1).map((window) => window.top + window.end - window.start))
      paintDirectionRule(area, { offset: placement.offset, span, top: Math.max(closing, tallest + gap) }, width, style.borderBlockEndColor)
    }
  }
}

export function paintDirectionRule(
  area: HTMLElement,
  box: { offset: number; span: number; top: number },
  width: string,
  color: string,
): void {
  const { offset, span, top } = box
  if (!(Number.parseFloat(width) > 0)) return
  const rule = area.ownerDocument.createElement('div')
  rule.setAttribute('data-segnavia-direction-rule', '')
  rule.style.cssText =
    `position:absolute;pointer-events:none;inset-inline-start:${String(offset)}px;inline-size:${String(span)}px;` +
    `inset-block-start:${String(top)}px;block-size:0;border-block-start:${width} solid ${color}`
  area.append(rule)
}

export function measureSharedColumnSpace(
  target: { sharedColumnStart?: number; sharedColumnEnd?: number },
  element: Element,
  first: MeasuredLineBox | undefined,
  last: MeasuredLineBox | undefined,
): void {
  if (!element.hasAttribute('data-segnavia-direction-rules')) return
  if (first?.decorationTop !== undefined) target.sharedColumnStart = Math.max(0, first.top - first.decorationTop)
  if (last?.decorationBottom !== undefined) target.sharedColumnEnd = Math.max(0, last.decorationBottom - last.bottom)
}
