import { type Book, type Counters, type Document, formatNumber } from '@segnavia/format'
import type { Element, Document as Tree } from 'domhandler'
import { text } from './book/dom.ts'
import { mapBookSectionsHtml } from './record-as-of.ts'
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
  if (start === undefined) return previous + 1
  const value = Number(start)
  if (!/^\d+$/.test(start) || !Number.isSafeInteger(value) || value < 1) {
    throw new Error('Invalid data-start on a counter marker. Use a positive integer to clear this refusal.')
  }
  return value
}

function fill(node: Element, number: string, style?: string): void {
  node.children = [text(number)]
  if (style) node.attribs['class'] = [node.attribs['class'], textStyleClass(style)].filter(Boolean).join(' ')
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

  constructor(counters: Counters) {
    this.counters = counters
  }

  section(): void {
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
    fill(node, number, definition.style)
  }

  collect(html: string): string {
    const index = this.index++
    if (!/data-counter|data-ref|\bid\s*=/i.test(html)) return html
    const tree = parse(html)
    let changed = false
    for (const node of elements(tree.children)) {
      const { id, 'data-counter': counter, 'data-ref': ref } = node.attribs
      if (id) {
        if (this.ids.has(id)) this.duplicates.add(id)
        this.ids.add(id)
      }
      if (counter !== undefined && node.children.length === 0) {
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
      fill(node, number)
    }
  }

  render(html: string): string {
    const tree = this.fragments.get(this.index++)
    return tree ? serialize(tree) : html
  }
}

export function bookCounters(book: Book): { book: Book; markers: CounterMarker[] } {
  const pass = new CounterPass(book.counters ?? {})
  const collected = mapBookSectionsHtml(
    book,
    (html) => pass.collect(html),
    () => {
      pass.section()
    },
  )
  pass.finish()
  return {
    book: pass.markers.length ? mapBookSectionsHtml(collected, (html) => pass.render(html)) : book,
    markers: pass.markers,
  }
}

function mapPrinted(document: Document, apply: (html: string) => string, section?: () => void): Document {
  const children = document.children.map((node) => {
    section?.()
    const page = (child: typeof node): typeof node => {
      if (child.type === 'flow') return { ...child, html: apply(child.html) }
      if (child.type === 'page' && child.body && 'html' in child.body) {
        return { ...child, body: { ...child.body, html: apply(child.body.html) } }
      }
      return child
    }
    return node.type === 'section' ? { ...node, children: node.children.map(page) } : page(node)
  })
  return { ...document, children }
}

export function printedCounters(document: Document): { document: Document; markers: CounterMarker[] } {
  const pass = new CounterPass(document.counters ?? {})
  const collected = mapPrinted(
    document,
    (html) => pass.collect(html),
    () => {
      pass.section()
    },
  )
  pass.finish()
  return {
    document: pass.markers.length ? mapPrinted(collected, (html) => pass.render(html)) : document,
    markers: pass.markers,
  }
}
