export interface StepResult {
  output: string
  exitCode: number
}

interface RunStepOptions {
  cwd: string
  env: NodeJS.ProcessEnv
  failed?: (result: StepResult) => boolean
}

export async function runStep(name: string, command: string[], options: RunStepOptions): Promise<boolean> {
  const proc = Bun.spawn(command, { cwd: options.cwd, stdout: 'pipe', stderr: 'pipe', env: options.env })
  const [out, err, exitCode] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
  const result = { output: out + err, exitCode }
  if (options.failed?.(result) ?? exitCode !== 0) {
    // A CI runner can hand the step a non-blocking pipe, where console.error keeps only what fits the
    // 64 KiB pipe buffer; awaiting Bun.write delivers the whole report, failing tests at its end included.
    await Bun.write(Bun.stderr, `\n✗ ${name}\n${result.output.trim()}\n`)
    return false
  }
  console.log(`✓ ${name}`)
  return true
}
