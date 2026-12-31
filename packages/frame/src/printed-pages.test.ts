import { expect, test } from 'bun:test'
import { toggleTestAttribute } from './page-element.test-helper.ts'

// The element classes keep whichever HTMLElement stand-in loaded them first, for every later test file.
// So this one also serves elements made with Object.create, which run no field initializer.
class TestElement extends EventTarget {
  private attributes?: Map<string, string>
  toggleAttribute(name: string, force?: boolean) {
    return toggleTestAttribute(this, name, force)
  }
  querySelector() {
    return null
  }
  hasAttribute(name: string) {
    return this.attributes?.has(name) ?? false
  }
  removeAttribute(name: string) {
    this.attributes?.delete(name)
  }
  setAttribute(name: string, value: string) {
    this.attributes ??= new Map()
    this.attributes.set(name, value)
  }
  getAttribute(name: string) {
    return this.attributes?.get(name) ?? null
  }
  append() {}
}

const input = {
  type: 'document' as const,
  kind: 'page' as const,
  conditions: [{ type: 'condition' as const, name: 'teacher' }],
  editions: [
    { type: 'edition' as const, name: 'student', conditions: [] },
    { type: 'edition' as const, name: 'teacher', conditions: ['teacher'] },
  ],
  defaultEdition: 'student',
  children: [{ type: 'page' as const, body: { html: '<p>Question<span data-segnavia-condition="teacher"> Answer</span></p>' } }],
}

test('an edition refusal keeps its authored document for a corrected edition', async () => {
  const previousHTMLElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
  const previousResizeObserver = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver')
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: TestElement })
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class {
      observe() {}
      disconnect() {}
    },
  })
  const { SegnaviaPrintedPages } = await import('./printed-pages.ts')
  if (previousHTMLElement) Object.defineProperty(globalThis, 'HTMLElement', previousHTMLElement)
  else Reflect.deleteProperty(globalThis, 'HTMLElement')
  if (previousResizeObserver) Object.defineProperty(globalThis, 'ResizeObserver', previousResizeObserver)
  else Reflect.deleteProperty(globalThis, 'ResizeObserver')

  const failures: Error[] = []
  const failure = { setAttribute() {}, dir: '', textContent: '' }
  const element = Object.create(SegnaviaPrintedPages.prototype) as InstanceType<typeof SegnaviaPrintedPages>
  let scheduled = true
  Object.assign(element, {
    generation: 0,
    isConnected: true,
    querySelector: () => failure,
    setAttribute() {},
    dispatchEvent: (event: ErrorEvent) => {
      failures.push(event.error)
      return true
    },
    reloads: {
      cancel: () => (scheduled = false),
      schedule: () => (scheduled = true),
    },
    composeTasks: { cancel() {} },
  })
  Object.defineProperty(element, 'edition', { configurable: true, writable: true, value: 'student' })
  const pageList = { version: 1 as const, pages: [{ first: 'word-1', last: 'word-4' }] }
  element.pageList = pageList
  expect(element.pageList).toEqual(pageList)
  expect(element.pageList).not.toBe(pageList)
  expect(() => {
    Reflect.set(element, 'pageList', { version: 1, pages: [{ first: 'word-1' }] })
  }).toThrow()
  element.document = input
  element.edition = 'missing'

  element.attributeChangedCallback('edition')

  expect(element.document).toBeNull()
  expect(Reflect.get(element, 'editionDocument')).not.toBeNull()
  expect(scheduled).toBeFalse()
  expect(Reflect.get(element, 'generation')).toBe(1)
  expect(failures.at(-1)?.message).toContain('requested edition "missing" is unknown')

  element.edition = 'teacher'
  element.attributeChangedCallback('edition')

  expect(element.document).not.toBeNull()
  expect(JSON.stringify(element.document)).toContain('Answer')
  expect(scheduled).toBeTrue()

  scheduled = false
  element.followLinks = { protocols: ['https:'] }
  expect(scheduled).toBeTrue()
  scheduled = false
  element.followLinks = { protocols: ['mailto:'] }
  expect(scheduled).toBeFalse()
  element.followLinks = undefined
  expect(scheduled).toBeTrue()
})
