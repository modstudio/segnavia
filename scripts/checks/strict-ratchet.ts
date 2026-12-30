import type { StrictSourceRoot } from '../../architecture.ts'
import { parseChangedLines } from './diff-lines.ts'
import { type RatchetChange, type RefusedFinding, ratchetDecision, type StrictFinding } from './ratchet.ts'
import { type ChangedPath, changedDiff, changedPaths, restorePendingSwap, withBaseSwap } from './ratchet-swap.ts'
import { collectStrictFindings, strictRootsForChanges } from './strict-reports.ts'

type FindingCollector = (cwd: string, roots: readonly StrictSourceRoot[], eslintFiles?: readonly string[]) => Promise<StrictFinding[]>

function strictBase(cwd: string, staged: boolean): string {
  if (staged) return 'HEAD'
  const result = Bun.spawnSync(['git', 'merge-base', 'HEAD', 'origin/main'], { cwd, stderr: 'pipe' })
  const mergeBase = result.stdout.toString().trim()
  if (result.exitCode !== 0 || mergeBase === '') throw new Error('Could not find the merge base with origin/main.')
  return mergeBase
}

export function strictChangedPaths(cwd: string, staged: boolean): ChangedPath[] {
  return changedPaths(cwd, strictBase(cwd, staged), staged)
}

function strictFiles(changes: readonly ChangedPath[], side: 'base' | 'head'): string[] {
  const files = changes.flatMap((change) => {
    const file = side === 'base' ? change.basePath : change.headPath
    return file !== undefined && /\.tsx?$/u.test(file) ? [file] : []
  })
  return [...new Set(files)]
}

function ratchetChange(changes: readonly ChangedPath[]): RatchetChange {
  const changed = changes.flatMap((change) => [change.basePath, change.headPath]).filter((file) => file !== undefined)
  const renames = changes.flatMap((change): [string, string][] =>
    change.status === 'renamed' && change.headPath !== undefined && change.basePath !== undefined
      ? [[change.headPath, change.basePath]]
      : [],
  )
  return { changedPaths: new Set(changed), renames: new Map(renames) }
}

function printRatchetRefusal(finding: RefusedFinding): void {
  const previous = finding.reason === 'grew' ? String(finding.previousMeasure) : ''
  const reason =
    finding.reason === 'grew'
      ? ['grew from ', previous, ' to ', String(finding.measure), '; shrink it to ', previous, ' or below'].join('')
      : 'introduced by this change; fix it, or remove the change that caused it'
  console.error(`✗ strict-ratchet  ${finding.path}:${String(finding.line)}: ${finding.rule} ${finding.message} (${reason})`)
}

function printAdvisory(findings: readonly StrictFinding[]): void {
  if (findings.length === 0) return
  console.log('strict-ratchet advisory (does not block): existing findings on modified lines')
  for (const finding of findings) console.log(`  ${finding.path}:${String(finding.line)}: ${finding.rule} ${finding.message}`)
}

export async function checkStrictRatchet(
  cwd: string,
  staged: boolean,
  collect: FindingCollector = collectStrictFindings,
): Promise<boolean> {
  try {
    restorePendingSwap(cwd)
    const base = strictBase(cwd, staged)
    const changes = changedPaths(cwd, base, staged)
    const change = ratchetChange(changes)
    const lines = parseChangedLines(changedDiff(cwd, base, changes))
    const roots = strictRootsForChanges([...change.changedPaths], !staged)
    const head = await collect(cwd, roots, staged ? strictFiles(changes, 'head') : undefined)
    const baseFindings = await withBaseSwap(cwd, base, changes, () =>
      collect(cwd, roots, staged ? strictFiles(changes, 'base') : undefined),
    )
    const { introduced, advisory } = ratchetDecision({ base: baseFindings, head, change, lines })
    printAdvisory(advisory)
    if (introduced.length === 0) {
      console.log(`✓ strict-ratchet (${roots.length.toLocaleString('en-US')} roots)`)
      return true
    }
    for (const finding of introduced) printRatchetRefusal(finding)
    return false
  } catch (error) {
    console.error(`✗ strict-ratchet  could not compare strict findings: ${error instanceof Error ? error.message : String(error)}`)
    console.error('  Fix the reported tool or base error, then run the check again.')
    return false
  }
}
