import { afterEach, describe, expect, test } from 'bun:test'
import { arrayField, installFetch, numberField, rejection, requestJson, stringField } from './fetch.test-helper.ts'
import { archiveElevenLabsLexicon, publishElevenLabsLexicon } from './index.ts'

describe('ElevenLabs lexicon publishing', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  test('creates a dictionary with alias and selected IPA rules', async () => {
    let request: { url: string; key: string | null; body: unknown } | undefined
    let keyReads = 0
    installFetch((url, init) => {
      request = { url, key: new Headers(init.headers).get('xi-api-key'), body: requestJson(init) }
      return Response.json({ id: 'dictionary-a', version_id: 'version-a' })
    })
    const publishing = publishElevenLabsLexicon({
      apiKey: () => {
        keyReads++
        return 'secret'
      },
      name: 'Shared words',
      description: 'Pronunciations used in narration',
      phonemes: true,
      lexicon: {
        entries: [
          { term: 'route', say: 'root', ipa: 'ɹuːt' },
          { term: 'SQL', say: 'sequel' },
        ],
      },
    })
    expect(keyReads).toBe(1)
    expect(await publishing).toEqual({ id: 'dictionary-a', versionId: 'version-a' })
    expect(request).toEqual({
      url: 'https://api.elevenlabs.io/v1/pronunciation-dictionaries/add-from-rules',
      key: 'secret',
      body: {
        name: 'Shared words',
        description: 'Pronunciations used in narration',
        rules: [
          {
            type: 'phoneme',
            string_to_replace: 'route',
            phoneme: 'ɹuːt',
            alphabet: 'ipa',
            case_sensitive: true,
            word_boundaries: true,
          },
          { type: 'alias', string_to_replace: 'SQL', alias: 'sequel', case_sensitive: true, word_boundaries: true },
        ],
      },
    })
  })

  test('updates a dictionary with phrase aliases, request options, and a normalized locator', async () => {
    const controller = new AbortController()
    let request: { url: string; body: unknown; signal: AbortSignal | null | undefined } | undefined
    installFetch((url, init) => {
      request = { url, body: requestJson(init), signal: init.signal }
      return Response.json({ id: 'dictionary-a', version_id: 'version-b' })
    })
    const dictionary = await publishElevenLabsLexicon({
      apiKey: () => 'secret',
      dictionaryId: 'dictionary-a',
      name: 'Shared words',
      caseSensitive: false,
      signal: controller.signal,
      lexicon: { entries: [{ term: 'יום טוב', say: 'יוםטוב', ipa: 'jom tov' }] },
    })
    expect(dictionary).toEqual({ id: 'dictionary-a', versionId: 'version-b' })
    expect(request).toEqual({
      url: 'https://api.elevenlabs.io/v1/pronunciation-dictionaries/dictionary-a/set-rules',
      signal: controller.signal,
      body: {
        rules: [{ type: 'alias', string_to_replace: 'יום טוב', alias: 'יוםטוב', case_sensitive: false, word_boundaries: true }],
      },
    })
  })

  test('applies case-insensitive matching to phoneme rules', async () => {
    let body: unknown
    installFetch((_url, init) => {
      body = requestJson(init)
      return Response.json({ id: 'dictionary-a', version_id: 'version-a' })
    })
    await publishElevenLabsLexicon({
      apiKey: () => 'secret',
      name: 'Shared words',
      phonemes: true,
      caseSensitive: false,
      lexicon: { entries: [{ term: 'route', say: 'root', ipa: 'ɹuːt' }] },
    })
    expect(body).toEqual({
      name: 'Shared words',
      rules: [
        {
          type: 'phoneme',
          string_to_replace: 'route',
          phoneme: 'ɹuːt',
          alphabet: 'ipa',
          case_sensitive: false,
          word_boundaries: true,
        },
      ],
    })
  })

  test.each([
    [
      'one group',
      [
        { term: 'Yom Tov', say: 'YomTov' },
        { term: 'yom tov', say: 'holiday' },
      ],
      [['Yom Tov', 'yom tov']],
    ],
    [
      'every group',
      [
        { term: 'Yom Tov', say: 'YomTov' },
        { term: 'yom tov', say: 'holiday' },
        { term: 'Shabbos', say: 'Shabbat' },
        { term: 'SHABBOS', say: 'Shabbat' },
        { term: 'YOM TOV', say: 'holiday' },
      ],
      [
        ['Yom Tov', 'yom tov', 'YOM TOV'],
        ['Shabbos', 'SHABBOS'],
      ],
    ],
  ])('refuses case-insensitive collisions: %s', async (_name, entries, collisions) => {
    let requests = 0
    installFetch(() => {
      requests++
      return Response.json({ id: 'dictionary-a', version_id: 'version-a' })
    })
    const error = await rejection(
      publishElevenLabsLexicon({ apiKey: () => 'secret', name: 'Shared words', caseSensitive: false, lexicon: { entries } }),
    )
    expect(stringField(error, 'name')).toBe('LexiconCollisionError')
    expect(stringField(error, 'code')).toBe('lexicon-collision')
    expect(arrayField(error, 'collisions')).toEqual(collisions)
    expect(requests).toBe(0)
  })

  test('reports every collision refusal and the resolution', async () => {
    const error = await rejection(
      publishElevenLabsLexicon({
        apiKey: () => 'secret',
        name: 'Shared words',
        caseSensitive: false,
        lexicon: {
          entries: [
            { term: 'Yom Tov', say: 'YomTov' },
            { term: 'yom tov', say: 'holiday' },
            { term: 'Shabbos', say: 'Shabbat' },
            { term: 'SHABBOS', say: 'Shabbat' },
            { term: 'YOM TOV', say: 'holiday' },
          ],
        },
      }),
    )
    const refusals = arrayField(error, 'refusals')
    expect(stringField(refusals[0], 'subject')).toBe('yom tov')
    expect(stringField(refusals[0], 'message')).toContain('YOM TOV')
    expect(stringField(refusals[1], 'subject')).toBe('shabbos')
    expect(stringField(refusals[1], 'message')).toContain('SHABBOS')
    expect(stringField(error, 'message')).toMatch(/Yom Tov.*yom tov.*YOM TOV.*Shabbos.*SHABBOS.*one term stays in each collision group/)
  })

  test('rejects when the request signal is aborted', async () => {
    const controller = new AbortController()
    const reason = new DOMException('Publishing cancelled', 'AbortError')
    controller.abort(reason)
    installFetch((_url, init) => {
      init.signal?.throwIfAborted()
      return Response.json({ id: 'unexpected' })
    })
    const error = await rejection(
      publishElevenLabsLexicon({
        apiKey: () => 'secret',
        name: 'Shared words',
        signal: controller.signal,
        lexicon: { entries: [{ term: 'Yom Tov', say: 'YomTov' }] },
      }),
    )
    expect(stringField(error, 'name')).toBe('AbortError')
  })

  test('an empty lexicon creates nothing but can clear an existing dictionary', async () => {
    const requests: unknown[] = []
    installFetch((url, init) => {
      requests.push({ url, body: requestJson(init) })
      return Response.json({ id: 'dictionary-a', version_id: 'version-c' })
    })
    expect(await publishElevenLabsLexicon({ apiKey: () => 'secret', name: 'Empty', lexicon: { entries: [] } })).toBeNull()
    expect(requests).toHaveLength(0)
    await publishElevenLabsLexicon({
      apiKey: () => 'secret',
      name: 'Empty',
      dictionaryId: 'dictionary-a',
      lexicon: { entries: [] },
    })
    expect(requests).toEqual([
      { url: 'https://api.elevenlabs.io/v1/pronunciation-dictionaries/dictionary-a/set-rules', body: { rules: [] } },
    ])
  })

  test('a refusal names its status and body without exposing the key', async () => {
    installFetch(() => new Response('invalid dictionary', { status: 422 }))
    const error = await rejection(
      publishElevenLabsLexicon({
        apiKey: () => 'private-key',
        name: 'Shared words',
        lexicon: { entries: [{ term: 'route', say: 'root' }] },
      }),
    )
    expect(stringField(error, 'name')).toBe('LexiconRefusedError')
    expect(numberField(error, 'status')).toBe(422)
    expect(stringField(error, 'reason')).toBe('invalid dictionary')
    expect(stringField(error, 'message')).not.toContain('private-key')
  })

  test.each([
    ['null', () => Response.json(null)],
    ['HTML', () => new Response('<html>gateway</html>', { headers: { 'content-type': 'text/html' } })],
    ['an empty id', () => Response.json({ id: '' })],
  ])('refuses a successful reply containing %s instead of a dictionary id', async (_name, reply) => {
    installFetch(() => reply())
    const error = await rejection(
      publishElevenLabsLexicon({
        apiKey: () => 'secret',
        name: 'Shared words',
        lexicon: { entries: [{ term: 'route', say: 'root' }] },
      }),
    )
    expect(numberField(error, 'status')).toBe(200)
    expect(stringField(error, 'reason')).toBe('the reply named no dictionary id')
    expect(stringField(error, 'message')).toContain('no dictionary id')
  })

  test.each([
    ['publishes', undefined, 'version-a'],
    ['updates', 'dictionary-a', 'version-b'],
  ])('%s rules longest first', async (_name, dictionaryId, versionId) => {
    let rules: unknown[] = []
    installFetch((_url, init) => {
      rules = arrayField(requestJson(init), 'rules')
      return Response.json({ id: 'dictionary-a', version_id: versionId })
    })
    await publishElevenLabsLexicon({
      apiKey: () => 'secret',
      name: 'Shared words',
      dictionaryId,
      lexicon: {
        entries: [
          { term: 'יום', say: 'yom' },
          { term: 'טוב', say: 'tov' },
          { term: 'יום טוב', say: 'yom tov' },
        ],
      },
    })
    expect(rules.map((rule) => stringField(rule, 'string_to_replace'))).toEqual(['יום טוב', 'יום', 'טוב'])
  })

  test('archives a dictionary with its escaped id and reads the key at use time', async () => {
    let request: { url: string; method: string | undefined; key: string | null; body: unknown } | undefined
    let key = 'first'
    installFetch((url, init) => {
      request = {
        url,
        method: init.method,
        key: new Headers(init.headers).get('xi-api-key'),
        body: requestJson(init),
      }
      return new Response(null, { status: 204 })
    })
    const apiKey = () => key
    key = 'second'
    await archiveElevenLabsLexicon({ apiKey, dictionaryId: 'shared/dictionary' })
    expect(request).toEqual({
      url: 'https://api.elevenlabs.io/v1/pronunciation-dictionaries/shared%2Fdictionary',
      method: 'PATCH',
      key: 'second',
      body: { archived: true },
    })
  })

  test('archive exposes refusals and an aborted request rejects with the signal reason', async () => {
    installFetch(() => new Response('dictionary is active', { status: 409 }))
    const refused = await rejection(archiveElevenLabsLexicon({ apiKey: () => 'secret', dictionaryId: 'dictionary-a' }))
    expect(numberField(refused, 'status')).toBe(409)
    expect(stringField(refused, 'reason')).toBe('dictionary is active')

    const controller = new AbortController()
    const reason = new DOMException('Archiving cancelled', 'AbortError')
    controller.abort(reason)
    installFetch((_url, init) => {
      init.signal?.throwIfAborted()
      return new Response(null, { status: 204 })
    })
    const aborted = await rejection(
      archiveElevenLabsLexicon({ apiKey: () => 'secret', dictionaryId: 'dictionary-a', signal: controller.signal }),
    )
    expect(stringField(aborted, 'name')).toBe('AbortError')
    expect(stringField(aborted, 'message')).toBe('Archiving cancelled')
  })
})
