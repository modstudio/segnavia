import {
  type Document,
  defaultDirectionLayout,
  entryDirection,
  flattenTextStyle,
  languageDirection,
  type MergeStyleSheetsResult,
  resolveDirection,
  type TextStyle,
} from '@segnavia/format'
import { type ChildNode, type Element, isComment, isTag, isText, type ParentNode } from 'domhandler'
import { element, headingTextBlock, linkChildren, replace, text } from './book/dom.ts'
import { parse, serialize } from './sanitize.ts'
import { tokenVariable } from './style-compile.ts'
import { textStyleClass } from './style-names.ts'

type Declaration = NonNullable<Document['directionTypes']>[number]
type Source = Pick<Document, 'directionTypes' | 'directionLayout' | 'settings'>

const embeddedContent = new Set(['img', 'svg', 'canvas', 'video', 'audio', 'iframe', 'object', 'embed', 'picture', 'math'])

/** Whether a node shows text or art; a direction that shows neither is empty. */
export function hasContent(node: ChildNode): boolean {
  if (isText(node)) return node.data.trim().length > 0
  if (!isTag(node) || ['script', 'style', 'template'].includes(node.name)) return false
  return embeddedContent.has(node.name) || node.children.some(hasContent)
}

function directionMarker(
  marker: NonNullable<Declaration['marker']>,
  settings: Parameters<typeof entryDirection>[0],
  attrs: Record<string, string> = { 'data-segnavia-direction-marker': '' },
): Element {
  if (typeof marker === 'string') {
    return element('bdi', { ...attrs, dir: entryDirection(settings, marker) }, [text(marker)])
  }
  const { src, alt, height, baselineShift } = marker
  const size = height ? `${String(height.value)}${height.unit}` : '1lh'
  // A margin centers a short picture on its line. The shift moves only the paint, so line measurement never sees it.
  const center = `margin-block-start:max(0px,calc((1lh - ${size}) / 2))!important`
  const lift = baselineShift ? `${String(baselineShift.value)}${baselineShift.unit}` : undefined
  const shift = lift ? `;overflow:visible!important;object-position:50% calc(50% - ${lift})!important` : ''
  const effects = 'transform:none!important;filter:none!important'
  const box = `display:inline!important;block-size:${size}!important;inline-size:auto!important`
  const style = `${box};vertical-align:top!important;${center};${effects}${shift}`
  return element('bdi', attrs, [element('img', { src, alt, style }, [])])
}

function decorate(node: Element, declaration: Declaration, source: Source): void {
  const attrs = node.attribs
  if (node.name !== 'span' && attrs['dir'] !== 'rtl' && attrs['dir'] !== 'ltr') {
    attrs['dir'] = languageDirection(attrs['lang']) ?? resolveDirection(source.settings?.dir, source.settings?.lang, '')
  }
  if (declaration.style) attrs['class'] = [attrs['class'], textStyleClass(declaration.style)].filter(Boolean).join(' ')
  if (!node.children.some(hasContent)) attrs['data-segnavia-empty-direction'] = ''
  const marker = declaration.marker
  if (marker) node.children.unshift(directionMarker(marker, source.settings ?? {}), text(' '))
}

const reset =
  'all:revert!important;font:inherit!important;color:inherit!important;text-align:inherit!important;direction:inherit!important;' +
  'border:0!important;padding:0!important;margin:0!important;background:none!important;'
const cellStyle = `${reset}display:table-cell!important;vertical-align:top!important`

function keepWhole(item: Element): void {
  item.attribs['style'] = `${item.attribs['style'] ?? ''};break-inside:avoid`
}

type Layout = NonNullable<Source['directionLayout']>

function ruleStyle(edge: 'start' | 'end', rule: Layout['ruleAbove']): string {
  if (!rule) return ''
  const { color, width, offset } = rule
  const paint = typeof color === 'string' ? color : tokenVariable('colors', color.token)
  const gap = offset ? `${String(offset.value)}${offset.unit}` : '0'
  return `border-block-${edge}:${String(width.value)}${width.unit} solid ${paint}!important;padding-block-${edge}:${gap}!important;`
}

