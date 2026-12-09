export interface ProblemCount {
  label: string
  count: number
}

export interface StrictProbeReport {
  root: string
  eslint: readonly ProblemCount[]
  typescript: readonly ProblemCount[]
}

export function countProblems(labels: Iterable<string>): ProblemCount[] {
  const counts = new Map<string, number>()
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
}

export function typescriptErrorCodes(output: string): string[] {
  return [...output.matchAll(/\berror TS(\d+):/g)].map((match) => `TS${match[1]}`)
}

function formatSection(title: string, problems: readonly ProblemCount[]): string[] {
  const total = problems.reduce((sum, problem) => sum + problem.count, 0)
  const rows = problems.length === 0 ? ['  (none)'] : problems.map((problem) => `  ${problem.count.toLocaleString('en-US')}  ${problem.label}`)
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
