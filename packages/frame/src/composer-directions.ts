import type { AuthorColumnCandidate } from './composer-column-refusals.ts'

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
    for (const item of stacks.flatMap((stack) => Array.from(stack.children))) {
      if (item instanceof HTMLElement) item.style.breakInside = 'avoid'
      balanced.append(item)
    }
    table.replaceWith(balanced)
  }
}
