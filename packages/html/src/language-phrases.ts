import { scriptMatcher, scriptOfLanguage, type TextStyle } from '@segnavia/format'

export interface Language {
  tag: string
  script: string
}

export function languageEntries(style: TextStyle): Language[] {
  const entries: Language[] = []
  for (const tag of Object.keys(style.languages ?? {})) {
    const script = scriptOfLanguage(tag)
    if (script) entries.push({ tag, script })
  }
  return entries
}

const pairs = new Map([
  ['"', '"'],
  ["'", "'"],
  ['“', '”'],
  ['‘', '’'],
  ['«', '»'],
  ['‹', '›'],
  ['„', '“'],
  ['‚', '‘'],
  ['「', '」'],
  ['『', '』'],
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
  ['〈', '〉'],
  ['《', '》'],
  ['【', '】'],
  ['（', '）'],
  ['［', '］'],
  ['｛', '｝'],
])

interface Phrase {
  language: Language
  start: number
  end: number
}

const brackets = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
  ['⟨', '⟩'],
  ['«', '»'],
])

function extendToBracket(chars: string[], labels: (Phrase | undefined)[], inside: number, outside: number): void {
  const phrase = labels[inside]
  if (!phrase || labels[outside]) return
  const before = outside < phrase.start
  const gapStart = before ? outside + 1 : phrase.end
  const gapEnd = before ? phrase.start : outside
  for (let index = gapStart; index < gapEnd; index++) {
    const char = chars[index]
    // Any other bracket stops the extension, whether or not its own pair extends; quote marks are punctuation.
    if (!char || /^[\p{Ps}\p{Pe}«»‹›]$/u.test(char) || !/^[\p{P}\s]$/u.test(char)) return
  }
  if (before) {
    labels.fill(phrase, outside, phrase.start)
    phrase.start = outside
  } else {
    labels.fill(phrase, phrase.end, outside + 1)
    phrase.end = outside + 1
  }
}

export function keepBracketPairs(chars: string[], labels: (Phrase | undefined)[]): void {
  const openings = new Map<string, number[]>()
  for (const [index, char] of chars.entries()) {
    if (!char) openings.clear()
    const closing = brackets.get(char)
    if (closing) {
      const stack = openings.get(closing) ?? []
      stack.push(index)
      openings.set(closing, stack)
    }
    const opening = openings.get(char)?.pop()
    if (opening === undefined) continue
    extendToBracket(chars, labels, opening, index)
    extendToBracket(chars, labels, index, opening)
  }
}

function markPhrase(chars: string[], labels: (Phrase | undefined)[], phrase: Phrase, paired: boolean): void {
  if (paired) {
    while (phrase.start > 0 && phrase.end < chars.length) {
      const opening = chars[phrase.start - 1]
      if (!opening || pairs.get(opening) !== chars[phrase.end]) break
      phrase.start--
      phrase.end++
    }
  }
  labels.fill(phrase, phrase.start, phrase.end)
}

/** Empty strings separate runs at block, replaced and explicitly labelled elements. */
export function phraseLabels(chars: string[], entries: Language[], paired: boolean): (Phrase | undefined)[] {
  const matchers = entries.map((entry) => scriptMatcher(entry.script))
  const labels = new Array<Phrase | undefined>(chars.length)
  let phrase: Phrase | undefined
  for (const [index, char] of chars.entries()) {
    if (char && !/\p{L}/u.test(char)) {
      if (phrase?.end === index && /\p{M}/u.test(char)) phrase.end++
      continue
    }
    const language = entries[matchers.findIndex((matcher) => matcher.test(char))]
    if (phrase && phrase.language !== language) {
      markPhrase(chars, labels, phrase, paired)
      phrase = undefined
    }
    if (!language) continue
    phrase ??= { language, start: index, end: index + 1 }
    phrase.end = index + 1
  }
  if (phrase) markPhrase(chars, labels, phrase, paired)
  return labels
}
