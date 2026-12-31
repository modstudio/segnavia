import { defineFollowLinksProperty } from './follow-links-property.ts'
import { MESSAGE } from './frame-message-types.ts'
import { dispatchLinkFollow } from './link-follow.ts'

/** Whether a host that follows https links would believe a report from this frame. */
export function believesLinkReport(frame: HTMLIFrameElement | null | undefined): boolean {
  const host = new EventTarget()
  defineFollowLinksProperty(host, () => {})
  Reflect.set(host, 'followLinks', { protocols: ['https:'] })
  return dispatchLinkFollow(host, { type: MESSAGE.linkFollow, href: 'https://read.example/' }, frame)
}

/** An element of a class whose constructor and field initializers have not run. */
export function unconstructed<Element extends object>(prototype: Element): Element {
  const element: unknown = Object.create(prototype)
  if (!inherits(element, prototype)) throw new Error('Object.create returned another prototype')
  return element
}

function inherits<Element extends object>(value: unknown, prototype: Element): value is Element {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === prototype
}

/** Calls a method a class keeps private, without widening its type. */
export function invoke(target: object, name: string, ...args: unknown[]): unknown {
  const method: unknown = Reflect.get(target, name)
  if (typeof method !== 'function') throw new Error(`${name} is not a method`)
  return Reflect.apply(method, target, args)
}

export function followedDetail(event: Event): unknown {
  return Reflect.get(event, 'detail')
}

/** The frame a private method returned. */
export function frameFrom(value: unknown): HTMLIFrameElement {
  if (!isFrame(value)) throw new Error('the method returned no frame')
  return value
}

function isFrame(value: unknown): value is HTMLIFrameElement {
  return typeof value === 'object' && value !== null && 'srcdoc' in value && 'contentWindow' in value
}
