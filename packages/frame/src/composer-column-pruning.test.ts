import { expect, test } from 'bun:test'
import { pruneAuthorColumnClone, removableAuthorColumnChildren } from './composer-column-pruning.ts'

class StubElement {
  readonly children: StubElement[] = []
  parentElement: StubElement | null = null

  append(...children: StubElement[]): void {
    for (const child of children) {
      child.parentElement = this
      this.children.push(child)
    }
  }

  remove(): void {
    if (!this.parentElement) return
    const index = this.parentElement.children.indexOf(this)
    if (index >= 0) this.parentElement.children.splice(index, 1)
    this.parentElement = null
  }
}

test('author column clones remove only children wholly after their window', () => {
  const children = [
    { top: 0, bottom: 20 },
    { top: 20, bottom: 40 },
    { top: 40, bottom: 60 },
    { top: 60, bottom: 80 },
  ]
  expect(removableAuthorColumnChildren(children, { start: 25, end: 65 })).toEqual([])
  expect(removableAuthorColumnChildren(children, { start: 20, end: 40 })).toEqual([2, 3])
})

test('author column clone pruning walks the source path and removes only matching later children', () => {
  const sourceBlock = new StubElement()
  const sourceBefore = new StubElement()
  const sourceContainer = new StubElement()
  const sourceAfter = new StubElement()
  const sourceChildren = [new StubElement(), new StubElement(), new StubElement()]
  sourceContainer.append(...sourceChildren)
  sourceBlock.append(sourceBefore, sourceContainer, sourceAfter)

  const cloneBlock = new StubElement()
  const cloneBefore = new StubElement()
  const cloneContainer = new StubElement()
  const cloneAfter = new StubElement()
  const firstCloneChild = new StubElement()
  const cloneChildren = [firstCloneChild, new StubElement(), new StubElement()]
  cloneContainer.append(...cloneChildren)
  cloneBlock.append(cloneBefore, cloneContainer, cloneAfter)

  pruneAuthorColumnClone(
    [
      {
        block: sourceBlock,
        container: sourceContainer,
        children: sourceChildren.map((element, index) => ({
          element,
          top: index * 20,
          bottom: index * 20 + 20,
        })),
      },
    ],
    sourceBlock,
    cloneBlock,
    { start: 0, end: 20 },
  )

  expect(cloneBlock.children).toEqual([cloneBefore, cloneContainer, cloneAfter])
  expect(cloneContainer.children).toEqual([firstCloneChild])
})
