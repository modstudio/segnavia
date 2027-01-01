import { describe, expect, test } from 'bun:test'
import { buildFrameDocument } from './bridge.ts'
import { trustedFrameMessage } from './frame-document-record.ts'
import { writeFrameDocument } from './frame-write.ts'

const html =
  '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="script-src \'none\'; img-src data:"></head></html>'
const built = { html, policy: "script-src 'none'; img-src data:" }
class TestFrame {
  ownerDocument = { baseURI: 'https://frames.example/base/' } as Document
  src = ''
  srcdoc = ''
  contentWindow = null
  private attributes = new Set<string>()
  setAttribute(name: string) {
    this.attributes.add(name)
  }
  removeAttribute(name: string) {
    this.attributes.delete(name)
    if (name === 'srcdoc') this.srcdoc = ''
  }
  hasAttribute(name: string) {
    return this.attributes.has(name)
  }
}
const frame = () => new TestFrame() as unknown as HTMLIFrameElement

/** Which of two documents' messages a frame takes, and whether it takes one with no token. */
function trusted(iframe: HTMLIFrameElement) {
  const takes = (data: object) => trustedFrameMessage(new MessageEvent('message', { data }), iframe) !== null
  return { first: takes({ token: 'first' }), second: takes({ token: 'second' }), none: takes({}) }
}

describe('writeFrameDocument', () => {
  test('writes srcdoc by default', async () => {
    const iframe = frame()
    await writeFrameDocument(iframe, built, 'page')
    expect(iframe.srcdoc).toBe(html)
  })

  test('passes the document and writes a served URL', async () => {
    const iframe = frame()
    let received: unknown
    await writeFrameDocument(iframe, built, 'slide', (document) => {
      received = document
      return '/frames/one'
    })
    expect(received).toEqual({ html, policy: "script-src 'none'; img-src data:", kind: 'slide' })
    expect(iframe.src).toBe('https://frames.example/frames/one')
    expect(iframe.hasAttribute('srcdoc')).toBe(false)
  })

  test('passes every policy applied by the built document', async () => {
    const document = buildFrameDocument('<p>frame</p>', { scripts: 'refuse', nonce: 'n', csp: 'img-src data:' })
    let policy = ''
    await writeFrameDocument(frame(), document, 'page', (served) => {
      policy = served.policy
      return '/frames/policies'
    })
    expect(policy).toContain("script-src 'nonce-n'")
    expect(policy).toEndWith(', img-src data:')
  })

  test('discards a served URL superseded by a newer write', async () => {
    const iframe = frame()
    let resolve!: (url: string) => void
    const first = writeFrameDocument(iframe, built, 'page', () => new Promise((done) => (resolve = done)))
    await writeFrameDocument(iframe, { html: html.replace('data:', 'blob:'), policy: "script-src 'none'; img-src blob:" }, 'page')
    resolve('/frames/stale')
    expect(await first).toBe(false)
    expect(iframe.srcdoc).toContain('blob:')
  })

  test('trusts a served document from the moment its address is set, and the one before it until then', async () => {
    const iframe = frame()
    await writeFrameDocument(iframe, { ...built, documentToken: 'first' }, 'page')
    expect(trusted(iframe)).toEqual({ first: true, second: false, none: false })
    let resolve!: (url: string) => void
    let received = {}
    const pending = writeFrameDocument(iframe, { ...built, documentToken: 'second' }, 'page', (document) => {
      received = document
      return new Promise((done) => (resolve = done))
    })
    await Promise.resolve()
    expect(trusted(iframe)).toEqual({ first: true, second: false, none: false })
    resolve('/frames/second')
    await pending
    expect(trusted(iframe)).toEqual({ first: false, second: true, none: false })
    expect(Object.keys(received).sort()).toEqual(['html', 'kind', 'policy'])
  })

  test('forgets the token when it writes a document without one', async () => {
    const iframe = frame()
    await writeFrameDocument(iframe, { ...built, documentToken: 'first' }, 'page')
    await writeFrameDocument(iframe, built, 'page')
    expect(trusted(iframe).none).toBe(true)
    await writeFrameDocument(iframe, { ...built, documentToken: 'first' }, 'page')
    await writeFrameDocument(iframe, built, 'page', () => '/frames/scripted')
    expect(trusted(iframe).none).toBe(true)
  })

  test.each([
    ['a rejection', () => Promise.reject(new Error('store unavailable'))],
    ['a javascript URL', () => 'javascript:alert(1)'],
    ['a data URL', () => 'data:text/html,no'],
    ['an empty URL', () => '  '],
  ])('refuses %s with the clearing action', async (_, serve) => {
    await expect(writeFrameDocument(frame(), built, 'book', serve)).rejects.toThrow(
      /serveFrame.*make serveFrame resolve to a nonempty HTTP\(S\) URL to clear this refusal|serveFrame rejected.*make serveFrame resolve to an HTTP\(S\) URL/,
    )
  })
})
