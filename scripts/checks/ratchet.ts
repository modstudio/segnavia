export interface StrictFinding {
  path: string
  line: number
  rule: string
  message: string
  measure?: number
  symbol?: string
}

export interface RatchetChange {
  changedPaths: ReadonlySet<string>
  renames: ReadonlyMap<string, string>
}

export type RefusedFinding = StrictFinding & ({ reason: 'introduced' } | { reason: 'grew'; previousMeasure: number })

const FILE_MEASURE_RULE = 'max-lines'

export function normalizedFindingMessage(message: string): string {
  return message.replace(/\d+/gu, '#')
}

function fingerprint(finding: StrictFinding): string {
  return JSON.stringify([finding.path, finding.rule, normalizedFindingMessage(finding.message)])
}

function moveFingerprint(finding: StrictFinding): string {
  return JSON.stringify([finding.rule, normalizedFindingMessage(finding.message)])
}

function remapBaseFinding(finding: StrictFinding, renames: ReadonlyMap<string, string>): StrictFinding {
  for (const [headPath, basePath] of renames) {
    if (finding.path === basePath) return { ...finding, path: headPath }
  }
  return finding
}

interface IndexedFinding {
  finding: StrictFinding
  index: number
}

function groupKey(finding: StrictFinding): string {
  return JSON.stringify([finding.path, finding.rule])
}

function measuredGroups(findings: readonly StrictFinding[]): Map<string, IndexedFinding[]> {
  const groups = new Map<string, IndexedFinding[]>()
  for (const [index, finding] of findings.entries()) {
    if (finding.measure === undefined) continue
    const key = groupKey(finding)
    const group = groups.get(key) ?? []
    group.push({ finding, index })
    groups.set(key, group)
  }
  return groups
}

function findPair(base: IndexedFinding[], head: IndexedFinding, used: Set<number>): IndexedFinding | undefined {
  if (head.finding.symbol !== undefined) {
    const symbolPair = base.find((candidate) => !used.has(candidate.index) && candidate.finding.symbol === head.finding.symbol)
    if (symbolPair) return symbolPair
  }
  return base
    .filter((candidate) => !used.has(candidate.index))
    .sort((left, right) => (right.finding.measure ?? 0) - (left.finding.measure ?? 0))[0]
}

function measuredRefusals(base: readonly StrictFinding[], head: readonly StrictFinding[]): Map<number, RefusedFinding> {
  const refused = new Map<number, RefusedFinding>()
  const baseGroups = measuredGroups(base)
  for (const [key, headGroup] of measuredGroups(head)) {
    const baseGroup = baseGroups.get(key) ?? []
    const used = new Set<number>()
    const orderedHead = [...headGroup].sort((left, right) => (right.finding.measure ?? 0) - (left.finding.measure ?? 0))
    for (const candidate of orderedHead) {
      const pair = findPair(baseGroup, candidate, used)
      if (!pair) {
        refused.set(candidate.index, { ...candidate.finding, reason: 'introduced' })
        continue
      }
      used.add(pair.index)
      const candidateMeasure = candidate.finding.measure
      const pairMeasure = pair.finding.measure
      if (candidateMeasure === undefined || pairMeasure === undefined || candidateMeasure <= pairMeasure) continue
      if (candidateMeasure > pairMeasure) {
        refused.set(candidate.index, {
          ...candidate.finding,
          reason: 'grew',
          previousMeasure: pairMeasure,
        })
      }
    }
  }
  return refused
}

function unmatchedBase(base: readonly StrictFinding[], head: readonly StrictFinding[]): StrictFinding[] {
  const remainingHead = new Map<string, number>()
  for (const finding of head) {
    const key = fingerprint(finding)
    remainingHead.set(key, (remainingHead.get(key) ?? 0) + 1)
  }
  return base.filter((finding) => {
    const key = fingerprint(finding)
    const count = remainingHead.get(key) ?? 0
    if (count === 0) return true
    remainingHead.set(key, count - 1)
    return false
  })
}

function consumeMove(finding: StrictFinding, disappeared: StrictFinding[], change: RatchetChange): boolean {
  if (finding.rule === FILE_MEASURE_RULE || !change.changedPaths.has(finding.path)) return false
  const key = moveFingerprint(finding)
  const index = disappeared.findIndex(
    (candidate) =>
      candidate.path !== finding.path &&
      change.changedPaths.has(candidate.path) &&
      moveFingerprint(candidate) === key &&
      (finding.measure === undefined || (candidate.measure !== undefined && finding.measure <= candidate.measure)),
  )
  if (index < 0) return false
  disappeared.splice(index, 1)
  return true
}

export function ratchetDecision(input: {
  base: readonly StrictFinding[]
  head: readonly StrictFinding[]
  change: RatchetChange
}): RefusedFinding[] {
  const base = input.base.map((finding) => remapBaseFinding(finding, input.change.renames))
  const refused = measuredRefusals(base, input.head)
  const remaining = new Map<string, number>()
  for (const finding of base) {
    if (finding.measure !== undefined) continue
    const key = fingerprint(finding)
    remaining.set(key, (remaining.get(key) ?? 0) + 1)
  }
  for (const [index, finding] of input.head.entries()) {
    if (finding.measure !== undefined) continue
    const key = fingerprint(finding)
    const count = remaining.get(key) ?? 0
    if (count > 0) remaining.set(key, count - 1)
    else refused.set(index, { ...finding, reason: 'introduced' })
  }
  const disappeared = unmatchedBase(base, input.head)
  for (const [index, finding] of refused) {
    if (finding.reason !== 'introduced' || !consumeMove(finding, disappeared, input.change)) continue
    refused.delete(index)
  }
  return input.head.flatMap((_, index) => {
    const finding = refused.get(index)
    return finding ? [finding] : []
  })
}
