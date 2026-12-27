import { embedFunction } from '@segnavia/html'
import {
  separatedTrimmedContent,
  trimListInteger,
  trimmedListOrdinal,
  trimSelectorParts,
  trimSelectorSubject,
  trimSensitiveSelectorAffectsFlow,
  type WindowTrimAction,
  windowTrimAction,
  windowTrimProtection,
} from './composer-window-trimming-policy.ts'

export { windowTrimAction } from './composer-window-trimming-policy.ts'

interface WindowRange {
  start: number
  end: number
}

interface TrimExtent {
  top: number
  bottom: number
}

interface WindowTrimRecord extends TrimExtent {
  inline: boolean
  preserveWhole: boolean
}

interface WindowTrimIndex {
  records: WeakMap<Element, WindowTrimRecord>
  unsafeFlow: boolean
}

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration

function counterOrQuoteStyle(style: CSSStyleDeclaration): boolean {
  const counter = `${style.counterReset} ${style.counterSet} ${style.counterIncrement}`
  if (counter.replaceAll('none', '').trim()) return true
  const content = style.content
  return (
    content.includes('open-quote') ||
    content.includes('close-quote') ||
    content.includes('no-open-quote') ||
    content.includes('no-close-quote')
  )
}

function trimPreservesWhole(element: Element, style: CSSStyleDeclaration): boolean {
  const tag = element.tagName.toLowerCase()
  if (/^(table|thead|tbody|tfoot|tr|td|th|caption|col|colgroup)$/.test(tag)) return true
  if (style.display.includes('flex') || style.display.includes('grid')) return true
  if (style.columnCount !== 'auto' && style.columnCount !== '1') return true
  return style.transform !== 'none'
}

