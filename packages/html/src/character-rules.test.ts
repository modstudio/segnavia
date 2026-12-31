import { expect, test } from 'bun:test'
import { StyleSheet } from '@segnavia/format'
import { applyLanguageStyles } from './language-styles.ts'
import { compileStyleSheet } from './style-compile.ts'

const brand = StyleSheet.parse({
  tokens: { colors: { ink: '#123456' } },
  textStyles: {
    base: {
      kind: 'paragraph',
      nestedStyles: [
        { style: 'lead', words: 2 },
        { style: 'label', through: '::' },
        { style: 'lead', words: 1 },
      ],
      digitStyle: 'number',
    },
    lead: { kind: 'character', fontSize: { value: 20, unit: 'pt' } },
    label: { kind: 'character', color: { token: 'ink' } },
    number: {
      kind: 'character',
      shading: '#ffeedd',
      border: { width: { value: 1, unit: 'pt' }, color: { token: 'ink' } },
      padding: { inlineStart: { value: 2, unit: 'pt' }, inlineEnd: { value: 3, unit: 'pt' } },
    },
  },
})
const style = StyleSheet.parse({
  textStyles: {
    body: { kind: 'paragraph', basedOn: 'base' },
    mixed: { kind: 'paragraph', basedOn: 'base', languages: { he: { fontFamily: ['Hebrew'], color: '#abc' } } },
    plain: { kind: 'paragraph', basedOn: 'base', nestedStyles: [] },
  },
})
const open = '<p class="segnavia-style-body" dir="rtl">'
const lead = '<span class="segnavia-style-lead">'
const label = '<span class="segnavia-style-label">'
const number = '<span class="segnavia-style-number">'

test('counts across formatting and note calls, keeping maqaf and punctuation with the word', () => {
  const note = '<sup class="segnavia-note-ref"><a href="#n">9</a></sup>'
  const input = open + '  — אב־<b>גד</b>' + note + '\u200b! ה  Name:<i>:</i>  next tail</p>'
  expect(applyLanguageStyles(input, { brand, style })).toBe(
    open + '  — ' + lead + 'אב־<b>גד</b>' + note + '\u200b! ה</span>  ' + label + 'Name:<i>:</i></span>  ' + lead + 'next</span> tail</p>',
  )
})

test('stops on a missing delimiter and takes a short final group without trailing spaces', () => {
  const input = open + 'a b  c d</p>' + open + 'a\u200b </p>'
  expect(applyLanguageStyles(input, { brand, style })).toBe(open + lead + 'a b</span>  c d</p>' + open + lead + 'a</span>\u200b </p>')
})

test('wraps decimal runs across inline formatting and keeps authored overrides innermost', () => {
  const input = open + 'x ١<b style="color:red">２</b>𝟛 Ⅳ ٤.5</p>'
  expect(applyLanguageStyles(input, { brand, style })).toBe(
    open + lead + 'x ' + number + '١<b style="color:red">２</b>𝟛</span></span> Ⅳ ' + number + '٤</span>.' + number + '5</span></p>',
  )
})

test('keeps the language phrase outside the rules and allows an empty list to override inheritance', () => {
  const input = '<p class="segnavia-style-mixed" lang="en">שלום 12 שם</p><p class="segnavia-style-plain">a 3</p>'
  expect(applyLanguageStyles(input, { brand, style })).toBe(
    '<p class="segnavia-style-mixed" lang="en" dir="ltr"><span lang="he" dir="rtl" data-segnavia-language="mixed:he">' +
      lead +
      'שלום ' +
      number +
      '12</span></span> שם</span></p><p class="segnavia-style-plain">a ' +
      number +
      '3</span></p>',
  )
})

function compiledSheets(result: ReturnType<typeof compileStyleSheet>) {
  return result.ok ? result.sheets : []
}

test('compiles the digit style as an ordinary character box with logical padding', () => {
  const result = compileStyleSheet({ brand, document: style })
  expect(result.ok).toBe(true)
  const css = compiledSheets(result).join('')
  expect(css).toContain('.segnavia-style-number{background-color:#ffeedd;border:1pt solid var(--segnavia-color-ink)')
  expect(css).toContain('padding-inline-start:2pt')
  expect(css).toContain('padding-inline-end:3pt')
  expect(css).not.toContain('[object Object]')
})
