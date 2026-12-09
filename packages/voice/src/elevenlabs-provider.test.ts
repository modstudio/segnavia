import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { installFetch, jsonRecord, rejection, stringField } from './fetch.test-helper.ts'
import { elevenLabsProvider, narrate, type VoiceProvider } from './index.ts'

const alignmentReply = (characters: string[]): Response =>
  Response.json({
    audio_base64: Buffer.from('mp3').toString('base64'),
    alignment: {
      characters,
      character_start_times_seconds: characters.map((_, index) => index * 0.1),
      character_end_times_seconds: characters.map((_, index) => index * 0.1 + 0.08),
    },
  })

function cachedTimings(directory: string): string {
  const timings = readdirSync(directory).find((name) => name.endsWith('.json'))
  if (timings === undefined) throw new Error('Expected narration timings in the cache.')
  return path.join(directory, timings)
}

describe('ElevenLabs provider', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  test('sends the key at use time and folds the documented alignment into words', async () => {
    const requests: unknown[] = []
    let reads = 0
    installFetch((url, init) => {
      requests.push({ url, key: new Headers(init.headers).get('xi-api-key'), body: jsonRecord(init) })
      return alignmentReply(Array.from('Hi there'))
    })
    const provider = elevenLabsProvider({
      voice: 'v1',
      apiKey: () => {
        reads++
        return 'secret'
      },
    })
    expect(reads).toBe(0)
    const speech = await provider.synthesize('Hi there')
    expect(reads).toBe(1)
    expect(requests).toEqual([
      {
        url: 'https://api.elevenlabs.io/v1/text-to-speech/v1/with-timestamps',
        key: 'secret',
        body: { text: 'Hi there', model_id: 'eleven_multilingual_v2' },
      },
    ])
    expect(speech.words.map((word) => word.text)).toEqual(['Hi', 'there'])
    expect(speech.audio?.extension).toBe('mp3')
  })

  test('sends exactly the per-synthesis voice settings', async () => {
    let body: Record<string, unknown> = {}
    installFetch((_url, init) => {
      body = jsonRecord(init)
      return alignmentReply(['word'])
    })
    await elevenLabsProvider({ voice: 'v', apiKey: () => 'k' }).synthesize('word', undefined, {
      voiceSettings: { stability: 0.4, similarity_boost: 0.8, style: 0.2, speed: 1.1, use_speaker_boost: true },
    })
    expect(body).toEqual({
      text: 'word',
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.2, speed: 1.1, use_speaker_boost: true },
    })
  })

  test('passes the per-synthesis abort signal to fetch', async () => {
    const controller = new AbortController()
    let signal: AbortSignal | null | undefined
    installFetch((_url, init) => {
      signal = init.signal
      return alignmentReply(['word'])
    })
    await elevenLabsProvider({ voice: 'v', apiKey: () => 'k' }).synthesize('word', undefined, { signal: controller.signal })
    expect(signal).toBe(controller.signal)
  })

  test('its identity includes the configured voice', () => {
    const apiKey = () => 'secret'
    expect(elevenLabsProvider({ voice: 'voice-a', model: 'model-a', apiKey }).id).toBe('elevenlabs-model-a-voice-a')
    expect(elevenLabsProvider({ voice: 'voice-b', model: 'model-a', apiKey }).id).toBe('elevenlabs-model-a-voice-b')
  })

  test('sends configured pronunciation dictionary locators', async () => {
    let body: Record<string, unknown> = {}
    installFetch((_url, init) => {
      body = jsonRecord(init)
      return alignmentReply(['word'])
    })
    await elevenLabsProvider({
      voice: 'v',
      apiKey: () => 'k',
      pronunciationDictionaries: [{ id: 'dictionary-a', versionId: 'version-a' }, { id: 'dictionary-b' }],
    }).synthesize('word')
    const { pronunciation_dictionary_locators: locators } = body
    expect(locators).toEqual([
      { pronunciation_dictionary_id: 'dictionary-a', version_id: 'version-a' },
      { pronunciation_dictionary_id: 'dictionary-b' },
    ])
  })

  test('keeps the dictionaries it was given when the caller changes them afterwards', async () => {
    let body: Record<string, unknown> = {}
    installFetch((_url, init) => {
      body = jsonRecord(init)
      return alignmentReply(['word'])
    })
    const firstDictionary = { id: 'before', versionId: 'v1' }
    const dictionaries = [firstDictionary]
    const provider = elevenLabsProvider({ voice: 'v', apiKey: () => 'k', pronunciationDictionaries: dictionaries })
    const id = provider.id
    firstDictionary.id = 'after'
    dictionaries.push({ id: 'two', versionId: 'v1' }, { id: 'three', versionId: 'v1' }, { id: 'four', versionId: 'v1' })
    await provider.synthesize('word')
    expect(provider.id).toBe(id)
    const { pronunciation_dictionary_locators: locators } = body
    expect(locators).toEqual([{ pronunciation_dictionary_id: 'before', version_id: 'v1' }])
  })

  test('sends no pronunciation dictionary locators when none are configured', async () => {
    const bodies: Record<string, unknown>[] = []
    installFetch((_url, init) => {
      bodies.push(jsonRecord(init))
      return alignmentReply(['word'])
    })
    await elevenLabsProvider({ voice: 'v', apiKey: () => 'k' }).synthesize('word')
    await elevenLabsProvider({ voice: 'v', apiKey: () => 'k', pronunciationDictionaries: [] }).synthesize('word')
    expect(bodies).toHaveLength(2)
    expect(bodies.map((body) => Object.keys(body).sort())).toEqual([
      ['model_id', 'text'],
      ['model_id', 'text'],
    ])
  })

  test('refuses more than three pronunciation dictionaries before requesting synthesis', () => {
    let requests = 0
    installFetch(() => {
      requests++
      return new Response('{}')
    })
    expect(() =>
      elevenLabsProvider({
        voice: 'v',
        apiKey: () => 'k',
        pronunciationDictionaries: [{ id: 'one' }, { id: 'two' }, { id: 'three' }, { id: 'four' }],
      }),
    ).toThrow('at most 3 pronunciation dictionaries; received 4')
    expect(requests).toBe(0)
  })

  test('its identity includes pronunciation dictionary ids and versions in order', () => {
    const apiKey = () => 'secret'
    const unchanged = elevenLabsProvider({ voice: 'voice-a', model: 'model-a', apiKey }).id
    const configured = elevenLabsProvider({
      voice: 'voice-a',
      model: 'model-a',
      apiKey,
      pronunciationDictionaries: [{ id: 'one', versionId: 'v1' }, { id: 'two' }],
    }).id
    expect(unchanged).toBe('elevenlabs-model-a-voice-a')
    expect(configured).not.toBe(unchanged)
    expect(configured).not.toBe(
      elevenLabsProvider({
        voice: 'voice-a',
        model: 'model-a',
        apiKey,
        pronunciationDictionaries: [{ id: 'two' }, { id: 'one', versionId: 'v1' }],
      }).id,
    )
    expect(configured).not.toBe(
      elevenLabsProvider({
        voice: 'voice-a',
        model: 'model-a',
        apiKey,
        pronunciationDictionaries: [{ id: 'one', versionId: 'v2' }, { id: 'two' }],
      }).id,
    )
  })

  test('uses script spelling for captions while retaining provider timings', async () => {
    installFetch(() => alignmentReply(Array.from('Kah-dosh')))
    const speech = await elevenLabsProvider({ voice: 'v', apiKey: () => 'k' }).synthesize('Kadosh')
    expect(speech.words).toEqual([{ text: 'Kadosh', startMs: 0, endMs: 780 }])
  })

  test('leaves provider words unchanged when alignment and script word counts differ', async () => {
    installFetch(() => alignmentReply(Array.from('Kah dosh')))
    const speech = await elevenLabsProvider({ voice: 'v', apiKey: () => 'k' }).synthesize('Kadosh')
    expect(speech.words.map((word) => word.text)).toEqual(['Kah', 'dosh'])
  })

  test('a refusal names the status and the reason', async () => {
    installFetch(() => new Response('quota exceeded', { status: 429 }))
    const error = await rejection(elevenLabsProvider({ voice: 'v', apiKey: () => 'k' }).synthesize('x'))
    expect(stringField(error, 'message')).toContain('429 quota exceeded')
  })

  test('refuses a malformed synthesis reply with the clearing action', async () => {
    installFetch(() => Response.json({ audio_base64: '' }))
    const error = await rejection(elevenLabsProvider({ voice: 'v', apiKey: () => 'k' }).synthesize('x'))
    expect(stringField(error, 'message')).toBe(
      'ElevenLabs returned an invalid synthesis reply. Retry synthesis; if it persists, correct the provider response.',
    )
  })
})

