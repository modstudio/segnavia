import { expect, test } from 'bun:test'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { access, writeFile } from 'node:fs/promises'
import { PassThrough } from 'node:stream'
import { encodeVideo, type VideoSpawn } from './video-encoder.ts'

interface FakeChild extends ChildProcessWithoutNullStreams {
  killedByTest: boolean
}

function fakeChild(probe: boolean): FakeChild {
  const child = new EventEmitter() as FakeChild
  child.stdin = new PassThrough()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.killedByTest = false
  child.kill = (() => {
    child.killedByTest = true
    queueMicrotask(() => child.emit('close', null))
    return true
  }) as FakeChild['kill']
  if (probe) {
    queueMicrotask(() => {
      ;(child.stdout as PassThrough).end(' V..... libx264 H.264 encoder\n')
      child.emit('close', 0)
    })
  } else {
    child.stdin.on('finish', () => queueMicrotask(() => child.emit('close', 0)))
  }
  return child
}

test('the encoder probes, receives frames and closes stdin', async () => {
  const calls: string[][] = []
  let encoded: FakeChild | undefined
  const spawn: VideoSpawn = (_command, args) => {
    calls.push([...args])
    const child = fakeChild(args.includes('-encoders'))
    if (!args.includes('-encoders')) encoded = child
    return child
  }
  await encodeVideo('/fake/success', ['-i', 'pipe:0', 'video.mp4'], 'video.mp4', async (write) => write(new Uint8Array([1, 2])), undefined, spawn)
  expect(calls).toEqual([
    ['-hide_banner', '-encoders'],
    ['-i', 'pipe:0', 'video.mp4'],
  ])
  expect(encoded?.stdin.writableEnded).toBe(true)
})

test('abort kills ffmpeg and removes a partial output', async () => {
  const output = `/tmp/segnavia-video-encoder-${crypto.randomUUID()}.mp4`
  await writeFile(output, new Uint8Array([1]))
  const controller = new AbortController()
  let encoded: FakeChild | undefined
  const spawn: VideoSpawn = (_command, args) => {
    const child = fakeChild(args.includes('-encoders'))
    if (!args.includes('-encoders')) encoded = child
    return child
  }
  await expect(
    encodeVideo(
      '/fake/abort',
      ['video.mp4'],
      output,
      async () => {
        controller.abort()
      },
      controller.signal,
      spawn,
    ),
  ).rejects.toThrow('aborted')
  expect(encoded?.killedByTest).toBe(true)
  await expect(access(output)).rejects.toThrow()
})

test('a probe without libx264 names what clears the refusal', async () => {
  const spawn: VideoSpawn = () => {
    const child = fakeChild(false)
    queueMicrotask(() => {
      ;(child.stdout as PassThrough).end(' V..... other encoder\n')
      child.emit('close', 0)
    })
    return child
  }
  await expect(encodeVideo('/fake/no-x264', [], 'video.mp4', async () => {}, undefined, spawn)).rejects.toThrow('libx264')
})
