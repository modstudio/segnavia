import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Linter } from 'eslint'
import { ESLint } from 'eslint'
import { PACKAGES, type StrictSourceRoot } from '../architecture.ts'
import { strictEslintConfig } from '../eslint.config.ts'
import { countProblems, formatStrictProbeReport, typescriptErrorCodes, typescriptProbeFailed } from './strict-probe-report.ts'

const ROOT = path.resolve(import.meta.dir, '..')

function parseRoot(value: string | undefined): StrictSourceRoot {
  if (value === 'scripts' || value === 'fixtures') return value
  const packageName = value?.startsWith('packages/') ? value.slice('packages/'.length) : undefined
  if (packageName !== undefined && Object.hasOwn(PACKAGES, packageName) && !packageName.includes('/')) {
    return value as StrictSourceRoot
  }
  throw new Error('Usage: bun run strict:probe <packages/name|scripts|fixtures>')
}

export function strictProbeEslintConfig(root: StrictSourceRoot): Linter.Config[] {
  // The probe uses the gate's own strict ESLint config builder.
  return strictEslintConfig([root]) as Linter.Config[]
}

async function eslintProblems(root: StrictSourceRoot): Promise<string[]> {
  const eslint = new ESLint({ cwd: ROOT, overrideConfigFile: true, overrideConfig: strictProbeEslintConfig(root), warnIgnored: false })
  const results = await eslint.lintFiles([`${root}/**/*.{ts,tsx}`])
  return results.flatMap((result) => result.messages.map((message) => message.ruleId ?? 'unattributed'))
}

async function typescriptProblems(root: StrictSourceRoot): Promise<string[]> {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'segnavia-strict-probe-'))
  const configPath = path.join(temporaryDirectory, 'tsconfig.json')
  const config = {
    extends: path.join(ROOT, 'tsconfig.strict.json'),
    compilerOptions: { typeRoots: [path.join(ROOT, 'node_modules/@types')] },
    include: [path.join(ROOT, root)],
  }
  try {
    await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`)
    const tsc = Bun.spawn([path.join(ROOT, 'node_modules/.bin/tsc'), '--pretty', 'false', '-p', configPath], {
      cwd: ROOT,
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [stdout, stderr, exitCode] = await Promise.all([new Response(tsc.stdout).text(), new Response(tsc.stderr).text(), tsc.exited])
    const output = `${stdout}\n${stderr}`
    if (typescriptProbeFailed(output, exitCode)) throw new Error(`tsc probe failed with exit code ${exitCode}:\n${output}`)
    return typescriptErrorCodes(output, path.join(ROOT, root), ROOT)
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true })
  }
}

async function main(): Promise<void> {
  const root = parseRoot(process.argv[2])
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
