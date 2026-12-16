import { describe, expect, test } from 'bun:test'
import type { OutlineSource } from '@segnavia/format'
import { composerScript } from './composer.ts'
import { addMissingComposerHeadings, composerTagEntries, stripCloneIds, tagComposerHeadings } from './composer-tags.ts'

class FixtureElement {
  readonly attributes = new Map<string, string>()
  readonly children: FixtureElement[] = []
  readonly style: { insetBlockStart?: string } = {}
  parentNode: FixtureElement | null = null
  textContent = ''

  readonly tagName: string
  readonly top

  constructor(tagName: string, attributes: Record<string, string> = {}, top = 0) {
    this.tagName = tagName
    this.top = top
    for (const [name, value] of Object.entries(attributes)) this.attributes.set(name, value)
  }

  append(...children: FixtureElement[]): this {
    for (const child of children) {
      child.parentNode = this
      this.children.push(child)
    }
    return this
  }

  prepend(child: FixtureElement): void {
    child.parentNode = this
    this.children.unshift(child)
  }

  insertBefore(child: FixtureElement, target: FixtureElement): void {
    child.parentNode = this
    this.children.splice(this.children.indexOf(target), 0, child)
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value)
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name)
  }

  matches(selector: string): boolean {
    return selector.split(',').includes(this.tagName)
  }

  querySelectorAll(selector: string): FixtureElement[] {
    const descendants = this.children.flatMap((child) => [child, ...child.querySelectorAll('*')])
    if (selector === '*') return descendants
    if (selector === '[id]') return descendants.filter((node) => node.getAttribute('id') !== null)
    return descendants.filter((node) => node.matches(selector))
  }

  querySelector(selector: string): FixtureElement | null {
    const id = /^\[id="(.*)"\]$/.exec(selector)?.[1]
    return id === undefined ? null : (this.querySelectorAll('[id]').find((node) => node.getAttribute('id') === id) ?? null)
  }

  getBoundingClientRect(): { top: number } {
    return { top: this.top }
  }
}

class FixtureDocument {
  readonly root: FixtureElement

  constructor(root: FixtureElement) {
    this.root = root
  }

  querySelectorAll(selector: string): FixtureElement[] {
    return [this.root, ...this.root.querySelectorAll('*')].filter((node) => node.matches(selector))
  }

  getElementById(id: string): FixtureElement | null {
    return [this.root, ...this.root.querySelectorAll('*')].find((node) => node.getAttribute('id') === id) ?? null
  }

  createElement(tag: string): FixtureElement {
    return new FixtureElement(tag)
  }
}

const listed = { contents: true, outline: true }
const source = (direction: 'ltr' | 'rtl' = 'ltr'): OutlineSource => ({
  direction,
  depth: 6,
  blocks: ['chapter', 'one', 'three', 'unlisted'],
  headings: [
    { id: 'one', title: direction === 'rtl' ? 'פרק ראשון' : 'One', level: 1, listed, block: 'one' },
    { id: 'three', title: direction === 'rtl' ? 'סעיף שלישי' : 'Three', level: 3, listed, block: 'three' },
    {
      id: 'unlisted',
      title: direction === 'rtl' ? 'לא ברשימה' : 'Unlisted',
      level: 2,
      listed: { contents: true, outline: false },
      block: 'unlisted',
    },
  ],
})

function composedFixture(direction: 'ltr' | 'rtl' = 'ltr') {
  const one = new FixtureElement('h1', { id: 'one' }).append()
  one.textContent = direction === 'rtl' ? 'פרק ראשון' : 'One'
  const oneBody = new FixtureElement('p')
  oneBody.textContent = direction === 'rtl' ? 'גוף הפרק הראשון' : 'Body after the first heading'
  const three = new FixtureElement('h3', { id: 'three' })
  three.textContent = direction === 'rtl' ? 'סעיף שלישי' : 'Three'
  const threeBody = new FixtureElement('p')
  threeBody.textContent = direction === 'rtl' ? 'גוף הסעיף השלישי' : 'Body after the third-rank heading'
  const unlisted = new FixtureElement('h2', { id: 'unlisted' })
  unlisted.textContent = direction === 'rtl' ? 'לא ברשימה' : 'Unlisted'
  const unlistedBody = new FixtureElement('p')
  unlistedBody.textContent = direction === 'rtl' ? 'גוף הכותרת שאינה ברשימה' : 'Body after the unlisted heading'
  const flow = new FixtureElement('section', { id: 'chapter', 'data-segnavia-flow': 'chapter' }).append(
    one,
    oneBody,
    three,
    threeBody,
    unlisted,
    unlistedBody,
  )
  return { document: new FixtureDocument(flow), flow, one, three, unlisted }
}

