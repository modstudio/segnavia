import { expect, test } from 'bun:test'
import { access } from 'node:fs/promises'
import { withVideoAudioAssets } from './video-audio-assets.ts'

const placement = [{ slideIndex: 0, url: 'https://assets.example/voice.wav', startMs: 0 }]
const origins = [{ origin: 'https://assets.example', kinds: ['media'] as const }]

async function missing(file: string): Promise<boolean> {
  return access(file).then(
    () => false,
    () => true,
  )
}

test('narration temp files are removed after success and failure', async () => {
  let successFile = ''
  const options = {
    origins,
    assets: async () => ({ body: new Uint8Array([1, 2, 3]), contentType: 'audio/wav' }),
    signal: new AbortController().signal,
  }
  await withVideoAudioAssets(placement, options, async ([file]) => {
    successFile = file ?? ''
    expect(await missing(successFile)).toBe(false)
  })
  expect(await missing(successFile)).toBe(true)

  let failedFile = ''
  await expect(
    withVideoAudioAssets(placement, options, async ([file]) => {
      failedFile = file ?? ''
      throw new Error('encode failed')
    }),
  ).rejects.toThrow('encode failed')
  expect(await missing(failedFile)).toBe(true)
})

test('an abort while assets answers refuses and removes its temp directory', async () => {
  const controller = new AbortController()
  await expect(
    withVideoAudioAssets(
      placement,
      {
        origins,
        signal: controller.signal,
        assets: async () => {
          controller.abort()
          return { body: new Uint8Array([1]), contentType: 'audio/wav' }
        },
      },
      async () => {
        throw new Error('body must not run')
      },
    ),
  ).rejects.toThrow('aborted')
})

test('an unapproved narration origin refuses before asking assets', async () => {
  let assetCalls = 0
  await expect(
    withVideoAudioAssets(
      placement,
      {
        origins: [{ origin: 'https://other.example', kinds: ['media'] }],
        signal: new AbortController().signal,
        assets: async () => {
          assetCalls++
          return { body: new Uint8Array([1]), contentType: 'audio/wav' }
        },
      },
      async () => undefined,
    ),
  ).rejects.toThrow('slide 1 narration at https://assets.example/voice.wav was refused')
  expect(assetCalls).toBe(0)
})
