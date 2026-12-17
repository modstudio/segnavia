import { embedFunction } from '@segnavia/html'

export interface AuthorColumnChildBox {
  element: HTMLElement
  top: number
  bottom: number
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

export function removableAuthorColumnChildren(
  children: readonly Pick<AuthorColumnChildBox, 'top' | 'bottom'>[],
  window: WindowRange,
): number[] {
  return children.flatMap((child, index) => (child.top >= window.end ? [index] : []))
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

function removeCorrespondingCloneChild(record: PrunableAuthorColumnRecord, cloneContainer: Element, index: number): void {
  const child = record.children[index]
  if (!child) return
  correspondingCloneElement(record.container, cloneContainer, child.element)?.remove()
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
    const removable = removableAuthorColumnChildren(record.children, window)
    for (let held = removable.length - 1; held >= 0; held -= 1) {
      const index = removable[held]
      if (index === undefined) continue
      removeCorrespondingCloneChild(record, cloneContainer, index)
    }
  }
}

export function embeddedComposerColumnPruningFunctions(): string {
  return [
    embedFunction('removableAuthorColumnChildren', removableAuthorColumnChildren),
    embedFunction('correspondingCloneElement', correspondingCloneElement),
    embedFunction('removeCorrespondingCloneChild', removeCorrespondingCloneChild),
    embedFunction('pruneAuthorColumnClone', pruneAuthorColumnClone),
  ].join('\n')
}
