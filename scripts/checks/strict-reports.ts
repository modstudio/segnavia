import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ESLint as ESLintRunner } from 'eslint'
import { PACKAGES, type StrictSourceRoot } from '../../architecture.ts'
import { strictEslintConfig } from '../../eslint.config.ts'
import { type RatchetChange, type RefusedFinding, ratchetDecision, type StrictFinding } from './ratchet.ts'
import { type ChangedPath, changedPaths, restorePendingSwap, withBaseSwap } from './ratchet-swap.ts'

export interface StrictReport {
  findings: StrictFinding[]
  raw: string
}

function rootForPath(file: string): StrictSourceRoot | undefined {
  if (file.startsWith('scripts/')) return 'scripts'
  if (file.startsWith('fixtures/')) return 'fixtures'
  const [directory, packageName] = file.split('/')
  if (directory !== 'packages' || packageName === undefined || !Object.hasOwn(PACKAGES, packageName)) return undefined
  return `packages/${packageName}`
}

function packageName(root: StrictSourceRoot): string | undefined {
  return root.startsWith('packages/') ? root.slice('packages/'.length) : undefined
}

export function strictRootsForChanges(files: readonly string[], includeDependents: boolean): StrictSourceRoot[] {
  const roots = new Set(files.map(rootForPath).filter((root) => root !== undefined))
  if (!includeDependents) return [...roots].sort()
  let added = true
  while (added) {
    added = false
    for (const [name, rule] of Object.entries(PACKAGES)) {
      const root: StrictSourceRoot = `packages/${name}`
      if (roots.has(root)) continue
      const dependsOnSelected = [...roots]
        .map(packageName)
        .filter((dependency) => dependency !== undefined)
        .some((dependency) => rule.imports.includes(`@segnavia/${dependency}`))
      if (!dependsOnSelected) continue
      roots.add(root)
      added = true
    }
  }
  return [...roots].sort()
}

interface RawLintMessage {
  line: number
  message: string
  ruleId: string | null
}

interface RawLintResult {
  filePath: string
  messages: RawLintMessage[]
}

function isRawLintMessage(value: unknown): value is RawLintMessage {
  return (
    value !== null &&
    typeof value === 'object' &&
    'line' in value &&
    typeof value.line === 'number' &&
    'message' in value &&
    typeof value.message === 'string' &&
    'ruleId' in value &&
    (typeof value.ruleId === 'string' || value.ruleId === null)
  )
}

function isRawLintResult(value: unknown): value is RawLintResult {
  return (
    value !== null &&
    typeof value === 'object' &&
    'filePath' in value &&
    typeof value.filePath === 'string' &&
    'messages' in value &&
    Array.isArray(value.messages) &&
    value.messages.every(isRawLintMessage)
  )
}

const MEASURE_PATTERNS: Readonly<Record<string, RegExp>> = {
  'max-lines': /File has too many lines \((\d+)\)/u,
  'max-lines-per-function': /has too many lines \((\d+)\)/u,
  complexity: /has a complexity of (\d+)/u,
  'max-params': /has too many parameters \((\d+)\)/u,
  'max-depth': /nested too deeply \((\d+)\)/u,
  'max-len': /has a length of (\d+)/u,
  'sonarjs/cognitive-complexity': /Cognitive Complexity from (\d+)/u,
}

function measure(rule: string, message: string): number | undefined {
  const value = MEASURE_PATTERNS[rule]?.exec(message)?.[1]
  return value === undefined ? undefined : Number(value)
}

function symbol(rule: string, message: string): string | undefined {
  if (rule === 'max-lines') return undefined
  return /(?:Function|Method|Arrow function) ['"]([^'"]+)['"]/u.exec(message)?.[1]
}

export function parseEslintReport(raw: string, cwd: string): StrictFinding[] {
  const parsed: unknown = JSON.parse(raw)
  if (!Array.isArray(parsed) || !parsed.every(isRawLintResult)) throw new Error('ESLint report was not valid ESLint JSON.')
  const results = parsed
  return results.flatMap((result) =>
    result.messages.map((problem) => {
      const rule = problem.ruleId ?? 'eslint'
      const problemMeasure = measure(rule, problem.message)
      const problemSymbol = symbol(rule, problem.message)
      return {
        path: path.relative(cwd, result.filePath),
        line: problem.line,
        rule,
        message: problem.message,
        ...(problemMeasure === undefined ? {} : { measure: problemMeasure }),
        ...(problemSymbol === undefined ? {} : { symbol: problemSymbol }),
      }
    }),
  )
}

const TSC_DIAGNOSTIC = /^(.*)\((\d+),(\d+)\): error TS(\d+): (.*)$/u

