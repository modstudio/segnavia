import { embedFunction } from '@segnavia/html'
import { directlyHoldsInlineContent } from './composer-block-containers.ts'
import { addTrimSpacers, embeddedComposerTrimBoxFunctions, layoutUnitPx } from './composer-window-trim-boxes.ts'
import {
  separatedTrimmedContent,
  trimListInteger,
  trimmedListOrdinal,
  trimSelectorParts,
  trimSelectorSubject,
  trimSensitiveSelectorAffectsFlow,
  type WindowTrimAction,
  windowTrimAction,
  windowTrimDrivesCounterOrQuote,
  windowTrimExtent,
  windowTrimPreservesWhole,
} from './composer-window-trimming-policy.ts'

interface WindowRange {
  start: number
  end: number
}

interface TrimExtent {
  top: number
  bottom: number
}

interface WindowTrimRecord extends TrimExtent {
  holdsInlineContent: boolean
  preserveWhole: boolean
}

interface WindowTrimIndex {
  records: WeakMap<Element, WindowTrimRecord>
  unsafeFlow: boolean
}

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

function trimGeneratedStyleFacts(style: CSSStyleDeclaration) {
  return {
    counterReset: style.counterReset,
    counterSet: style.counterSet,
    counterIncrement: style.counterIncrement,
    content: style.content,
  }
}

function trimOwnExtent(element: Element, origin: number, display: string): TrimExtent | undefined {
  if (display === 'none' || display === 'contents') return undefined
  const box = element.getBoundingClientRect()
  return { top: box.top - origin, bottom: box.bottom - origin }
}

function unsafeTrimSelectors(root: Element, sheets: StyleSheetList): boolean {
  const matches = (selector: string): boolean => root.matches(selector) || root.querySelector(selector) !== null
  const inspect = (rules: CSSRuleList): boolean => {
    for (const rule of Array.from(rules)) {
      if ('selectorText' in rule && trimSensitiveSelectorAffectsFlow(String(rule.selectorText), matches)) return true
      if (rule instanceof CSSGroupingRule && inspect(rule.cssRules)) return true
    }
    return false
  }
  for (const sheet of Array.from(sheets)) {
    try {
      if (inspect(sheet.cssRules)) return true
    } catch {
      return true
    }
  }
  return false
}

export function indexWindowTrimTree(root: Element, origin: number, styleFor: StyleReader, sheets: StyleSheetList): WindowTrimIndex {
  const records = new WeakMap<Element, WindowTrimRecord>()
  const visit = (element: Element): { extent: TrimExtent; unsafeFlow: boolean } => {
    const children = Array.from(element.children, visit)
    const style = styleFor(element)
    const generated = [style, styleFor(element, '::before'), styleFor(element, '::after')]
    const unsafeFlow =
      children.some((child) => child.unsafeFlow) || generated.some((held) => windowTrimDrivesCounterOrQuote(trimGeneratedStyleFacts(held)))
    const preserveWhole = windowTrimPreservesWhole({
      tag: element.tagName.toLowerCase(),
      display: style.display,
      columnCount: style.columnCount,
      columnWidth: style.columnWidth,
      transform: style.transform,
      translate: style.translate,
      rotate: style.rotate,
      scale: style.scale,
    })
    const extent = windowTrimExtent(
      trimOwnExtent(element, origin, style.display),
      children.map((child) => child.extent),
    )
    records.set(element, { ...extent, holdsInlineContent: trimHoldsInlineContent(element), preserveWhole })
    return { extent, unsafeFlow }
  }
  const indexed = visit(root)
  return { records, unsafeFlow: indexed.unsafeFlow || unsafeTrimSelectors(root, sheets) }
}

// A composed paragraph shows its lines as blocks, but they are one line-broken whole.
function trimHoldsInlineContent(element: Element): boolean {
  return directlyHoldsInlineContent(element) || element.querySelector(':scope > [data-segnavia-line]') !== null
}

function cloneTrimElement(source: Element, deep: boolean): Element {
  const clone = source.cloneNode(deep)
  if (!(clone instanceof Element)) throw new Error('a window clone did not produce an element')
  return clone
}

