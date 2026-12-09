import path from 'node:path'

export interface ProblemCount {
  label: string
  count: number
}

export interface StrictProbeReport {
  root: string
  eslint: readonly ProblemCount[]
  typescript: readonly ProblemCount[]
}

export const TYPESCRIPT_DIAGNOSTIC = /^(.*)\((\d+),(\d+)\): error TS(\d+): (.*)$/u

export function countProblems(labels: Iterable<string>): ProblemCount[] {
  const counts = new Map<string, number>()
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
}

export function typescriptErrorCodes(output: string, root: string, cwd: string): string[] {
  const rootPath = path.resolve(cwd, root)
  return output
    .split('\n')
    .map((line) => TYPESCRIPT_DIAGNOSTIC.exec(line))
    .filter((match) => match !== null)
    .filter((match) => {
      const filePath = path.resolve(cwd, match[1] ?? '')
      const relativePath = path.relative(rootPath, filePath)
      return relativePath === '' || (!relativePath.startsWith(`..${path.sep}`) && !path.isAbsolute(relativePath))
    })
    .map((match) => `TS${match[4]}`)
}

export function typescriptProbeFailed(output: string, exitCode: number): boolean {
  return /^error TS\d+:/mu.test(output) || (exitCode !== 0 && !/\berror TS\d+:/u.test(output))
}

function formatSection(title: string, problems: readonly ProblemCount[]): string[] {
  const total = problems.reduce((sum, problem) => sum + problem.count, 0)
  const rows =
    problems.length === 0 ? ['  (none)'] : problems.map((problem) => `  ${problem.count.toLocaleString('en-US')}  ${problem.label}`)
  return [title, ...rows, `  Total: ${total.toLocaleString('en-US')}`]
}

export function formatStrictProbeReport(report: StrictProbeReport): string {
  return [
    `Strict probe: ${report.root}`,
    '',
    ...formatSection('ESLint problems by rule', report.eslint),
    '',
    ...formatSection('TypeScript problems by code', report.typescript),
  ].join('\n')
}
