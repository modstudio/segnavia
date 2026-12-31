import { type LinkPolicy, type LinkResolver, linkResolver } from '@segnavia/html'

interface FollowedLinks {
  policy: LinkPolicy
  resolve: LinkResolver
}

const followed = new WeakMap<object, FollowedLinks>()

/** The policy an element or controller holds, read once when it was set. */
export function linkResolverFor(owner: object | null): LinkResolver | undefined {
  return owner === null ? undefined : followed.get(owner)?.resolve
}

/**
 * Defines `followLinks`. A frame document depends only on whether links are
 * reported, so `reportingChanged` tells an owner when its frames must be
 * rebuilt; a changed policy applies to the next message without a reload.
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
    set(this: Owner, policy: LinkPolicy | undefined) {
      const previous = followed.get(this)?.policy
      if (Object.is(previous, policy)) return
      if (policy === undefined) followed.delete(this)
      else followed.set(this, { policy, resolve: linkResolver(policy) })
      changed(this, (previous === undefined) !== (policy === undefined))
    },
  })
}
