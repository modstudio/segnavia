import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { resolvePreflightProfile } from '@segnavia/format'
import type { LinkPolicy } from '@segnavia/html'
import { dispatchBookFrameReport } from './book-frame-report.ts'
import { MESSAGE, messageFrom } from './bridge.ts'
import { DeckController } from './controller.ts'
import { defineFollowLinksProperty } from './follow-links-property.ts'
import { recordFrameDocument } from './frame-document-record.ts'
import { installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import { followedDetail } from './link-follow.test-helper.ts'
import { dispatchLinkFollow } from './link-follow.ts'
import { handlePageElementMessage } from './page-message-handler.ts'
import { handlePrintedPagesMessage } from './printed-pages-message.ts'
import { handleStageMessage } from './stage-message.ts'

let restoreDocument = () => {}
beforeAll(() => {
  restoreDocument = installFramePoolTestDocument()
})
afterAll(() => {
  restoreDocument()
})

const policy: LinkPolicy = { protocols: ['https:'] }
const ADDRESS = 'https://read.example/next'

class LinkHost extends EventTarget {
  declare followLinks: LinkPolicy | undefined
  events: Event[] = []

  constructor(followLinks?: LinkPolicy) {
    super()
    this.followLinks = followLinks
    this.addEventListener('segnavia-link-follow', (event) => this.events.push(event))
  }

  get details(): unknown[] {
    return this.events.map(followedDetail)
  }
}
defineFollowLinksProperty(LinkHost.prototype, () => {})

const TOKEN = 'f'.repeat(32)

function shownFrame(): HTMLIFrameElement {
  const frame = document.createElement('iframe')
  recordFrameDocument(frame, { documentToken: TOKEN })
  frame.dataset['generation'] = '1'
  frame.dataset['segnaviaBookGeneration'] = '1'
  return frame
}

function messageEvent(source: MessageEventSource | null, data: unknown): MessageEvent {
  const event = new MessageEvent('message', { data })
  Object.defineProperty(event, 'source', { value: source })
  return event
}

const followed = (href: unknown = ADDRESS) => ({ type: MESSAGE.linkFollow, href, token: TOKEN })

function send(host: LinkHost, data: unknown, source?: MessageEventSource | null) {
  const frame = shownFrame()
  return dispatchLinkFollow(host, messageFrom(messageEvent(source === undefined ? frame.contentWindow : source, data), frame))
}

describe('a followed link', () => {
  test('raises one bubbling, composed event with the address the policy judged', () => {
    const host = new LinkHost(policy)
    expect(send(host, followed('HTTPS://Read.example/a b'))).toBe(true)
    expect(host.details).toEqual([{ href: 'https://read.example/a%20b' }])
    expect(host.events[0]).toMatchObject({ bubbles: true, composed: true })
  })

  test.each([
    ['2049 characters', { href: `https://read.example/${'x'.repeat(2049 - 21)}` }],
    ['an extra field', { target: '_top' }],
    ['a number', { href: 7 }],
    ['a refused protocol', { href: 'http://read.example/' }],
    ['a script address', { href: 'javascript:alert(1)' }],
    ['a relative address', { href: '/next' }],
    ['a fragment', { href: '#part' }],
  ])('with %s raises nothing', (_, change) => {
    const host = new LinkHost(policy)
    expect(send(host, { ...followed(), ...change })).toBe(false)
    expect(host.events).toEqual([])
  })

  test('from a frame whose document the library gave no token is no message at all', () => {
    const frame = shownFrame()
    const untokened = { type: MESSAGE.linkFollow, href: ADDRESS }
    recordFrameDocument(frame, { documentToken: undefined })
    expect(messageFrom(messageEvent(frame.contentWindow, untokened), frame)).toBeNull()
    expect(messageFrom(messageEvent(frame.contentWindow, followed()), frame)).toBeNull()
  })

  test('at 2048 characters is still accepted', () => {
    const host = new LinkHost(policy)
    const href = `https://read.example/${'x'.repeat(2048 - 21)}`
    send(host, followed(href))
    expect(host.details).toEqual([{ href }])
  })

  test('from another window raises nothing', () => {
    const host = new LinkHost(policy)
    send(host, followed(), shownFrame().contentWindow)
    expect(host.events).toEqual([])
  })

  test('follows the policy as it is set, changed and cleared', () => {
    const host = new LinkHost()
    host.followLinks = policy
    const message = followed()
    send(host, message)
    host.followLinks = { protocols: ['https:'], origins: ['https://other.example'] }
    send(host, message)
    host.followLinks = undefined
    send(host, message)
    expect(host.details).toEqual([{ href: ADDRESS }])
  })
})

describe('the message handler of', () => {
  test('a page raises the event', () => {
    const frame = shownFrame()
    const host = Object.assign(new LinkHost(policy), {
      loadGeneration: 1,
      documentWrites: 0,
      frameHeight: { contentHeight: 0, hasReport: false, ownsElementHeight: false },
      frameReady: false,
      pageValue: null,
      profileInput: 'default' as const,
      pageRequests: { pending: new Set<never>(), posted: new Set<never>(), ready: new Set<never>() },
      fit() {},
      querySelector: () => frame,
    })
    handlePageElementMessage(host, messageEvent(frame.contentWindow, followed()), {
      composedFrame: undefined,
      resolvedSlots: undefined,
      slotFrame: undefined,
      layoutFrame: undefined,
      loadedDocument: undefined,
      sounds: new Map(),
      documentIsFinal: false,
    })
    expect(host.details).toEqual([{ href: ADDRESS }])
  })

  test('a book raises the event', () => {
    const host = new LinkHost(policy)
    const message = { type: MESSAGE.linkFollow, href: ADDRESS }
    expect(dispatchBookFrameReport(host, message, shownFrame(), 'pages', '1')).toBe(true)
    expect(host.details).toEqual([{ href: ADDRESS }])
  })

  function printedReport(generation: number, data: unknown) {
    const frame = shownFrame()
    const events: Event[] = []
    const host = Object.assign(document.createElement('div'), { dispatchEvent: (raised: Event) => events.push(raised) > 0 })
    defineFollowLinksProperty(host, () => {})
    Reflect.set(host, 'followLinks', policy)
    const pending = shownFrame()
    pending.dataset['generation'] = String(generation)
    handlePrintedPagesMessage({
      event: messageEvent(frame.contentWindow, data),
      host,
      papers: [{ page: 1, slot: document.createElement('div'), shown: frame, pending }],
      sheets: undefined,
      generation,
      fontFailuresReported: false,
      profile: resolvePreflightProfile(),
    })
    return events.map((raised) => [raised.type, followedDetail(raised)])
  }

  test.each([
    ['of the current composition', 1],
    ['a hidden replacement is about to succeed', 2],
  ])('printed pages raises the event from the visible paper %s', (_, generation) => {
    expect(printedReport(generation, followed())).toEqual([['segnavia-link-follow', { href: ADDRESS }]])
  })

  test('printed pages ignores every other report from a superseded paper', () => {
    const failures = [{ font: 'body', family: 'Body', reason: 'unloaded' }]
    const report = { type: MESSAGE.fontFailures, failures, token: TOKEN }
    expect(printedReport(1, report)).toHaveLength(1)
    expect(printedReport(2, report)).toEqual([])
  })

  function stageReport(own: LinkPolicy | undefined, inherited: LinkPolicy | undefined) {
    const events: Event[] = []
    const stage = Object.assign(document.createElement('div'), { dispatchEvent: (raised: Event) => events.push(raised) > 0 })
    const controller = new DeckController({ hash: null, persist: false })
    controller.followLinks = inherited
    defineFollowLinksProperty(stage, () => {})
    Reflect.set(stage, 'followLinks', own)
    const frame = shownFrame()
    handleStageMessage(
      stage,
      { frames: () => [frame], markReady() {}, activeFrame: () => frame, slideIdFor: () => 'slide', contentFor: () => undefined },
      undefined,
      controller,
      () => {},
      () => {},
      messageEvent(frame.contentWindow, followed()),
    )
    return events.map((raised) => [raised.type, followedDetail(raised)])
  }

  test.each([
    ['stage', policy, undefined],
    ['controller', undefined, policy],
  ] as const)('a stage raises the event under the policy of its %s', (_, own, inherited) => {
    expect(stageReport(own, inherited)).toEqual([['segnavia-link-follow', { href: ADDRESS }]])
  })

  test('a stage with its own policy does not use the policy of its controller', () => {
    expect(stageReport({ protocols: ['mailto:'] }, policy)).toEqual([])
  })
})

test('a policy of one-shot iterables is read once and can be forwarded', () => {
  const host = new LinkHost({ protocols: ['https:'].values(), origins: ['https://read.example'].values() })
  expect(host.followLinks).toEqual({ protocols: ['https:'], origins: ['https://read.example'] })
  const forwarded = new LinkHost(host.followLinks)
  expect(forwarded.followLinks).toEqual({ protocols: ['https:'], origins: ['https://read.example'] })
})

test('an unusable policy is refused when it is set', () => {
  expect(() => new LinkHost({ protocols: ['javascript:'] })).toThrow('links.protocols')
})
