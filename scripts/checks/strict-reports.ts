import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ESLint as ESLintRunner } from 'eslint'
import { PACKAGES, type StrictSourceRoot } from '../../architecture.ts'
import { strictEslintConfig } from '../../eslint.config.ts'
import { TYPESCRIPT_DIAGNOSTIC, typescriptProbeFailed } from '../strict-probe-report.ts'
import type { StrictFinding } from './ratchet.ts'
import { strictSourceFileGlobs } from './strict-files.ts'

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

const MEASURE_PATTERNS: Readonly<Record<string, { pattern: RegExp; fileLevel?: true }>> = {
  'max-lines': { pattern: /File has too many lines \((\d+)\)/u, fileLevel: true },
  'max-lines-per-function': { pattern: /has too many lines \((\d+)\)/u },
  complexity: { pattern: /has a complexity of (\d+)/u },
  'max-params': { pattern: /has too many parameters \((\d+)\)/u },
  'max-depth': { pattern: /nested too deeply \((\d+)\)/u },
  'max-len': { pattern: /has a length of (\d+)/u },
  'sonarjs/cognitive-complexity': { pattern: /Cognitive Complexity from (\d+)/u },
}

function measure(rule: string, message: string): number | undefined {
  const value = MEASURE_PATTERNS[rule]?.pattern.exec(message)?.[1]
  return value === undefined ? undefined : Number(value)
}

function symbol(fileLevel: boolean, message: string): string | undefined {
  if (fileLevel) return undefined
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
      const fileLevel = MEASURE_PATTERNS[rule]?.fileLevel === true
      const problemSymbol = symbol(fileLevel, problem.message)
      return {
        path: path.relative(cwd, result.filePath),
        line: problem.line,
        rule,
        message: problem.message,
        ...(problemMeasure === undefined ? {} : { measure: problemMeasure }),
        ...(problemSymbol === undefined ? {} : { symbol: problemSymbol }),
        ...(fileLevel ? { fileLevel: true as const } : {}),
      }
    }),
  )
}

export function parseTypescriptReport(raw: string, root: StrictSourceRoot, cwd: string): StrictFinding[] {
  const rootPath = path.resolve(cwd, root)
  const findings: StrictFinding[] = []
  for (const line of raw.split('\n')) {
    const match = TYPESCRIPT_DIAGNOSTIC.exec(line)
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

export function strictTypesFailed(raw: string, exitCode: number, roots: readonly StrictSourceRoot[], cwd: string): boolean {
  return typescriptProbeFailed(raw, exitCode) || roots.some((root) => parseTypescriptReport(raw, root, cwd).length > 0)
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
  const targets = files === undefined ? strictSourceFileGlobs(roots) : [...files]
  const results = targets.length === 0 ? [] : await eslint.lintFiles(targets)
  const raw = JSON.stringify(results)
  return { raw, findings: parseEslintReport(raw, cwd) }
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