function planSet(names: string[], types: string[], layout: Layout) {
  if (types.length === 1) return { mode: layout.centerWhenSingle ? 'center' : 'single' } as const
  const groups = names.map((name) => types.flatMap((type, index) => (type === name ? [index] : []))).filter((group) => group.length)
  const columns = Math.min(types.length, layout.columns)
  const mode = groups.length === 1 || groups.length > layout.columns ? 'balance' : 'table'
  return { mode, groups, columns }
}

function setLayout(items: Element[], declarations: Map<string, Declaration>, layout: Layout): Element[] {
  const plan = planSet(
    [...declarations.keys()],
    items.map((item) => item.attribs['data-segnavia-type'] ?? ''),
    layout,
  )
  if (!plan.groups) {
    const item = items[0]
    if (item && plan.mode === 'center') item.attribs['style'] = `${item.attribs['style'] ?? ''};text-align:center`
    return items
  }
  const present = plan.groups.map((group) => group.flatMap((index) => items.slice(index, index + 1)))
  const count = String(plan.columns)
  const rules = ruleStyle('start', layout.ruleAbove) + ruleStyle('end', layout.ruleBelow)
  const set = { 'data-segnavia-direction-set': '', ...(rules ? { 'data-segnavia-direction-rules': rules } : {}) }
  if (plan.mode === 'balance') {
    items.forEach(keepWhole)
    return [element('div', { ...set, 'data-columns': count, ...(rules ? { style: rules } : {}) }, present.flat())]
  }
  const cells = present.map((group) => element('td', { style: cellStyle }, [element('div', {}, group)]))
  const row = element('tr', { style: `${reset}display:table-row!important` }, cells)
  const body = element('tbody', { style: `${reset}display:table-row-group!important` }, [row])
  const attrs: Record<string, string> = {
    role: 'presentation',
    ...set,
    style:
      reset +
      'display:table!important;table-layout:fixed!important;inline-size:100%!important;border-spacing:0!important' +
      (rules ? `;${rules}` : ''),
  }
  if (layout.unevenLimit !== undefined) {
    attrs['data-segnavia-uneven-limit'] = String(layout.unevenLimit)
    attrs['data-segnavia-balance-columns'] = count
  }
  return [element('table', attrs, [body])]
}

function directionBlock(node: Element, declarations: Map<string, Declaration>, source: Source): boolean {
  if (node.attribs['data-segnavia-role'] !== 'direction') return false
  const declaration = declarations.get(node.attribs['data-segnavia-type'] ?? '')
  if (declaration) decorate(node, declaration, source)
  return headingTextBlock(node)
}

function arrange(parent: ParentNode, declarations: Map<string, Declaration>, source: Source & { layout: Layout }, override?: string): void {
  const columns = isTag(parent) ? (parent.attribs['data-columns'] ?? override) : override
  const children: ChildNode[] = []
  let items: Element[] = []
  const flush = () => {
    if (!items.length) return
    if (columns === undefined) children.push(...setLayout(items, declarations, source.layout))
    else {
      items.forEach(keepWhole)
      children.push(...items)
      if (isTag(parent) && parent.attribs['data-columns'] === '1') Reflect.deleteProperty(parent.attribs, 'data-columns')
    }
    items = []
  }
  for (const node of parent.children) {
    if (isTag(node) && node.attribs['data-segnavia-direction-set'] === undefined) {
      arrange(node, declarations, source, columns)
      // A block is decorated either way, and collected into a set only where sets are arranged.
      if (directionBlock(node, declarations, source) && source.layout.arrangement === 'columns') {
        items.push(node)
        continue
      }
    }
    if (!isComment(node) && !(isText(node) && !node.data.trim())) flush()
    children.push(node)
  }
  flush()
  parent.children = children
  linkChildren(parent)
}

