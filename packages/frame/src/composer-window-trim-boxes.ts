import { embedFunction } from '@segnavia/html'

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

export interface TrimBox<Box> {
  readonly children: ArrayLike<Box>
  readonly childNodes: ArrayLike<{ readonly nodeType: number; readonly textContent: string | null }>
}

export type TrimBoxStyle = Record<
  'display' | 'cssFloat' | 'position' | 'overflow' | 'marginTop' | 'marginBottom' | 'paddingTop' | 'paddingBottom',
  string
> &
  Record<'borderTopWidth' | 'borderBottomWidth', string>

// Only a container of block boxes can lose a child without changing how the rest is laid out: text or an
// inline box among the children makes them one line-broken whole.
export function trimBlockContainer<Box extends TrimBox<Box>>(element: Box, styleFor: (element: Box) => TrimBoxStyle): boolean {
  const ownText = Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.textContent?.trim())
  const children = Array.from(element.children)
  return !ownText && children.length > 0 && children.every((child) => !styleFor(child).display.startsWith('inline'))
}

// A block's margin and the margins of the edge children that nothing separates from it collapse into one: the
// largest positive one plus the most negative one.
export function collapsedTrimMargin<Box extends TrimBox<Box>>(
  element: Box,
  side: 'Top' | 'Bottom',
  styleFor: (element: Box) => TrimBoxStyle,
): number {
  let positive = 0
  let negative = 0
  let held: Box | undefined = element
  while (held) {
    const style: TrimBoxStyle = styleFor(held)
    const margin = Number.parseFloat(style[`margin${side}`]) || 0
    positive = Math.max(positive, margin)
    negative = Math.min(negative, margin)
    const separated =
      Number.parseFloat(style[`border${side}Width`]) > 0 || Number.parseFloat(style[`padding${side}`]) > 0 || style.display !== 'block'
    if (separated || style.overflow !== 'visible' || !trimBlockContainer(held, styleFor)) break
    const children: Box[] = Array.from(held.children)
    if (side === 'Bottom') children.reverse()
    held = children.find((child) => {
      const childStyle = styleFor(child)
      return childStyle.display !== 'none' && childStyle.cssFloat === 'none' && !/absolute|fixed/.test(childStyle.position)
    })
  }
  return positive + negative
}

// The stub next to the kept boxes takes the height of all the stubbed ones. It is already a child of the
// container, so no sibling or child-index selector sees an element the source does not have.
function sizeTrimStub(stub: Element, size: number): void {
  if (size <= 0 || !(stub instanceof HTMLElement || stub instanceof SVGElement)) return
  const declarations = [
    ['display', 'block'],
    ['visibility', 'hidden'],
    ['float', 'none'],
    ['position', 'static'],
    ['margin', '0'],
    ['border', '0'],
    ['padding', '0'],
    ['overflow', 'hidden'],
    ['min-block-size', '0'],
    ['max-block-size', 'none'],
    ['block-size', `${String(Math.round(size * 64) / 64)}px`], // layout positions come in 64ths of a pixel
  ] as const
  for (const [property, value] of declarations) stub.style.setProperty(property, value, 'important')
}

// A spacer stands for the stubbed boxes only: the container's own border and padding, and the margins of the
// kept boxes, are laid out by the clone itself.
export function addTrimSpacers(
  source: Element,
  actions: readonly string[],
  kept: readonly { source: Element; clone: Element }[],
  styleFor: StyleReader,
): void {
  const first = kept[0]
  const last = kept.at(-1)
  if (!first || !last) return
  const px = (value: string): number => Number.parseFloat(value) || 0
  const style = styleFor(source)
  const box = source.getBoundingClientRect()
  if (actions[0] === 'stub') {
    const contentTop = box.top + px(style.borderTopWidth) + px(style.paddingTop)
    const before = first.source.getBoundingClientRect().top - contentTop - collapsedTrimMargin(first.source, 'Top', styleFor)
    const stub = first.clone.previousElementSibling
    if (stub) sizeTrimStub(stub, before)
  }
  if (actions.at(-1) === 'stub') {
    const contentBottom = box.bottom - px(style.borderBottomWidth) - px(style.paddingBottom)
    const after = contentBottom - last.source.getBoundingClientRect().bottom - collapsedTrimMargin(last.source, 'Bottom', styleFor)
    const stub = last.clone.nextElementSibling
    if (stub) sizeTrimStub(stub, after)
  }
}

export function embeddedComposerTrimBoxFunctions(): string {
  return [
    embedFunction('trimBlockContainer', trimBlockContainer),
    embedFunction('collapsedTrimMargin', collapsedTrimMargin),
    embedFunction('sizeTrimStub', sizeTrimStub),
    embedFunction('addTrimSpacers', addTrimSpacers),
  ].join('\n')
}
