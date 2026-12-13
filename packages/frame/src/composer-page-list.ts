import type { PageList } from '@segnavia/format'
import { embedFunction } from '@segnavia/html'
import { markAtLine, pageBlockRange, pageListPlanRefusal, pageListRemedy, pageMarkRange } from '@segnavia/layout'

export const PAGE_LIST_BREAK_ATTRIBUTE = 'data-segnavia-page-list-break'
export const PAGE_LIST_START_ATTRIBUTE = 'data-segnavia-page-list-start'

type PageListElement = Element

function pageListMarkedElements(root: ParentNode): Map<string, PageListElement[]> {
  const found = new Map<string, PageListElement[]>()
  for (const node of root.querySelectorAll('[data-segnavia-id]')) {
    const id = node.getAttribute('data-segnavia-id')
    if (id === null) continue
    const held = found.get(id) ?? []
    held.push(node)
    found.set(id, held)
  }
  return found
}

export function pageListIdRefusal(pageList: PageList, counts: ReadonlyMap<string, number>): string | undefined {
  for (const [index, page] of pageList.pages.entries()) {
    for (const id of [page.first, page.last]) {
      const count = counts.get(id) ?? 0
      const subject = `Page ${String(index + 1)} names ${JSON.stringify(id)}`
      if (count === 0) return `${subject}, which the document no longer marks. ${pageListRemedy()}`
      if (count > 1)
        return (
          `${subject}, which marks more than one element. Give every marked element a unique data-segnavia-id ` +
          'and save a new page list to clear this refusal.'
        )
    }
  }
  return undefined
}

export function outOfOrderPage(pairsInOrder: readonly boolean[]): number | undefined {
  const offset = pairsInOrder.findIndex((inOrder) => !inOrder)
  return offset < 0 ? undefined : Math.max(1, Math.ceil((offset + 2) / 2))
}

export function pageListPairInOrder(position: number, nested: boolean): boolean {
  return nested || Boolean(position & 4)
}

export function pageListOrder(elements: readonly PageListElement[]): boolean {
  for (let index = 1; index < elements.length; index += 1) {
    const previous = elements[index - 1]
    const current = elements[index]
    if (!previous || !current || previous === current) continue
    const nested = previous.contains(current) || current.contains(previous)
    if (!pageListPairInOrder(previous.compareDocumentPosition(current), nested)) return false
  }
  return true
}

type PageListCarrier = Pick<Element, 'hasAttribute' | 'remove' | 'removeAttribute' | 'tagName'>

export function clearPageListCarrier(element: PageListCarrier, startAttribute: string, breakAttribute: string): void {
  if (element.tagName === 'BR' && element.hasAttribute(breakAttribute)) {
    element.remove()
    return
  }
  element.removeAttribute(startAttribute)
  element.removeAttribute(breakAttribute)
}

function clearPageListMarkers(root: ParentNode, startAttribute: string, breakAttribute: string): void {
  for (const element of root.querySelectorAll(`[${startAttribute}],[${breakAttribute}]`))
    clearPageListCarrier(element, startAttribute, breakAttribute)
}

function pageListBlock(element: PageListElement): PageListElement | undefined {
  const flow = element.closest('[data-segnavia-flow]')
  if (!flow) return undefined
  let block = element
  while (block.parentElement && block.parentElement !== flow) block = block.parentElement
  return block.parentElement === flow ? block : undefined
}

function pageListHasPrecedingContent(element: PageListElement, block: PageListElement): boolean {
  let current: Node | null = element
  while (current && current !== block) {
    let sibling = current.previousSibling
    while (sibling) {
      if (sibling.nodeType === 1 || (sibling.textContent ?? '').trim() !== '') return true
      sibling = sibling.previousSibling
    }
    current = current.parentNode
  }
  return false
}

function pageListOrderRefusalForElements(elements: readonly PageListElement[]): string | undefined {
  const pairsInOrder = elements.slice(1).map((current, offset) => {
    const previous = elements[offset]
    return previous === undefined || pageListOrder([previous, current])
  })
  return pageListOrderRefusal(outOfOrderPage(pairsInOrder))
}

