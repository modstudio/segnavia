import { sentBy } from './document-token.test-helper.ts'

export function toggleTestAttribute(
  element: { hasAttribute(name: string): boolean; setAttribute(name: string, value: string): void; removeAttribute(name: string): void },
  name: string,
  force?: boolean,
): boolean {
  const present = force ?? !element.hasAttribute(name)
  if (present) element.setAttribute(name, '')
  else element.removeAttribute(name)
  return present
}

/** A message event as the document written into `frame` would send it. */
export function sentFrameEvent(frame: { srcdoc: string; contentWindow: object }, message: object): MessageEvent {
  const event = new MessageEvent('message', { data: sentBy(frame.srcdoc, message) })
  Object.defineProperty(event, 'source', { value: frame.contentWindow })
  return event
}
