// Turns narration text into words with timings, and optionally audio. A
// provider is the only part that knows a speech service; the cache keys a
// result by provider, voice, text and, when given, voice settings, so audio
// voiced under other settings is not reused and editing one slide's narration
// re-synthesizes that slide and nothing else.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pacedWords, type Word } from '@segnavia/format'
import { remapCaptionWords, splitWords } from './captions.ts'

export { splitWords } from './captions.ts'

export { archiveElevenLabsLexicon, publishElevenLabsLexicon } from './elevenlabs-lexicon.ts'
export { lexiconProvider } from './lexicon-provider.ts'
export { LexiconCollisionError, LexiconRefusedError } from './lexicon-refusal.ts'

export interface Speech {
  words: Word[]
  durationMs: number
  audio: { bytes: Uint8Array; extension: string } | null
}

/**
 * Per-generation voice controls. Eleven v3 accepts `stability` and `style`;
 * Eleven v4 accepts `stability` and `similarity_boost`. ElevenLabs sets which
 * fields each model accepts; it ignores or refuses fields a model does not
 * accept. See the ElevenLabs model documentation for each model's support.
 */
export interface VoiceSettings {
  stability?: number | undefined
  similarity_boost?: number | undefined
  style?: number | undefined
  speed?: number | undefined
  use_speaker_boost?: boolean | undefined
}

export interface VoiceSynthesisOptions {
  voiceSettings?: VoiceSettings | undefined
  signal?: AbortSignal | undefined
}

export type InlineIpaForm = 'phoneme-tag' | 'slashes'

export interface VoiceProvider {
  id: string
  inlineIpa?: InlineIpaForm | undefined
  synthesize(text: string, voice?: string, options?: VoiceSynthesisOptions): Promise<Speech>
}

export interface PronunciationDictionary {
  id: string
  versionId?: string | undefined
}

// ElevenLabs documents phoneme tags as compatible only with eleven_flash_v2,
// while Eleven v4 accepts IPA between slashes. Its models page calls
// eleven_turbo_v2 functionally equivalent to Flash v2, contradicting the
// narrower tag statement, so turbo remains absent until its support is clear.
// https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices
// https://elevenlabs.io/docs/overview/models
const ELEVENLABS_INLINE_IPA: Readonly<Partial<Record<string, InlineIpaForm>>> = {
  eleven_flash_v2: 'phoneme-tag',
  eleven_v4: 'slashes',
}

// Characters with start and end times (what ElevenLabs returns) folded into
// words: a word runs from its first character's start to its last one's end.
export function wordsFromCharacters(characters: string[], startsSec: number[], endsSec: number[]): Word[] {
  const words: Word[] = []
  let current: Word | null = null
  for (const [index, character] of characters.entries()) {
    const start = Math.round((startsSec[index] ?? 0) * 1000)
    const end = Math.round((endsSec[index] ?? 0) * 1000)
    if (/\s/.test(character)) {
      if (current !== null) words.push(current)
      current = null
      continue
    }
    if (current) {
      current.text += character
      current.endMs = end
    } else {
      current = { text: character, startMs: start, endMs: end }
    }
  }
  if (current !== null) words.push(current)
  return words
}

// Timings from a speaking rate, with no audio: deterministic, offline, and
// enough to drive a player and prove the sync. Longer words take longer, and
// a sentence end adds a pause.
export function pacedProvider(options: { wordsPerMinute?: number } = {}): VoiceProvider {
  const wordsPerMinute = options.wordsPerMinute ?? 160
  return {
    id: `paced-v2-${String(wordsPerMinute)}`,
    async synthesize(text) {
      return { ...pacedWords(text, wordsPerMinute), audio: null }
    },
  }
}

