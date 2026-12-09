import { Window } from 'happy-dom'

const names = [
  'window',
  'document',
  'navigator',
  'customElements',
  'Node',
  'Element',
  'HTMLElement',
  'ShadowRoot',
  'Document',
  'Text',
  'DocumentFragment',
  'Range',
  'Selection',
  'DOMRect',
  'DOMParser',
  'MutationObserver',
  'Event',
  'ErrorEvent',
  'CustomEvent',
  'KeyboardEvent',
  'MouseEvent',
  'InputEvent',
  'getComputedStyle',
  'requestAnimationFrame',
  'cancelAnimationFrame',
] as const

const windowValue = new Window({ url: 'https://example.test/' })
if (!('part' in windowValue.Element.prototype)) {
  Object.defineProperty(windowValue.Element.prototype, 'part', {
    configurable: true,
    get(this: Element) {
      return {
        add: (...tokens: string[]) => {
          this.setAttribute('part', [...new Set([...(this.getAttribute('part')?.split(/\s+/) ?? []), ...tokens])].join(' '))
        },
      }
    },
  })
}

export function installHtmlEditorTestEnvironment(): () => void {
  const previous = names.map((name) => ({ name, descriptor: Object.getOwnPropertyDescriptor(globalThis, name) }))
  for (const name of names) {
    const value: unknown = name === 'window' ? windowValue : Reflect.get(windowValue, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
  }
  return () => {
    for (const { name, descriptor } of previous) {
      if (descriptor === undefined) Reflect.deleteProperty(globalThis, name)
      else Object.defineProperty(globalThis, name, descriptor)
    }
  }
}

export function closeHtmlEditorTestEnvironment(): void {
  windowValue.close()
}
