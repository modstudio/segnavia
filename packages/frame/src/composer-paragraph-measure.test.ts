import { expect, test } from 'bun:test'
import { paragraphComposerScript } from './composer-paragraph.ts'
import { measuredTokens } from './composer-paragraph-measure.ts'

function measuringParagraph(authoredStyle: string | null) {
  let styleAttribute = authoredStyle
  const text = { nodeType: 3, data: 'a a', parentElement: {} }
  const paragraph = {
    nodeType: 1,
    childNodes: [text],
    getAttribute: (name: string) => (name === 'style' ? styleAttribute : null),
    setAttribute: (name: string, value: string) => {
      if (name === 'style') styleAttribute = value
    },
    removeAttribute: (name: string) => {
      if (name === 'style') styleAttribute = null
    },
  }
  Reflect.set(text, 'parentElement', paragraph)
  const range = {
    setStart: () => undefined,
    setEnd: () => undefined,
    getBoundingClientRect: () => {
      const measuring =
        styleAttribute?.includes('text-wrap-mode:nowrap!important') === true &&
        styleAttribute.includes('text-align:start!important') &&
        styleAttribute.includes('text-align-last:auto!important')
      return { width: measuring ? 5 : 500, height: 10 }
    },
  }
  return { paragraph, range }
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
  const { paragraph, range } = measuringParagraph(authoredStyle)
  const tokens: unknown = Reflect.apply(measuredTokens, undefined, [paragraph, new Map(), styleFor, range])
  expect(tokens).toMatchObject([{ width: 5 }, { width: 5 }, { width: 5 }])
  expect(paragraph.getAttribute('style')).toBe(authoredStyle)
})

test('restores the style when measurement fails', () => {
  const authoredStyle = 'color: red'
  const { paragraph, range } = measuringParagraph(authoredStyle)
  Reflect.set(range, 'getBoundingClientRect', () => {
    throw new Error('measurement failed')
  })
  expect(() => {
    Reflect.apply(measuredTokens, undefined, [paragraph, new Map(), styleFor, range])
  }).toThrow('measurement failed')
  expect(paragraph.getAttribute('style')).toBe(authoredStyle)
})

test('embeds the unbroken measurement helper in the paragraph composer', () => {
  expect(paragraphComposerScript()).toContain('measureUnbrokenParagraph')
})
