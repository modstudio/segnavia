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
    getAttribute: (name: string) => (name === 'data-segnavia-uneven-limit' ? '2' : '3'),
    replaceWith: (block: Block) => {
      flow.children = [block]
    },
  }
  const flow: { children: (Block | typeof table)[]; querySelectorAll: (selector: string) => (typeof table)[] } = {
    children: [table],
    querySelectorAll: (selector) => (selector === 'table[data-segnavia-uneven-limit]' && flow.children.includes(table) ? [table] : []),
  }
  const vm: unknown = process.getBuiltinModule('node:vm')
  if (!isScriptRuntime(vm)) throw new Error('Expected a script runtime')
  const context = { records: [], styles: new WeakMap(), fontsReady: false }
  const size = (fontsReady: boolean) => {
    vm.runInNewContext(`${embeddedComposerColumnContainerFunctions()};prepareFlowColumnContainers(flow, 320, 10, context)`, {
      HTMLElement: Block,
      getComputedStyle: (block: Block) => block.style,
      flow,
      context: { ...context, fontsReady },
    })
  }
  return { size, flow, table, Block }
}

test('sizing balances uneven stacks after fonts settle and retains every item in order', () => {
  const { size, flow, table, Block } = sizingFixture()
  size(false)
  expect(flow.children).toEqual([table])
  size(true)
  const [balanced] = flow.children
  expect(balanced).toBeInstanceOf(Block)
  expect(balanced?.getAttribute('data-columns')).toBe('3')
  expect(balanced).toMatchObject({
    style: { columnCount: '1', inlineSize: '100px' },
    children: ['do one', 'do two', 'thought'],
  })
})
