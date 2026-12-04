// Reads quoted and unquoted HTML id values without decoding entities. An encoded
// collision is left for the document's existing duplicate-id refusal to report.
const HTML_ID = /(?:^|[\s<])(?:data-segnavia-id|id)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi

function collectIds(value: unknown, taken: Set<string>, visited: WeakSet<object>): void {
  if (typeof value === 'string') {
    for (const match of value.matchAll(HTML_ID)) {
      const id = match[1] ?? match[2] ?? match[3]
      if (id !== undefined) taken.add(id)
    }
    return
  }
  if (typeof value !== 'object' || value === null || visited.has(value)) return
  visited.add(value)
  for (const [name, child] of Object.entries(value)) {
    if (name === 'id' && typeof child === 'string') taken.add(child)
    collectIds(child, taken, visited)
  }
}

export function deterministicNewId(input: unknown): (owner?: string) => string {
  const rootId = typeof input === 'object' && input !== null ? (input as { id?: unknown }).id : undefined
  if (typeof rootId !== 'string' || !rootId) {
    throw new Error("deterministicNewId needs the document's id to build ids from; give the document a non-empty id to clear this refusal")
  }
  const taken = new Set<string>()
  collectIds(input, taken, new WeakSet())
  let nextRoot = 1
  const nextByOwner = new Map<string, number>()
  // The captured ids are a snapshot, so one helper belongs to one input. Each
  // owner has its own sequence while the ids taken across all sequences remain shared.
  return (owner) => {
    const prefix = owner ?? rootId
    let next = owner === undefined ? nextRoot : (nextByOwner.get(owner) ?? 1)
    let id = `${prefix}-${next++}`
    while (taken.has(id)) id = `${prefix}-${next++}`
    if (owner === undefined) nextRoot = next
    else nextByOwner.set(owner, next)
    taken.add(id)
    return id
  }
}
