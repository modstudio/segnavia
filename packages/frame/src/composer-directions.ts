export function balanceUnevenDirections(flow: Element): void {
  for (const table of flow.querySelectorAll('table[data-segnavia-uneven-limit]')) {
    const stacks = Array.from(table.querySelectorAll(':scope > tbody > tr > td > div'))
    const heights = stacks.map((stack) => stack.getBoundingClientRect().height)
    const tallest = Math.max(...heights)
    const shortest = Math.min(...heights)
    const limit = Number(table.getAttribute('data-segnavia-uneven-limit'))
    if (tallest <= shortest * limit) continue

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
