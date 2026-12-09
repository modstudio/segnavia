import type { StrictSourceRoot } from '../../architecture.ts'
import { runStep } from './run-step.ts'
import { strictTypesFailed } from './strict-reports.ts'

export async function runStrictTypes(cwd: string, roots: readonly StrictSourceRoot[], env: NodeJS.ProcessEnv): Promise<boolean> {
  const command = ['bunx', 'tsc', '--pretty', 'false', '-p', 'tsconfig.strict.json']
  return runStep('strict types', command, {
    cwd,
    env,
    failed: ({ output, exitCode }) => strictTypesFailed(output, exitCode, roots, cwd),
  })
}