export function pageListOrderRefusal(page: number | undefined): string | undefined {
  return page === undefined ? undefined : `Page ${String(page)} has marks out of document order. ${pageListRemedy()}`
}

function validatedPageListElements(root: ParentNode, pageList: PageList): Map<string, PageListElement[]> {
  const marked = pageListMarkedElements(root)
  const idRefusal = pageListIdRefusal(pageList, new Map([...marked].map(([id, elements]) => [id, elements.length])))
  if (idRefusal) throw new Error(idRefusal)
  const ordered: PageListElement[] = []
  for (const page of pageList.pages) {
    for (const id of [page.first, page.last]) {
      const matches = marked.get(id) ?? []
      const match = matches[0]
      if (match) ordered.push(match)
    }
  }
  const orderRefusal = pageListOrderRefusalForElements(ordered)
  if (orderRefusal) throw new Error(orderRefusal)
  return marked
}

function markPageListStarts(
  marked: ReadonlyMap<string, PageListElement[]>,
  pages: PageList['pages'],
  startAttribute: string,
  breakAttribute: string,
): void {
  for (const page of pages.slice(1)) {
    const element = marked.get(page.first)?.[0]
    const block = element ? pageListBlock(element) : undefined
    if (!element || !block) continue
    element.setAttribute(startAttribute, '')
    if (element !== block && pageListHasPrecedingContent(element, block)) {
      const lineBreak = element.ownerDocument.createElement('br')
      lineBreak.setAttribute(breakAttribute, '')
      element.before(lineBreak)
    }
  }
}

export function preparePageListBreaks(
  root: ParentNode,
  pageList: PageList | undefined,
  startAttribute: string,
  breakAttribute: string,
): void {
  clearPageListMarkers(root, startAttribute, breakAttribute)
  if (!pageList) return
  markPageListStarts(validatedPageListElements(root, pageList), pageList.pages, startAttribute, breakAttribute)
}

export const embeddedComposerPageListFunctionValues = [
  ['pageBlockRange', pageBlockRange],
  ['markAtLine', markAtLine],
  ['pageMarkRange', pageMarkRange],
  ['pageListRemedy', pageListRemedy],
  ['pageListPlanRefusal', pageListPlanRefusal],
  ['pageListMarkedElements', pageListMarkedElements],
  ['pageListPairInOrder', pageListPairInOrder],
  ['pageListOrder', pageListOrder],
  ['pageListIdRefusal', pageListIdRefusal],
  ['outOfOrderPage', outOfOrderPage],
  ['pageListBlock', pageListBlock],
  ['pageListHasPrecedingContent', pageListHasPrecedingContent],
  ['pageListOrderRefusal', pageListOrderRefusal],
  ['pageListOrderRefusalForElements', pageListOrderRefusalForElements],
  ['clearPageListCarrier', clearPageListCarrier],
  ['clearPageListMarkers', clearPageListMarkers],
  ['validatedPageListElements', validatedPageListElements],
  ['markPageListStarts', markPageListStarts],
  ['preparePageListBreaks', preparePageListBreaks],
] as const

export function embeddedComposerPageListFunctions(): string {
  return [
    `var PAGE_LIST_BREAK_ATTRIBUTE=${JSON.stringify(PAGE_LIST_BREAK_ATTRIBUTE)};`,
    `var PAGE_LIST_START_ATTRIBUTE=${JSON.stringify(PAGE_LIST_START_ATTRIBUTE)};`,
    ...embeddedComposerPageListFunctionValues.map(([name, fn]) => embedFunction(name, fn)),
    'var prepareConfiguredPageList=function(){preparePageListBreaks(' +
      'document,config.pageList,PAGE_LIST_START_ATTRIBUTE,PAGE_LIST_BREAK_ATTRIBUTE);};',
  ].join('\n')
}
