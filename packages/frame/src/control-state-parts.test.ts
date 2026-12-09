import { beforeAll, expect, test } from 'bun:test'

let devicePrototype: object | null = null
let paperPickerPrototype: object | null = null

beforeAll(async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class HTMLElement extends EventTarget {} })
  try {
    const [device, paperPicker] = await Promise.all([import('./device-control.ts'), import('./paper-picker.ts')])
    devicePrototype = device.SegnaviaDevice.prototype
    paperPickerPrototype = paperPicker.SegnaviaPaperPicker.prototype
  } finally {
    if (previous) Object.defineProperty(globalThis, 'HTMLElement', previous)
    else Reflect.deleteProperty(globalThis, 'HTMLElement')
  }
})

test('the selected device part follows aria-checked', () => {
  const buttons = ['desktop', 'phone'].map((device) => {
    const attributes: Record<string, string> = {}
    const parts = new Set(['device-option', `device-${device}`])
    return {
      dataset: { device },
      attributes,
      parts,
      part: { toggle: (name: string, force: boolean) => (force ? parts.add(name) : parts.delete(name)) },
      setAttribute: (name: string, value: string) => {
        attributes[name] = value
      },
      tabIndex: -1,
    }
  })
  const group = {
    innerHTML: '',
    setAttribute() {},
    querySelectorAll: () => buttons,
  }
  const renderer = devicePrototype as { render(): void }

  renderer.render.call({
    root: { querySelector: () => group },
    offered: ['desktop', 'phone'],
    selected: 'phone',
    words: { desktop: 'Desktop', phone: 'Phone' },
  })

  expect(buttons.map((button) => [button.attributes['aria-checked'], button.parts.has('device-option-checked')])).toEqual([
    ['false', false],
    ['true', true],
  ])
})

test('the selected orientation part follows aria-pressed', () => {
  const buttons = new Map(
    ['portrait', 'landscape'].map((orientation) => {
      const attributes: Record<string, string> = {}
      const parts = new Set(['orientation-option'])
      return [
        orientation,
        {
          attributes,
          parts,
          part: { toggle: (name: string, force: boolean) => (force ? parts.add(name) : parts.delete(name)) },
          setAttribute: (name: string, value: string) => {
            attributes[name] = value
          },
          textContent: '',
        },
      ] as const
    }),
  )
  const renderer = paperPickerPrototype as { renderOrientation(): void }

  renderer.renderOrientation.call({
    drawn: true,
    root: { querySelector: (selector: string) => buttons.get(selector.includes('portrait') ? 'portrait' : 'landscape') },
    setting: { orientation: 'landscape' },
    words: { portrait: 'Portrait', landscape: 'Landscape' },
  })

  expect(
    [...buttons.values()].map((button) => [button.attributes['aria-pressed'], button.parts.has('orientation-option-pressed')]),
  ).toEqual([
    ['false', false],
    ['true', true],
  ])
})
