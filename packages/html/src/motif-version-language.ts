import { type MotifVersion, resolveDirection } from '@segnavia/format'
import type { Element } from 'domhandler'

export function applyMotifVersionLanguage(element: Element, version: MotifVersion, lang: string, html: string): void {
  const neutral = version.lang.toLowerCase().split('-')[0] === 'zxx'
  if (neutral) delete element.attribs['lang']
  else element.attribs['lang'] = lang
  if (version.dir) element.attribs['dir'] = version.dir
  else if (neutral) delete element.attribs['dir']
  else element.attribs['dir'] = resolveDirection(undefined, lang, html)
}
