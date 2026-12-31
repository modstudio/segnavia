import { expect, test } from 'bun:test'
import { paragraphComposerScript } from './composer-paragraph.ts'
import { appendMeasuredTokens, appendTextTokens, measuredTokens, unbrokenMeasurementStyle } from './composer-paragraph-measure.ts'

function measuringParagraph(authoredStyle: string | null, kept = false) {
  const styles = new Map<object, string | null>()
  const text = { nodeType: 3, data: 'a a', parentElement: { closest: () => null } }
  const span = {
    nodeType: 1,
    childNodes: [text],
    textContent: text.data,
    tagName: 'SPAN',
    closest: () => null,
    matches: (selector: string) => kept && selector === '[data-segnavia-keep-last-words]',
    querySelectorAll: () => [],
    getAttribute(name: string) {
      return name === 'style' ? (styles.get(this) ?? null) : null
    },
    setAttribute: (name: string, value: string) => {
      if (name === 'style') styles.set(span, value)
    },
    removeAttribute: (name: string) => {
      if (name === 'style') styles.set(span, null)
    },
  }
  const paragraph = {
    nodeType: 1,
    childNodes: [span],
    querySelectorAll: () => [span],
    getAttribute(name: string) {
      return name === 'style' ? (styles.get(this) ?? null) : null
    },
    setAttribute: (name: string, value: string) => {
      if (name === 'style') styles.set(paragraph, value)
    },
    removeAttribute: (name: string) => {
      if (name === 'style') styles.set(paragraph, null)
    },
  }
  styles.set(paragraph, authoredStyle)
  styles.set(span, 'white-space: normal')
  Reflect.set(text, 'parentElement', span)
  const range = {
    setStart: () => undefined,
    setEnd: () => undefined,
    getBoundingClientRect: () => {
      const measuring = [paragraph, span].every((element) => element.getAttribute('style')?.includes(unbrokenMeasurementStyle()))
      return { width: measuring ? 5 : 500, height: 10 }
    },
  }
  return { paragraph, range, span }
}

const styleFor = () => ({
  writingMode: 'horizontal-tb',
  font: '16px serif',
  fontKerning: 'auto',
  fontFeatureSettings: 'normal',
  fontVariationSettings: 'normal',
  letterSpacing: 'normal',
  textTransform: 'none',
})

test.each([null, 'color: red; text-align: justify !important'])('measures in an unbroken layout and restores style %p', (authoredStyle) => {
  const { paragraph, range, span } = measuringParagraph(authoredStyle)
  const tokens: unknown = Reflect.apply(measuredTokens, undefined, [paragraph, new Map(), styleFor, range])
  expect(tokens).toMatchObject([{ width: 5 }, { width: 5 }, { width: 5 }])
  expect(paragraph.getAttribute('style')).toBe(authoredStyle)
  expect(span.getAttribute('style')).toBe('white-space: normal')
})

test('charges logical inline box edges once across a run of text', () => {
  const { paragraph, range } = measuringParagraph(null)
  const style = () => ({
    ...styleFor(),
    paddingInlineStart: '3px',
    borderInlineStartWidth: '1px',
    paddingInlineEnd: '6px',
    borderInlineEndWidth: '2px',
  })
  const tokens: unknown = Reflect.apply(measuredTokens, undefined, [paragraph, new Map(), style, range])
  expect(tokens).toMatchObject([{ width: 9 }, { width: 5 }, { width: 13 }])
})

test('restores the style when measurement fails', () => {
  const authoredStyle = 'color: red'
  const { paragraph, range, span } = measuringParagraph(authoredStyle)
  Reflect.set(range, 'getBoundingClientRect', () => {
    throw new Error('measurement failed')
  })
  expect(() => {
    Reflect.apply(measuredTokens, undefined, [paragraph, new Map(), styleFor, range])
  }).toThrow('measurement failed')
  expect(paragraph.getAttribute('style')).toBe(authoredStyle)
  expect(span.getAttribute('style')).toBe('white-space: normal')
})

test('defines the shared unbroken measurement helper in the paragraph composer', () => {
  expect(paragraphComposerScript().match(/function measureUnbrokenLayout\(/g)).toHaveLength(1)
})

test('measures each collapsible space without reusing its cached width', () => {
  const node = { data: ' a ', parentElement: { closest: () => null } }
  const widths = [0, 3, 3]
  let start = 0
  const range = {
    setStart: (_node: unknown, offset: number) => {
      start = offset
    },
    setEnd: () => undefined,
    getBoundingClientRect: () => ({ width: widths[start], height: 9 }),
  }
  const held: unknown[] = []
  const cache = new Map<string, number>()
  Reflect.apply(appendTextTokens, undefined, [node, held, cache, styleFor, 'horizontal-tb', range])
  expect(held).toMatchObject([
    { text: ' ', width: 0 },
    { text: 'a', width: 3 },
    { text: ' ', width: 3 },
  ])
  expect([...cache.keys()]).not.toContainEqual(expect.stringMatching(/\| $/))
})

test('the composer keeps a leading marker in one measured box', () => {
  const marker = {
    nodeType: 1,
    textContent: 'two words',
    tagName: 'BDI',
    matches: (selector: string) => selector === '[data-segnavia-paragraph-marker]',
    getBoundingClientRect: () => ({ width: 32, height: 16 }),
  }
  const tokens: unknown[] = []
  Reflect.apply(appendMeasuredTokens, undefined, [{ childNodes: [marker] }, tokens, new Map(), undefined, 'horizontal-tb', undefined])
  expect(tokens).toEqual([{ kind: 'atomic', text: '', width: 32, node: marker }])
})

test('caches authored graphemes separately for small caps and language-sensitive uppercase', () => {
  const cache = new Map<string, number>()
  let measurements = 0
  const range = {
    setStart: () => undefined,
    setEnd: () => undefined,
    getBoundingClientRect: () => ({ width: ++measurements, height: 10 }),
  }
  const measure = (lang: string, textTransform: string, fontVariantCaps: string) => {
    const node = { data: 'i', parentElement: { closest: () => ({ getAttribute: () => lang }) } }
    const tokens: unknown[] = []
    const style = () => ({ ...styleFor(), textTransform, fontVariantCaps })
    Reflect.apply(appendTextTokens, undefined, [node, tokens, cache, style, 'horizontal-tb', range])
    return tokens
  }
  expect(measure('en', 'none', 'normal')).toMatchObject([{ text: 'i', width: 1 }])
  expect(measure('en', 'none', 'small-caps')).toMatchObject([{ text: 'i', width: 2 }])
  expect(measure('en', 'uppercase', 'normal')).toMatchObject([{ text: 'i', width: 3 }])
  expect(measure('tr', 'uppercase', 'normal')).toMatchObject([{ text: 'i', width: 4 }])
  expect(measure('en', 'none', 'small-caps')).toMatchObject([{ text: 'i', width: 2 }])
})

test('marks every token measured inside the kept range, through nested elements', () => {
  const { paragraph, range } = measuringParagraph(null, true)
  const tokens: unknown = Reflect.apply(measuredTokens, undefined, [paragraph, new Map(), styleFor, range])
  expect(tokens).toMatchObject([
    { kind: 'text', kept: true },
    { kind: 'space', kept: true },
    { kind: 'text', kept: true },
  ])
})
