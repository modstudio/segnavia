import { embedFunction } from '@segnavia/html'

export type WindowTrimAction = 'keep' | 'recurse' | 'stub'

export interface WindowTrimFacts {
  overlaps: boolean
  hasElementChildren: boolean
  inline: boolean
  preserveWhole: boolean
}

export function windowTrimAction(facts: WindowTrimFacts): WindowTrimAction {
  if (!facts.overlaps) return 'stub'
  if (!facts.hasElementChildren || facts.inline || facts.preserveWhole) return 'keep'
  return 'recurse'
}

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

function trimPreservesWhole(element: Element, style: CSSStyleDeclaration, styleFor: StyleReader): boolean {
  const tag = element.tagName.toLowerCase()
  if (/^(table|thead|tbody|tfoot|tr|td|th|caption|col|colgroup)$/.test(tag)) return true
  if (style.display.includes('flex') || style.display.includes('grid')) return true
  if (style.columnCount !== 'auto' && style.columnCount !== '1') return true
  if (style.transform !== 'none') return true
  return (
    counterOrQuoteStyle(style) || counterOrQuoteStyle(styleFor(element, '::before')) || counterOrQuoteStyle(styleFor(element, '::after'))
  )
}

function trimPaintedExtent(element: Element, origin: number, style: CSSStyleDeclaration): TrimExtent {
  const box = element.getBoundingClientRect()
  let top = box.top - origin
  let bottom = box.bottom - origin
  if (style.cssFloat !== 'none' || style.position !== 'static') {
    const descendants = element.querySelectorAll('*')
    for (let index = 0; index < descendants.length; index += 1) {
      const painted = descendants[index]?.getBoundingClientRect()
      if (!painted) continue
      top = Math.min(top, painted.top - origin)
      bottom = Math.max(bottom, painted.bottom - origin)
    }
  }
  return { top, bottom }
}

function unsafeTrimSelectors(sheets: StyleSheetList): boolean {
  const inspect = (rules: CSSRuleList): boolean => {
    for (let index = 0; index < rules.length; index += 1) {
      const rule = rules[index]
      if (!rule) continue
      if ('selectorText' in rule && /:has\s*\(|:empty\b/.test(String(rule.selectorText))) return true
      if ('cssRules' in rule && inspect((rule as CSSGroupingRule).cssRules)) return true
    }
    return false
  }
  for (let index = 0; index < sheets.length; index += 1) {
    try {
      if (inspect(sheets[index]?.cssRules ?? ({} as CSSRuleList))) return true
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
    let preserveWhole = trimPreservesWhole(element, style, styleFor)
    const children = element.children
    for (let index = 0; index < children.length; index += 1) {
      const child = children[index]
      if (child && visit(child)) preserveWhole = true
    }
    const extent = trimPaintedExtent(element, origin, style)
    records.set(element, { ...extent, inline: style.display.startsWith('inline'), preserveWhole })
    return preserveWhole
  }
  visit(root)
  return { records, unsafeFlow: unsafeTrimSelectors(sheets) }
}

function trimStub(source: Element): Element {
  const stub = source.cloneNode(false) as HTMLElement
  stub.removeAttribute('id')
  stub.setAttribute('aria-hidden', 'true')
  stub.style.setProperty('display', 'none', 'important')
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
  for (let held: Element | null = source; held && held !== root; held = held.parentElement) {
    if (!held.parentElement) return ''
    path.push(Array.prototype.indexOf.call(held.parentElement.children, held))
  }
  return path.reverse().join('.')
}

function pinTrimmedListItem(source: Element, clone: Element): void {
  if (source.tagName !== 'LI') return
  clone.setAttribute('value', String((source as HTMLLIElement).value))
}

function trimWindowChildren(
  source: Element,
  clone: Element,
  root: Element,
  window: WindowRange,
  index: WindowTrimIndex,
  styleFor: StyleReader,
): void {
  const sourceRecord = index.records.get(source)
  const kept: { source: Element; clone: Element; record: WindowTrimRecord }[] = []
  for (let childIndex = 0; childIndex < source.children.length; childIndex += 1) {
    const child = source.children[childIndex]
    if (!child) continue
    const record = index.records.get(child)
    if (!record) continue
    const overlaps = record.bottom > window.start && record.top < window.end
    const action = windowTrimAction({
      overlaps,
      hasElementChildren: child.children.length > 0,
      inline: record.inline,
      preserveWhole: index.unsafeFlow || record.preserveWhole,
    })
    if (action === 'stub') {
      clone.append(trimStub(child))
      continue
    }
    const held = child.cloneNode(action === 'keep') as HTMLElement
    held.setAttribute('data-segnavia-trim-path', trimSourcePath(root, child))
    if (action === 'keep') held.setAttribute('data-segnavia-trim-kept', '')
    if (child.getAttribute('dir') === 'auto') held.setAttribute('dir', styleFor(child).direction)
    pinTrimmedListItem(child, held)
    if (action === 'recurse') trimWindowChildren(child, held, root, window, index, styleFor)
    clone.append(held)
    kept.push({ source: child, clone: held, record })
  }
  const first = kept[0]
  const last = kept.at(-1)
  if (!first || !last || !sourceRecord) return
  const sourceBox = source.getBoundingClientRect()
  const before = first.source.getBoundingClientRect().top - sourceBox.top
  const after = sourceBox.bottom - last.source.getBoundingClientRect().bottom
  if (before > 0.5) clone.insertBefore(trimSpacer(source.ownerDocument, before, 'before'), first.clone)
  if (after > 0.5) clone.append(trimSpacer(source.ownerDocument, after, 'after'))
}

export function trimWindowClone(source: Element, window: WindowRange, index: WindowTrimIndex, styleFor: StyleReader): Element {
  if (index.unsafeFlow || index.records.get(source)?.preserveWhole) return source.cloneNode(true) as Element
  const clone = source.cloneNode(false) as Element
  trimWindowChildren(source, clone, source, window, index, styleFor)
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
  for (let blockIndex = 0; blockIndex < blocks.length; blockIndex += 1) {
    const block = blocks[blockIndex]
    if (!block) continue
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
    embedFunction('counterOrQuoteStyle', counterOrQuoteStyle),
    embedFunction('trimPreservesWhole', trimPreservesWhole),
    embedFunction('trimPaintedExtent', trimPaintedExtent),
    embedFunction('unsafeTrimSelectors', unsafeTrimSelectors),
    embedFunction('indexWindowTrimTree', indexWindowTrimTree),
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
