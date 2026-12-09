import path from 'node:path'
import { PACKAGES, type StrictSourceRoot } from '../architecture.ts'
import { eslintStrictReport, strictReportEslintConfig, typescriptStrictReport } from './checks/strict-reports.ts'
import { countProblems, formatStrictProbeReport } from './strict-probe-report.ts'

const ROOT = path.resolve(import.meta.dir, '..')

function isPackageRoot(value: string | undefined): value is `packages/${keyof typeof PACKAGES}` {
  if (!value?.startsWith('packages/')) return false
  const packageName = value.slice('packages/'.length)
  return Object.hasOwn(PACKAGES, packageName) && !packageName.includes('/')
}

export function parseRoot(value: string | undefined): StrictSourceRoot {
  if (value === 'scripts' || value === 'fixtures') return value
  if (isPackageRoot(value)) return value
  throw new Error('Usage: bun run strict:probe <packages/name|scripts|fixtures>')
}

export function strictProbeEslintConfig(root: StrictSourceRoot): ReturnType<typeof strictReportEslintConfig> {
  return strictReportEslintConfig([root])
}

async function eslintProblems(root: StrictSourceRoot): Promise<string[]> {
  const report = await eslintStrictReport(ROOT, [root])
  return report.findings.map((finding) => finding.rule)
}

async function typescriptProblems(root: StrictSourceRoot): Promise<string[]> {
  const report = await typescriptStrictReport(ROOT, root)
  return report.findings.map((finding) => finding.rule)
}

async function machineReport(root: StrictSourceRoot, kind: string, files: string[]): Promise<void> {
  if (kind === 'eslint') console.log((await eslintStrictReport(ROOT, [root], files.length === 0 ? undefined : files)).raw)
  else if (kind === 'tsc') process.stdout.write((await typescriptStrictReport(ROOT, root)).raw)
  else throw new Error('Usage: bun run strict:probe <root> --report eslint|tsc [files...]')
}

async function main(): Promise<void> {
  const root = parseRoot(process.argv[2])
  const reportIndex = process.argv.indexOf('--report')
  if (reportIndex >= 0) {
    await machineReport(root, process.argv[reportIndex + 1] ?? '', process.argv.slice(reportIndex + 2))
    return
  }
  const [eslint, typescript] = await Promise.all([eslintProblems(root), typescriptProblems(root)])
  console.log(formatStrictProbeReport({ root, eslint: countProblems(eslint), typescript: countProblems(typescript) }))
}

if (import.meta.main) {
  try {
    await main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
