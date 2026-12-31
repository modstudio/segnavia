import { expect, test } from 'bun:test'
import { bookFromDocument, StyleSheet } from '@segnavia/format'
import { bookView } from './book/book-view.ts'
import { parseDocument } from './document.ts'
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

test('a bracket inside a Hebrew phrase brings its mate and intervening punctuation into the span', () => {
  const paragraph = `${open} lang="en"`
  for (const [phrase, rest] of [
    ['שלום (ענן)', '. And'],
    ['שלום עליכם (ענן)', '. And'],
    ['[שלום] עליכם', '. And'],
    ['שלום {ענן<em>!</em> }', '. And'],
    ['⟨, שלום⟩ עליכם', '. And'],
    ['שלום «ענן»', '. And'],
    ['שלום', '). And'],
    ['שלום (ענן', '2). And'],
    ['שלום (ענן', ']). And'],
    ['שלום (ענן', '］). And'],
  ] as const) {
    expect(applyLanguageStyles(`${paragraph}>${phrase}${rest}</p>`, { brand })).toBe(
      `${paragraph} dir="ltr">${hebrew}${phrase}</span>${rest}</p>`,
    )
  }
  expect(applyLanguageStyles(`${paragraph}>(שלום). And</p>`, { brand })).toBe(`${paragraph} dir="ltr">(${hebrew}שלום</span>). And</p>`)
})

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

test('delivery labels follow authored language, then document language, then declaration order', () => {
  const deliveries = [{ name: 'quietly', labels: { he: 'בשקט:', en: 'Quietly:', 'en-GB': 'Softly:' } }]
  const marker = 'data-segnavia-delivery="quietly"'
  const label = (lang: string, dir: string, value: string) =>
    `<span data-segnavia-delivery-label lang="${lang}" dir="${dir}">${value}</span> `
  const input = `<p lang="he-IL" ${marker}>Read <span lang="en-gb" ${marker}>שלום.</span></p>`
  expect(applyLanguageStyles(input, { deliveries, lang: 'en', dir: 'ltr' })).toBe(
    `<p lang="he-IL" ${marker} dir="rtl">${label('he', 'rtl', 'בשקט:')}Read ` +
      `<span lang="en-gb" ${marker}>${label('en-GB', 'ltr', 'Softly:')}שלום.</span></p>`,
  )
  const inherited = `<p lang="fr"><span ${marker}>Word</span></p>`
  expect(applyLanguageStyles(inherited, { deliveries, lang: 'en-US' })).toContain(label('en', 'ltr', 'Quietly:'))
  expect(applyLanguageStyles(inherited, { deliveries })).toContain(label('he', 'rtl', 'בשקט:'))
  expect(applyLanguageStyles(inherited.replace('fr', 'he'), { deliveries, lang: 'en' })).toContain(label('he', 'rtl', 'בשקט:'))
})

test('a delivery keeps its span whole across scripts and writes escaped text before the words', () => {
  const deliveries = [{ name: 'quietly', labels: { en: '<soft> & low:' } }]
  const input = `${open} lang="en"><span data-segnavia-delivery="quietly">Read שלום.</span></p>`
  expect(applyLanguageStyles(input, { brand, deliveries })).toBe(
    `${open} lang="en" dir="ltr"><span data-segnavia-delivery="quietly">` +
      '<span data-segnavia-delivery-label lang="en" dir="ltr">&lt;soft&gt; &amp; low:</span> ' +
      `Read ${hebrew}שלום</span>.</span></p>`,
  )
})

test('book lowering carries a delivery through the view without storing its label in the flow', () => {
  const html = '<p data-segnavia-delivery="quietly">Words.</p>'
  const document = parseDocument({
    type: 'document',
    kind: 'book',
    title: 'Book',
    mode: 'continuous',
    settings: { lang: 'he' },
    deliveries: [{ name: 'quietly', labels: { en: 'Quietly:', he: 'בשקט:' } }],
    children: [{ type: 'section', title: 'Section', children: [{ type: 'flow', html }] }],
  })
  const view = bookView(bookFromDocument(document))
  expect(view.html).not.toContain('data-segnavia-delivery-label')
  expect(applyLanguageStyles(view.html, view)).toContain('<span data-segnavia-delivery-label lang="he" dir="rtl">בשקט:</span> Words.')
})

