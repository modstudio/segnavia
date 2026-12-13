import { describe, expect, test } from 'bun:test'
import { chooseMotifVersion, Motif, MotifInput } from './motif.ts'

const input = {
  key: 'letterhead',
  revision: 'r1',
  label: 'Letterhead',
  fields: [{ key: 'form', label: 'Form', choices: ['full', 'compact'], default: 'full' }],
  versions: [
    { lang: 'he', html: 'he' },
    { lang: 'en', html: 'en' },
    { lang: 'en', when: { form: 'compact' }, html: 'compact' },
  ],
}

describe('Motif', () => {
  test('refuses unknown motif keys at every edge', () => {
    expect(Motif.safeParse({ ...input, future: true }).success).toBe(false)
    expect(MotifInput.parse(input).key).toBe('letterhead')
    expect(() => MotifInput.parse({ ...input, future: true })).toThrow()
  })

  test.each([
    [
      'duplicate version',
      {
        ...input,
        versions: [
          { lang: 'en', html: 'a' },
          { lang: 'EN', html: 'b' },
        ],
      },
    ],
    [
      'when on value-only field',
      { ...input, fields: [{ key: 'name', label: 'Name' }], versions: [{ lang: 'en', when: { name: 'legal' }, html: '' }] },
    ],
    ['when outside choices', { ...input, versions: [{ lang: 'en', when: { form: 'tiny' }, html: '' }] }],
    ['default outside choices', { ...input, fields: [{ key: 'form', label: 'Form', choices: ['full'], default: 'tiny' }] }],
    ['declared lang', { ...input, fields: [{ key: 'lang', label: 'Language' }] }],
    [
      'field keys differing only by case',
      {
        ...input,
        fields: [
          { key: 'issuerName', label: 'Name' },
          { key: 'issuername', label: 'Other' },
        ],
      },
    ],
  ])('refuses %s', (_name, value) => {
    expect(Motif.safeParse(value).success).toBe(false)
  })
})

describe('chooseMotifVersion', () => {
  const motif = Motif.parse(input)

  test('chooses the most specific matching version', () => {
    expect(chooseMotifVersion(motif, { lang: 'en', form: 'full' })).toMatchObject({ ok: true, index: 1 })
    expect(chooseMotifVersion(motif, { lang: 'en', form: 'compact' })).toMatchObject({ ok: true, index: 2 })
  })

  test('uses primary subtags but prefers exact languages', () => {
    expect(chooseMotifVersion(motif, { lang: 'he-IL' })).toMatchObject({ ok: true, index: 0 })
    const exact = Motif.parse({
      ...input,
      versions: [
        { lang: 'he', html: 'base' },
        { lang: 'he-IL', html: 'exact' },
      ],
    })
    expect(chooseMotifVersion(exact, { lang: 'he-IL' })).toMatchObject({ ok: true, index: 1 })
    expect(chooseMotifVersion(exact, { lang: 'he' })).toMatchObject({ ok: true, index: 0 })
    const regional = Motif.parse({ ...input, versions: [{ lang: 'he-IL', html: 'regional' }] })
    expect(chooseMotifVersion(regional, { lang: 'he' })).toMatchObject({ ok: true, index: 0 })
  })

  test('refuses ambiguous matches and absent language', () => {
    const ambiguous = Motif.parse({
      ...input,
      fields: [
        { key: 'form', label: 'Form', choices: ['compact'] },
        { key: 'tone', label: 'Tone', choices: ['formal'] },
      ],
      versions: [
        { lang: 'en', when: { form: 'compact' }, html: 'a' },
        { lang: 'en', when: { tone: 'formal' }, html: 'b' },
      ],
    })
    expect(chooseMotifVersion(ambiguous, { lang: 'en', form: 'compact', tone: 'formal' })).toMatchObject({ ok: false })
    expect(chooseMotifVersion(motif, {})).toMatchObject({ ok: false })
  })

  test('uses the only language when none is supplied', () => {
    const single = Motif.parse({ ...input, versions: [{ lang: 'en', html: 'only' }] })
    expect(chooseMotifVersion(single, {})).toMatchObject({ ok: true, index: 0, lang: 'en' })
  })

  test('uses a neutral version only after exact and primary language matches', () => {
    const neutral = Motif.parse({
      ...input,
      versions: [
        { lang: 'en', html: 'English' },
        { lang: 'ZXX-x-icon', html: 'Neutral' },
      ],
    })
    expect(chooseMotifVersion(neutral, { lang: 'en' })).toMatchObject({ ok: true, index: 0, lang: 'en' })
    expect(chooseMotifVersion(neutral, { lang: 'en-US' })).toMatchObject({ ok: true, index: 0, lang: 'en' })
    expect(chooseMotifVersion(neutral, { lang: 'fr' })).toMatchObject({ ok: true, index: 1, lang: 'fr', neutral: true })
    expect(chooseMotifVersion(neutral, {})).toMatchObject({ ok: true, index: 1, lang: 'zxx', neutral: true })
  })

  test('ranks conditions within a language tier and refuses tied neutral versions', () => {
    const ranked = Motif.parse({
      ...input,
      versions: [
        { lang: 'en', html: 'English' },
        { lang: 'zxx', when: { form: 'compact' }, html: 'Neutral' },
      ],
    })
    expect(chooseMotifVersion(ranked, { lang: 'en', form: 'compact' })).toMatchObject({ ok: true, index: 0 })
    const tied = Motif.parse({
      ...input,
      versions: [
        { lang: 'zxx', html: 'One' },
        { lang: 'ZXX-x-other', html: 'Two' },
      ],
    })
    expect(chooseMotifVersion(tied, { lang: 'fr' })).toMatchObject({ ok: false })
    expect(chooseMotifVersion(tied, { lang: 'ZXX-x-other' })).toMatchObject({ ok: true, index: 1, neutral: true })
    expect(chooseMotifVersion(tied, {})).toMatchObject({ ok: false })
  })
})
