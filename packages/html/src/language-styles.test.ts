import { expect, test } from 'bun:test'
import { StyleSheet } from '@segnavia/format'
import { applyLanguageStyles } from './language-styles.ts'
import { compileStyleSheet } from './style-compile.ts'

const brand = StyleSheet.parse({
  textStyles: {
    base: { kind: 'paragraph', languages: { he: { fontFamily: ['Hebrew'], sizeAdjust: 88, color: '#123' } }, surroundingMarks: 'phrase' },
    body: { kind: 'paragraph', languages: { he: { fontFamily: ['Hebrew'] }, en: { fontFamily: ['Latin'] } } },
  },
})
const style = StyleSheet.parse({
  textStyles: { child: { kind: 'paragraph', basedOn: 'base', languages: { en: { fontFamily: ['Latin'] } } } },
})
const open = '<p class="segnavia-style-body"'
const hebrew = '<span lang="he" dir="rtl" data-segnavia-language="body:he">'
const latin = '<span lang="en" dir="ltr" data-segnavia-language="body:en">'

test('the closing period stays outside the phrase in either direction', () => {
  expect(applyLanguageStyles(`${open} lang="en">Read שלום.</p>`, { brand, dir: 'rtl' })).toBe(
    `${open} lang="en" dir="ltr">Read ${hebrew}שלום</span>.</p>`,
  )
  expect(applyLanguageStyles(`${open} lang="he">קרא hello.</p>`, { brand, dir: 'ltr' })).toBe(
    `${open} lang="he" dir="rtl">קרא ${latin}hello</span>.</p>`,
  )
})

test('explicit direction wins and document direction never depends on the first letter', () => {
  const input = `${open} dir="ltr" lang="he">שלום</p>${open}>hello</p>`
  expect(applyLanguageStyles(input, { brand, lang: 'he' })).toBe(
    `${open} dir="ltr" lang="he">שלום</p>${open} dir="rtl">${latin}hello</span></p>`,
  )
  expect(applyLanguageStyles(`${open}>שלום</p>`, { brand })).toBe(`${open} dir="ltr">${hebrew}שלום</span></p>`)
})

test('a phrase crosses formatting but stops at elements with ids', () => {
  const input = `${open} lang="en"><em id="a">A שָׁ</em> 2 <b>ב</b><i id="b">ג! B</i><br>ד<img src="x">ה.</p>`
  expect(applyLanguageStyles(input, { brand })).toBe(
    open +
      ' lang="en" dir="ltr"><em id="a">A ' +
      hebrew +
      'שָׁ</span></em> 2 ' +
      hebrew +
      '<b>ב</b></span><i id="b">' +
      hebrew +
      'ג</span>! B</i><br>' +
      hebrew +
      'ד</span><img src="x">' +
      hebrew +
      'ה</span>.</p>',
  )
})

test('author language spans retain direction and content and use the matched script font', () => {
  const input = `${open} lang="en"><span lang="yi" dir="ltr">שלום hi</span><em lang="he">א</em></p>`
  expect(applyLanguageStyles(input, { brand })).toBe(
    open +
      ' lang="en" dir="ltr"><span lang="yi" dir="ltr" data-segnavia-language="body:he">שלום hi</span>' +
      '<em lang="he" dir="rtl" data-segnavia-language="body:he">א</em></p>',
  )
})

test('brand inheritance supplies paired marks and language settings to the document class', () => {
  const input = '<p class="segnavia-style-child" lang="en">A (“שלום”).</p>'
  expect(applyLanguageStyles(input, { brand, style })).toBe(
    '<p class="segnavia-style-child" lang="en" dir="ltr">A ' +
      '<span lang="he" dir="rtl" data-segnavia-language="child:he">(“שלום”)</span>.</p>',
  )
  const result = compileStyleSheet({ brand, document: style })
  expect(result).toHaveProperty('ok', true)
  expect(JSON.stringify(result)).toContain('unicode-bidi:isolate;font-size:88%;font-family:Hebrew;color:#123')
})

test('ordinary styles leave the exact source bytes alone', () => {
  const input = "<P class='segnavia-style-body'>שלום &amp; hello.</P>"
  expect(applyLanguageStyles(input, { style: StyleSheet.parse({ textStyles: { body: { kind: 'paragraph' } } }) })).toBe(input)
})

test('identity and directional containers stay whole and authored languages nest', () => {
  const input =
    `${open} lang="en"><span data-variable="title">A שלום B</span>` +
    `<span dir="auto" data-slot-value="name">John שלום</span>` +
    `<span lang="en">Read <em lang="he">שלום</em></span></p>`
  expect(applyLanguageStyles(input, { brand })).toBe(
    `${open} lang="en" dir="ltr"><span data-variable="title">A ${hebrew}שלום</span> B</span>` +
      `<span dir="auto" data-slot-value="name">John ${hebrew}שלום</span></span>` +
      '<span lang="en" dir="ltr" data-segnavia-language="body:en">Read ' +
      '<em lang="he" dir="rtl" data-segnavia-language="body:he">שלום</em></span></p>',
  )
})

test('only short formatting attributes can repeat at phrase edges', () => {
  for (const [attr, length, count] of [
    ['class', 255, 2],
    ['class', 256, 1],
    ['data-value', 65536, 1],
  ] as const) {
    const start = `<span ${attr}="${'a'.repeat(length)}">`
    const result = applyLanguageStyles(`${open} lang="en">${start}A א</span></p>`, { brand })
    expect(result.split(start).length - 1).toBe(count)
  }
})

test('composite scripts and script-specific directions select the phrase', () => {
  for (const [tag, value, dir] of [
    ['zh', '中文', 'ltr'],
    ['zh-Hant', '漢字', 'ltr'],
    ['ja', '漢かなカナ', 'ltr'],
    ['ko', '한글', 'ltr'],
    ['ff-Adlm', '𞤀', 'rtl'],
    ['az-Arab', 'ا', 'rtl'],
    ['aii', 'ܐ', 'rtl'],
    ['pa-Arab', 'ا', 'rtl'],
  ] as const) {
    const style = StyleSheet.parse({ textStyles: { body: { kind: 'paragraph', languages: { [tag]: { fontFamily: ['Other'] } } } } })
    expect(applyLanguageStyles(`${open} lang="en">${value}.</p>`, { style })).toContain(
      `<span lang="${tag}" dir="${dir}" data-segnavia-language="body:${tag}">${value}</span>.`,
    )
  }
})
