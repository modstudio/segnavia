import { Deck, type SlotsOptions } from '@segnavia/format'

class TestElement extends EventTarget {}
export class TestNode extends TestElement {
  children: TestNode[] = []
  replacements = 0
  className = ''
  srcdoc = ''
  dataset: Record<string, string> = {}
  part = { add() {} }
  style = { setProperty() {}, removeProperty() {} }
  private attributes = new Map<string, string>()

  get firstElementChild(): TestNode | null {
    return this.children[0] ?? null
  }

  append(...nodes: TestNode[]) {
    this.children.push(...nodes)
  }

  replaceChildren(...nodes: TestNode[]) {
    this.replacements++
    this.children = nodes
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }

  removeAttribute(name: string) {
    this.attributes.delete(name)
  }

  querySelector(selector: string): TestNode | null {
    for (const child of this.children) {
      if (selector === 'iframe' && child.tagName === 'iframe') return child
      const nested = child.querySelector(selector)
      if (nested) return nested
    }
    return null
  }

  readonly tagName

  constructor(tagName = 'div') {
    super()
    this.tagName = tagName
  }
}

export function installThumbnailSlotTestGlobals(): () => void {
  const testGlobals: Record<string, unknown> = {
    HTMLElement: TestElement,
    CustomEvent: class<T> extends Event {
      detail: T
      constructor(type: string, options: CustomEventInit<T> = {}) {
        super(type, options)
        this.detail = options.detail as T
      }
    },
    document: { createElement: (tag: string) => new TestNode(tag) },
  }
  const previous = Object.keys(testGlobals).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const)
  // Some runtimes define these globals read-only, so they are redefined rather than assigned.
  for (const [name, value] of Object.entries(testGlobals)) {
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value })
  }
  return () => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else Reflect.deleteProperty(globalThis, name)
    }
  }
}

async function importThumbnail() {
  const restore = installThumbnailSlotTestGlobals()
  try {
    return await import('./thumbnail.ts')
  } finally {
    restore()
  }
}

const { SegnaviaThumbnail } = await importThumbnail()
const textSlot = [{ key: 'name', label: 'Name', type: 'text' as const, required: false }]

export function thumbnailHarness(deck: ReturnType<typeof Deck.parse>, slots: SlotsOptions) {
  const viewport = new TestNode()
  const errors: unknown[] = []
  const days: unknown[] = []
  const thumbnail = {
    value: deck,
    pageValue: null,
    slideIndex: 0,
    controller: null,
    baseUrl: undefined,
    slideResolver: undefined,
    stylesheet: '',
    slotOptions: slots,
    slotPreparation: undefined,
    viewport,
    resolution: 0,
    isConnected: true,
    near: true,
    clientWidth: deck.size.width,
    measure: (SegnaviaThumbnail.prototype as unknown as { measure(): void }).measure,
    clear: (SegnaviaThumbnail.prototype as unknown as { clear(): void }).clear,
    dispatchEvent(event: CustomEvent) {
      if (event.type === 'asof') days.push(event.detail)
      else errors.push(event.detail)
      return true
    },
    mount: (SegnaviaThumbnail.prototype as unknown as { mount(): Promise<void> }).mount,
    mountDeck: (SegnaviaThumbnail.prototype as unknown as { mountDeck(): Promise<void> }).mountDeck,
    mountPageValue: (SegnaviaThumbnail.prototype as unknown as { mountPageValue(page: unknown): Promise<void> }).mountPageValue,
  }
  return { thumbnail, viewport, errors, days }
}

export function slotDeck(html: string) {
  return Deck.parse({ title: 'Slots', slots: textSlot, slides: [{ id: 'one', content: { kind: 'html', html } }] })
}