export function parseTypescriptReport(raw: string, root: StrictSourceRoot, cwd: string): StrictFinding[] {
  const rootPath = path.resolve(cwd, root)
  const findings: StrictFinding[] = []
  for (const line of raw.split('\n')) {
    const match = TSC_DIAGNOSTIC.exec(line)
    if (!match) continue
    const diagnosticPath = match[1]
    const diagnosticCode = match[4]
    if (diagnosticPath === undefined || diagnosticCode === undefined) continue
    const filePath = path.resolve(cwd, diagnosticPath)
    const relativeToRoot = path.relative(rootPath, filePath)
    if (relativeToRoot.startsWith(`..${path.sep}`) || path.isAbsolute(relativeToRoot)) continue
    findings.push({
      path: path.relative(cwd, filePath),
      line: Number(match[2]),
      rule: `TS${diagnosticCode}`,
      message: match[5] ?? '',
    })
  }
  return findings
}

export function strictReportEslintConfig(roots: readonly StrictSourceRoot[]): ReturnType<typeof strictEslintConfig> {
  return strictEslintConfig(roots)
}

export async function eslintStrictReport(
  cwd: string,
  roots: readonly StrictSourceRoot[],
  files?: readonly string[],
): Promise<StrictReport> {
  const eslint = new ESLintRunner({
    cwd,
    overrideConfigFile: true,
    overrideConfig: strictReportEslintConfig(roots),
    warnIgnored: false,
  })
  const targets = files === undefined ? roots.map((root) => `${root}/**/*.{ts,tsx}`) : [...files]
  const results = targets.length === 0 ? [] : await eslint.lintFiles(targets)
  const raw = JSON.stringify(results)
  return { raw, findings: parseEslintReport(raw, cwd) }
}

function typescriptProbeFailed(output: string, exitCode: number): boolean {
  return /^error TS\d+:/mu.test(output) || (exitCode !== 0 && !/\berror TS\d+:/u.test(output))
}

export async function typescriptStrictReport(cwd: string, root: StrictSourceRoot): Promise<StrictReport> {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'segnavia-strict-report-'))
  const configPath = path.join(temporaryDirectory, 'tsconfig.json')
  const config = {
    extends: path.join(cwd, 'tsconfig.strict.json'),
    compilerOptions: { typeRoots: [path.join(cwd, 'node_modules/@types')] },
    include: [path.join(cwd, root)],
  }
  try {
    await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`)
    const tsc = Bun.spawn([path.join(cwd, 'node_modules/.bin/tsc'), '--pretty', 'false', '-p', configPath], {
      cwd,
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [stdout, stderr, exitCode] = await Promise.all([new Response(tsc.stdout).text(), new Response(tsc.stderr).text(), tsc.exited])
    const raw = [stdout, stderr].filter(Boolean).join('\n')
    if (typescriptProbeFailed(raw, exitCode)) throw new Error(`tsc report failed with exit code ${String(exitCode)}:\n${raw}`)
    return { raw, findings: parseTypescriptReport(raw, root, cwd) }
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true })
  }
}

export async function collectStrictFindings(
  cwd: string,
  roots: readonly StrictSourceRoot[],
  eslintFiles?: readonly string[],
): Promise<StrictFinding[]> {
  if (roots.length === 0) return []
  const [eslint, ...typescript] = await Promise.all([
    eslintStrictReport(cwd, roots, eslintFiles),
    ...roots.map((root) => typescriptStrictReport(cwd, root)),
  ])
  return [...eslint.findings, ...typescript.flatMap((report) => report.findings)]
}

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

export async function checkStrictRatchet(cwd: string, staged: boolean): Promise<boolean> {
  try {
    restorePendingSwap(cwd)
    const base = strictBase(cwd, staged)
    const changes = changedPaths(cwd, base, staged)
    const change = ratchetChange(changes)
    const roots = strictRootsForChanges([...change.changedPaths], !staged)
    const headFiles = staged ? strictFiles(changes, 'head') : undefined
    const baseFiles = staged ? strictFiles(changes, 'base') : undefined
    const head = await collectStrictFindings(cwd, roots, headFiles)
    const baseFindings = await withBaseSwap(cwd, base, changes, () => collectStrictFindings(cwd, roots, baseFiles))
    const refused = ratchetDecision({ base: baseFindings, head, change })
    if (refused.length === 0) {
      console.log(`✓ strict-ratchet (${roots.length.toLocaleString('en-US')} roots)`)
      return true
    }
    for (const finding of refused) printRatchetRefusal(finding)
    return false
  } catch (error) {
    console.error(`✗ strict-ratchet  could not compare strict findings: ${error instanceof Error ? error.message : String(error)}`)
    console.error('  Fix the reported tool or base error, then run the check again.')
    return false
  }
}
