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

function embeddedFunction(name: string): unknown {
  const vm: unknown = process.getBuiltinModule('node:vm')
  if (!isScriptRuntime(vm)) throw new Error('the test runtime does not provide script evaluation')
  const reader = vm.runInNewContext(`${embeddedComposerTrimBoxFunctions()};${name}`, {
    HTMLElement: InlineBox,
    SVGElement: InlineBox,
  })
  return reader
}

function cloneStyleReader(): CloneStyleReader {
  const reader = embeddedFunction('trimCloneStyle')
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

class SpacerBox extends InlineBox {
  readonly children: SpacerBox[]
  readonly inset: number
  readonly childNodes = []
  readonly declarations = new Map<string, string>()
  parentElement: SpacerBox | undefined

  constructor(children: SpacerBox[] = [], inset = 0, style: Partial<TrimBoxStyle> = {}) {
    super({ ...style, getPropertyPriority: () => '' })
    this.children = children
    this.inset = inset
    Object.assign(this.style, {
      setProperty: (property: string, value: string): void => {
        this.declarations.set(property, value)
        if (property === 'margin') Object.assign(this.style, { marginTop: value, marginBottom: value })
        if (property === 'overflow') this.style.overflow = value
      },
    })
    for (const child of children) child.parentElement = this
  }

  getBoundingClientRect(): { top: number; bottom: number } {
    return { top: this.inset, bottom: 400 - this.inset }
  }
}

type AddSpacers = (
  source: SpacerBox,
  actions: string[],
  kept: { source: SpacerBox; clone: SpacerBox }[],
  reader: (element: SpacerBox, pseudo?: string) => TrimBoxStyle & { content?: string },
) => void

function isAddSpacers(value: unknown): value is AddSpacers {
  return typeof value === 'function'
}

function spacerWriter(): AddSpacers {
  const addSpacers = embeddedFunction('addTrimSpacers')
  if (!isAddSpacers(addSpacers)) throw new Error('the embedded composer did not provide addTrimSpacers')
  return addSpacers
}

test('outer spacers use the inner sized stubs on both edges', () => {
  const addSpacers = spacerWriter()
  const kept = { source: new SpacerBox([], 150), clone: new SpacerBox() }
  const inner = new SpacerBox(
    [new SpacerBox([], 100, { marginTop: '24px' }), kept.source, new SpacerBox([], 100, { marginBottom: '24px' })],
    100,
  )
  const innerClone = new SpacerBox([new SpacerBox(), kept.clone, new SpacerBox()])
  const outer = new SpacerBox([new SpacerBox(), inner, new SpacerBox()])
  const before = new SpacerBox()
  const after = new SpacerBox()
  new SpacerBox([before, innerClone, after])
  const computed = (element: SpacerBox): TrimBoxStyle => ({ ...unstyled, ...element.style })
  addSpacers(inner, ['stub', 'keep', 'stub'], [kept], computed)
  addSpacers(outer, ['stub', 'recurse', 'stub'], [{ source: inner, clone: innerClone }], computed)
  expect(before.declarations.get('block-size')).toBe('100px')
  expect(after.declarations.get('block-size')).toBe('100px')
})

test('spacers subtract the laid out padding and collapsed margin before rounding', () => {
  const kept = { source: new SpacerBox([], 21975.0625, { marginTop: '33.7px' }), clone: new SpacerBox() }
  const source = new SpacerBox([new SpacerBox(), kept.source], 0, { paddingTop: '93.34px' })
  const stub = new SpacerBox()
  new SpacerBox([stub, kept.clone])
  spacerWriter()(source, ['stub', 'keep'], [kept], (element) => ({ ...unstyled, ...element.style }))
  expect(stub.declarations.get('block-size')).toBe('21848.046875px')
})

for (const side of ['Top', 'Bottom'] as const) {
  const order = (children: SpacerBox[]): SpacerBox[] => (side === 'Top' ? children : [...children].reverse())
  const actions = side === 'Top' ? ['stub', 'keep'] : ['keep', 'stub']
  const pseudo = side === 'Top' ? '::before' : '::after'
  const computed = (element: SpacerBox, selector?: string): TrimBoxStyle & { content?: string } => {
    if (selector === pseudo) return { ...unstyled, content: '"label"', marginTop: '5px', marginBottom: '5px' }
    return { ...unstyled, ...element.style }
  }
  test(`a hidden child gets no ${side} spacer`, () => {
    const kept = { source: new SpacerBox([], 20.796875), clone: new SpacerBox() }
    const hidden = new SpacerBox([], 0, { display: 'none' })
    const stub = new SpacerBox()
    const source = new SpacerBox(order([hidden, kept.source]))
    new SpacerBox(order([stub, kept.clone]))
    spacerWriter()(source, actions, [kept], (element) => ({ ...unstyled, ...element.style }))
    expect(stub.declarations.size).toBe(0)
  })

  test(`the ${side} spacer counts only the margin beyond generated content`, () => {
    const kept = { source: new SpacerBox([], 100), clone: new SpacerBox() }
    const omitted = new SpacerBox([], 40, { [`margin${side}`]: '12px' })
    const stub = new SpacerBox()
    const source = new SpacerBox(order([omitted, kept.source]))
    new SpacerBox(order([stub, kept.clone]))
    spacerWriter()(source, actions, [kept], computed)
    expect(stub.declarations.get('block-size')).toBe('67px')
  })
}
