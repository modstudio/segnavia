import type { ChangedLines, LineNumbers } from './diff-lines.ts'

export interface StrictFinding {
  path: string
  line: number
  rule: string
  message: string
  measure?: number
  symbol?: string
  fileLevel?: true
}

export interface RatchetChange {
  changedPaths: ReadonlySet<string>
  renames: ReadonlyMap<string, string>
}

export type RefusedFinding = StrictFinding & ({ reason: 'introduced' } | { reason: 'grew'; previousMeasure: number })

export interface RatchetDecision {
  introduced: RefusedFinding[]
  /** Existing findings on lines the change modified. They never refuse the change. */
  advisory: StrictFinding[]
}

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

function recordMeasuredPair(refused: Map<number, RefusedFinding>, head: IndexedFinding, base: IndexedFinding): void {
  const headMeasure = head.finding.measure
  const baseMeasure = base.finding.measure
  if (headMeasure === undefined || baseMeasure === undefined || headMeasure <= baseMeasure) return
  refused.set(head.index, { ...head.finding, reason: 'grew', previousMeasure: baseMeasure })
}

function measuredRefusals(base: readonly StrictFinding[], head: readonly StrictFinding[]): Map<number, RefusedFinding> {
  const refused = new Map<number, RefusedFinding>()
  const baseGroups = measuredGroups(base)
  for (const [key, headGroup] of measuredGroups(head)) {
    const baseGroup = baseGroups.get(key) ?? []
    const used = new Set<number>()
    const pairedHead = new Set<number>()
    for (const candidate of headGroup) {
      if (candidate.finding.symbol === undefined) continue
      const pair = baseGroup.find(
        (baseCandidate) => !used.has(baseCandidate.index) && baseCandidate.finding.symbol === candidate.finding.symbol,
      )
      if (!pair) continue
      used.add(pair.index)
      pairedHead.add(candidate.index)
      recordMeasuredPair(refused, candidate, pair)
    }
    const remainingHead = headGroup
      .filter((candidate) => !pairedHead.has(candidate.index))
      .sort((left, right) => (right.finding.measure ?? 0) - (left.finding.measure ?? 0))
    const remainingBase = baseGroup
      .filter((candidate) => !used.has(candidate.index))
      .sort((left, right) => (right.finding.measure ?? 0) - (left.finding.measure ?? 0))
    for (const [offset, candidate] of remainingHead.entries()) {
      const pair = remainingBase[offset]
      if (!pair) {
        refused.set(candidate.index, { ...candidate.finding, reason: 'introduced' })
        continue
      }
      recordMeasuredPair(refused, candidate, pair)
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
  if (finding.fileLevel || !change.changedPaths.has(finding.path)) return false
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

function consumeRewordedUntouchedFinding(finding: StrictFinding, disappeared: StrictFinding[], change: RatchetChange): boolean {
  if (finding.measure !== undefined || finding.fileLevel || change.changedPaths.has(finding.path)) return false
  // An untouched path keeps its lines, so the same rule on the same line is the
  // same finding even when a tool rewords its message. Consume it one-for-one.
  const index = disappeared.findIndex(
    (candidate) =>
      candidate.measure === undefined &&
      !candidate.fileLevel &&
      candidate.path === finding.path &&
      candidate.rule === finding.rule &&
      candidate.line === finding.line,
  )
  if (index < 0) return false
  disappeared.splice(index, 1)
  return true
}

function onLine(lines: LineNumbers, finding: StrictFinding): boolean {
  return !finding.fileLevel && lines.get(finding.path)?.has(finding.line) === true
}

// A finding on an added line is new whatever the base held. A measure is compared by size wherever it sits.
function isNewLineFinding(finding: StrictFinding, lines: ChangedLines): boolean {
  return finding.measure === undefined && onLine(lines.added, finding)
}

function addUnmeasuredRefusals(
  refused: Map<number, RefusedFinding>,
  base: readonly StrictFinding[],
  head: readonly StrictFinding[],
  lines: ChangedLines,
): void {
  const remaining = new Map<string, number>()
  for (const finding of base) {
    if (finding.measure !== undefined) continue
    const key = fingerprint(finding)
    remaining.set(key, (remaining.get(key) ?? 0) + 1)
  }
  for (const [index, finding] of head.entries()) {
    if (finding.measure !== undefined) continue
    const key = fingerprint(finding)
    const count = remaining.get(key) ?? 0
    if (count > 0 && !isNewLineFinding(finding, lines)) remaining.set(key, count - 1)
    else refused.set(index, { ...finding, reason: 'introduced' })
  }
}

export function ratchetDecision(input: {
  base: readonly StrictFinding[]
  head: readonly StrictFinding[]
  change: RatchetChange
  lines: ChangedLines
}): RatchetDecision {
  const base = input.base.map((finding) => remapBaseFinding(finding, input.change.renames))
  const refused = measuredRefusals(base, input.head)
  addUnmeasuredRefusals(refused, base, input.head, input.lines)
  const disappeared = unmatchedBase(
    base,
    input.head.filter((finding) => !isNewLineFinding(finding, input.lines)),
  )
  for (const [index, finding] of refused) {
    if (
      finding.reason !== 'introduced' ||
      isNewLineFinding(finding, input.lines) ||
      (!consumeMove(finding, disappeared, input.change) && !consumeRewordedUntouchedFinding(finding, disappeared, input.change))
    )
      continue
    refused.delete(index)
  }
  return {
    introduced: input.head.flatMap((_, index) => {
      const finding = refused.get(index)
      return finding ? [finding] : []
    }),
    advisory: input.head.filter((finding, index) => !refused.has(index) && onLine(input.lines.modified, finding)),
  }
}
