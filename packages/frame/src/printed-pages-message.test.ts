import { afterAll, beforeAll, expect, test } from 'bun:test'
import { resolvePreflightProfile } from '@segnavia/format'
import { installFramePoolTestDocument } from './frame-pool.test-helper.ts'
import type { PrintedPaperState } from './printed-pages-dom.ts'
import { handlePrintedPagesMessage } from './printed-pages-message.ts'

let restoreDocument = () => {}
beforeAll(() => {
  restoreDocument = installFramePoolTestDocument()
})
afterAll(() => {
  restoreDocument()
})

function composeFailure(source: MessageEventSource | null, text: string): MessageEvent {
  const event = new MessageEvent('message', { data: { type: 'segnavia:compose-failure', text } })
  Object.defineProperty(event, 'source', { value: source })
  return event
}

function hostRecording(errors: Event[]): HTMLElement {
  const host = document.createElement('div')
  Object.assign(host, {
    dispatchEvent: (event: Event) => {
      errors.push(event)
      return true
    },
  })
  return host
}

test('a current printed paper compose refusal fires an error naming the page', () => {
  const frame = document.createElement('iframe')
  frame.dataset['generation'] = '4'
  const state = { page: 2, slot: document.createElement('div'), pending: frame } satisfies PrintedPaperState
  const errors: Event[] = []
  const refusal =
    'Page 2 names "p5", which the document no longer marks. Restore that mark, preview again and save a new page list, ' +
    'or render without pageList.'

  handlePrintedPagesMessage({
    event: composeFailure(frame.contentWindow, refusal),
    host: hostRecording(errors),
    papers: [state],
    sheets: undefined,
    generation: 4,
    fontFailuresReported: false,
    profile: resolvePreflightProfile(),
  })

  expect(errors).toHaveLength(1)
  expect(errors[0]).toMatchObject({ message: refusal })
})

test('a compose refusal from a frame outside the printed papers is ignored', () => {
  const frame = document.createElement('iframe')
  frame.dataset['generation'] = '4'
  const state = { page: 2, slot: document.createElement('div'), pending: frame } satisfies PrintedPaperState
  const outside = document.createElement('iframe')
  const errors: Event[] = []
  const host = hostRecording(errors)

  handlePrintedPagesMessage({
    event: composeFailure(outside.contentWindow, 'Page 2 names "p5", which the document no longer marks.'),
    host,
    papers: [state],
    sheets: undefined,
    generation: 4,
    fontFailuresReported: false,
    profile: resolvePreflightProfile(),
  })

  expect(errors).toEqual([])
  expect(host.getAttribute('failure')).toBeNull()
})