export function layoutDirections(html: string, source: Source): string {
  if (!source.directionTypes?.length || !/data-segnavia-role\b/i.test(html)) return html
  const tree = parse(html)
  arrange(tree, new Map(source.directionTypes.map((entry) => [entry.name, entry])), {
    ...source,
    layout: source.directionLayout ?? defaultDirectionLayout,
  })
  return serialize(tree)
}

export function paragraphDecorations(merged: MergeStyleSheetsResult | undefined): Map<string, TextStyle> {
  const styles = new Map<string, TextStyle>()
  if (!merged?.ok) return styles
  const { sheet } = merged
  const entries = Object.entries(sheet.textStyles)
  if (!entries.some(([, { value }]) => value.ruleAbove ?? value.ruleBelow ?? value.marker)) return styles
  for (const origin of ['brand', 'document']) {
    for (const [name, entry] of entries) {
      if (entry.origin !== origin || entry.value.kind !== 'paragraph') continue
      styles.set(
        textStyleClass(name),
        flattenTextStyle(entry.value, (parent) => sheet.textStyles[parent]?.value),
      )
    }
  }
  return styles
}

function insertParagraphMarker(node: Element, marker: NonNullable<TextStyle['marker']>, settings: Parameters<typeof entryDirection>[0]) {
  if (node.children.some((child) => isTag(child) && child.attribs['data-segnavia-paragraph-marker'] !== undefined)) return
  // The gap belongs to a wrapper in the paragraph's direction; the marker inside keeps its own.
  const attrs = { 'data-segnavia-paragraph-marker': '', style: 'user-select:none!important;white-space:nowrap;padding-inline-end:0.25em' }
  const leading = element('span', attrs, [directionMarker(marker, settings, {})])
  const first = node.children[0]
  const afterDirection = first && isTag(first) && first.attribs['data-segnavia-direction-marker'] !== undefined
  const separator = node.children[1]
  const hasSpace = separator && isText(separator) && !separator.data.trim()
  node.children.splice(afterDirection ? (hasSpace ? 2 : 1) : 0, 0, leading)
  linkChildren(node)
}

function decorateParagraph(node: Element, styles: Map<string, TextStyle>, settings: Parameters<typeof entryDirection>[0]): boolean {
  if (!headingTextBlock(node) || node.attribs['data-segnavia-paragraph-rules'] !== undefined) return false
  const classes = new Set(node.attribs['class']?.split(/\s+/))
  const style: Partial<TextStyle> = {}
  for (const [name, entry] of styles) {
    if (classes.has(name)) Object.assign(style, entry)
  }
  const { marker, ruleAbove, ruleBelow } = style
  if (marker) insertParagraphMarker(node, marker, settings)
  if (
    (ruleAbove || ruleBelow) &&
    !(node.parent && isTag(node.parent) && node.parent.attribs['data-segnavia-paragraph-rules'] !== undefined)
  ) {
    const wrapper = element('div', {
      'data-segnavia-paragraph-rules': [...classes].filter((name) => styles.has(name)).join(' '),
    })
    const dir = node.attribs['dir']
    if (dir) wrapper.attribs['dir'] = dir
    replace(node, wrapper)
    const rule = (edge: 'start' | 'end', value: TextStyle['ruleAbove']) =>
      element('div', {
        'data-segnavia-paragraph-rule': edge,
        'aria-hidden': 'true',
        style: `position:relative;z-index:1;${ruleStyle(edge, value)}`,
      })
    if (ruleAbove) wrapper.children.push(rule('start', ruleAbove))
    wrapper.children.push(node)
    if (ruleBelow) wrapper.children.push(rule('end', ruleBelow))
    linkChildren(wrapper)
  }
  return Boolean(ruleAbove ?? ruleBelow ?? marker)
}

export function applyDecorations(
  nodes: Element[],
  styles: Map<string, TextStyle>,
  settings: Parameters<typeof entryDirection>[0],
): boolean {
  let changed = false
  for (const node of nodes) {
    if (decorateParagraph(node, styles, settings)) changed = true
  }
  return changed
}
