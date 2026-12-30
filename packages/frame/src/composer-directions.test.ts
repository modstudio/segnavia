import { expect, test } from 'bun:test'
import { embeddedComposerColumnContainerFunctions } from './composer-column-containers.ts'
import { unevenDirectionStacks } from './composer-directions.ts'

test('balances direction stacks only above the declared height ratio', () => {
  expect(unevenDirectionStacks([20, 40, 30], 2)).toBe(false)
  expect(unevenDirectionStacks([20, 41, 30], 2)).toBe(true)
  expect(unevenDirectionStacks([0, 40], 2)).toBe(true)
  expect(unevenDirectionStacks([0, 0], 2)).toBe(false)
})

function isScriptRuntime(value: unknown): value is { runInNewContext(script: string, scope: object): unknown } {
  return typeof value === 'object' && value !== null && 'runInNewContext' in value && typeof value.runInNewContext === 'function'
}

function scriptRuntime() {
  const vm: unknown = process.getBuiltinModule('node:vm')
  if (!isScriptRuntime(vm)) throw new Error('Expected a script runtime')
  return vm
}

function sizingFixture() {
  class Block {
    attributes = new Map<string, string>()
    children: string[] = []
    style = { columnCount: '3', inlineSize: '' }
    hasAttribute(name: string) {
      return this.attributes.has(name)
    }
    getAttribute(name: string) {
      return this.attributes.get(name) ?? null
    }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, value)
    }
    append(item: string) {
      this.children.push(item)
    }
    querySelectorAll() {
      return []
    }
  }
  const stacks = [
    { children: ['do one', 'do two'], getBoundingClientRect: () => ({ height: 41 }) },
    { children: ['thought'], getBoundingClientRect: () => ({ height: 20 }) },
  ]
  const table = {
    ownerDocument: { createElement: () => new Block() },
    querySelectorAll: () => stacks,
    getAttribute: (name: string) => {
      if (name === 'data-segnavia-direction-rules') return 'ruled'
      return name === 'data-segnavia-uneven-limit' ? '2' : '3'
    },
    replaceWith: (block: Block) => {
      flow.children = [block]
    },
  }
  const flow: { children: (Block | typeof table)[]; querySelectorAll: (selector: string) => (typeof table)[] } = {
    children: [table],
    querySelectorAll: (selector) => (selector === 'table[data-segnavia-uneven-limit]' && flow.children.includes(table) ? [table] : []),
  }
  const vm = scriptRuntime()
  const context = { records: [], styles: new WeakMap(), fontsReady: false }
  const size = (fontsReady: boolean) => {
    vm.runInNewContext(`${embeddedComposerColumnContainerFunctions()};prepareFlowColumnContainers(flow, 320, 10, context)`, {
      HTMLElement: Block,
      getComputedStyle: (block: Block) => block.style,
      flow,
      context: { ...context, fontsReady },
    })
  }
  return { size, flow, table }
}

test('sizing balances uneven stacks after fonts settle and retains every item in order', () => {
  const { size, flow, table } = sizingFixture()
  size(false)
  expect(flow.children).toEqual([table])
  size(true)
  const [balanced] = flow.children
  expect(balanced?.getAttribute('data-columns')).toBe('3')
  expect(balanced?.getAttribute('data-segnavia-direction-rules')).toBe('ruled')
  expect(balanced).toMatchObject({
    style: { columnCount: '1', inlineSize: '100px' },
    children: ['do one', 'do two', 'thought'],
  })
})

test('balanced direction rules span both columns only at the opening and closing edges', () => {
  const vm = scriptRuntime()
  const flow = {
    getBoundingClientRect: () => ({ top: 10 }),
    querySelectorAll: () => [{ getBoundingClientRect: () => ({ top: 10, bottom: 310 }) }],
  }
  const getComputedStyle = () => ({
    borderBlockStartWidth: '2px',
    borderBlockStartColor: 'red',
    borderBlockEndWidth: '3px',
    borderBlockEndColor: 'blue',
    paddingBlockEnd: '6px',
  })
  const page = (start: number) => {
    const rules: string[] = []
    const area = {
      ownerDocument: { createElement: () => ({ setAttribute() {}, style: { cssText: '' } }) },
      append: (rule: { style: { cssText: string } }) => rules.push(rule.style.cssText),
    }
    const row = [
      { start, end: start + 60, top: 5, columns: 2 },
      { start: start + 60, end: start + 100, top: 5, columns: 2 },
    ]
    vm.runInNewContext(
      `${embeddedComposerColumnContainerFunctions()};placeBalancedDirectionRules(area,row,flow,{offset:0,width:100,gap:10})`,
      { area, row, flow, getComputedStyle },
    )
    return rules
  }
  const prefix = 'position:absolute;pointer-events:none;inset-inline-start:0px;inline-size:210px;'
  expect(page(0)).toEqual([`${prefix}inset-block-start:5px;block-size:0;border-block-start:2px solid red`])
  expect(page(100)).toEqual([])
  expect(page(200)).toEqual([`${prefix}inset-block-start:71px;block-size:0;border-block-start:3px solid blue`])
})

test('only ruled direction sets share their measured edges across columns', () => {
  const lines = [
    { top: 12, bottom: 22, decorationTop: 0 },
    { top: 22, bottom: 32, decorationBottom: 44 },
  ]
  const measure = (ruled: boolean) => {
    const measured = {}
    const block = {
      getAttribute: () => '2',
      hasAttribute: () => ruled,
    }
    scriptRuntime().runInNewContext(
      `${embeddedComposerColumnContainerFunctions()};measureBlockAuthorColumns(measured,block,{lines,origin:0,records:[]})`,
      { measured, block, lines },
    )
    return measured
  }
  expect(measure(true)).toEqual({ columns: 2, sharedColumnStart: 12, sharedColumnEnd: 12 })
  expect(measure(false)).toEqual({ columns: 2 })
})
