import { embedFunction } from '@segnavia/html'

export interface AuthorColumnChildBox {
  element: AuthorColumnTreeElement
  top: number
  bottom: number
}

export interface AuthorColumnTreeElement {
  readonly children: ArrayLike<AuthorColumnTreeElement>
  readonly parentElement: AuthorColumnTreeElement | null
  hasAttribute?(name: string): boolean
  remove(): void
}

interface PrunableAuthorColumnRecord {
  block: AuthorColumnTreeElement
  container: AuthorColumnTreeElement
  children: readonly AuthorColumnChildBox[]
}

interface WindowRange {
  start: number
  end: number
}

function correspondingCloneChild(parent: AuthorColumnTreeElement, sourceIndex: number): AuthorColumnTreeElement | undefined {
  let heldIndex = 0
  for (let index = 0; index < parent.children.length; index += 1) {
    const child = parent.children[index]
    if (!child || child.hasAttribute?.('data-segnavia-trim-before') || child.hasAttribute?.('data-segnavia-trim-after')) continue
    if (heldIndex === sourceIndex) return child
    heldIndex += 1
  }
  return undefined
}

export function removableAuthorColumnChildren(
  children: readonly Pick<AuthorColumnChildBox, 'top' | 'bottom'>[],
  window: WindowRange,
): number[] {
  return children.flatMap((child, index) => (child.top >= window.end ? [index] : []))
}

function correspondingCloneElement(
  sourceRoot: AuthorColumnTreeElement,
  cloneRoot: AuthorColumnTreeElement,
  source: AuthorColumnTreeElement,
): AuthorColumnTreeElement | undefined {
  const path: number[] = []
  for (let held: AuthorColumnTreeElement | null = source; held && held !== sourceRoot; held = held.parentElement) {
    const parent = held.parentElement
    if (!parent) return undefined
    path.push(Array.prototype.indexOf.call(parent.children, held))
  }
  let clone: AuthorColumnTreeElement | undefined = cloneRoot
  for (let index = path.length - 1; index >= 0; index -= 1) clone = clone && correspondingCloneChild(clone, path[index] ?? -1)
  return clone
}

function removeCorrespondingCloneChild(record: PrunableAuthorColumnRecord, cloneContainer: AuthorColumnTreeElement, index: number): void {
  const child = record.children[index]
  if (!child) return
  correspondingCloneElement(record.container, cloneContainer, child.element)?.remove()
}

export function pruneAuthorColumnClone(
  records: readonly PrunableAuthorColumnRecord[],
  sourceBlock: AuthorColumnTreeElement,
  cloneBlock: AuthorColumnTreeElement,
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
    embedFunction('correspondingCloneChild', correspondingCloneChild),
    embedFunction('correspondingCloneElement', correspondingCloneElement),
    embedFunction('removeCorrespondingCloneChild', removeCorrespondingCloneChild),
    embedFunction('pruneAuthorColumnClone', pruneAuthorColumnClone),
  ].join('\n')
}
