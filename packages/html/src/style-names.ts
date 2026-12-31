export const styleSetAttribute = 'data-segnavia-style-set'

export function textStyleClass(name: string): string {
  return `segnavia-style-${name}`
}

export const languageAttribute = 'data-segnavia-language'

export function languageAttributeKey(name: string, tag: string): string {
  return `${name}:${tag}`
}
