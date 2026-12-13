import { isLanguageNeutral, type MotifVersionChoice, resolveDirection } from '@segnavia/format'
import type { Element } from 'domhandler'

type ChosenMotifVersion = Extract<MotifVersionChoice, { ok: true }>

export function motifPlacementLanguage(value: string | undefined, inherited: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed?.length ? trimmed : inherited
}

export function applyMotifVersionLanguage(
  element: Element,
  choice: ChosenMotifVersion,
  languages: [reading: string | undefined, inherited: string | undefined],
  html: string,
): string | undefined {
  const [readingLang, inheritedLang] = languages
  if (!choice.neutral) {
    element.attribs['lang'] = choice.lang
    element.attribs['dir'] = choice.version.dir ?? resolveDirection(undefined, choice.lang, html)
    return choice.lang
  }
  const lang = readingLang && !isLanguageNeutral(readingLang) ? readingLang : inheritedLang
  const stampedLang = lang && lang !== inheritedLang && element.attribs['lang'] === undefined ? lang : undefined
  if (stampedLang) element.attribs['lang'] = stampedLang
  if (choice.version.dir) element.attribs['dir'] = choice.version.dir
  else if (element.attribs['dir'] === undefined && stampedLang) element.attribs['dir'] = resolveDirection(undefined, stampedLang, html)
  return lang
}
