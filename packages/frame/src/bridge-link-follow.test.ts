import { describe, expect, test } from 'bun:test'
import { type FrameOptions, frameDocument } from './bridge.ts'

const HTML = 'http://www.w3.org/1999/xhtml'
const SVG = 'http://www.w3.org/2000/svg'
const ADDRESS = 'https://read.example/next'
const TOKEN = 'a1b2c3'
const REPORTING = { documentToken: TOKEN, reportLinks: true }

interface TestNode {
  nodeType: number
  localName: string
  tagName: string
  namespaceURI: string
  children: TestNode[]
  getAttribute(name: string): string | null
  hasAttribute(name: string): boolean
  getRootNode(): { getElementById(id: string): TestNode | null }
}

function node(
  localName: string,
  attributes: Record<string, string> = {},
  options: { svg?: boolean; children?: TestNode[] } = {},
): TestNode {
  const created: TestNode = {
    nodeType: 1,
    localName,
    tagName: options.svg ? localName : localName.toUpperCase(),
    namespaceURI: options.svg ? SVG : HTML,
    children: options.children ?? [],
    getAttribute: (name) => attributes[name] ?? null,
    hasAttribute: (name) => name in attributes,
    getRootNode: () => ({ getElementById: () => null }),
  }
  return created
}

function drawnUse(drawn: TestNode): TestNode {
  const use = node('use', { href: '#drawn' }, { svg: true })
  use.getRootNode = () => ({ getElementById: (id) => (id === 'drawn' ? drawn : null) })
  return use
}

function bridgeOf(html: string): string {
  return /<script nonce="n">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? ''
}

interface ScriptRuntime {
  runInNewContext(script: string, scope: object): unknown
}

function isScriptRuntime(value: unknown): value is ScriptRuntime {
  return typeof value === 'object' && value !== null && 'runInNewContext' in value && typeof value.runInNewContext === 'function'
}

function scriptRuntime(): ScriptRuntime {
  const vm: unknown = process.getBuiltinModule('node:vm')
  if (!isScriptRuntime(vm)) throw new Error('node:vm is unavailable')
  return vm
}

interface Click {
  button?: number
  ctrlKey?: boolean
  metaKey?: boolean
  shiftKey?: boolean
  altKey?: boolean
  defaultPrevented?: boolean
}

/** Runs a frame's bridge against one click, whose path runs from the clicked node outwards. */
function follow(path: TestNode[], click: Click = {}, options: Partial<FrameOptions> = REPORTING) {
  const listeners: ((event: object) => void)[] = []
  const messages: unknown[] = []
  const window = {
    addEventListener: (name: string, listener: (event: object) => void) => {
      if (name === 'click') listeners.push(listener)
    },
  }
  const document = {
    addEventListener: () => {},
    getElementById: () => null,
    getElementsByName: () => [],
    fonts: null,
    images: [],
    readyState: 'loading',
  }
  const script = bridgeOf(frameDocument('<p>x</p>', { scripts: 'refuse', nonce: 'n', reportHeight: false, ...options }))
  scriptRuntime().runInNewContext(script, {
    document,
    parent: { postMessage: (message: unknown) => messages.push(message) },
    window,
    scrollTo: () => {},
    setTimeout: () => 0,
  })
  const event = {
    button: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
    ...click,
    target: {
      closest: (selector: string) =>
        path.find((candidate) => (selector.startsWith('a') ? candidate.localName === 'a' && candidate.hasAttribute('href') : false)) ??
        null,
    },
    composedPath: () => [...path, { nodeType: 9 }, window],
    preventDefault() {
      event.defaultPrevented = true
    },
  }
  for (const listener of listeners) listener(event)
  return { messages, cancelled: event.defaultPrevented }
}

const reported = (href = ADDRESS) => ({ messages: [{ type: 'segnavia:link-follow', href, token: TOKEN }], cancelled: true })

