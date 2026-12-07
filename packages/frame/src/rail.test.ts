import { expect, test } from 'bun:test'

test('selection sync preserves a reorder insertion part', async () => {
  const previousHTMLElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class extends EventTarget {} })
  const { SegnaviaRail } = await import('./rail.ts')
  const names = new Set(['thumbnail-insert-before'])
  const previewNames = new Set<string>()
  const button = {
    dataset: { index: '0' },
    part: {
      add: (name: string) => names.add(name),
      toggle: (name: string, force: boolean) => (force ? names.add(name) : names.delete(name)),
    },
    querySelector: () => ({
      part: { toggle: (name: string, force: boolean) => (force ? previewNames.add(name) : previewNames.delete(name)) },
    }),
    setAttribute() {},
    scrollIntoView() {},
    tabIndex: -1,
  }
  const rail = Object.create(SegnaviaRail.prototype) as InstanceType<typeof SegnaviaRail> & Record<string, unknown>
  Object.assign(rail, { root: { querySelectorAll: () => [button] }, selected: 0 })

  ;(rail as unknown as { syncSelection(state: { index: number }): void }).syncSelection({ index: 0 })

  expect([...names]).toEqual(['thumbnail-insert-before', 'thumbnail', 'thumbnail-current'])
  expect([...previewNames]).toEqual(['thumbnail-preview-current'])
  ;(rail as unknown as { syncSelection(state: { index: number }): void }).syncSelection({ index: 1 })
  expect([...previewNames]).toEqual([])
  if (previousHTMLElement) Object.defineProperty(globalThis, 'HTMLElement', previousHTMLElement)
  else Reflect.deleteProperty(globalThis, 'HTMLElement')
})

test('overflow sync gives the rail the same before and after states as its data attributes', async () => {
  const { syncRailOverflowState } = await import('./rail.ts')
  const attributes = new Set<string>()
  const names = new Set<string>()
  const list = {
    toggleAttribute: (name: string, force: boolean) => (force ? attributes.add(name) : attributes.delete(name)),
    part: { toggle: (name: string, force: boolean) => (force ? names.add(name) : names.delete(name)) },
  }

  syncRailOverflowState(list as unknown as HTMLOListElement, { before: true, after: true })

  expect([...attributes]).toEqual(['data-more-before', 'data-more-after'])
  expect([...names]).toEqual(['rail-more-before', 'rail-more-after'])
  syncRailOverflowState(list as unknown as HTMLOListElement, { before: false, after: true })
  expect([...names]).toEqual(['rail-more-after'])
})
