import './prosemirror-environment.test-helper.ts'
import { expect, test } from 'bun:test'
import { NodeSelection } from '@tiptap/pm/state'
import { ENGLISH_MARKDOWN_EDITOR_LABELS } from './markdown-editor-labels.ts'
import {
  labelRawInline,
  type RawInlineIndicationDetail,
  RawInlineIndicator,
  selectedRawInlineAtom,
} from './markdown-raw-inline-indication.ts'
import {
  RAW_INLINE_ATTRIBUTE,
  RAW_INLINE_DISPLAY_ATTRIBUTE,
  RAW_INLINE_NAME,
  RAW_INLINE_SOURCE_ATTRIBUTE,
} from './markdown-rich-raw-inline.ts'

const StructuralElement = {
  [Symbol.hasInstance](value: unknown): boolean {
    return value !== null && typeof value === 'object' && 'getAttribute' in value
  },
}

function StructuralShadowRoot(): void {
  return undefined
}

Object.defineProperty(globalThis, 'Element', { configurable: true, value: StructuralElement })
Object.defineProperty(globalThis, 'ShadowRoot', { configurable: true, value: StructuralShadowRoot })

function htmlElement(value: unknown): HTMLElement
function htmlElement(value: unknown): unknown {
  return value
}

function element(value: unknown): Element
function element(value: unknown): unknown {
  return value
}

function nodeSelection(value: unknown): NodeSelection
function nodeSelection(value: unknown): unknown {
  return value
}

function atom(source = '[מוצג][מקור]', display = 'מוצג', parentElement: Element | null = null): HTMLElement {
  const attributes = new Map<string, string>([
    [RAW_INLINE_ATTRIBUTE, ''],
    [RAW_INLINE_SOURCE_ATTRIBUTE, source],
    [RAW_INLINE_DISPLAY_ATTRIBUTE, display],
  ])
  const value = {
    closest: () => value,
    getBoundingClientRect: () => ({ x: 1, y: 2, width: 3, height: 4 }),
    getAttribute: (name: string) => attributes.get(name) ?? null,
    getRootNode: () => value,
    hasAttribute: (name: string) => attributes.has(name),
    parentElement,
    setAttribute: (name: string, content: string) => attributes.set(name, content),
  }
  return htmlElement(value)
}

function directionContext(dir: string): Element {
  const context = { getAttribute: (name: string) => (name === 'dir' ? dir : null), getRootNode: () => context, parentElement: null }
  return element(context)
}

function indicationSources(events: (RawInlineIndicationDetail | null)[]): (string | null)[] {
  return events.map((event) => event?.source ?? null)
}

function indicationWays(events: (RawInlineIndicationDetail | null)[]): (string | null)[] {
  return events.map((event) => event?.via ?? null)
}

test('raw-inline accessibility names the display and isolated source without a title', () => {
  const element = atom()
  labelRawInline(element, ENGLISH_MARKDOWN_EDITOR_LABELS)
  expect(element.hasAttribute('title')).toBeFalse()
  expect(element.getAttribute('role')).toBe('img')
  expect(element.getAttribute('aria-label')).toContain('מוצג')
  expect(element.getAttribute('aria-label')).toContain('[מוצג][מקור]')
  expect(element.getAttribute('aria-label')).toContain('\u2067')
})

test('a neutral source uses the inherited RTL direction in its accessible name', () => {
  const element = atom('&amp;', '&', directionContext('rtl'))
  labelRawInline(element, ENGLISH_MARKDOWN_EDITOR_LABELS)
  expect(element.getAttribute('aria-label')).toContain('\u2067&amp;\u2069')
})

test('pointer indication enters, suppresses an identical state, and leaves', () => {
  const events: (RawInlineIndicationDetail | null)[] = []
  const indicator = new RawInlineIndicator((detail) => {
    events.push(detail)
  })
  const element = atom()
  indicator.pointerEnter(element)
  indicator.pointerEnter(element)
  indicator.pointerLeave(element)
  expect(events).toEqual([{ source: '[מוצג][מקור]', display: 'מוצג', rect: { x: 1, y: 2, width: 3, height: 4 }, via: 'pointer' }, null])
})

test('a raw-inline node selection is found and leaving it clears', () => {
  const element = atom()
  const selection = nodeSelection(Object.create(NodeSelection.prototype))
  Object.defineProperties(selection, {
    from: { value: 5 },
    node: { value: { type: { name: RAW_INLINE_NAME } } },
  })
  const editor = { state: { selection }, view: { nodeDOM: () => element } }
  expect(selectedRawInlineAtom(editor)).toBe(element)
  const events: (RawInlineIndicationDetail | null)[] = []
  const indicator = new RawInlineIndicator((detail) => {
    events.push(detail)
  })
  indicator.selectionSelect(selectedRawInlineAtom(editor))
  indicator.selectionSelect(null)
  expect(indicationWays(events)).toEqual(['selection', null])
})

test('selection indication wins while pointer indication continues to hold', () => {
  const events: (RawInlineIndicationDetail | null)[] = []
  const indicator = new RawInlineIndicator((detail) => {
    events.push(detail)
  })
  const pointer = atom('pointer', 'Pointer')
  const selection = atom('selection', 'Selection')
  indicator.pointerEnter(pointer)
  indicator.selectionSelect(selection)
  indicator.pointerEnter(atom('moved', 'Moved'))
  indicator.selectionSelect(null)
  expect(indicationSources(events)).toEqual(['pointer', 'selection', 'moved'])
  expect(indicationWays(events)).toEqual(['pointer', 'selection', 'pointer'])
})

test('destroying a hovered node view ends its pointer indication', () => {
  const events: (RawInlineIndicationDetail | null)[] = []
  const indicator = new RawInlineIndicator((detail) => {
    events.push(detail)
  })
  const element = atom()
  indicator.pointerEnter(element)
  const view = {
    destroy: () => {
      indicator.pointerLeave(element)
    },
  }
  view.destroy()
  expect(events.at(-1)).toBeNull()
})
