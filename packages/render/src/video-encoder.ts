import { type ChildProcessWithoutNullStreams, spawn as nodeSpawn } from 'node:child_process'
import { once } from 'node:events'
import { unlink } from 'node:fs/promises'
import { RenderRefusedError } from './errors.ts'

export type VideoSpawn = (command: string, args: readonly string[]) => ChildProcessWithoutNullStreams

const probes = new Map<string, Promise<void>>()

function processFailure(stderr: string): RenderRefusedError {
  return new RenderRefusedError(
    `ffmpeg could not encode the deck video: ${stderr.trim() || 'the encoder exited without an error message'}; use a working ffmpeg with libx264 to clear this refusal.`,
  )
}

function startFailure(ffmpegPath: string, error: unknown): RenderRefusedError {
  return new RenderRefusedError(
    `ffmpeg at ${ffmpegPath} could not start: ${(error as Error).message}; pass a working ffmpegPath to clear this refusal.`,
  )
}

async function closeCode(child: ChildProcessWithoutNullStreams, ffmpegPath: string): Promise<number | null> {
  try {
    const [code] = (await once(child, 'close')) as [number | null]
    return code
  } catch (error) {
    throw startFailure(ffmpegPath, error)
  }
}

async function outputOf(child: ChildProcessWithoutNullStreams, ffmpegPath: string): Promise<{ code: number | null; output: string }> {
  let output = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', (value) => {
    output += value
  })
  child.stderr.on('data', (value) => {
    output += value
  })
  return { code: await closeCode(child, ffmpegPath), output }
}

export function probeVideoEncoder(ffmpegPath: string, spawn: VideoSpawn = nodeSpawn): Promise<void> {
  let probe = probes.get(ffmpegPath)
  if (!probe) {
    probe = (async () => {
      const child = spawn(ffmpegPath, ['-hide_banner', '-encoders'])
      const result = await outputOf(child, ffmpegPath)
      if (result.code !== 0) throw processFailure(result.output)
      if (!/\blibx264\b/.test(result.output)) {
        throw new RenderRefusedError(
          `ffmpeg at ${ffmpegPath} has no libx264 encoder; install an ffmpeg build with libx264 to clear this refusal.`,
        )
      }
    })()
    probes.set(ffmpegPath, probe)
    probe.catch(() => probes.delete(ffmpegPath))
  }
  return probe
}

async function write(child: ChildProcessWithoutNullStreams, bytes: Uint8Array): Promise<void> {
  if (!child.stdin.write(bytes)) await once(child.stdin, 'drain')
}

export async function encodeVideo(
  ffmpegPath: string,
  args: readonly string[],
  outputPath: string,
  produce: (writeFrame: (bytes: Uint8Array) => Promise<void>) => Promise<void>,
  signal?: AbortSignal,
  spawn: VideoSpawn = nodeSpawn,
): Promise<void> {
  await probeVideoEncoder(ffmpegPath, spawn)
  if (signal?.aborted) throw new RenderRefusedError('deckVideo was aborted; pass a signal that has not been aborted to clear this refusal.')
  const child = spawn(ffmpegPath, args)
  let hasClosed = false
  let closeError: unknown
  const closed = closeCode(child, ffmpegPath)
    .catch((error) => {
      closeError = error
      throw error
    })
    .finally(() => {
      hasClosed = true
    })
  closed.catch(() => {})
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (value) => {
    stderr += value
  })
  const aborted = () => child.kill('SIGKILL')
  signal?.addEventListener('abort', aborted, { once: true })
  try {
    await produce(async (bytes) => {
      if (closeError !== undefined) throw closeError
      await write(child, bytes)
    })
    child.stdin.end()
    const code = await closed
    if (signal?.aborted)
      throw new RenderRefusedError('deckVideo was aborted; retry with a signal that remains active to clear this refusal.')
    if (code !== 0) throw processFailure(stderr)
  } catch (error) {
    if (!hasClosed) child.kill('SIGKILL')
    await closed.catch(() => {})
    await unlink(outputPath).catch(() => {})
    throw error
  } finally {
    signal?.removeEventListener('abort', aborted)
  }
}