// The key is read when a synthesis runs, never when the module loads, and is
// never written anywhere.
export function elevenLabsProvider(options: {
  apiKey: () => string
  voice: string
  model?: string | undefined
  pronunciationDictionaries?: readonly PronunciationDictionary[] | undefined
}): VoiceProvider {
  const model = options.model ?? 'eleven_multilingual_v2'
  // Built once, so the id and every request say the same thing even if the
  // caller changes its array afterwards.
  const locators = (options.pronunciationDictionaries ?? []).map(({ id, versionId }) => ({
    pronunciation_dictionary_id: id,
    ...(versionId === undefined ? {} : { version_id: versionId }),
  }))
  if (locators.length > 3) throw new Error(`ElevenLabs accepts at most 3 pronunciation dictionaries; received ${String(locators.length)}.`)
  const baseId = `elevenlabs-${model}-${options.voice}`
  const dictionaryId = locators.length > 0 ? `-${JSON.stringify(locators)}` : ''
  return {
    id: `${baseId}${dictionaryId}`,
    ...(ELEVENLABS_INLINE_IPA[model] === undefined ? {} : { inlineIpa: ELEVENLABS_INLINE_IPA[model] }),
    async synthesize(text, voice = options.voice, synthesisOptions) {
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps`, {
        method: 'POST',
        ...(synthesisOptions?.signal === undefined ? {} : { signal: synthesisOptions.signal }),
        headers: { 'xi-api-key': options.apiKey(), 'content-type': 'application/json' },
        body: JSON.stringify({
          text,
          model_id: model,
          ...(locators.length > 0 ? { pronunciation_dictionary_locators: locators } : {}),
          ...(synthesisOptions?.voiceSettings === undefined ? {} : { voice_settings: synthesisOptions.voiceSettings }),
        }),
      })
      if (!response.ok) throw new Error(`ElevenLabs refused the synthesis: ${String(response.status)} ${await response.text()}`)
      const body: unknown = await response.json()
      if (!isElevenLabsReply(body)) {
        throw new Error('ElevenLabs returned an invalid synthesis reply. Retry synthesis; if it persists, correct the provider response.')
      }
      const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = body.alignment
      const words = wordsFromCharacters(characters, starts, ends)
      return {
        words: remapCaptionWords(words, text),
        durationMs: Math.round((ends.at(-1) ?? 0) * 1000) + 300,
        audio: { bytes: Buffer.from(body.audio_base64, 'base64'), extension: 'mp3' },
      }
    },
  }
}

// Any engine that makes audio, paired with any aligner that finds where each
// word falls in it: a local voice with a forced aligner, or a hosted voice
// without timestamps. Both halves are the host's.
export function alignedProvider(options: {
  id: string
  inlineIpa?: InlineIpaForm | undefined
  speak: (
    text: string,
    voice?: string,
    options?: VoiceSynthesisOptions,
  ) => Promise<{ bytes: Uint8Array; extension: string; durationMs: number }>
  align: (audio: Uint8Array, text: string) => Promise<Word[]>
}): VoiceProvider {
  return {
    id: options.id,
    ...(options.inlineIpa === undefined ? {} : { inlineIpa: options.inlineIpa }),
    async synthesize(text, voice, synthesisOptions) {
      const audio = await options.speak(text, voice, synthesisOptions)
      const words = await options.align(audio.bytes, text)
      const expected = splitWords(text).length
      if (words.length !== expected) {
        throw new Error(`The aligner placed ${String(words.length)} words; the narration has ${String(expected)}.`)
      }
      return { words, durationMs: audio.durationMs, audio: { bytes: audio.bytes, extension: audio.extension } }
    },
  }
}

export interface Narrated {
  words: Word[]
  durationMs: number
  audio: string | null
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'number')
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isElevenLabsReply(value: unknown): value is {
  audio_base64: string
  alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] }
} {
  if (value === null || typeof value !== 'object' || !('audio_base64' in value) || typeof value.audio_base64 !== 'string') return false
  if (!('alignment' in value) || value.alignment === null || typeof value.alignment !== 'object') return false
  const alignment = value.alignment
  return (
    'characters' in alignment &&
    isStringArray(alignment.characters) &&
    'character_start_times_seconds' in alignment &&
    isNumberArray(alignment.character_start_times_seconds) &&
    'character_end_times_seconds' in alignment &&
    isNumberArray(alignment.character_end_times_seconds)
  )
}

function isNarrated(value: unknown): value is Narrated {
  if (value === null || typeof value !== 'object') return false
  if (!('durationMs' in value) || typeof value.durationMs !== 'number') return false
  if (!('audio' in value) || (value.audio !== null && typeof value.audio !== 'string')) return false
  return 'words' in value && Array.isArray(value.words)
}

export async function narrate(
  provider: VoiceProvider,
  text: string,
  options: { cacheDirectory: string; voice?: string | undefined } & VoiceSynthesisOptions,
): Promise<Narrated> {
  options.signal?.throwIfAborted()
  // The signal is excluded because cancellation controls the work, not the audio it produces.
  const hash = createHash('sha256')
    .update(
      JSON.stringify([provider.id, options.voice ?? null, text, ...(options.voiceSettings === undefined ? [] : [options.voiceSettings])]),
    )
    .digest('hex')
    .slice(0, 16)
  mkdirSync(options.cacheDirectory, { recursive: true })
  const timings = path.join(options.cacheDirectory, `${hash}.json`)
  if (existsSync(timings)) {
    const cached: unknown = JSON.parse(readFileSync(timings, 'utf8'))
    if (!isNarrated(cached)) {
      throw new Error(`The narration cache ${timings} is invalid. Delete it so narration can rebuild it.`)
    }
    return cached
  }
  const synthesisOptions =
    options.voiceSettings === undefined && options.signal === undefined
      ? undefined
      : {
          ...(options.voiceSettings === undefined ? {} : { voiceSettings: options.voiceSettings }),
          ...(options.signal === undefined ? {} : { signal: options.signal }),
        }
  const speech = await provider.synthesize(text, options.voice, synthesisOptions)
  options.signal?.throwIfAborted()
  let audio: string | null = null
  if (speech.audio) {
    audio = `${hash}.${speech.audio.extension}`
    writeFileSync(path.join(options.cacheDirectory, audio), speech.audio.bytes)
  }
  const narrated = { words: speech.words, durationMs: speech.durationMs, audio }
  writeFileSync(timings, JSON.stringify(narrated))
  return narrated
}