function trimStub(source: Element): Element {
  const stub = cloneTrimElement(source, false)
  stub.removeAttribute('id')
  stub.setAttribute('aria-hidden', 'true')
  if (stub instanceof HTMLElement || stub instanceof SVGElement) stub.style.setProperty('display', 'none', 'important')
  return stub
}

function trimSourcePath(root: Element, source: Element): string {
  const path: number[] = []
  for (let held: Element | null = source; held !== root; held = held.parentElement) {
    if (!held.parentElement) return ''
    path.push(Array.prototype.indexOf.call(held.parentElement.children, held))
  }
  return path.reverse().join('.')
}

function pinTrimmedListItem(source: Element, clone: Element): void {
  if (source.tagName.toLowerCase() !== 'li') return
  const list = source.parentElement
  if (list?.tagName.toLowerCase() !== 'ol') return
  const items = Array.from(list.children).filter((child) => child.tagName.toLowerCase() === 'li')
  const start = list.getAttribute('start')
  const ordinal = trimmedListOrdinal({
    ordered: true,
    start: start === null ? undefined : trimListInteger(start, 1),
    reversed: list.hasAttribute('reversed'),
    values: items.map((item) => {
      const value = item.getAttribute('value')
      return value === null ? undefined : trimListInteger(value, 0)
    }),
    item: items.indexOf(source),
  })
  if (ordinal !== undefined) clone.setAttribute('value', String(ordinal))
}

interface TrimChildrenContext {
  root: Element
  window: WindowRange
  index: WindowTrimIndex
  styleFor: StyleReader
  cloneElement: typeof cloneTrimElement
}

function trimActionFor(source: Element, context: Pick<TrimChildrenContext, 'window' | 'index'>): WindowTrimAction {
  const record = context.index.records.get(source)
  return windowTrimAction({
    overlaps: Boolean(record && record.bottom > context.window.start && record.top < context.window.end),
    hasElementChildren: source.children.length > 0,
    holdsInlineContent: record?.holdsInlineContent ?? false,
    preserveWhole: context.index.unsafeFlow || (record?.preserveWhole ?? false),
  })
}

function trimWindowChildren(source: Element, clone: Element, context: TrimChildrenContext): void {
  const children = Array.from(source.children)
  const actions = children.map((child) => trimActionFor(child, context))
  if (separatedTrimmedContent(actions)) {
    clone.setAttribute('data-segnavia-trim-kept', '')
    for (const child of children) clone.append(context.cloneElement(child, true))
    return
  }
  const kept: { source: Element; clone: Element }[] = []
  for (const [index, child] of children.entries()) {
    const action = actions[index] ?? 'stub'
    if (action === 'stub') {
      clone.append(trimStub(child))
      continue
    }
    const held = context.cloneElement(child, action === 'keep')
    held.setAttribute('data-segnavia-trim-path', trimSourcePath(context.root, child))
    if (action === 'keep') held.setAttribute('data-segnavia-trim-kept', '')
    if (child.getAttribute('dir') === 'auto') held.setAttribute('dir', context.styleFor(child).direction)
    pinTrimmedListItem(child, held)
    if (action === 'recurse') trimWindowChildren(child, held, context)
    clone.append(held)
    kept.push({ source: child, clone: held })
  }
  addTrimSpacers(source, actions, kept, context.styleFor)
}

export function trimWindowClone(
  source: Element,
  window: WindowRange,
  index: WindowTrimIndex,
  adapters: { styleFor: StyleReader; cloneElement?: typeof cloneTrimElement },
): Element {
  const { styleFor, cloneElement = cloneTrimElement } = adapters
  const context = { root: source, window, index, styleFor, cloneElement }
  // The caller has already found this block on the page, so it is never stubbed: it is trimmed or copied whole.
  if (trimActionFor(source, context) !== 'recurse') return cloneElement(source, true)
  const clone = cloneElement(source, false)
  if (source.getAttribute('dir') === 'auto') clone.setAttribute('dir', styleFor(source).direction)
  trimWindowChildren(source, clone, context)
  return clone
}

