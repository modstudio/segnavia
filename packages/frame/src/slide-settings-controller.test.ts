import { expect, test } from 'bun:test'
import { SlideSettingsController } from './slide-settings-controller.ts'

const part = () => {
  const names = new Set<string>()
  return {
    names,
    value: {
      add: (name: string) => names.add(name),
      toggle: (name: string, force: boolean) => (force ? names.add(name) : names.delete(name)),
    },
  }
}

test('mounting a settings panel marks its content and done action as paintable parts', () => {
  const title = part()
  const text = part()
  const output = part()
  const back = part()
  const done = part()
  const targets: Record<string, unknown[]> = {
    h2: [{ part: title.value }],
    p: [{ part: text.value }],
    output: [{ part: output.value }],
    button: [
      { part: back.value, hasAttribute: () => false },
      { part: done.value, hasAttribute: (name: string) => name === 'data-done' },
    ],
  }
  const panel = {
    classList: { add() {} },
    setAttribute() {},
    querySelectorAll: (selector: string) => targets[selector] ?? [],
    addEventListener() {},
    showPopover() {},
    popover: '',
  }
  const item = { querySelector: () => null, append() {} }
  const controller = Object.create(SlideSettingsController.prototype) as SlideSettingsController & Record<string, unknown>
  Object.assign(controller, {
    open: { slideId: 'a', anchor: {}, view: 'list' },
    rail: { itemForSlide: () => item },
    position: () => {},
  })

  ;(controller as unknown as { mountPanel(panel: unknown): void }).mountPanel(panel)

  expect([...title.names]).toEqual(['slide-settings-title'])
  expect([...text.names]).toEqual(['slide-settings-text'])
  expect([...output.names]).toEqual(['slide-settings-output'])
  expect([...back.names]).toEqual(['slide-settings-action'])
  expect([...done.names]).toEqual(['slide-settings-action', 'slide-settings-action-done'])
})
