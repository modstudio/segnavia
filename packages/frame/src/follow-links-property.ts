import { type LinkPolicy, type LinkResolver, linkResolver } from '@segnavia/html'

interface FollowedLinks {
  /** The value the owner was given, which may hold iterables that can be read only once. */
  given: LinkPolicy
  policy: LinkPolicy
  resolve: LinkResolver
}

const followed = new WeakMap<object, FollowedLinks>()

/** What an element or controller holds for its frames, or else what `fallback` holds. */
export function followedLinksFor(owner: object, fallback: object | null = null): Pick<FollowedLinks, 'resolve'> | undefined {
  return followed.get(owner) ?? (fallback === null ? undefined : followed.get(fallback))
}

/** Whether an owner's frames report followed links. */
export function reportsLinks(owner: object, fallback: object | null = null): boolean {
  return followedLinksFor(owner, fallback) !== undefined
}

function policySnapshot({ protocols, origins, ...rest }: LinkPolicy): LinkPolicy {
  return { ...rest, protocols: [...protocols], ...(origins === undefined ? {} : { origins: [...origins] }) }
}

/**
 * Defines `followLinks`. The policy's iterables are read once, and reading the
 * property returns that copy, so one owner can hand its policy to another.
 *
 * A frame document depends only on whether links are reported.
 * `reportingChanged` tells an owner when its frames must be rebuilt; a changed
 * policy applies to the next message without a reload.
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
        followed.set(this, { given, policy, resolve: linkResolver(policy) })
      }
      changed(this, (held === undefined) !== (given === undefined))
    },
  })
}