function trimPaintedExtent(element: Element, origin: number, style: CSSStyleDeclaration): TrimExtent {
  const box = element.getBoundingClientRect()
  let top = box.top - origin
  let bottom = box.bottom - origin
  if (style.cssFloat !== 'none' || style.position !== 'static') {
    for (const descendant of element.querySelectorAll('*')) {
      const painted = descendant.getBoundingClientRect()
      top = Math.min(top, painted.top - origin)
      bottom = Math.max(bottom, painted.bottom - origin)
    }
  }
  return { top, bottom }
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
  const visit = (element: Element): boolean => {
    const style = styleFor(element)
    const counterOrQuote =
      counterOrQuoteStyle(style) || counterOrQuoteStyle(styleFor(element, '::before')) || counterOrQuoteStyle(styleFor(element, '::after'))
    const protection = windowTrimProtection(trimPreservesWhole(element, style), counterOrQuote)
    let unsafeFlow = protection.unsafeFlow
    for (const child of Array.from(element.children)) unsafeFlow = visit(child) || unsafeFlow
    const extent = trimPaintedExtent(element, origin, style)
    records.set(element, { ...extent, inline: style.display.startsWith('inline'), preserveWhole: protection.preserveWhole })
    return unsafeFlow
  }
  const unsafeFlow = visit(root)
  return { records, unsafeFlow: unsafeFlow || unsafeTrimSelectors(root, sheets) }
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

function trimSpacer(document: Document, size: number, edge: 'before' | 'after'): HTMLElement {
  const spacer = document.createElement('div')
  spacer.setAttribute(`data-segnavia-trim-${edge}`, '')
  spacer.setAttribute('aria-hidden', 'true')
  spacer.style.cssText = `display:block;block-size:${String(Math.max(0, size))}px;margin:0;border:0;padding:0;overflow:hidden;`
  return spacer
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
}

function trimWindowChildren(source: Element, clone: Element, context: TrimChildrenContext): void {
  const children = Array.from(source.children)
  const actions = children.map((child): WindowTrimAction => {
    const record = context.index.records.get(child)
    if (!record) return 'stub'
    return windowTrimAction({
      overlaps: record.bottom > context.window.start && record.top < context.window.end,
      hasElementChildren: child.children.length > 0,
      inline: record.inline,
      preserveWhole: context.index.unsafeFlow || record.preserveWhole,
    })
  })
  if (separatedTrimmedContent(actions)) {
    clone.setAttribute('data-segnavia-trim-kept', '')
    for (const child of children) clone.append(cloneTrimElement(child, true))
    return
  }
  const kept: { source: Element; clone: Element }[] = []
  for (const [index, child] of children.entries()) {
    const action = actions[index] ?? 'stub'
    if (action === 'stub') {
      clone.append(trimStub(child))
      continue
    }
    const held = cloneTrimElement(child, action === 'keep')
    held.setAttribute('data-segnavia-trim-path', trimSourcePath(context.root, child))
    if (action === 'keep') held.setAttribute('data-segnavia-trim-kept', '')
    if (child.getAttribute('dir') === 'auto') held.setAttribute('dir', context.styleFor(child).direction)
    pinTrimmedListItem(child, held)
    if (action === 'recurse') trimWindowChildren(child, held, context)
    clone.append(held)
    kept.push({ source: child, clone: held })
  }
  const first = kept[0]
  const last = kept.at(-1)
  if (!first || !last) return
  const sourceBox = source.getBoundingClientRect()
  const before = first.source.getBoundingClientRect().top - sourceBox.top
  const after = sourceBox.bottom - last.source.getBoundingClientRect().bottom
  if (before > 0.5) clone.insertBefore(trimSpacer(source.ownerDocument, before, 'before'), first.clone)
  if (after > 0.5) clone.append(trimSpacer(source.ownerDocument, after, 'after'))
}

export function trimWindowClone(source: Element, window: WindowRange, index: WindowTrimIndex, styleFor: StyleReader): Element {
  if (index.unsafeFlow || index.records.get(source)?.preserveWhole) return cloneTrimElement(source, true)
  const clone = cloneTrimElement(source, false)
  trimWindowChildren(source, clone, { root: source, window, index, styleFor })
  return clone
}

export function sourceForTrimPath(root: Element, path: string): Element | undefined {
  let source: Element | undefined = root
  if (!path) return source
  for (const part of path.split('.')) source = source?.children[Number(part)]
  return source
}

type TrimLines = readonly { top: number; bottom: number }[]

function sameTrimmedLines(expected: TrimLines, actual: TrimLines): boolean {
  return (
    expected.length === actual.length &&
    expected.every((wanted, index) => {
      const placed = actual[index]
      return Boolean(placed && Math.abs(wanted.top - placed.top) <= 0.5 && Math.abs(wanted.bottom - placed.bottom) <= 0.5)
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
    embedFunction('windowTrimAction', windowTrimAction),
    embedFunction('windowTrimProtection', windowTrimProtection),
    embedFunction('trimSelectorParts', trimSelectorParts),
    embedFunction('trimSelectorSubject', trimSelectorSubject),
    embedFunction('trimSensitiveSelectorAffectsFlow', trimSensitiveSelectorAffectsFlow),
    embedFunction('trimListInteger', trimListInteger),
    embedFunction('trimmedListOrdinal', trimmedListOrdinal),
    embedFunction('separatedTrimmedContent', separatedTrimmedContent),
    embedFunction('counterOrQuoteStyle', counterOrQuoteStyle),
    embedFunction('trimPreservesWhole', trimPreservesWhole),
    embedFunction('trimPaintedExtent', trimPaintedExtent),
    embedFunction('unsafeTrimSelectors', unsafeTrimSelectors),
    embedFunction('indexWindowTrimTree', indexWindowTrimTree),
    embedFunction('cloneTrimElement', cloneTrimElement),
    embedFunction('trimStub', trimStub),
    embedFunction('trimSpacer', trimSpacer),
    embedFunction('trimSourcePath', trimSourcePath),
    embedFunction('pinTrimmedListItem', pinTrimmedListItem),
    embedFunction('trimWindowChildren', trimWindowChildren),
    embedFunction('trimWindowClone', trimWindowClone),
    embedFunction('sourceForTrimPath', sourceForTrimPath),
    embedFunction('sameTrimmedLines', sameTrimmedLines),
    embedFunction('trimmedElementMatches', trimmedElementMatches),
    embedFunction('trimmedWindowMismatchBlocks', trimmedWindowMismatchBlocks),
  ].join('\n')
}
