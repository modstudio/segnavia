import { expect, test } from 'bun:test'
import {
  collapsedTrimMargin,
  embeddedComposerTrimBoxFunctions,
  type TrimBox,
  type TrimBoxStyle,
  trimBlockContainer,
} from './composer-window-trim-boxes.ts'

interface Box extends TrimBox<Box> {
  readonly style: Partial<TrimBoxStyle>
}

const unstyled: TrimBoxStyle = {
  display: 'block',
  cssFloat: 'none',
  position: 'static',
  overflow: 'visible',
  marginTop: '0px',
  marginBottom: '0px',
  paddingTop: '0px',
  paddingBottom: '0px',
  borderTopWidth: '0px',
  borderBottomWidth: '0px',
}

const styleFor = (element: Box): TrimBoxStyle => ({ ...unstyled, ...element.style })

const box = (style: Partial<TrimBoxStyle>, children: Box[] = [], text = ''): Box => ({
  style,
  children,
  childNodes: text ? [{ nodeType: 3, textContent: text }] : [],
})

test('a margin collapses through the unseparated first blocks under it', () => {
  const quote = box({ marginTop: '16px' }, [], 'text')
  const wrapper = box({ marginTop: '10px' }, [box({ marginTop: '4px' }, [quote])])
  expect(collapsedTrimMargin(wrapper, 'Top', styleFor)).toBe(16)
})

test('padding and a skipped float stop or pass the collapse', () => {
  const inner = box({ marginTop: '16px' }, [], 'text')
  expect(collapsedTrimMargin(box({ marginTop: '10px', paddingTop: '1px' }, [inner]), 'Top', styleFor)).toBe(10)
  const floated = box({ marginTop: '40px', cssFloat: 'left' }, [], 'text')
  expect(collapsedTrimMargin(box({ marginTop: '2px' }, [floated, inner]), 'Top', styleFor)).toBe(16)
})

test('text or an inline box beside the blocks makes the container one whole', () => {
  const block = box({}, [], 'text')
  expect(trimBlockContainer(box({}, [block]), styleFor)).toBe(true)
  expect(trimBlockContainer(box({}, [block], 'loose words'), styleFor)).toBe(false)
  expect(trimBlockContainer(box({}, [block, box({ display: 'inline' })]), styleFor)).toBe(false)
  expect(trimBlockContainer(box({}, [], 'a paragraph'), styleFor)).toBe(false)
})

// Source and clone have the same child indexes, including the empty trim stubs.
const cloneStyleFor = (source: Box, clone?: Box): TrimBoxStyle => ({ ...styleFor(source), ...clone?.style })

for (const side of ['Top', 'Bottom'] as const) {
  const order = (children: Box[]): Box[] => (side === 'Top' ? children : [...children].reverse())
  for (const margin of [24, -12]) {
    test(`${side} collapse uses the clone's sized stub instead of the source margin ${String(margin)}`, () => {
      const edge = box({ [`margin${side}`]: `${String(margin)}px` }, [], 'outside the window')
      const source = box({}, [box({}, [edge])])
      const stub = box({ display: 'block', overflow: 'hidden', marginTop: '0px', marginBottom: '0px' })
      const clone = box({}, [box({}, [stub])])
      expect(collapsedTrimMargin(source, side, cloneStyleFor, clone)).toBe(0)
      expect(collapsedTrimMargin(source, side, styleFor)).toBe(margin)
    })
  }

  test(`${side} collapse skips hidden stubs and includes kept positive and negative margins at any depth`, () => {
    const hidden = box({ [`margin${side}`]: '80px' }, [], 'removed')
    const kept = box({ [`margin${side}`]: '-7px' }, [], 'kept')
    const children = order([hidden, kept])
    const source = box({ [`margin${side}`]: '18px' }, [box({}, children)])
    const stub = box({ display: 'none' })
    const clone = box({}, [box({}, order([stub, box({})]))])
    expect(collapsedTrimMargin(source, side, cloneStyleFor, clone)).toBe(11)
  })
}

class InlineBox {
  readonly style: Partial<TrimBoxStyle> & { getPropertyPriority(property: string): string }

  constructor(style: InlineBox['style']) {
    this.style = style
  }
}

type CloneStyleReader = (source: InlineBox, clone: InlineBox, reader: () => TrimBoxStyle) => TrimBoxStyle

function isCloneStyleReader(value: unknown): value is CloneStyleReader {
  return typeof value === 'function'
}

function isScriptRuntime(value: unknown): value is { runInNewContext(script: string, scope: object): unknown } {
  return typeof value === 'object' && value !== null && 'runInNewContext' in value && typeof value.runInNewContext === 'function'
}

function cloneStyleReader(): CloneStyleReader {
  const vm: unknown = process.getBuiltinModule('node:vm')
  if (!isScriptRuntime(vm)) throw new Error('the test runtime does not provide script evaluation')
  const reader = vm.runInNewContext(`${embeddedComposerTrimBoxFunctions()};trimCloneStyle`, {
    HTMLElement: InlineBox,
    SVGElement: InlineBox,
  })
  if (!isCloneStyleReader(reader)) throw new Error('the embedded composer did not provide its clone style reader')
  return reader
}

test('the clone adapter retains resolved author values and recognizes stub priority overrides', () => {
  const readStyle = cloneStyleReader()
  const authored = { marginTop: '1.5em', marginBottom: '0px', getPropertyPriority: () => '' }
  const source = new InlineBox(authored)
  const kept = new InlineBox({ ...authored })
  const computed = (): TrimBoxStyle => ({ ...unstyled, marginTop: '24px', marginBottom: '18px' })
  expect(readStyle(source, kept, computed).marginTop).toBe('24px')
  expect(readStyle(source, kept, computed).marginBottom).toBe('18px')
  const stub = new InlineBox({ ...authored, marginTop: '0px', getPropertyPriority: () => 'important' })
  expect(readStyle(source, stub, computed).marginTop).toBe('0px')
  expect(readStyle(source, stub, computed).marginBottom).toBe('0px')
})
