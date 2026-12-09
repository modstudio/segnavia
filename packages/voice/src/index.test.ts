import { describe, expect, test } from 'bun:test'
import { rejection, stringField } from './fetch-test-support.ts'
import { alignedProvider, elevenLabsProvider, type InlineIpaForm, pacedProvider, wordsFromCharacters } from './index.ts'

function timingsAreOrdered(words: readonly { startMs: number; endMs: number }[]): boolean {
  return words.every((word, index) => word.endMs > word.startMs && (index === 0 || word.startMs > (words[index - 1]?.endMs ?? 0)))
}

function lastEnd(words: readonly { endMs: number }[]): number {
  return words.at(-1)?.endMs ?? 0
}

async function punctuationGap(text: string): Promise<number> {
  const { words } = await pacedProvider().synthesize(text)
  return (words[1]?.startMs ?? 0) - (words[0]?.endMs ?? 0)
}

describe('voice', () => {
  test('character alignment folds into words spanning first start to last end', () => {
    const characters = Array.from('Hi there')
    const starts = characters.map((_, index) => index * 0.1)
    const ends = characters.map((_, index) => index * 0.1 + 0.08)
    expect(wordsFromCharacters(characters, starts, ends)).toEqual([
      { text: 'Hi', startMs: 0, endMs: 180 },
      { text: 'there', startMs: 300, endMs: 780 },
    ])
  })

  test('paced timings never overlap and the duration covers the last word', async () => {
    const provider = pacedProvider()
    const speech = await provider.synthesize('One, two. Three four.')
    expect(provider.id).toBe('paced-v2-160')
    expect(timingsAreOrdered(speech.words)).toBe(true)
    expect(speech.durationMs).toBeGreaterThan(lastEnd(speech.words))
  })
})

describe('aligned provider', () => {
  test('an aligner that loses a word is refused rather than shifting every cue after it', async () => {
    const provider = alignedProvider({
      id: 'test',
      speak: async () => ({ bytes: new Uint8Array([1]), extension: 'wav', durationMs: 1000 }),
      align: async () => [{ text: 'one', startMs: 0, endMs: 100 }],
    })
    const error = await rejection(provider.synthesize('one two'))
    expect(stringField(error, 'message')).toContain('placed 1 words; the narration has 2')
  })
})

describe('inline IPA capabilities', () => {
  const apiKey = () => 'secret'
  const capabilities = [
    ['eleven_flash_v2', 'phoneme-tag'],
    ['eleven_v4', 'slashes'],
    ['eleven_turbo_v2', undefined],
    ['eleven_multilingual_v2', undefined],
  ] satisfies readonly (readonly [string, InlineIpaForm | undefined])[]

  test.each(capabilities)('declares %s as %s', (model, inlineIpa) => {
    expect(elevenLabsProvider({ voice: 'voice', model, apiKey }).inlineIpa).toBe(inlineIpa)
  })
})

describe('paced punctuation', () => {
  test('a sof pasuk or an Arabic question mark ends a sentence as a full stop does', async () => {
    expect(await punctuationGap('שלום׃ עולם')).toBe(await punctuationGap('hello. world'))
    expect(await punctuationGap('مرحبا؟ عالم')).toBe(await punctuationGap('hello? world'))
    expect(await punctuationGap('שלום, עולם')).toBeLessThan(await punctuationGap('שלום׃ עולם'))
  })
})
