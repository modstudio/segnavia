import { expect, test } from 'bun:test'
import { bookPresentationScript, embeddedBookPresentationFunctions } from './book-presentation.ts'
import { buildFrameDocument, type FrameOptions, headingMessage, MESSAGE, messageFrom, selectionMessage } from './bridge.ts'
import { frameReportStatement } from './bridge-post.ts'
import { recordFrameDocument } from './frame-document-record.ts'

const TOKEN = 'a1b2c3'
const REQUEST = 7
const ADDRESS = 'https://read.example/next'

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

type Listener = (event: object) => void

function listeners() {
  const held: [string, Listener][] = []
  return {
    add: (name: string, listener: Listener) => held.push([name, listener]),
    send(name: string, event: object) {
      for (const [heard, listener] of [...held]) if (heard === name) listener(event)
    },
  }
}

const box = { top: 0, bottom: 20, height: 20 }

function element(tagName: string, attributes: Record<string, string>) {
  return {
    nodeType: 1,
    tagName,
    localName: tagName.toLowerCase(),
    namespaceURI: 'http://www.w3.org/1999/xhtml',
    clientWidth: 0,
    clientHeight: 0,
    scrollWidth: 0,
    scrollHeight: 0,
    style: {},
    closest: () => null,
    getAttribute: (name: string) => attributes[name] ?? null,
    hasAttribute: (name: string) => name in attributes,
    getBoundingClientRect: () => box,
    getClientRects: () => [box],
  }
}

/** Runs the scripts of one built document, with `root` as its root attributes, and collects what it posts. */
function runDocument(root: Record<string, string>, options: Partial<FrameOptions> = {}) {
  const messages: object[] = []
  const inWindow = listeners()
  const inDocument = listeners()
  const marked = [element('P', { 'data-slot-overflow': 'name:refuse' })]
  const positioned = [element('P', { 'data-segnavia-position': 'chapter:0' })]
  const document = {
    addEventListener: inDocument.add,
    dispatchEvent: (event: Event) => {
      inDocument.send(event.type, event)
    },
    documentElement: { ...element('HTML', root), setAttribute: () => {} },
    body: { innerText: 'Whole page' },
    fonts: null,
    images: [],
    getAnimations: () => [],
    querySelector: () => null,
    querySelectorAll: (selector: string) =>
      new Map([
        ['[data-slot-overflow]', marked],
        ['[data-segnavia-position]', positioned],
      ]).get(selector) ?? [],
    readyState: 'complete',
  }
  const parent = { postMessage: (message: object) => messages.push(structuredClone(message)) }
  const scope = {
    document,
    parent,
    window: { addEventListener: inWindow.add },
    getSelection: () => 'Phrase',
    scrollTo: () => {},
    scrollY: 0,
    setTimeout: (run: () => void) => {
      run()
    },
    clearTimeout: () => {},
    CustomEvent,
  }
  const built = buildFrameDocument('<p>x</p>', {
    scripts: 'refuse',
    nonce: 'n',
    documentToken: TOKEN,
    reportLinks: true,
    fontFailures: [{ font: 'body', family: 'Body', reason: 'unloaded' }],
    readyAfterAttribute: 'data-done',
    failureAttribute: 'data-failed',
    progressAttribute: 'data-progress',
    ...options,
  })
  const run = (script: string) => scriptRuntime().runInNewContext(script, scope)
  run(/<script nonce="n">([\s\S]*?)<\/script>/.exec(built.html)?.[1] ?? '')
  return { built, messages, run, parent, inWindow, inDocument }
}

function click(tagName: string, attributes: Record<string, string>) {
  const target = element(tagName, attributes)
  return { button: 0, target, composedPath: () => [target], preventDefault: () => {} }
}

/** Every message a document sends, from its own readiness, a reader, its host and its composer script. */
async function sentMessages(options: Partial<FrameOptions> = {}): Promise<object[]> {
  const failed = runDocument({ 'data-failed': 'Too long' }, options)
  const frame = runDocument({ 'data-done': '', 'data-progress': '1/2' }, options)
  frame.inDocument.send('keydown', { key: 'ArrowRight' })
  frame.inWindow.send('click', click('BUTTON', { 'data-segnavia-sound': 'chime' }))
  frame.inWindow.send('click', click('A', { href: ADDRESS }))
  const ask = (data: object) => {
    frame.inWindow.send('message', { source: frame.parent, data })
  }
  ask({ type: MESSAGE.selectionRequest, id: REQUEST })
  ask({ type: MESSAGE.headingRequest, id: REQUEST, heading: 'part' })
  frame.run(`${embeddedBookPresentationFunctions()}\n${bookPresentationScript('document', '', '"data-page"')}`)
  frame.run(frameReportStatement(`{type:'${MESSAGE.preflight}',report:{}}`))
  await Bun.sleep(0)
  return [...failed.messages, ...frame.messages]
}

