import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { resolvePreflightProfile } from '@segnavia/format'
import type { LinkPolicy } from '@segnavia/html'
import { dispatchBookFrameReport } from './book-frame-report.ts'
import { MESSAGE, messageFrom } from './bridge.ts'
import { DeckController } from './controller.ts'
import { defineFollowLinksProperty } from './follow-links-property.ts'
import { installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import { followedDetail } from './link-follow.test-helper.ts'
import { dispatchLinkFollow, recordFrameScripts } from './link-follow.ts'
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

function shownFrame(scripts: 'refuse' | 'sandboxed' = 'refuse'): HTMLIFrameElement {
  const frame = document.createElement('iframe')
  frame.dataset['generation'] = '1'
  frame.dataset['segnaviaBookGeneration'] = '1'
  recordFrameScripts(frame, scripts)
  return frame
}

function messageEvent(source: MessageEventSource | null, data: unknown): MessageEvent {
  const event = new MessageEvent('message', { data })
  Object.defineProperty(event, 'source', { value: source })
  return event
}

const followed = (href: unknown = ADDRESS) => ({ type: MESSAGE.linkFollow, href })

function send(host: LinkHost, frame: HTMLIFrameElement, data: unknown, source = frame.contentWindow) {
  return dispatchLinkFollow(host, messageFrom(messageEvent(source, data), frame), frame)
}

describe('a followed link', () => {
  test('raises one bubbling, composed event with the address the policy judged', () => {
    const host = new LinkHost(policy)
    expect(send(host, shownFrame(), followed('HTTPS://Read.example/a b'))).toBe(true)
    expect(host.details).toEqual([{ href: 'https://read.example/a%20b' }])
    expect(host.events[0]).toMatchObject({ bubbles: true, composed: true })
  })

  test.each([
    ['2049 characters', followed(`https://read.example/${'x'.repeat(2049 - 21)}`)],
    ['an extra field', { ...followed(), target: '_top' }],
    ['a number', followed(7)],
    ['no address', { type: MESSAGE.linkFollow }],
    ['a refused protocol', followed('http://read.example/')],
    ['a script address', followed('javascript:alert(1)')],
    ['a relative address', followed('/next')],
    ['a fragment', followed('#part')],
  ])('with %s raises nothing', (_, data) => {
    const host = new LinkHost(policy)
    expect(send(host, shownFrame(), data)).toBe(false)
    expect(host.events).toEqual([])
  })

  test('with an address that is not a string is no message at all', () => {
    const frame = shownFrame()
    const href = { toString: () => ADDRESS }
    expect(messageFrom(messageEvent(frame.contentWindow, followed(href)), frame)).toBeNull()
  })

  test('at 2048 characters is still accepted', () => {
    const host = new LinkHost(policy)
    const href = `https://read.example/${'x'.repeat(2048 - 21)}`
    send(host, shownFrame(), followed(href))
    expect(host.details).toEqual([{ href }])
  })

  test('from another window raises nothing', () => {
    const host = new LinkHost(policy)
    send(host, shownFrame(), followed(), shownFrame().contentWindow)
    expect(host.events).toEqual([])
  })

  test('from a frame that runs author scripts, or that shows no library document, raises nothing', () => {
    const host = new LinkHost(policy)
    send(host, shownFrame('sandboxed'), followed())
    send(host, document.createElement('iframe'), followed())
    const reused = shownFrame()
    recordFrameScripts(reused, 'sandboxed')
    send(host, reused, followed())
    expect(host.events).toEqual([])
  })

  test('follows the policy as it is set, changed and cleared', () => {
    const host = new LinkHost()
    const frame = shownFrame()
    send(host, frame, followed())
    expect(host.details).toEqual([])
    host.followLinks = policy
    send(host, frame, followed())
    host.followLinks = { protocols: ['https:'], origins: ['https://other.example'] }
    send(host, frame, followed())
    host.followLinks = undefined
    send(host, frame, followed())
    expect(host.details).toEqual([{ href: ADDRESS }])
  })
})

describe('the message handler of', () => {
  const event = (frame: HTMLIFrameElement) => messageEvent(frame.contentWindow, followed())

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
    handlePageElementMessage(host, event(frame), {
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
    const frame = shownFrame()
    expect(dispatchBookFrameReport(host, { type: MESSAGE.linkFollow, href: ADDRESS }, frame, 'pages', '1')).toBe(true)
    expect(host.details).toEqual([{ href: ADDRESS }])
  })

  test('printed pages raises the event', () => {
    const host = Object.assign(document.createElement('div'), new LinkHost(policy))
    const events: Event[] = []
    defineFollowLinksProperty(host, () => {})
    Reflect.set(host, 'followLinks', policy)
    Object.assign(host, { dispatchEvent: (raised: Event) => events.push(raised) > 0 })
    const frame = shownFrame()
    handlePrintedPagesMessage({
      event: event(frame),
      host,
      papers: [{ page: 1, slot: document.createElement('div'), shown: frame }],
      sheets: undefined,
      generation: 1,
      fontFailuresReported: false,
      profile: resolvePreflightProfile(),
    })
    expect(events.map((raised) => [raised.type, followedDetail(raised)])).toEqual([['segnavia-link-follow', { href: ADDRESS }]])
  })

  function stageReport(frames: HTMLIFrameElement[], sender: HTMLIFrameElement, own?: LinkPolicy, inherited?: LinkPolicy) {
    const events: Event[] = []
    const stage = Object.assign(document.createElement('div'), { dispatchEvent: (raised: Event) => events.push(raised) > 0 })
    const controller = new DeckController({ hash: null, persist: false })
    controller.followLinks = inherited
    defineFollowLinksProperty(stage, () => {})
    Reflect.set(stage, 'followLinks', own)
    handleStageMessage(
      stage,
      { frames: () => frames, markReady() {}, activeFrame: () => sender, slideIdFor: () => 'slide', contentFor: () => undefined },
      undefined,
      controller,
      () => {},
      () => {},
      event(sender),
    )
    return events.map((raised) => [raised.type, followedDetail(raised)])
  }

  test.each([
    ['stage', policy, undefined],
    ['controller', undefined, policy],
  ])('a stage raises the event under the policy of its %s', (_, own, inherited) => {
    const frame = shownFrame()
    expect(stageReport([frame], frame, own, inherited)).toEqual([['segnavia-link-follow', { href: ADDRESS }]])
  })

  test('a stage judges the frame that sent the message, not its neighbor', () => {
    const refused = shownFrame()
    const scripted = shownFrame('sandboxed')
    expect(stageReport([refused, scripted], scripted, policy)).toEqual([])
    expect(stageReport([scripted, refused], refused, policy)).toEqual([['segnavia-link-follow', { href: ADDRESS }]])
  })
})

test('an unusable policy is refused when it is set', () => {
  expect(() => new LinkHost({ protocols: ['javascript:'] })).toThrow('links.protocols')
})
