import { expect, test } from 'bun:test'
import { applyRegionOverflow, embeddedComposerFillFunctions, repeatFill } from './composer-fill.ts'
import { fillTemplateRegions, templateMatches } from './composer-page-dom.ts'
import { embeddedComposerStagingFunctions } from './composer-source-staging.ts'

const stagingGeometry = {
  parents: [
    { name: 'segnavia:recto', textArea: { width: 320, height: 520 } },
    { name: 'segnavia:verso', textArea: { width: 280, height: 480 } },
  ],
}

function stagedFillCss(flowRules?: unknown, templateRules?: unknown): string {
  const fillTemplateHolder = new Function(
    `var fillTemplateRegions=function(){};${embeddedComposerStagingFunctions()};${embeddedComposerFillFunctions()};return fillTemplateHolder`,
  )() as (
    root: ParentNode,
    template: HTMLElement,
    holder: HTMLElement,
    name: string,
    geometry: () => typeof stagingGeometry,
    direction: string,
    lang: string,
  ) => unknown
  const flow = {
    getAttribute: (name: string) =>
      name === 'data-segnavia-parent-rules' && flowRules !== undefined
        ? JSON.stringify(flowRules)
        : name === 'data-page-geometry'
          ? 'book'
          : name === 'dir'
            ? 'ltr'
            : null,
  }
  const clone = {
    style: { cssText: '' },
    removeAttribute: () => {},
    setAttribute: () => {},
    querySelectorAll: () => [],
    remove: () => {},
  }
  const template = {
    cloneNode: () => clone,
    getAttribute: (name: string) =>
      name === 'data-segnavia-parent-rules' && templateRules !== undefined ? JSON.stringify(templateRules) : null,
  }
  const holder = {
    closest: () => flow,
    querySelectorAll: () => [],
  }
  const root = { body: { append: () => {} } }
  fillTemplateHolder(
    root as unknown as ParentNode,
    template as unknown as HTMLElement,
    holder as unknown as HTMLElement,
    'practice',
    () => stagingGeometry,
    'ltr',
    '',
  )
  return clone.style.cssText
}

test('template fill stages holders at their parent-rule areas', () => {
  const css = [
    stagedFillCss([{ parent: 'segnavia:verso' }]),
    stagedFillCss([{ when: { face: 'verso' }, parent: 'segnavia:verso' }, { parent: 'segnavia:recto' }]),
    stagedFillCss([{ parent: 'segnavia:recto' }]),
    stagedFillCss(undefined, [{ parent: 'segnavia:recto' }]),
    stagedFillCss([{ when: { position: 'sectionFirst' }, parent: 'segnavia:recto' }, { parent: 'segnavia:verso' }]),
  ]
  expect(css).toHaveLength(5)
  for (const value of [css[0], css[1], css[4]]) {
    expect(value).toContain('inline-size:280px')
    expect(value).toContain('block-size:480px')
  }
  for (const value of [css[2], css[3]]) {
    expect(value).toContain('inline-size:320px')
    expect(value).toContain('block-size:520px')
  }
})

function fillRegion(options: { min?: string; max?: string; blockSize: (count: number) => number }) {
  const children: {
    remove(): void
    setAttribute(name: string, value: string): void
    getAttribute(name: string): string | null
    cloneNode(): unknown
  }[] = []
  const child = () => {
    const held = {
      remove: () => children.splice(children.indexOf(held), 1),
      setAttribute: () => {},
      getAttribute: (name: string) =>
        name === 'data-fill-min' ? (options.min ?? null) : name === 'data-fill-max' ? (options.max ?? null) : null,
      cloneNode: () => child(),
    }
    return held
  }
  const source = child()
  children.push(source)
  return {
    children,
    region: {
      querySelector: () => source,
      getAttribute: (name: string) => (name === 'data-region' ? 'practice' : null),
      getBoundingClientRect: () => ({ height: options.blockSize(children.length) }),
      append: (copy: (typeof children)[number]) => children.push(copy),
      setAttribute: () => {},
      closest: () => null,
    } as unknown as HTMLElement,
  }
}

