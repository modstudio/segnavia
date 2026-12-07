import { expect, test } from 'bun:test'

test('selection sync preserves a reorder insertion part', async () => {
  const previousHTMLElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class extends EventTarget {} })
  const { SegnaviaRail } = await import('./rail.ts')
  const names = new Set(['thumbnail-insert-before'])
  const button = {
    dataset: { index: '0' },
    part: {
      add: (name: string) => names.add(name),
      toggle: (name: string, force: boolean) => (force ? names.add(name) : names.delete(name)),
    },
    setAttribute() {},
    scrollIntoView() {},
    tabIndex: -1,
  }
  const rail = Object.create(SegnaviaRail.prototype) as InstanceType<typeof SegnaviaRail> & Record<string, unknown>
  Object.assign(rail, { root: { querySelectorAll: () => [button] }, selected: 0 })

  ;(rail as unknown as { syncSelection(state: { index: number }): void }).syncSelection({ index: 0 })

  expect([...names]).toEqual(['thumbnail-insert-before', 'thumbnail', 'thumbnail-current'])
  if (previousHTMLElement) Object.defineProperty(globalThis, 'HTMLElement', previousHTMLElement)
  else Reflect.deleteProperty(globalThis, 'HTMLElement')
})
