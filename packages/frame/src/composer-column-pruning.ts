import { embedFunction } from '@segnavia/html'

export interface AuthorColumnChildBox {
  element: HTMLElement
  top: number
  bottom: number
  blockSize: number
}

interface PrunableAuthorColumnRecord {
  block: Element
  container: HTMLElement
  children: readonly AuthorColumnChildBox[]
}

interface WindowRange {
  start: number
  end: number
}

export function hiddenAuthorColumnChildren(
  children: readonly Pick<AuthorColumnChildBox, 'top' | 'bottom'>[],
  window: WindowRange,
): number[] {
  return children.flatMap((child, index) => (child.bottom <= window.start || child.top >= window.end ? [index] : []))
}

function correspondingCloneElement(sourceRoot: Element, cloneRoot: Element, source: Element): HTMLElement | undefined {
  const path: number[] = []
  for (let held: Element | null = source; held && held !== sourceRoot; held = held.parentElement) {
    const parent = held.parentElement
    if (!parent) return undefined
    path.push(Array.prototype.indexOf.call(parent.children, held))
  }
  let clone: Element | undefined = cloneRoot
  for (let index = path.length - 1; index >= 0; index -= 1) clone = clone?.children[path[index] ?? -1]
  return clone instanceof HTMLElement ? clone : undefined
}

export function pruneAuthorColumnClone(
  records: readonly PrunableAuthorColumnRecord[],
  sourceBlock: Element,
  cloneBlock: Element,
  window: WindowRange,
): void {
  for (const record of records) {
    if (record.block !== sourceBlock) continue
    const cloneContainer = correspondingCloneElement(sourceBlock, cloneBlock, record.container)
    if (!cloneContainer) continue
    for (const index of hiddenAuthorColumnChildren(record.children, window)) {
      const child = record.children[index]
      if (!child) continue
      const cloneChild = correspondingCloneElement(record.container, cloneContainer, child.element)
      if (!cloneChild) continue
      cloneChild.replaceChildren()
      cloneChild.style.boxSizing = 'border-box'
      cloneChild.style.blockSize = `${String(child.blockSize)}px`
      cloneChild.style.visibility = 'hidden'
    }
  }
}

export function embeddedComposerColumnPruningFunctions(): string {
  return [
    embedFunction('hiddenAuthorColumnChildren', hiddenAuthorColumnChildren),
    embedFunction('correspondingCloneElement', correspondingCloneElement),
    embedFunction('pruneAuthorColumnClone', pruneAuthorColumnClone),
  ].join('\n')
}