const characters = StyleSheet.parse({
  textStyles: {
    accent: { kind: 'character', languages: { he: { fontFamily: ['Accent'] }, en: { fontFamily: ['Outer'] } }, surroundingMarks: 'phrase' },
    inner: { kind: 'character', basedOn: 'accent', languages: { en: { fontFamily: ['English'] } } },
  },
})

test('character phrases use the stretch language and stop the enclosing paragraph run', () => {
  const stretch = '<span class="segnavia-style-inner">'
  const input = `${stretch}Read (שלום)</span>`
  const expected = `${stretch}Read <span lang="he" dir="rtl" data-segnavia-language="inner:he">(שלום)</span></span>`
  expect(applyLanguageStyles(`<p>${input}</p>`, { style: characters, lang: 'en' })).toBe(`<p>${expected}</p>`)
  expect(applyLanguageStyles(`${open} lang="en">א${input}ב</p>`, { brand, style: characters })).toBe(
    `${open} lang="en" dir="ltr">${hebrew}א</span>${expected}${hebrew}ב</span></p>`,
  )
  expect(JSON.stringify(compileStyleSheet({ document: characters }))).toContain(
    '[data-segnavia-language=\\"inner:he\\"]{unicode-bidi:isolate;font-size:100%;font-family:Accent',
  )
})

test('nested character styles isolate once and skip authored language subtrees', () => {
  const input =
    '<p lang="he"><span class="segnavia-style-accent">א<span class="segnavia-style-inner">hello שלום</span>' +
    '<em lang="en"><span class="segnavia-style-inner">hello שלום</span></em></span></p>'
  expect(applyLanguageStyles(input, { style: characters })).toBe(
    '<p lang="he"><span class="segnavia-style-accent">א<span class="segnavia-style-inner">' +
      '<span lang="en" dir="ltr" data-segnavia-language="inner:en">hello</span> שלום</span>' +
      '<em lang="en" dir="ltr" data-segnavia-language="accent:en"><span class="segnavia-style-inner">hello שלום</span></em></span></p>',
  )
})

test('authored language on a character scope uses its own font and preserves direction', () => {
  const input =
    `${open} lang="en"><span class="segnavia-style-inner" lang="he">שלום hello</span>` +
    '<span class="segnavia-style-inner" lang="he" dir="ltr">שלום</span></p>'
  expect(applyLanguageStyles(input, { brand, style: characters })).toBe(
    `${open} lang="en" dir="ltr">` +
      '<span class="segnavia-style-inner" lang="he" dir="rtl" data-segnavia-language="inner:he">שלום hello</span>' +
      '<span class="segnavia-style-inner" lang="he" dir="ltr" data-segnavia-language="inner:he">שלום</span></p>',
  )
})

test('an authored outer character scope keeps the nested scope intact', () => {
  const input = '<p><span class="segnavia-style-accent" lang="he">א<span class="segnavia-style-inner">hello שלום</span>ב</span></p>'
  expect(applyLanguageStyles(input, { style: characters })).toBe(
    '<p><span class="segnavia-style-accent" lang="he" dir="rtl" data-segnavia-language="accent:he">' +
      'א<span class="segnavia-style-inner">hello שלום</span>ב</span></p>',
  )
})

test('a character style on a block resolves direction and isolates phrases', () => {
  const input = '<div class="segnavia-style-inner">Read שלום</div>'
  expect(applyLanguageStyles(input, { style: characters, dir: 'ltr' })).toBe(
    '<div class="segnavia-style-inner" dir="ltr"><span lang="en" dir="ltr" data-segnavia-language="inner:en">Read</span> ' +
      '<span lang="he" dir="rtl" data-segnavia-language="inner:he">שלום</span></div>',
  )
})

