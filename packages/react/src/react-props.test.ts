import { describe, expect, test } from 'bun:test'
import { ELEMENTS } from './elements.ts'
import { syncElementProps } from './react-props.ts'

class FakeElement extends EventTarget {
  labels: unknown
  attributes = new Map<string, string>()
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }
  removeAttribute(name: string) {
    this.attributes.delete(name)
  }
}

describe('React element prop wiring', () => {
  test('updates properties and attributes after construction', () => {
    const element = new FakeElement()
    syncElementProps(
      ELEMENTS.player,
      element,
      { labels: { play: 'Start' }, rail: true, transitionDuration: 300 },
      {},
    )
    expect(element.labels).toEqual({ play: 'Start' })
    expect(element.attributes).toEqual(
      new Map([
        ['rail', ''],
        ['transition-duration', '300'],
      ]),
    )
    syncElementProps(
      ELEMENTS.player,
      element,
      { labels: { play: 'Go' }, rail: false },
      { rail: true, transitionDuration: 300 },
    )
    expect(element.labels).toEqual({ play: 'Go' })
    expect(element.attributes.size).toBe(0)
  })

  test('turns on callbacks into event listeners and cleans them up', () => {
    const element = new FakeElement()
    let changes = 0
    const cleanup = syncElementProps(ELEMENTS.player, element, { onChange: () => changes++ }, {})
    element.dispatchEvent(new Event('change'))
    cleanup()
    element.dispatchEvent(new Event('change'))
    expect(changes).toBe(1)
  })

  test('uses the element descriptor for custom event names', () => {
    const element = new FakeElement()
    let labels = 0
    const cleanup = syncElementProps(ELEMENTS.player, element, { onSegnaviaLabels: () => labels++ }, {})
    element.dispatchEvent(new Event('segnavia-labels'))
    cleanup()
    element.dispatchEvent(new Event('segnavia-labels'))
    expect(labels).toBe(1)
  })

  test('uses a custom DOM event name when it does not match the React key', () => {
    const element = new FakeElement()
    let picks = 0
    let boardSelections = 0
    const descriptor = { tag: 'segnavia-board', properties: [], events: { onPick: 'segnavia-board-select' } } as const
    const cleanup = syncElementProps(
      descriptor,
      element,
      {
        onPick: (event: Event) => {
          picks += Number(event.type === 'pick')
          boardSelections += Number(event.type === 'segnavia-board-select')
        },
      },
      {},
    )
    element.dispatchEvent(new Event('pick'))
    element.dispatchEvent(new Event('segnavia-board-select'))
    expect(picks).toBe(0)
    expect(boardSelections).toBe(1)
    cleanup()
    element.dispatchEvent(new Event('segnavia-board-select'))
    expect(boardSelections).toBe(1)
  })

  test('reflects the page bounded boolean as an attribute', () => {
    const element = new FakeElement()
    syncElementProps(ELEMENTS.page, element, { bounded: true }, {})
    expect(element.attributes.get('bounded')).toBe('')
    syncElementProps(ELEMENTS.page, element, { bounded: false }, { bounded: true })
    expect(element.attributes.has('bounded')).toBe(false)
  })

  test('reflects the page label as an attribute', () => {
    const element = new FakeElement()
    syncElementProps(ELEMENTS.page, element, { label: 'Notice' }, {})
    expect(element.attributes.get('label')).toBe('Notice')
    syncElementProps(ELEMENTS.page, element, { label: undefined }, { label: 'Notice' })
    expect(element.attributes.has('label')).toBe(false)
  })

  test('forwards the stage bridge ready timeout as a property', () => {
    const element = new FakeElement()
    syncElementProps(ELEMENTS.stage, element, { bridgeReadyTimeoutMs: 25 }, {})
    expect(Reflect.get(element, 'bridgeReadyTimeoutMs')).toBe(25)
    expect(element.attributes.size).toBe(0)
  })

  test.each([
    [ELEMENTS.page, 'page'],
    [ELEMENTS.thumbnail, 'page'],
    [ELEMENTS.thumbnail, 'print'],
    [ELEMENTS.thumbnail, 'designedCover'],
    [ELEMENTS.document, 'pages'],
    [ELEMENTS.document, 'print'],
    [ELEMENTS.page, 'motifs'],
    [ELEMENTS.paper, 'motifs'],
    [ELEMENTS.thumbnail, 'motifs'],
    [ELEMENTS.document, 'motifs'],
    [ELEMENTS.page, 'fonts'],
    [ELEMENTS.paper, 'fonts'],
    [ELEMENTS.thumbnail, 'fonts'],
    [ELEMENTS.document, 'fonts'],
    [ELEMENTS.page, 'pageWidths'],
    [ELEMENTS.paper, 'pageWidths'],
    [ELEMENTS.document, 'pageWidths'],
    [ELEMENTS.book, 'pageWidths'],
    [ELEMENTS.thumbnail, 'pageWidths'],
  ] as const)('removes and replaces the %s object property', (descriptor, property) => {
    const element = new FakeElement()
    const first = { value: 1 }
    const replacement = { value: 2 }
    syncElementProps(descriptor, element, { [property]: first }, {})
    expect(Reflect.get(element, property)).toBe(first)
    syncElementProps(descriptor, element, {}, { [property]: first })
    expect(Reflect.get(element, property)).toBeUndefined()
    syncElementProps(descriptor, element, { [property]: replacement }, {})
    expect(Reflect.get(element, property)).toBe(replacement)
  })
})
