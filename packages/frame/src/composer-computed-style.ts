export type ComputedStyles = WeakMap<Element, CSSStyleDeclaration>

export function computedStyleFor(element: Element, styles: ComputedStyles): CSSStyleDeclaration {
  const held = styles.get(element)
  if (held) return held
  const measured = getComputedStyle(element)
  styles.set(element, measured)
  return measured
}
