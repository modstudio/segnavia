import { type LinkPolicy, type LinkResolver, linkResolver } from '@segnavia/html'

interface FollowedLinks {
  /** The value the owner was given, which may hold iterables that can be read only once. */
  given: LinkPolicy
  policy: LinkPolicy
  resolve: LinkResolver
  token: string
}

const followed = new WeakMap<object, FollowedLinks>()

/** What an element or controller holds for its frames, or else what `fallback` holds. */
export function followedLinksFor(owner: object, fallback: object | null = null): Pick<FollowedLinks, 'resolve' | 'token'> | undefined {
  return followed.get(owner) ?? (fallback === null ? undefined : followed.get(fallback))
}

/** The token an owner's frames report followed links with, or undefined when they do not report. */
export function linkTokenFor(owner: object, fallback: object | null = null): string | undefined {
  return followedLinksFor(owner, fallback)?.token
}

function newLinkToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function policySnapshot({ protocols, origins, ...rest }: LinkPolicy): LinkPolicy {
  return { ...rest, protocols: [...protocols], ...(origins === undefined ? {} : { origins: [...origins] }) }
}

/**
 * Defines `followLinks`. The policy's iterables are read once, and reading the
 * property returns that copy, so one owner can hand its policy to another.
 *
 * A frame document depends only on whether links are reported and on the
 * token, which lasts until the option is cleared. `reportingChanged` tells an
 * owner when its frames must be rebuilt; a changed policy applies to the next
 * message without a reload.
 */
export function defineFollowLinksProperty<Owner extends object>(
  prototype: Owner,
  changed: (owner: Owner, reportingChanged: boolean) => void,
): void {
  Object.defineProperty(prototype, 'followLinks', {
    configurable: true,
    get(this: Owner): LinkPolicy | undefined {
      return followed.get(this)?.policy
    },
    set(this: Owner, given: LinkPolicy | undefined) {
      const held = followed.get(this)
      if (given === held?.given || given === held?.policy) return
      if (given === undefined) followed.delete(this)
      else {
        const policy = policySnapshot(given)
        followed.set(this, { given, policy, resolve: linkResolver(policy), token: held?.token ?? newLinkToken() })
      }
      changed(this, (held === undefined) !== (given === undefined))
    },
  })
}
