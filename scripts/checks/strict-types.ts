import type { StrictSourceRoot } from '../../architecture.ts'
import { strictTypesFailed } from './strict-reports.ts'

export async function runStrictTypes(cwd: string, roots: readonly StrictSourceRoot[], env: NodeJS.ProcessEnv): Promise<boolean> {
  const command = ['bunx', 'tsc', '--pretty', 'false', '-p', 'tsconfig.strict.json']
  const proc = Bun.spawn(command, { cwd, stdout: 'pipe', stderr: 'pipe', env })
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
  const raw = [out, err].filter(Boolean).join('\n')
  if (strictTypesFailed(raw, code, roots, cwd)) {
    console.error(`\n✗ strict types\n${raw.trim()}`)
    return false
  }
  console.log('✓ strict types')
  return true
}