describe('the frame document', () => {
  const build = (options: Partial<FrameOptions>) =>
    frameDocument('<template shadowrootmode="closed"><a href="https://read.example/">x</a></template>', {
      scripts: 'refuse',
      nonce: 'n',
      ...options,
    })

  test('carries no trace of link reporting unless the host asks for it', () => {
    expect(build({})).not.toContain('link-follow')
    expect(build({ documentToken: TOKEN })).not.toContain('link-follow')
    expect(build({ reportLinks: true })).toBe(build({}))
    expect(build(REPORTING)).toContain('link-follow')
  })

  test('is unchanged by a token or link reporting when it runs author scripts', () => {
    expect(build({ scripts: 'sandboxed', ...REPORTING })).toBe(build({ scripts: 'sandboxed' }))
  })

  test('holds the token ahead of everything the author wrote', () => {
    const html = build({ ...REPORTING, title: 'Title' })
    expect(html.indexOf(TOKEN)).toBeGreaterThan(0)
    expect(html.indexOf(TOKEN)).toBeLessThan(html.indexOf('<template'))
    expect(html.split(TOKEN)).toHaveLength(2)
  })

  test('opens a closed shadow root, whose links a click would hide', () => {
    expect(build(REPORTING)).toContain('<template shadowrootmode="open">')
  })
})

describe('a click in a frame that reports links', () => {
  test.each([
    ['plain', {}],
    ['_blank', { target: '_blank' }],
    ['_top', { target: '_top' }],
    ['download', { download: '' }],
  ])('a %s link is cancelled and reported', (_, attributes) => {
    expect(follow([node('a', { href: ADDRESS, ...attributes })])).toEqual(reported())
  })

  test.each([
    ['area', node('area', { href: ADDRESS })],
    ['SVG a', node('a', { href: ADDRESS }, { svg: true })],
    ['SVG a with xlink:href', node('a', { 'xlink:href': ADDRESS }, { svg: true })],
    ['SVG use of a link', drawnUse(node('a', { href: ADDRESS }, { svg: true }))],
  ])('an %s link is cancelled and reported', (_, link) => {
    expect(follow([link])).toEqual(reported())
  })

  test('a child of a link follows the link', () => {
    expect(follow([node('em'), node('span'), node('a', { href: ADDRESS }), node('p')])).toEqual(reported())
  })

  test('a drawn copy that only holds a link stays on the page without a report', () => {
    const cycle = node('g', {}, { svg: true })
    cycle.children.push(drawnUse(cycle), node('a', { href: ADDRESS }, { svg: true }))
    expect(follow([drawnUse(cycle)])).toEqual({ messages: [], cancelled: true })
  })

  test('the address is reported as written, for the host to judge', () => {
    expect(follow([node('a', { href: '../relative' })])).toEqual(reported('../relative'))
  })

  test.each([node('a', { href: '#part', target: '_blank' }), node('area', { href: ' #part' })])('a fragment is left alone', (link) => {
    expect(follow([link])).toEqual({ messages: [], cancelled: false })
  })

  test('a plain fragment link keeps the scroll the bridge gives it', () => {
    const link = node('a', { href: '#part' })
    expect(follow([link])).toEqual(follow([link], {}, {}))
    expect(follow([link]).messages).toEqual([])
  })

  test.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }])(
    'a click with %p keeps its own behavior',
    (click) => {
      expect(follow([node('a', { href: ADDRESS })], click)).toEqual({ messages: [], cancelled: false })
    },
  )

  test('an already cancelled click is not reported', () => {
    expect(follow([node('a', { href: ADDRESS })], { defaultPrevented: true }).messages).toEqual([])
  })

  test('an address over the bound is cancelled and not reported', () => {
    const longest = `https://read.example/${'x'.repeat(2048 - 21)}`
    expect(follow([node('a', { href: longest })])).toEqual(reported(longest))
    expect(follow([node('a', { href: `${longest}x` })])).toEqual({ messages: [], cancelled: true })
  })

  test('nothing is cancelled or reported without the option', () => {
    expect(follow([node('a', { href: ADDRESS })], {}, {})).toEqual({ messages: [], cancelled: false })
  })
})