describe('composer outline tags', () => {
  test('escapes outline titles at the composer script boundary (mutation: drop the less-than escape)', () => {
    const held = source()
    const outline = {
      ...held,
      headings: held.headings.map((heading, index) => (index === 0 ? { ...heading, title: 'Before </script> after' } : heading)),
    }
    const script = composerScript(JSON.stringify({ outline }).replace(/</g, '\\u003c'))
    expect(script.toLowerCase()).not.toContain('</script')
    expect(script).toContain('Before \\u003c/script> after')
  })

  test('places hidden headings on first designed and templated pages (mutation: omit fixed-page heading placement)', () => {
    const script = composerScript('{}')
    expect(script.match(/if\(m===1\)addMissingComposerHeadings\(clone,document,page\.flow,0,outlineEntries\)/g)).toHaveLength(2)
  })

  test('uses structural depths rather than heading ranks, including a right-to-left fixture (mutation: write rank instead of depth)', () => {
    for (const direction of ['ltr', 'rtl'] as const) {
      const fixture = composedFixture(direction)
      tagComposerHeadings(fixture.document as unknown as Document, composerTagEntries(source(direction)))
      expect(fixture.one.getAttribute('aria-level')).toBe('1')
      expect(fixture.three.getAttribute('aria-level')).toBe('2')
    }
  })

  test('removes an unlisted heading from heading semantics', () => {
    const fixture = composedFixture()
    tagComposerHeadings(fixture.document as unknown as Document, composerTagEntries(source()))
    expect(fixture.unlisted.getAttribute('role')).toBe('none')
  })

  test('leaves heading semantics unchanged without outline entries (mutation: remove the undefined-entry returns)', () => {
    const fixture = composedFixture()
    tagComposerHeadings(fixture.document as unknown as Document, undefined)
    addMissingComposerHeadings(fixture.flow as unknown as Element, fixture.document as unknown as Document, 'chapter', 0, undefined)
    expect(fixture.one.getAttribute('role')).toBeNull()
    expect(fixture.one.getAttribute('aria-level')).toBeNull()
    expect(fixture.unlisted.getAttribute('role')).toBeNull()
    expect(fixture.unlisted.getAttribute('aria-level')).toBeNull()
    expect(fixture.flow.children).toHaveLength(6)
  })

  test('adds a direction-isolated hidden heading for a titled part with no heading block', () => {
    const fixture = composedFixture('rtl')
    const outline: OutlineSource = {
      ...source('rtl'),
      blocks: ['chapter', ...source('rtl').blocks],
      headings: [{ id: 'chapter', title: 'חלק ראשון', level: 1, listed, block: 'chapter' }, ...source('rtl').headings],
    }
    const entries = composerTagEntries(outline)
    tagComposerHeadings(fixture.document as unknown as Document, entries)
    addMissingComposerHeadings(fixture.flow as unknown as Element, fixture.document as unknown as Document, 'chapter', 0, entries)
    const heading = fixture.flow.children[0]
    expect(heading?.getAttribute('role')).toBe('heading')
    expect(heading?.getAttribute('aria-level')).toBe('1')
    expect(heading?.getAttribute('dir')).toBe('rtl')
    expect(heading?.textContent).toBe('חלק ראשון')
  })

  test('adds a flow-root hidden heading only to its opening window (mutation: drop the opening condition)', () => {
    const fixture = composedFixture()
    const outline: OutlineSource = {
      ...source(),
      blocks: ['chapter', ...source().blocks],
      headings: [{ id: 'chapter', title: 'Part One', level: 1, listed, block: 'chapter' }, ...source().headings],
    }
    const entries = composerTagEntries(outline)
    const opening = new FixtureElement('section')
    const continuation = new FixtureElement('section')
    addMissingComposerHeadings(opening as unknown as Element, fixture.document as unknown as Document, 'chapter', 24, entries)
    addMissingComposerHeadings(continuation as unknown as Element, fixture.document as unknown as Document, 'chapter', undefined, entries)
    const hidden = [...opening.children, ...continuation.children].filter(
      (node) => node.getAttribute('data-segnavia-outline-heading') !== null,
    )
    expect(hidden).toHaveLength(1)
    expect(hidden[0]?.style.insetBlockStart).toBe('24px')
    expect(opening.children).toHaveLength(1)
    expect(continuation.children).toHaveLength(0)
  })

  test('adds exactly one hidden heading at a designed-section root depth (mutation: treat its first page as a continuation)', () => {
    const fixture = composedFixture()
    const outline: OutlineSource = {
      ...source(),
      blocks: ['chapter', ...source().blocks],
      headings: [{ id: 'chapter', title: 'Designed Part', level: 2, listed, block: 'chapter' }, ...source().headings],
    }
    const designedPage = new FixtureElement('div')
    addMissingComposerHeadings(
      designedPage as unknown as Element,
      fixture.document as unknown as Document,
      'chapter',
      0,
      composerTagEntries(outline),
    )
    const hidden = designedPage.children.filter((node) => node.getAttribute('data-segnavia-outline-heading') !== null)
    expect(hidden).toHaveLength(1)
    expect(hidden[0]?.getAttribute('aria-level')).toBe('1')
  })

  test('hides a non-home clone when it drops the source id', () => {
    const sourceHeading = new FixtureElement('h2', { id: 'continued' }, 120)
    const clone = new FixtureElement('h2', { id: 'continued' }, 0)
    stripCloneIds(clone as unknown as Element, sourceHeading as unknown as Element, 0, 100, 0, (element) => [
      { top: (element as unknown as FixtureElement).top },
    ])
    expect(clone.getAttribute('id')).toBeNull()
    expect(clone.getAttribute('aria-hidden')).toBe('true')
  })
})
