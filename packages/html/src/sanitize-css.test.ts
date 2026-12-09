import { describe, expect, test } from 'bun:test'
import { cssPreflightFindings, lexicalFindings, sanitizeCss } from './sanitize-css.ts'

const labels = (result: ReturnType<typeof sanitizeCss>) => ({
  css: result.css,
  removed: [...new Set(result.removed.map(({ label }) => label))],
})
const rules = (source: string, dataFonts = false) => labels(sanitizeCss(source, false, dataFonts))
const declarations = (source: string, dataFonts = false) => labels(sanitizeCss(source, true, dataFonts))

describe('CSS sanitizer', () => {
  test('finds network URLs and only undefined no-fallback variables in the single token scan', () => {
    expect(cssPreflightFindings(':root{--defined:red}p{color:var(--defined);border:var(--fallback,1px) solid}')).toEqual([])
    expect(cssPreflightFindings('p{color:var(--outer,var(--nested));background:url("https://example.test/a.png")}')).toEqual([
      { check: 'css-var-invalid', subject: '--nested' },
      { check: 'css-url-network', subject: 'https://example.test/a.png' },
    ])
    expect(cssPreflightFindings('p{color:var(--missing)}')).toEqual([{ check: 'css-var-invalid', subject: '--missing' }])
  })

  test('finds every fetching construct but not same-document fragments', () => {
    expect(
      cssPreflightFindings(
        'p{background:image-set("https://example.test/a.png" 1x);content:src("https://example.test/b.woff2");cursor:-webkit-image-set("https://example.test/c.png" 1x)}',
      ),
    ).toEqual([
      { check: 'css-url-network', subject: 'https://example.test/a.png' },
      { check: 'css-url-network', subject: 'https://example.test/b.woff2' },
      { check: 'css-url-network', subject: 'https://example.test/c.png' },
    ])
    expect(cssPreflightFindings('p{background:url(#f)}')).toEqual([])
  })

  test('removes only fetching declarations and rules', () => {
    expect(rules('a{color:red;background:url(https://example.test/a.png)}b{color:blue}')).toEqual({
      css: 'a{color:red;}b{color:blue}',
      removed: ['url()'],
    })
    expect(declarations('color:red;background:image-set("https://example.test/a.png" 1x);font-weight:bold')).toEqual({
      css: 'color:red;font-weight:bold',
      removed: ['image-set()'],
    })
    expect(rules('@import url(data:image/png;base64,AA==);p{color:red}')).toEqual({ css: 'p{color:red}', removed: ['@import'] })
  })

  test('keeps the source of each removed unit', () => {
    expect(sanitizeCss('a{background:url(first)}b{background:url(second)}', false, false).removed).toEqual([
      { label: 'url()', source: 'background:url(first)' },
      { label: 'url()', source: 'background:url(second)' },
    ])
    expect(
      sanitizeCss('@supports (background:url(first)){a{color:red}}@supports (background:url(second)){b{color:red}}', false, false).removed,
    ).toEqual([
      { label: 'url()', source: '@supports (background:url(first)){a{color:red}}' },
      { label: 'url()', source: '@supports (background:url(second)){b{color:red}}' },
    ])
  })

  test('keeps data images and gates data fonts to font-face and the option', () => {
    const image = 'p{background:url(data:image/png;base64,AA==)}'
    const font = '@font-face{font-family:x;src:url(data:font/woff2;base64,AA==)}'
    expect(rules(image)).toEqual({ css: image, removed: [] })
    expect(rules(font)).toEqual({ css: '', removed: ['data font'] })
    expect(rules(font, true)).toEqual({ css: font, removed: [] })
    expect(rules('p{src:url(data:font/woff2;base64,AA==)}', true)).toEqual({ css: 'p{}', removed: ['url()'] })
    expect(rules('p{background:url(data:image/avif;base64,AA==)}')).toEqual({
      css: 'p{background:url(data:image/avif;base64,AA==)}',
      removed: [],
    })
    expect(rules('p{background:url(data:image/jpg;base64,AA==)}')).toEqual({
      css: 'p{background:url(data:image/jpg;base64,AA==)}',
      removed: [],
    })
  })

  test('decodes fetching names and URL values', () => {
    expect(rules(String.raw`a{background:u\72l(https\3a //example.test/a.png);color:red}`)).toEqual({
      css: 'a{color:red}',
      removed: ['url()'],
    })
    expect(rules(String.raw`@\69mport "https://example.test/a.css";p{color:red}`)).toEqual({ css: 'p{color:red}', removed: ['@import'] })
    expect(declarations(String.raw`background:s\72 c(https://example.test/a.png);color:red`)).toEqual({
      css: 'color:red',
      removed: ['src()'],
    })
  })

  test('handles bad strings without hiding later fetches', () => {
    const sheet = 'p{content:"a\n} .q{background:url(http://probe.test/badstring.png)} .r{content:"}'
    const attribute = "content:'a\n;background:url(http://probe.test/badattr.png);x:'"
    expect(rules(sheet)).toEqual({ css: 'p{content:"a\n} .q{} .r{content:"}', removed: ['url()'] })
    expect(declarations(attribute)).toEqual({ css: "content:'a\n;x:'", removed: ['url()'] })
  })

  test('treats bad URLs as fetching and comments as token boundaries', () => {
    expect(rules('a{background:url(bad"value);color:red}')).toEqual({ css: 'a{color:red}', removed: ['url()'] })
    expect(rules('a{color:red;background:u/**/rl(https://example.test/a.png)}')).toEqual({ css: '', removed: ['url()'] })
    expect(rules('a{color:red}/* url(https://example.test/a.png)')).toEqual({
      css: 'a{color:red}/* url(https://example.test/a.png)',
      removed: [],
    })
  })

  test('cleans nested media rules recursively', () => {
    const source = '@media (min-width:1px){a{color:red;background:url(https://example.test/a.png)}b{color:blue}}p{font-weight:bold}'
    expect(rules(source)).toEqual({ css: '@media (min-width:1px){a{color:red;}b{color:blue}}p{font-weight:bold}', removed: ['url()'] })
  })

  test('emits a parent close once after final nested units without semicolons', () => {
    for (const source of [
      '@font-feature-values X{@styleset{swash:1}}',
      '@page{@top-center{content:"Page"}}',
      '@media print{@page{@top-center{content:"Page"}}.sibling{color:red}}',
      '@media (min-width:1px){@media (max-width:9px){.x{color:red} junk}.y{color:blue}}',
    ]) {
      expect(rules(source)).toEqual({ css: source, removed: [] })
    }
  })

  test('keeps only image sets whose every item is an allowed data image', () => {
    const kept = 'p{background:image-set(url(data:image/png;base64,AA==) 1x)}'
    const removed = 'p{background:image-set("data:image/png;base64,AA==" 1x, "http://x/a.png" 2x)}'
    expect(rules(kept)).toEqual({ css: kept, removed: [] })
    expect(rules(removed)).toEqual({ css: 'p{}', removed: ['image-set()'] })
    expect(lexicalFindings(removed, false)).toEqual(['image-set()'])
  })

  test('the independent audit fails closed on every fetching spelling, including strings', () => {
    const cases = [
      ['p{content:"url(https://example.test/a.png)"}', 'url()'],
      ['p{content:"src(https://example.test/a.png)"}', 'src()'],
      ['p{content:"image-set(https://example.test/a.png)"}', 'image-set()'],
      ['p{content:"-webkit-image-set(https://example.test/a.png)"}', 'image-set()'],
      ['p{content:"@import https://example.test/a.css"}', '@import'],
      [String.raw`p{content:"u\72l(https://example.test/a.png)"}`, 'url()'],
      ['p{content:"u/**/rl(https://example.test/a.png)"}', 'url()'],
    ] as const
    for (const [source, finding] of cases) expect(rules(source)).toEqual({ css: '', removed: [finding] })
  })

  test('the independent audit permits allowed data URLs', () => {
    expect(rules('p{content:"url(data:image/png;base64,AA==)"}')).toEqual({
      css: 'p{content:"url(data:image/png;base64,AA==)"}',
      removed: [],
    })
    expect(rules('p{content:"src(data:font/woff2;base64,AA==)"}', true)).toEqual({
      css: 'p{content:"src(data:font/woff2;base64,AA==)"}',
      removed: [],
    })
  })

  test('keeps only accepted keep-with directions', () => {
    expect(rules('p{--segnavia-keep-with:next}q{--segnavia-keep-with: previous}')).toEqual({
      css: 'p{--segnavia-keep-with:next}q{--segnavia-keep-with: previous}',
      removed: [],
    })
    expect(rules('p{color:red;--segnavia-keep-with:prev}q{--segnavia-keep-with:}')).toEqual({
      css: 'p{color:red;}q{}',
      removed: [
        '--segnavia-keep-with: prev; the accepted values are next and previous',
        '--segnavia-keep-with: ; the accepted values are next and previous',
      ],
    })
    expect(declarations('--segnavia-keep-with: prev; color:red')).toEqual({
      css: ' color:red',
      removed: ['--segnavia-keep-with: prev; the accepted values are next and previous'],
    })
    expect(rules('p{--segnavia-keep-with:NEXT}')).toEqual({
      css: 'p{}',
      removed: ['--segnavia-keep-with: NEXT; the accepted values are next and previous'],
    })
    expect(rules('p{--segnavia-keep-with:next !important}q{--segnavia-keep-with:previous}')).toEqual({
      css: 'p{--segnavia-keep-with:next !important}q{--segnavia-keep-with:previous}',
      removed: [],
    })
  })

  test('does not treat inherited object names as library custom properties', () => {
    for (const source of ['p{constructor:1}', 'p{__proto__:x}']) {
      expect(rules(source)).toEqual({ css: source, removed: [] })
    }
  })

  test('keeps only accepted composer values', () => {
    expect(rules('p{--segnavia-composer:paragraph}q{--segnavia-composer:single-line}')).toEqual({
      css: 'p{--segnavia-composer:paragraph}q{--segnavia-composer:single-line}',
      removed: [],
    })
    expect(rules('p{--segnavia-composer:line}')).toEqual({
      css: 'p{}',
      removed: ['--segnavia-composer: line; the accepted values are paragraph and single-line'],
    })
  })

  test('keeps only accepted hyphenation values', () => {
    expect(rules('p{--segnavia-hyphenate:true}q{--segnavia-hyphenate: false}')).toEqual({
      css: 'p{--segnavia-hyphenate:true}q{--segnavia-hyphenate: false}',
      removed: [],
    })
    expect(rules('p{--segnavia-hyphenate:yes}')).toEqual({
      css: 'p{}',
      removed: ['--segnavia-hyphenate: yes; the accepted values are true and false'],
    })
  })

  test('keeps only accepted word-spacing triples', () => {
    expect(rules('p{--segnavia-word-spacing:0% 100% 1000%}')).toEqual({
      css: 'p{--segnavia-word-spacing:0% 100% 1000%}',
      removed: [],
    })
    expect(rules('p{--segnavia-word-spacing:100% 90% 110%}')).toEqual({
      css: 'p{}',
      removed: [
        '--segnavia-word-spacing: 100% 90% 110%; the accepted values are three percentages in minimum desired maximum order, each from 0% to 1000% with at most two decimal places',
      ],
    })
  })
})
