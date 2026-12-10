import { z } from 'zod'

export const Direction = z.enum(['ltr', 'rtl', 'auto'])
export type Direction = z.infer<typeof Direction>

export const TextDirection = z.enum(['ltr', 'rtl'])
export type TextDirection = z.infer<typeof TextDirection>

// Text direction from content, for the places the library writes text it did
// not author: captions, labels, filled-in values, notes. The rule is the
// Unicode one: the first strong letter decides.

// What the inputs establish, or null when none does: a declared direction
// wins, then the language, then the first strong letter of the text. The
// rules live inside the function so toString() can embed it in a frame.
export function textDirection(dir: string | undefined, lang: string | undefined, sample: string): TextDirection | null {
  // Scripts written right to left. A letter in any other script is strong
  // left to right; digits, punctuation and spaces are weak and decide nothing.
  const rtlLetters = [
    /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}]/u,
    /[\p{Script=Adlam}\p{Script=Hanifi_Rohingya}\p{Script=Mende_Kikakui}\p{Script=Old_Hungarian}]/u,
    /[\p{Script=Imperial_Aramaic}\p{Script=Phoenician}]/u,
  ]
  const letter = /\p{L}/u
  // Languages written right to left, by primary subtag.
  const rtlLanguages = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ji', 'ks', 'ku', 'nqo', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi'])
  if (dir === 'ltr' || dir === 'rtl') return dir
  if (lang) return rtlLanguages.has(lang.toLowerCase().split('-')[0] ?? '') ? 'rtl' : 'ltr'
  for (const char of sample) {
    if (!letter.test(char)) continue
    if (rtlLetters.some((letters) => letters.test(char))) return 'rtl'
    return 'ltr'
  }
  return null
}

export function firstStrongDirection(text: string): TextDirection | null {
  return textDirection(undefined, undefined, text)
}

/** An entry takes its own text's direction first, unlike resolveDirection's declared book direction first. */
export function entryDirection(book: { dir?: Direction | undefined; lang?: string | undefined }, text: string): TextDirection {
  return firstStrongDirection(text) ?? resolveDirection(book.dir, book.lang, text)
}

const HIDDEN_HTML_CONTENT = /<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi
const HTML_COMMENT = /<!--[\s\S]*?-->/g
const HTML_TAG = /<[^>]*>/g
const HTML_ENTITY = /&(?:#(?:x[\da-f]+|\d+)|[a-z][\da-z]+);/gi

/** Returns the visible-text sample used to resolve an HTML fragment's direction. */
export function htmlTextSample(html: string): string {
  return html.replace(HTML_COMMENT, ' ').replace(HIDDEN_HTML_CONTENT, ' ').replace(HTML_TAG, ' ').replace(HTML_ENTITY, ' ')
}

export function languageDirection(lang: string | undefined): TextDirection | null {
  return lang ? textDirection(undefined, lang, '') : null
}

// `auto` or no declared direction falls to the language, then to the text
// itself, then to left to right.
export function resolveDirection(dir: Direction | undefined, lang: string | undefined, sample: string): TextDirection {
  return textDirection(dir, lang, sample) ?? 'ltr'
}

/** Prefixes text whose natural direction differs from its document direction with that document's directional mark. */
export function markedTitle(title: string, direction: TextDirection): string {
  const natural = firstStrongDirection(title) ?? 'ltr'
  if (natural === direction) return title
  return `${direction === 'rtl' ? '\u200f' : '\u200e'}${title}`
}
