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
  if (!documentHasId(input)) {
    throw new Error("deterministicNewId needs the document's id to build ids from; give the document a non-empty id to clear this refusal")
  }
  const rootId = input.id
  const taken = new Set<string>()
  collectIds(input, taken, new WeakSet())
  const nextByPrefix = new Map<string, number>()
  // The captured ids are a snapshot, so one helper belongs to one input. Each
  // owner has its own sequence while the ids taken across all sequences remain shared.
  return (owner) => {
    const prefix = owner ?? rootId
    let next = nextByPrefix.get(prefix) ?? 1
    let id = `${prefix}-${next++}`
    while (taken.has(id)) id = `${prefix}-${next++}`
    nextByPrefix.set(prefix, next)
    taken.add(id)
    return id
  }
}

export function documentHasId(input: unknown): input is { id: string } {
  return (
    typeof input === 'object' &&
    input !== null &&
    typeof (input as { id?: unknown | undefined }).id === 'string' &&
    Boolean((input as { id?: string | undefined }).id)
  )
}
