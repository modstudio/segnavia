import { type Document, entryDirection, languageDirection, resolveDirection } from '@segnavia/format'
import { type ChildNode, type Element, isComment, isTag, isText, type ParentNode } from 'domhandler'
import { element, headingTextBlock, linkChildren, text } from './book/dom.ts'
import { parse, serialize } from './sanitize.ts'
import { textStyleClass } from './style-names.ts'

type Declaration = NonNullable<Document['directionTypes']>[number]
type Source = Pick<Document, 'directionTypes' | 'directionLayout' | 'settings'>

function hasContent(node: ChildNode): boolean {
  if (isText(node)) return node.data.trim().length > 0
  if (!isTag(node) || ['script', 'style', 'template'].includes(node.name)) return false
  return node.name === 'img' || node.children.some(hasContent)
}

function decorate(node: Element, declaration: Declaration, source: Source): void {
  const attrs = node.attribs
  if (node.name !== 'span' && attrs['dir'] !== 'rtl' && attrs['dir'] !== 'ltr') {
    attrs['dir'] = languageDirection(attrs['lang']) ?? resolveDirection(source.settings?.dir, source.settings?.lang, '')
  }
  if (declaration.style) attrs['class'] = [attrs['class'], textStyleClass(declaration.style)].filter(Boolean).join(' ')
  if (!node.children.some(hasContent)) attrs['data-segnavia-empty-direction'] = ''
  const marker = declaration.marker
  if (marker) {
    node.children.unshift(
      element(
        'bdi',
        {
          'data-segnavia-direction-marker': '',
          dir: entryDirection(source.settings ?? {}, marker),
        },
        [text(marker)],
      ),
      text(' '),
    )
  }
}

const reset =
  'all:revert!important;font:inherit!important;color:inherit!important;text-align:inherit!important;direction:inherit!important;' +
  'border:0!important;padding:0!important;margin:0!important;background:none!important;'
const cellStyle = reset + 'display:table-cell!important;vertical-align:top!important'

function keepWhole(item: Element): void {
  item.attribs['style'] = (item.attribs['style'] ?? '') + ';break-inside:avoid'
}

function setLayout(items: Element[], source: Source): Element[] {
  const layout = source.directionLayout
  const columns = layout?.columns ?? 3
  if (items.length === 1) {
    const item = items[0]
    if (!item) return items
    if (layout?.centerWhenSingle ?? true) item.attribs['style'] = (item.attribs['style'] ?? '') + ';text-align:center'
    return items
  }
  const groups = new Map<string, Element[]>()
  for (const { name } of source.directionTypes ?? []) groups.set(name, [])
  for (const item of items) groups.get(item.attribs['data-segnavia-type'] ?? '')?.push(item)
  const present = [...groups.values()].filter((group) => group.length)
  const count = String(Math.min(items.length, columns))
  if (present.length === 1 || present.length > columns) {
    items.forEach(keepWhole)
    return [element('div', { 'data-segnavia-direction-set': '', 'data-columns': count, style: 'column-count:' + count }, present.flat())]
  }
  const cells = present.map((group) => element('td', { style: cellStyle }, [element('div', {}, group)]))
  const row = element('tr', { style: reset + 'display:table-row!important' }, cells)
  const body = element('tbody', { style: reset + 'display:table-row-group!important' }, [row])
  const attrs: Record<string, string> = {
    role: 'presentation',
    'data-segnavia-direction-set': '',
    style: reset + 'display:table!important;table-layout:fixed!important;inline-size:100%!important;border-spacing:0!important',
  }
  if (layout?.unevenLimit !== undefined) {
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

function arrange(parent: ParentNode, declarations: Map<string, Declaration>, source: Source, override?: string): void {
  const columns = isTag(parent) ? (parent.attribs['data-columns'] ?? override) : override
  const children: ChildNode[] = []
  let items: Element[] = []
  const flush = () => {
    if (!items.length) return
    if (columns === undefined) children.push(...setLayout(items, source))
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
      if (directionBlock(node, declarations, source)) {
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
  arrange(tree, new Map(source.directionTypes.map((entry) => [entry.name, entry])), source)
  return serialize(tree)
}
