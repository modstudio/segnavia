import { expect, test } from 'bun:test'
import { type ParagraphToken, planParagraphLines } from './composer-paragraph.ts'

const settings = { measure: 32, language: 'en-US', hyphenate: true, spacing: { minimum: 80, desired: 100, maximum: 133 } }
const tokens = (text: string): ParagraphToken[] =>
  Array.from(text, (part) => ({ kind: part === ' ' ? 'space' : 'text', text: part, width: 5 }))

test('does not dilute word spacing with a collapsed space', () => {
  const ordinary = planParagraphLines(tokens('one two three'), settings)
  const collapsed = planParagraphLines([...tokens('one'), { kind: 'space', text: ' ', width: 0 }, ...tokens(' two three')], settings)
  expect(collapsed[0]?.wordSpacing).toBe(ordinary[0]?.wordSpacing)
})

test('kept text has neither space nor hyphenation breaks', () => {
  const tail = tokens('hyphenation שלום־עליכם').map((token): ParagraphToken => ({ ...token, kind: 'kept' }))
  const lines = planParagraphLines([...tokens('one '), ...tail], settings, 3)
  expect(lines.map((line) => line.end)).toEqual([4, 4 + tail.length])
  expect(lines.every((line) => !line.hyphen)).toBe(true)
})