function read(data: object, documentToken: string | undefined): unknown {
  const frame = { contentWindow: null }
  const event = new MessageEvent('message', { data })
  const found: unknown = Reflect.apply(readFrom, undefined, [event, frame, documentToken])
  return found
}

function readFrom(event: MessageEvent, frame: HTMLIFrameElement, documentToken: string | undefined): object | null {
  recordFrameDocument(frame, { documentToken })
  const top = headingMessage(event, frame, REQUEST)
  return messageFrom(event, frame) ?? selectionMessage(event, frame, REQUEST) ?? (top === undefined ? null : { top })
}

const sent = await sentMessages()
const scripted = await sentMessages({ scripts: 'sandboxed' })

function messageOf(messages: object[], type: string): object {
  const found = messages.find((message) => Reflect.get(message, 'type') === type)
  if (!found) throw new Error(`the document sent no ${type}`)
  return found
}

const SENT_TYPES = [
  MESSAGE.key,
  MESSAGE.height,
  MESSAGE.ready,
  MESSAGE.animation,
  MESSAGE.slotFit,
  MESSAGE.fontFailures,
  MESSAGE.preflight,
  MESSAGE.bookPlace,
  MESSAGE.composeFailure,
  MESSAGE.composeProgress,
  MESSAGE.soundPlay,
  MESSAGE.linkFollow,
  MESSAGE.selection,
  MESSAGE.heading,
]

test.each(SENT_TYPES)('%s is taken only from the document that holds the token', (type) => {
  const own = messageOf(sent, type)
  expect(own).toHaveProperty('token', TOKEN)
  const untokened = Object.fromEntries(Object.entries(own).filter(([field]) => field !== 'token'))
  expect(read(own, TOKEN)).not.toBeNull()
  expect(read(own, TOKEN)).not.toHaveProperty('token')
  expect(read(untokened, TOKEN)).toBeNull()
  expect(read({ ...own, token: 'another' }, TOKEN)).toBeNull()
})

test('a document sends no message without its token', () => {
  expect(new Set<unknown>(sent.map((message): unknown => Reflect.get(message, 'type')))).toEqual(new Set(SENT_TYPES))
  expect(sent.filter((message) => Reflect.get(message, 'token') !== TOKEN)).toEqual([])
})

test.each([MESSAGE.key, MESSAGE.height, MESSAGE.ready, MESSAGE.animation, MESSAGE.slotFit, MESSAGE.soundPlay])(
  'a scripted document sends %s without a token and is heard as before',
  (type) => {
    const own = messageOf(scripted, type)
    expect(own).not.toHaveProperty('token')
    expect(read(own, undefined)).toMatchObject({ type })
  },
)

test('a scripted document and one without a bridge are given no token', () => {
  expect(runDocument({}).built.documentToken).toBe(TOKEN)
  for (const options of [{ scripts: 'sandboxed' as const }, { bridge: false }]) {
    const { built } = runDocument({}, options)
    expect(built).not.toHaveProperty('documentToken')
    expect(built.html).not.toContain(TOKEN)
  }
})

test('a script outside the bridge hands over two reports, and never sees the token', () => {
  const { messages, run } = runDocument({ 'data-failed': 'stopped' })
  messages.length = 0
  run(`var report={type:'${MESSAGE.bookPlace}',key:'chapter:0'};${frameReportStatement('report')}`)
  expect(messages).toEqual([{ type: MESSAGE.bookPlace, key: 'chapter:0', token: TOKEN }])
  expect(run('JSON.stringify(report)')).toBe(JSON.stringify({ type: MESSAGE.bookPlace, key: 'chapter:0' }))
  run(frameReportStatement(`{type:'${MESSAGE.key}',key:'ArrowRight'}`))
  expect(messages).toHaveLength(1)
})