export function sourceForTrimPath(root: Element, path: string): Element | undefined {
  let source: Element | undefined = root
  if (!path) return source
  for (const part of path.split('.')) source = source?.children[Number(part)]
  return source
}

type TrimLines = readonly { top: number; bottom: number }[]

export function sameTrimmedLines(expected: TrimLines, actual: TrimLines): boolean {
  // Even one Chromium layout unit (1/64 px) can move a printed line by a whole pixel.
  const tolerance = layoutUnitPx() / 2
  return (
    expected.length === actual.length &&
    expected.every((wanted, index) => {
      const placed = actual[index]
      return Boolean(placed && Math.abs(wanted.top - placed.top) <= tolerance && Math.abs(wanted.bottom - placed.bottom) <= tolerance)
    })
  )
}

function trimmedElementMatches(
  held: Element,
  source: Element,
  origins: { source: number; clone: number },
  linesFor: (element: Element, origin: number) => TrimLines,
): boolean {
  const original = sourceForTrimPath(source, held.getAttribute('data-segnavia-trim-path') ?? '')
  if (!original) return false
  return sameTrimmedLines(linesFor(original, origins.source), linesFor(held, origins.clone))
}

export function trimmedWindowMismatchBlocks(
  view: Element,
  flow: Element,
  linesFor: (element: Element, origin: number) => TrimLines,
): number[] {
  const clone = view.firstElementChild
  if (!clone) return []
  const sourceOrigin = flow.getBoundingClientRect().top
  const cloneOrigin = clone.getBoundingClientRect().top
  const mismatches: number[] = []
  const blocks = clone.querySelectorAll('[data-segnavia-block]')
  for (const block of Array.from(blocks)) {
    const source = flow.children[Number(block.getAttribute('data-segnavia-block'))]
    if (!source) continue
    const kept = Array.from(block.querySelectorAll('[data-segnavia-trim-kept]'))
    const origins = { source: sourceOrigin, clone: cloneOrigin }
    const matches = kept.every((held) => trimmedElementMatches(held, source, origins, linesFor))
    if (!matches) mismatches.push(Number(block.getAttribute('data-segnavia-block')))
  }
  return mismatches
}

export function embeddedComposerWindowTrimmingFunctions(): string {
  return [
    embeddedComposerTrimBoxFunctions(),
    embedFunction('windowTrimAction', windowTrimAction),
    embedFunction('windowTrimPreservesWhole', windowTrimPreservesWhole),
    embedFunction('windowTrimDrivesCounterOrQuote', windowTrimDrivesCounterOrQuote),
    embedFunction('windowTrimExtent', windowTrimExtent),
    embedFunction('trimSelectorParts', trimSelectorParts),
    embedFunction('trimSelectorSubject', trimSelectorSubject),
    embedFunction('trimSensitiveSelectorAffectsFlow', trimSensitiveSelectorAffectsFlow),
    embedFunction('trimListInteger', trimListInteger),
    embedFunction('trimmedListOrdinal', trimmedListOrdinal),
    embedFunction('separatedTrimmedContent', separatedTrimmedContent),
    embedFunction('trimGeneratedStyleFacts', trimGeneratedStyleFacts),
    embedFunction('trimOwnExtent', trimOwnExtent),
    embedFunction('unsafeTrimSelectors', unsafeTrimSelectors),
    embedFunction('trimHoldsInlineContent', trimHoldsInlineContent),
    embedFunction('indexWindowTrimTree', indexWindowTrimTree),
    embedFunction('cloneTrimElement', cloneTrimElement),
    embedFunction('trimStub', trimStub),
    embedFunction('trimSourcePath', trimSourcePath),
    embedFunction('pinTrimmedListItem', pinTrimmedListItem),
    embedFunction('trimActionFor', trimActionFor),
    embedFunction('trimWindowChildren', trimWindowChildren),
    embedFunction('trimWindowClone', trimWindowClone),
    embedFunction('sourceForTrimPath', sourceForTrimPath),
    embedFunction('sameTrimmedLines', sameTrimmedLines),
    embedFunction('trimmedElementMatches', trimmedElementMatches),
    embedFunction('trimmedWindowMismatchBlocks', trimmedWindowMismatchBlocks),
  ].join('\n')
}