test('truncate applies without a preflight profile', () => {
  const children = ['first', 'second', 'third'].map((id) => ({
    id,
    getAttribute: (name: string) => (name === 'data-segnavia-id' ? id : null),
    remove() {
      children.splice(children.indexOf(this), 1)
    },
  }))
  const region = {
    get lastElementChild() {
      return children.at(-1) ?? null
    },
    getAttribute: (name: string) => (name === 'data-overflow' ? 'truncate' : name === 'data-region' ? 'practice' : null),
    closest: () => null,
  } as unknown as HTMLElement

  const outcome = applyRegionOverflow(
    region,
    '4',
    false,
    () => ({ block: children.length > 1 ? 10 : 0 }),
    () => false,
  )
  expect(children.map((child) => child.id)).toEqual(['first'])
  expect(outcome).toEqual({ mode: 'truncate', droppedIds: ['second', 'third'] })
})

test('truncate gives distinct fallback ids to id-less dropped blocks', () => {
  const children = Array.from({ length: 3 }, () => ({
    id: '',
    getAttribute: () => null,
    remove() {
      children.splice(children.indexOf(this), 1)
    },
  }))
  const region = {
    get lastElementChild() {
      return children.at(-1) ?? null
    },
    getAttribute: (name: string) => (name === 'data-overflow' ? 'truncate' : name === 'data-region' ? 'practice' : null),
    closest: () => null,
  } as unknown as HTMLElement

  const outcome = applyRegionOverflow(
    region,
    '4',
    false,
    () => ({ block: children.length > 1 ? 10 : 0 }),
    () => false,
  )
  expect(outcome.droppedIds).toEqual(['region:practice:2', 'region:practice:1'])
})

test('repeat fill refuses a region without a definite block size', () => {
  const fixture = fillRegion({ blockSize: () => 0 })
  expect(() =>
    repeatFill(
      fixture.region,
      0,
      () => ({ block: 0 }),
      () => fixture.children.length * 10,
    ),
  ).toThrow('no definite block size')
})

test('repeat fill refuses when its minimum cannot fit', () => {
  const fixture = fillRegion({ min: '3', max: '3', blockSize: () => 20 })
  expect(() =>
    repeatFill(
      fixture.region,
      20,
      () => ({ block: fixture.children.length > 1 ? 10 : 0 }),
      () => fixture.children.length * 10,
    ),
  ).toThrow('cannot fit its data-fill minimum of 3')
})

test('repeat fill refuses a content-driven block size', () => {
  const fixture = fillRegion({ blockSize: (count) => count * 10 })
  expect(() =>
    repeatFill(
      fixture.region,
      10,
      () => ({ block: 0 }),
      () => fixture.children.length * 10,
    ),
  ).toThrow('indefinite block size')
})

test('repeat fill refuses a child that adds no block extent', () => {
  const fixture = fillRegion({ blockSize: () => 100 })
  expect(() =>
    repeatFill(
      fixture.region,
      100,
      () => ({ block: 0 }),
      () => 10,
    ),
  ).toThrow('cannot make block progress')
  expect(fixture.children).toHaveLength(1)
})

function templateSource(key: string, set: string) {
  const attributes = new Map([
    [key, 'layout'],
    ['data-segnavia-style-set', set],
  ])
  const source = { getAttribute: (name: string) => attributes.get(name) ?? null, querySelectorAll: () => [] }
  return source
}

test('template clones use the holder’s selection before region measurement', () => {
  const holder = templateSource('data-template', 'blue')
  expect(templateMatches(templateSource('data-segnavia-template', 'red'), holder)).toBeFalse()
  expect(templateMatches(templateSource('data-segnavia-template', 'blue'), holder)).toBeTrue()
  const attributes = new Map<string, string>()
  const clone = { setAttribute: (key: string, value: string) => attributes.set(key, value) }
  fillTemplateRegions({ ...clone, querySelectorAll: () => [] }, holder)
  expect(attributes.get('data-segnavia-style-set')).toBe('blue')
})
