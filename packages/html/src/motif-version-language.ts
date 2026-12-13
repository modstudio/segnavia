import { type MotifVersion, resolveDirection } from '@segnavia/format'
import type { Element } from 'domhandler'

export function applyMotifVersionLanguage(
  element: Element,
  version: MotifVersion,
  languages: [chosen: string, reading: string | undefined, inherited: string | undefined],
  html: string,
): string | undefined {
  const [chosenLang, readingLang, inheritedLang] = languages
  const neutral = version.lang.toLowerCase().split('-')[0] === 'zxx'
  const lang = neutral ? readingLang : chosenLang
  if (lang && (!neutral || lang !== inheritedLang)) element.attribs['lang'] = lang
  else delete element.attribs['lang']
  if (version.dir) element.attribs['dir'] = version.dir
  else if (lang && element.attribs['lang']) element.attribs['dir'] = resolveDirection(undefined, lang, html)
  else delete element.attribs['dir']
  return lang
}
