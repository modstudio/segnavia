import { expect, test } from 'bun:test'
import { composerScript } from './composer.ts'
import { embeddedComposerStagingFunctions } from './composer-source-staging.ts'
import { stripCloneIds } from './composer-tags.ts'
import { composerWindowPlacementScript } from './composer-window-placement-script.ts'

class CopyElement {
  readonly attributes = new Map<string, string>()
  readonly children: CopyElement[] = []
  readonly style = { cssText: '', marginBlockStart: '' }
  replacement: CopyElement | undefined

  readonly top: number

  constructor(top = 0, id?: string) {
    this.top = top
    if (id !== undefined) this.setAttribute('id', id)
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value)
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name)
  }

  querySelectorAll(selector: string): CopyElement[] {
    const descendants = this.children.flatMap((child) => [child, ...child.querySelectorAll('*')])
    return selector === '[id]' ? descendants.filter((node) => node.getAttribute('id') !== null) : descendants
  }

  cloneNode(deep = false): CopyElement {
    const clone = new CopyElement(this.top)
    for (const [name, value] of this.attributes) clone.setAttribute(name, value)
    if (deep) clone.children.push(...this.children.map((child) => child.cloneNode(true)))
    return clone
  }

  getBoundingClientRect(): { top: number } {
    return { top: this.top }
  }

  replaceWith(element: CopyElement): void {
    this.replacement = element
  }
}

function destinations(root: CopyElement): (string | null)[] {
  return [root, ...root.querySelectorAll('*')].map((node) => node.getAttribute('id'))
}

interface PlacementRuntime {
  restore: () => void
  compose(plan: unknown, series: unknown[]): Promise<unknown>
  assemble: (...args: unknown[]) => CopyElement
}

function isRuntime(value: unknown): value is PlacementRuntime {
  return (
    typeof value === 'object' &&
    value !== null &&
    'compose' in value &&
    typeof value.compose === 'function' &&
    'assemble' in value &&
    typeof value.assemble === 'function'
  )
}

function isScriptRuntime(value: unknown): value is { runInNewContext(source: string, context: object): unknown } {
  return typeof value === 'object' && value !== null && 'runInNewContext' in value && typeof value.runInNewContext === 'function'
}

async function composition(alignNotes: boolean) {
  const block = new CopyElement(10, 'block')
  block.children.push(
    new CopyElement(0, 'before'),
    new CopyElement(15, 'heading'),
    new CopyElement(20, 'anchor'),
    new CopyElement(30, 'after'),
  )
  const flow = new CopyElement()
  flow.children.push(block)
  const galleys = new CopyElement(0, 'galley-root')
  galleys.children.push(flow)
  const pages = { querySelectorAll: () => [] }
  const win = { start: 10, end: 30 }
  let initial = new CopyElement()
  let current = initial
  const view = {
    getAttribute: (name: string) => ({ 'data-start': '10', 'data-end': '30' })[name],
    querySelector: () => current,
  }
  const sourceMeasurements: boolean[] = []
  const document = {
    querySelector: (selector: string) => (selector === '[data-segnavia-galleys]' ? galleys : flow),
    querySelectorAll: () => [view],
    body: { append: () => {}, style: { blockSize: '' } },
    documentElement: { style: { blockSize: '' } },
  }
  const scope = {
    document,
    config: {},
    preflightEntries: [],
    preflightRegions: [],
    fitPreflightEntries: [],
    cFacts: [],
    Element: CopyElement,
    flowOpeningWindows: () => ({}),
    dressPlanPages: async () => {
      initial = assemble(block, win, 0, 0, undefined, true, '0')
      current = initial
      return pages
    },
    reportComposeProgress: () => {},
    applyRegionOverflowTo: () => {},
    settleWindowFirstBlocks: () => {},
    measureInput: () => null,
    alignHeldNotes: () => alignNotes,
    trimmedWindowMismatchBlocks: () => [0],
    originTop: () => 0,
    trimWindowClone: (
      source: CopyElement,
      _win: unknown,
      _index: unknown,
      adapters: { cloneElement: (node: CopyElement, deep: boolean) => CopyElement },
    ) => adapters.cloneElement(source, true),
    pruneAuthorColumnClone: () => {},
    getComputedStyle: () => ({}),
    forcedPageBreak: () => false,
    stripCloneIds,
    blockLines: (source: CopyElement) => {
      sourceMeasurements.push(source.getAttribute('id') === null)
      return [{ top: source.top }]
    },
  }
  const script = composerScript('{}')
  const start = script.indexOf('var compose=async function')
  const end = script.indexOf('\nvar measurementFlows=', start)
  const vm: unknown = process.getBuiltinModule('node:vm')
  if (!isScriptRuntime(vm)) throw new Error('the test runtime does not provide script evaluation')
  const runtime = vm.runInNewContext(
    `${embeddedComposerStagingFunctions()}\n${composerWindowPlacementScript('', 1, 1, 0)}\n${script.slice(start, end)}\n` +
      'alignWindowPhases=function(){};({compose:compose,assemble:assembleWindowBlock,' +
      'restore:function(){measureAfresh({remove:function(){}});}});',
    scope,
  )
  if (!isRuntime(runtime)) throw new Error('the embedded composer did not provide its window placement functions')
  const assemble = runtime.assemble
  return {
    block,
    galleys,
    sourceMeasurements,
    restore: () => {
      runtime.restore()
    },
    run: async () => {
      await runtime.compose({ pages: [] }, [])
      if (!current.replacement) throw new Error('the mismatched window was not replaced')
      return { initial, fallback: current.replacement }
    },
  }
}

test.each([true, false])('late full copies retain only window destinations when note alignment returns %p', async (alignNotes) => {
  const fixture = await composition(alignNotes)
  const sourceIdCount = fixture.galleys.querySelectorAll('[id]').length
  const first = await fixture.run()
  expect(destinations(first.initial)).toEqual(['block', null, 'heading', 'anchor', null])
  expect(destinations(first.fallback)).toEqual(destinations(first.initial))
  expect(fixture.galleys.querySelectorAll('[id]')).toHaveLength(0)
  expect(fixture.galleys.getAttribute('id')).toBe('galley-root')
  expect(fixture.sourceMeasurements.slice(-5)).toEqual([true, true, true, true, true])
  fixture.restore()
  expect(fixture.galleys.querySelectorAll('[id]')).toHaveLength(sourceIdCount)
  const rerun = await fixture.run()
  expect(destinations(rerun.initial)).toEqual(destinations(first.initial))
  expect(destinations(rerun.fallback)).toEqual(destinations(first.initial))
  expect(fixture.galleys.querySelectorAll('[id]')).toHaveLength(0)
  expect(fixture.galleys.getAttribute('id')).toBe('galley-root')
})

test('a recomposition measures through the step that discards the old pages and restores the galley ids', () => {
  expect(composerScript('{}')).toContain('input=measureAfresh(composed);')
})
