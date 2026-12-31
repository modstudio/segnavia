import { expect, test } from 'bun:test'
import { Book, StyleSets, StyleSheet } from '@segnavia/format'
import { bookView } from './book/book-view.ts'
import { applyLanguageStyles } from './language-styles.ts'
import { printedSectionFlows } from './printed-section-flows.ts'
import { compileStyleSheet } from './style-compile.ts'

const style = StyleSheet.parse({
  textStyles: {
    base: { kind: 'paragraph', color: '#111', fontWeight: 400 },
    body: { kind: 'paragraph', basedOn: 'base' },
    digit: { kind: 'character', color: '#fa0' },
  },
})
const styleSets = StyleSets.parse({
  red: { base: { color: '#f00', digitStyle: 'digit', shading: '#aaa', languages: { he: { fontFamily: ['Hebrew'] } } } },
  blue: { base: { color: '#00f', fontWeight: 700, keepLastWords: 2 } },
})
const paragraph = '<p class="segnavia-style-body">שלום 123 last words</p>'

test('continued sections keep direct children and use their own style passes', () => {
  const { html } = printedSectionFlows(
    [
      { id: 'first', html: paragraph + paragraph, styleSet: 'red' },
      { id: 'second', html: paragraph, opens: 'continue', styleSet: 'blue' },
      { id: 'third', html: paragraph, opens: 'continue' },
    ],
    [{ parent: 'body' }],
  )
  const result = applyLanguageStyles(html, { style, printedPages: { styleSets } })
  expect(result.match(/data-segnavia-flow=/g)).toHaveLength(1)
  expect(result.match(/data-segnavia-language="body:he"/g)).toHaveLength(2)
  expect(result.match(/segnavia-style-digit/g)).toHaveLength(2)
  expect(result.match(/text-wrap-mode:nowrap/g)).toHaveLength(1)
  expect(result).toContain('data-segnavia-box-end')
  expect(result).toContain(paragraph)
})

test('the book view carries style sets and marks part content and inherited sections', () => {
  const book = Book.parse({
    title: 'Book',
    mode: 'continuous',
    style,
    styleSets,
    body: [
      {
        id: 'part',
        name: 'part',
        styleSet: 'red',
        html: paragraph,
        children: [
          { title: 'One', id: 'one', html: paragraph },
          { title: 'Two', id: 'two', styleSet: 'blue', html: paragraph },
        ],
      },
    ],
  })
  const view = bookView(book)
  expect(view.styleSets).toEqual(styleSets)
  expect(view.html.match(/data-segnavia-style-set="red"/g)).toHaveLength(2)
  expect(view.html.match(/data-segnavia-style-set="blue"/g)).toHaveLength(1)
})

function compiledCss() {
  const compiled = compileStyleSheet({ document: style, styleSets })
  if (!compiled.ok) throw new Error(compiled.refusal)
  return compiled.sheets.join('')
}

function stanzaCss() {
  const result = compileStyleSheet({
    document: StyleSheet.parse({
      textStyles: {
        base: { kind: 'paragraph', keepTogether: true },
        stanza: { kind: 'paragraph', basedOn: 'base', keepWithNext: true },
      },
    }),
    styleSets: StyleSets.parse({ loose: { base: { keepTogether: false } } }),
  })
  if (!result.ok) throw new Error(result.refusal)
  return result.sheets.join('')
}

test('a style set can turn off an inherited paragraph keep', () => {
  const css = stanzaCss()
  expect(css).toContain(
    '.segnavia-style-stanza:where(:not([data-segnavia-style-set],[data-segnavia-style-set] *))' +
      '{--segnavia-keep-with:next;break-inside:avoid}',
  )
  expect(css).toContain(
    '.segnavia-style-stanza:where([data-segnavia-style-set="loose"],[data-segnavia-style-set="loose"] *)' + '{--segnavia-keep-with:next}',
  )
})

test('the compiler scopes inherited properties and leaves the base style outside the sets', () => {
  const css = compiledCss()
  expect(css).toContain(
    '.segnavia-style-body:where([data-segnavia-style-set="blue"],[data-segnavia-style-set="blue"] *){font-weight:700;color:#00f',
  )
  expect(css).toContain(
    '.segnavia-style-body:where(:not([data-segnavia-style-set],[data-segnavia-style-set] *)){font-weight:400;color:#111',
  )
})
