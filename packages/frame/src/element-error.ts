export function dispatchElementError(target: EventTarget, reason: unknown): void {
  const error = reason instanceof Error ? reason : new Error(String(reason))
  target.dispatchEvent(new ErrorEvent('error', { message: error.message, error }))
}

/**
 * Reports a failure of `part` on its `host` while the host still holds it. A host that redraws replaces
 * its parts, and a late failure of a replaced one is not about what the host now shows.
 */
export function reportWhileHeld(host: HTMLElement, part: HTMLElement): (reason: unknown) => void {
  return (reason) => {
    if (host.contains(part)) dispatchElementError(host, reason)
  }
}
