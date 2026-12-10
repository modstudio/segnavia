import './prosemirror-environment.test-helper.ts'
import { describe, expect, test } from 'bun:test'
import { EDITOR_CSS } from './editor-css.ts'

class RecordingElement {
  readonly attributes = new Map<string, string>()
  readonly children: RecordingElement[] = []
  readonly dataset = new Proxy<Record<string, string>>(
    {},
    {
      set: (target, property, value) => {
        target[String(property)] = String(value)
        return true
      },
    },
  )
  readonly style = { cssText: '' }
  checked = false
  contentEditable = ''
  textContent = ''
  type = ''

  readonly localName: string

  constructor(localName: string) {
    this.localName = localName
  }

  addEventListener() {}

  append(...children: RecordingElement[]) {
    this.children.push(...children)
  }

  getAttribute(name: string): string | null {
    if (name.startsWith('data-')) return this.dataset[name.slice(5)] ?? null
    return this.attributes.get(name) ?? null
  }

  removeAttribute(name: string) {
    this.attributes.delete(name)
  }

  setAttribute(name: string, value: unknown) {
    this.attributes.set(name, String(value))
  }

  matches(selector: string): boolean {
    const simple = /^([a-z]+)(?:\[([a-z-]+)(?:="([^"]+)")?\])$/.exec(selector)
    if (!simple) return false
    const [, tag, attribute, expected] = simple
    const actual = attribute ? this.getAttribute(attribute) : null
    return this.localName === tag && actual !== null && (expected === undefined || actual === expected)
  }
}

function taskSelector(declaration: string): string {
  const rule = [...EDITOR_CSS.matchAll(/(?:^|[}\n])\s*([^{}@]+)\{([^{}]+)\}/g)].find((match) => match[2]?.includes(declaration))
  if (!rule?.[1]) throw new Error(`expected a task rule containing ${declaration}`)
  const selector = rule[1].trim()
  const rich = '[part~="rich"] '
  const start = selector.indexOf(rich)
  if (start < 0 || !selector.endsWith(')')) throw new Error(`expected a rich-mode :where() selector for ${declaration}`)
  return selector.slice(start + rich.length, -1)
}

interface TaskNodeView {
  dom: unknown
}

type TaskNodeViewFactory = (properties: Record<string, unknown>) => TaskNodeView

function nodeViewBuilder(value: unknown): () => TaskNodeViewFactory
function nodeViewBuilder(value: unknown): unknown {
  if (typeof value !== 'function') throw new Error('expected TaskItem to provide a node view')
  return value
}

function recordingElement(value: unknown): RecordingElement
function recordingElement(value: unknown): unknown {
  return value
}

function taskListSelectors(selector: string): [string, string] {
  const match = /^([a-z]+):has\(> (.+)\)$/.exec(selector)
  const list = match?.[1]
  const child = match?.[2]
  if (!list || !child) throw new Error('expected the task-list rule to select a list by its direct task-item child')
  return [list, child]
}

function someChildMatches(element: RecordingElement, selector: string): boolean {
  return element.children.some((child) => child.matches(selector))
}

function restoreDocument(descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) Object.defineProperty(globalThis, 'document', descriptor)
  else Reflect.deleteProperty(globalThis, 'document')
}

const selectors = [...EDITOR_CSS.matchAll(/(?:^|[}\n])\s*([^{}@]+)\{/g)]
  .map((match) => (match[1] ?? '').trim())
  .filter(Boolean)
const selectorParts = selectors.flatMap((selector) => selector.split(','))
const colors = EDITOR_CSS.match(/#[0-9a-f]{3,8}\b|rgb\(/gi) ?? []

describe('markdown editor styles', () => {
  test('has a representative set of selectors', () => {
    expect(selectors.length).toBeGreaterThan(5)
  })

  test.each(selectorParts)('keeps selector part %s wholly inside :where()', (part) => {
    expect(part.trim()).toMatch(/^:where\(.*\)$/)
  })

  test.each(selectorParts)('scopes selector part %s to a styled markdown editor', (part) => {
    expect(part).toContain(':host(segnavia-markdown-editor:not([unstyled]))')
  })

  test.each(colors)('uses color literal %s only as a custom-property default', (color) => {
    expect(EDITOR_CSS).toMatch(new RegExp(`var\\(--segnavia-[a-z-]+,${color.replace('(', '\\(')}`))
  })

  test('task selectors match the attributes written by the live task-item node view', async () => {
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
    const document = {
      createElement: (name: string) => new RecordingElement(name),
      documentElement: { style: {} },
    }
    Object.defineProperty(globalThis, 'document', { configurable: true, value: document })
    try {
      const { TaskItem } = await import('@tiptap/extension-list')
      const taskItem = TaskItem.configure({ nested: true })
      const addNodeView = nodeViewBuilder(taskItem.config.addNodeView)
      const nodeView = addNodeView.call(taskItem)({
        node: { attrs: { checked: false }, textContent: 'Pending' },
        HTMLAttributes: { dir: 'auto' },
        editor: {},
      })
      const item = recordingElement(nodeView.dom)
      expect(item.localName).toBe('li')
      expect(item.getAttribute('data-checked')).toBe('false')
      expect(item.getAttribute('data-type')).toBeNull()
      expect(item.matches(taskSelector('grid-template-columns:auto'))).toBe(true)

      const list = new RecordingElement('ul')
      list.append(item)
      const [listName, childSelector] = taskListSelectors(taskSelector('list-style:none'))
      expect(list.localName).toBe(listName)
      expect(someChildMatches(list, childSelector)).toBe(true)
    } finally {
      restoreDocument(previousDocument)
    }
  })
})