test('joins only adjacent column blocks with equal resolved boxes', () => {
  const sheet = StyleSheet.parse({
    tokens: { colors: { gray: '#ddd' } },
    textStyles: {
      base: { kind: 'paragraph', shading: { token: 'gray' } },
      same: { kind: 'paragraph', basedOn: 'base', boxWidth: 'column', color: '#000' },
      different: { kind: 'paragraph', shading: '#eee' },
      short: { kind: 'paragraph', basedOn: 'base', boxWidth: 'text' },
    },
  })
  const html = ['base', 'same', 'different', 'short', 'short', 'base']
    .map((name) => `<p class="segnavia-style-${name}">Text</p>`)
    .join('\n')
  const result = applyLanguageStyles(html, { style: sheet })
  expect(result).toBe(
    html
      .replaceAll('style-short"', 'style-short" dir="auto"')
      .replace('style-base"', 'style-base" data-segnavia-box-end')
      .replace('style-same"', 'style-same" data-segnavia-box-start="base"'),
  )
  const mixed = '<p class="segnavia-style-base segnavia-style-different">One</p><p class="segnavia-style-base">Two</p>'
  expect(applyLanguageStyles(mixed, { style: sheet })).toBe(mixed)
  const rtl = '<p lang="he" class="segnavia-style-short">שלום</p>'
  expect(applyLanguageStyles(rtl, { style: sheet })).toContain('dir="rtl"')
  const inline = html.replaceAll('p>', 'span>').replaceAll('<p ', '<span ')
  expect(applyLanguageStyles(inline, { style: sheet })).toBe(inline)
})

test('joins one padding size with the same size named on every side', () => {
  const edge = { value: 2, unit: 'pt' }
  const sheet = StyleSheet.parse({
    textStyles: {
      one: { kind: 'paragraph', padding: edge },
      sides: { kind: 'paragraph', padding: { blockStart: edge, blockEnd: edge, inlineStart: edge, inlineEnd: edge } },
      partial: { kind: 'paragraph', padding: { blockStart: edge } },
    },
  })
  const html = ['one', 'sides', 'partial'].map((name) => `<p class="segnavia-style-${name}">Text</p>`).join('')
  const result = applyLanguageStyles(html, { style: sheet })
  expect(result.match(/data-segnavia-box-end/g)).toHaveLength(1)
  expect(result).toContain('style-sides" data-segnavia-box-start="one"')
})

test('keeps the inherited final words across inline boundaries without counting note calls', () => {
  const sheet = StyleSheet.parse({
    textStyles: { base: { kind: 'paragraph', keepLastWords: 2 }, body: { kind: 'paragraph', basedOn: 'base' } },
  })
  const source = { style: sheet }
  const marker = '<span data-segnavia-keep-last-words style="text-wrap-mode:nowrap;hyphens:none">'
  const last = 'בְּרֵאשִׁ֖ית־בָּרָ֣א'
  const note = '<sup class="segnavia-note-ref"><a href="#n">1</a></sup>'
  const input = `${open}>one <em>two ${last}</em> end${note}</p>`
  expect(applyLanguageStyles(input, source)).toBe(`${open}>one <em>two ${marker}${last}</span></em>${marker} end${note}</span></p>`)
  for (const value of [`${last} end`, 'one two<br>three four']) {
    const short = `${open}>${value}</p>`
    expect(applyLanguageStyles(short, source)).toBe(short)
  }
  expect(applyLanguageStyles(`${open}>one<br>two three four</p>`, source)).toBe(`${open}>one<br>two ${marker}three four</span></p>`)
})

test('keepLastWords leaves a container of several blocks unwrapped', () => {
  const style = StyleSheet.parse({ textStyles: { kept: { kind: 'paragraph', keepLastWords: 2 } } })
  const html = '<div class="segnavia-style-kept"><p>one two three</p><p>four five six</p></div>'
  expect(applyLanguageStyles(html, { style })).not.toContain('data-segnavia-keep-last-words')
})
