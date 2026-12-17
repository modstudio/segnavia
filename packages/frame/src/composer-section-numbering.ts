export function flowSectionNumbering(element: Pick<Element, 'getAttribute'>): { counted?: false; restart?: number } | undefined {
  const counted = element.getAttribute('data-numbering-counted')
  const restart = element.getAttribute('data-numbering-restart')
  if (counted !== 'false' && restart === null) return undefined
  return { counted: counted === 'false' ? false : undefined, restart: restart === null ? undefined : Number(restart) }
}
