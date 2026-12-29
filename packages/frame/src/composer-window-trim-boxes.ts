import { embedFunction } from '@segnavia/html'

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

type TrimCloneStyle<Box> = (element: Box, clone?: Box) => TrimBoxStyle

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

// Chromium truncates computed lengths to layout units before adding them to box positions.
function trimLayoutPixels(value: string): number {
  return Math.trunc((Number.parseFloat(value) || 0) * 64) / 64
}

// A block's margin and the margins of the edge children that nothing separates from it collapse into one: the
// largest positive one plus the most negative one.
export function collapsedTrimMargin<Box extends TrimBox<Box>>(
  element: Box,
  side: 'Top' | 'Bottom',
  styleFor: TrimCloneStyle<Box>,
  clone?: Box,
): number {
  let positive = 0
  let negative = 0
  const clones = new Map<Box, Box>()
  if (clone) clones.set(element, clone)
  const styleOfHeld = (box: Box): TrimBoxStyle => styleFor(box, clones.get(box))
  let held: Box | undefined = element
  while (held) {
    const children: Box[] = Array.from(held.children)
    // trimWindowChildren appends one clone per source child in order, including stubs.
    const clonedChildren = clones.get(held)?.children
    for (const [index, child] of children.entries()) {
      const clonedChild = clonedChildren?.[index]
      if (clonedChild) clones.set(child, clonedChild)
    }
    const style = styleOfHeld(held)
    const margin = trimLayoutPixels(style[`margin${side}`])
    positive = Math.max(positive, margin)
    negative = Math.min(negative, margin)
    const separated =
      Number.parseFloat(style[`border${side}Width`]) > 0 || Number.parseFloat(style[`padding${side}`]) > 0 || style.display !== 'block'
    if (separated || style.overflow !== 'visible' || !trimBlockContainer(held, styleOfHeld)) break
    if (side === 'Bottom') children.reverse()
    held = children.find((child) => {
      const childStyle = styleOfHeld(child)
      return childStyle.display !== 'none' && childStyle.cssFloat === 'none' && !/absolute|fixed/.test(childStyle.position)
    })
  }
  return positive + negative
}

// Retained boxes keep their source styles. Stubs override the flow properties below; reading those
// declarations also works before the clone is attached, when computed styles cannot describe it.
function trimCloneStyle(source: Element, clone: Element | undefined, styleFor: StyleReader): TrimBoxStyle {
  const style = styleFor(source)
  const inline = clone instanceof HTMLElement || clone instanceof SVGElement ? clone.style : undefined
  const original = source instanceof HTMLElement || source instanceof SVGElement ? source.style : undefined
  const value = (property: keyof TrimBoxStyle): string => {
    const name = property === 'cssFloat' ? 'float' : property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    const priorityChanged = inline?.getPropertyPriority(name) !== original?.getPropertyPriority(name)
    const changed = inline?.[property] !== original?.[property] || priorityChanged
    const declaration = inline?.[property]
    return changed && declaration !== undefined && declaration !== '' ? declaration : style[property]
  }
  return {
    display: value('display'),
    cssFloat: value('cssFloat'),
    position: value('position'),
    overflow: value('overflow'),
    marginTop: value('marginTop'),
    marginBottom: value('marginBottom'),
    paddingTop: value('paddingTop'),
    paddingBottom: value('paddingBottom'),
    borderTopWidth: value('borderTopWidth'),
    borderBottomWidth: value('borderBottomWidth'),
  }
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

// A generated edge belongs to the parent. Start at the omitted child's margin
// edge so the clone can lay out its own generated content and adjoining margin.
function trimSpacerEdge(source: Element, omitted: Element, side: 'Top' | 'Bottom', styleFor: StyleReader): number {
  const start = side === 'Top'
  const pseudo = styleFor(source, start ? '::before' : '::after')
  if (pseudo.content && pseudo.content !== 'none' && pseudo.content !== 'normal' && pseudo.display !== 'none') {
    const box = omitted.getBoundingClientRect()
    const margin = collapsedTrimMargin(omitted, side, (element) => styleFor(element))
    return start ? box.top - margin : box.bottom + margin
  }
  const style = styleFor(source)
  const inset = trimLayoutPixels(style[`border${side}Width`]) + trimLayoutPixels(style[`padding${side}`])
  const box = source.getBoundingClientRect()
  return start ? box.top + inset : box.bottom - inset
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
  const cloneStyle: TrimCloneStyle<Element> = (original, clone) => trimCloneStyle(original, clone, styleFor)
  const children = Array.from(source.children)
  const hasBox = (child: Element): boolean => styleFor(child).display !== 'none'
  if (actions[0] === 'stub') {
    const omitted = children.slice(0, children.indexOf(first.source)).filter(hasBox)
    const edge = omitted[0]
    const nearest = omitted.at(-1)
    const stub = nearest && first.clone.parentElement?.children[children.indexOf(nearest)]
    if (edge && stub) {
      const top = trimSpacerEdge(source, edge, 'Top', styleFor)
      const margin = collapsedTrimMargin(first.source, 'Top', cloneStyle, first.clone)
      sizeTrimStub(stub, first.source.getBoundingClientRect().top - top - margin)
    }
  }
  if (actions.at(-1) === 'stub') {
    const omitted = children.slice(children.indexOf(last.source) + 1).filter(hasBox)
    const edge = omitted.at(-1)
    const nearest = omitted[0]
    const stub = nearest && last.clone.parentElement?.children[children.indexOf(nearest)]
    if (edge && stub) {
      const bottom = trimSpacerEdge(source, edge, 'Bottom', styleFor)
      const margin = collapsedTrimMargin(last.source, 'Bottom', cloneStyle, last.clone)
      sizeTrimStub(stub, bottom - last.source.getBoundingClientRect().bottom - margin)
    }
  }
}

export function embeddedComposerTrimBoxFunctions(): string {
  return [
    embedFunction('trimBlockContainer', trimBlockContainer),
    embedFunction('trimLayoutPixels', trimLayoutPixels),
    embedFunction('trimSpacerEdge', trimSpacerEdge),
    embedFunction('collapsedTrimMargin', collapsedTrimMargin),
    embedFunction('trimCloneStyle', trimCloneStyle),
    embedFunction('sizeTrimStub', sizeTrimStub),
    embedFunction('addTrimSpacers', addTrimSpacers),
  ].join('\n')
}