describe('narration cache', () => {
  let directory = ''
  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'segnavia-voice-'))
  })
  afterEach(() => {
    rmSync(directory, { recursive: true, force: true })
  })

  test('only changed text is voiced again', async () => {
    const voiced: string[] = []
    const provider: VoiceProvider = {
      id: 'counting',
      synthesize: async (text) => {
        voiced.push(text)
        return {
          words: [{ text, startMs: 0, endMs: 100 }],
          durationMs: 200,
          audio: { bytes: new Uint8Array([1]), extension: 'wav' },
        }
      },
    }
    await narrate(provider, 'one', { cacheDirectory: directory })
    await narrate(provider, 'two', { cacheDirectory: directory })
    const again = await narrate(provider, 'one', { cacheDirectory: directory })
    await narrate(provider, 'one', { cacheDirectory: directory, voice: 'other' })
    expect(voiced).toEqual(['one', 'two', 'one'])
    expect(again.audio).toMatch(/^[0-9a-f]{16}\.wav$/)
  })

  test('an invalid cache entry names the file to delete', async () => {
    const provider: VoiceProvider = {
      id: 'cache-validation',
      synthesize: async (text) => ({ words: [{ text, startMs: 0, endMs: 100 }], durationMs: 100, audio: null }),
    }
    await narrate(provider, 'one', { cacheDirectory: directory })
    const timings = cachedTimings(directory)
    writeFileSync(timings, JSON.stringify({ durationMs: 'invalid' }))

    const error = await rejection(narrate(provider, 'one', { cacheDirectory: directory }))
    expect(stringField(error, 'message')).toBe(`The narration cache ${timings} is invalid. Delete it so narration can rebuild it.`)
  })

  test('an abort during synthesis rejects and writes no cache files', async () => {
    const controller = new AbortController()
    const reason = new DOMException('Narration cancelled', 'AbortError')
    const provider: VoiceProvider = {
      id: 'aborting',
      synthesize: async (_text, _voice, options) => {
        expect(options?.signal).toBe(controller.signal)
        controller.abort(reason)
        return {
          words: [{ text: 'one', startMs: 0, endMs: 100 }],
          durationMs: 200,
          audio: { bytes: new Uint8Array([1]), extension: 'wav' },
        }
      },
    }
    expect(await rejection(narrate(provider, 'one', { cacheDirectory: directory, signal: controller.signal }))).toBe(reason)
    expect(readdirSync(directory)).toEqual([])
  })
})
