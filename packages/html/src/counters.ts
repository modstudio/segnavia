import {
  type Book,
  bookSections,
  type Counters,
  type Document,
  formatNumber,
  isBookContents,
  isPart,
  isPlacedSection,
  resolveDirection,
} from '@segnavia/format'
import { type Element, isTag, type Document as Tree } from 'domhandler'
import { element, text } from './book/dom.ts'
import { bindBookRecordValues, mapBookSectionsHtml } from './record-as-of.ts'
import { elements, parse, serialize } from './sanitize.ts'
import { textStyleClass } from './style-names.ts'

export interface CounterMarker {
  id?: string
  counter: string
  value: number
  text: string
}

function markerValue(node: Element, previous: number): number {
  const start = node.attribs['data-start']
  if (start === undefined) {
    if (previous === Number.MAX_SAFE_INTEGER)
      throw new RangeError('Counter exceeds Number.MAX_SAFE_INTEGER. Restart it with data-start to clear this refusal.')
    return previous + 1
  }
  const value = Number(start)
  if (!/^\d+$/.test(start) || !Number.isSafeInteger(value) || value < 1) {
    throw new Error('Invalid data-start on a counter marker. Use a positive integer to clear this refusal.')
  }
  return value
}

const generated = 'data-segnavia-counter-number'

function marker(node: Element): boolean {
  const child = node.children[0]
  return !child || (node.children.length === 1 && isTag(child) && child.name === 'bdi' && child.attribs[generated] !== undefined)
}

type Direction = Pick<Book, 'dir' | 'lang'>

function fill(node: Element, number: string, direction: Direction, style?: string): void {
  const dir = resolveDirection(direction.dir, direction.lang, number)
  node.children = [element('bdi', { dir, [generated]: '' }, [text(number)])]
  if (!style) return
  const classes = node.attribs['class']?.split(/\s+/) ?? []
  const name = textStyleClass(style)
  if (!classes.includes(name)) node.attribs['class'] = [...classes, name].join(' ')
}

class CounterPass {
  readonly markers: CounterMarker[] = []
  private readonly values = new Map<string, number>()
  private readonly targets = new Map<string, string>()
  private readonly ids = new Set<string>()
  private readonly duplicates = new Set<string>()
  private readonly references: Element[] = []
  private readonly fragments = new Map<number, Tree>()

  private index = 0
  private readonly counters: Counters

  private readonly direction: Direction

  constructor(counters: Counters, direction: Direction) {
    this.direction = direction
    this.counters = counters
  }

  visit(id: string | undefined, section: boolean): void {
    if (id) {
      if (this.ids.has(id)) this.duplicates.add(id)
      this.ids.add(id)
    }
    if (!section) return
    for (const [name, definition] of Object.entries(this.counters)) {
      if (definition.restart === 'section') this.values.delete(name)
    }
  }

  private mark(node: Element, counter: string): void {
    const definition = Object.hasOwn(this.counters, counter) ? this.counters[counter] : undefined
    if (!definition) throw new Error(`Unknown counter ${counter}. Declare it in counters or remove the marker to clear this refusal.`)
    const value = markerValue(node, this.values.get(counter) ?? 0)
    const number = formatNumber(value, definition.format)
    this.values.set(counter, value)
    const id = node.attribs['id']
    if (id) this.targets.set(id, number)
    this.markers.push({ ...(id ? { id } : {}), counter, value, text: number })
    fill(node, number, this.direction, definition.style)
  }

  collect(html: string): string {
    const index = this.index++
    if (!/data-counter|data-ref|\bid\s*=/i.test(html)) return html
    const tree = parse(html)
    let changed = false
    for (const node of elements(tree.children)) {
      const { id, 'data-counter': counter, 'data-ref': ref } = node.attribs
      this.visit(id, false)
      if (counter !== undefined && marker(node)) {
        this.mark(node, counter)
        changed = true
      }
      if (node.name === 'a' && ref === 'number') {
        this.references.push(node)
        changed = true
      }
    }
    if (!changed) return html
    this.fragments.set(index, tree)
    return html
  }

  finish(): void {
    this.index = 0
    if (!this.markers.length && !this.references.length) return
    for (const id of this.duplicates) throw new Error(`Duplicate id ${id}. Give each element a unique id to clear this refusal.`)
    for (const node of this.references) {
      const href = node.attribs['href']
      const number = href?.startsWith('#') ? this.targets.get(href.slice(1)) : undefined
      if (!number)
        throw new Error(
          `Number reference ${href ?? ''} has no target. Point it at a counter marker with a unique id to clear this refusal.`,
        )
      fill(node, number, this.direction)
    }
  }

  render(html: string): string {
    const tree = this.fragments.get(this.index++)
    return tree ? serialize(tree) : html
  }
}

function count<T>(source: T, pass: CounterPass, map: (apply: (html: string) => string, collect: boolean) => T): T {
  map((html) => pass.collect(html), true)
  pass.finish()
  return pass.markers.length ? map((html) => pass.render(html), false) : source
}

export function bookCounters(book: Book): { book: Book; markers: CounterMarker[] } {
  const pass = new CounterPass(book.counters ?? {}, book)
  const records = bookSections(book).some(({ entry }) => 'recordBody' in entry && entry.recordBody !== undefined)
  const bound = records ? bindBookRecordValues(book) : book
  const numbered = count(book, pass, (apply, collect) =>
    mapBookSectionsHtml(
      bound,
      apply,
      collect
        ? (entry) => {
            const section = !isPart(entry) && !isBookContents(entry) && !isPlacedSection(entry) && !('record' in entry && entry.record)
            pass.visit(entry.id, section)
          }
        : undefined,
    ),
  )
  return { book: numbered, markers: pass.markers }
}

function mapPrinted(document: Document, apply: (html: string) => string, pass?: CounterPass): Document {
  const children = document.children.map((node) => {
    if (node.type === 'section' || node.type === 'record' || node.type === 'page') pass?.visit(node.id, node.type === 'section')
    const page = (child: typeof node): typeof node => {
      if (child.type === 'flow') return { ...child, html: apply(child.html) }
      if (child.type === 'page' && child.body && 'html' in child.body) {
        return { ...child, body: { ...child.body, html: apply(child.body.html) } }
      }
      return child
    }
    if (node.type === 'section') return { ...node, children: node.children.map(page) }
    if (node.type === 'record' && node.children) return { ...node, children: node.children.map(page) }
    return page(node)
  })
  return { ...document, children }
}

export function printedCounters(document: Document): { document: Document; markers: CounterMarker[] } {
  const pass = new CounterPass(document.counters ?? {}, document.settings ?? {})
  const numbered = count(document, pass, (apply, collect) => mapPrinted(document, apply, collect ? pass : undefined))
  return { document: numbered, markers: pass.markers }
}
