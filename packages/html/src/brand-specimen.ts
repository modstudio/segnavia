import {
  Brand,
  type Brand as BrandValue,
  type ColorPairContrast,
  colorPairContrast,
  Document,
  type Document as DocumentValue,
} from '@segnavia/format'
import { textStyleClass } from './style-names.ts'

export interface BrandSpecimenOptions {
  lang: 'en' | 'he'
}

const LATIN = 'Sphinx of black quartz, judge my vow.'
const HEBREW = 'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃'

const SPECIMEN_STYLE = [
  'main{max-width:60rem;margin:auto;padding:2rem}',
  'h2{margin-block-start:2rem}',
  '.logos{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:1rem}',
  '.logo img{display:block;max-inline-size:100%;max-block-size:8rem}',
  '.colors{display:flex;flex-wrap:wrap;gap:1rem}',
  '.swatch{display:block;width:6rem;height:4rem;border:1px solid currentColor}',
  'figure{margin:0}',
].join('')

function escaped(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

// Rounded down, so a ratio just under a threshold never reads as the threshold.
function shownRatio(ratio: number): string {
  return (Math.floor(ratio * 100) / 100).toFixed(2)
}

function contrastText({ ratio, body, large }: ColorPairContrast): string {
  if (ratio === null) return 'contrast cannot be measured because the background is translucent'
  const verdict = (passes: boolean | null) => (passes ? 'passes' : 'fails')
  return `contrast <bdi>${shownRatio(ratio)}</bdi>, ${verdict(body)} for body text, ${verdict(large)} for large text`
}

function pairHtml(pair: ColorPairContrast): string {
  const text = escaped(pair.text)
  const background = escaped(pair.background)
  return (
    `<figure><div class="pair" style="color:var(--segnavia-color-${text});background:var(--segnavia-color-${background})">` +
    `<p dir="ltr">${LATIN}</p><p dir="rtl">${HEBREW}</p></div>` +
    `<figcaption><bdi dir="ltr" lang="en"><bdi>${text}</bdi> on <bdi>${background}</bdi>: ${contrastText(pair)}</bdi></figcaption></figure>`
  )
}

function pairsHtml(brand: BrandValue): string {
  const pairs = colorPairContrast(brand.tokens ?? {})
  if (pairs.length === 0) return ''
  return (
    '<style>.pairs{display:grid;grid-template-columns:repeat(auto-fit,minmax(16rem,1fr));gap:1rem}.pair{padding:1rem}</style>' +
    `<h2>Color pairs</h2><div class="pairs">${pairs.map(pairHtml).join('')}</div>`
  )
}

function specimenHtml(brand: BrandValue): string {
  const logos = brand.logo
    ? [
        '<figure><div class="logo" data-motif="segnavia:logo"></div><figcaption>primary</figcaption></figure>',
        ...Object.keys(brand.logo.versions ?? {}).map(
          (name) =>
            `<figure><div class="logo" data-motif="segnavia:logo" data-motif-version="${escaped(name)}"></div><figcaption>${escaped(name)}</figcaption></figure>`,
        ),
      ].join('')
    : ''
  const colors = Object.keys(brand.tokens?.colors ?? {})
    .map(
      (name) =>
        `<figure><span class="swatch" style="background:var(--segnavia-color-${escaped(name)})"></span><figcaption>${escaped(name)}</figcaption></figure>`,
    )
    .join('')
  const families = Object.keys(brand.tokens?.fontFamilies ?? {})
    .map(
      (name) =>
        `<section style="font-family:var(--segnavia-family-${escaped(name)})"><h3>${escaped(name)}</h3><p dir="ltr">${LATIN}</p><p dir="rtl">${HEBREW}</p></section>`,
    )
    .join('')
  const styles = Object.keys(brand.textStyles ?? {})
    .map(
      (name) =>
        `<section><h3>${escaped(name)}</h3><p class="${textStyleClass(escaped(name))}" dir="ltr">${LATIN}</p>` +
        `<p class="${textStyleClass(escaped(name))}" dir="rtl">${HEBREW}</p></section>`,
    )
    .join('')
  return [
    `<style>${SPECIMEN_STYLE}</style><main><h1>Brand specimen</h1>`,
    logos ? `<h2>Logo</h2><div class="logos">${logos}</div>` : '',
    `<h2>Colors</h2><div class="colors">${colors}</div>`,
    pairsHtml(brand),
    `<h2>Font families</h2>${families}<h2>Text styles</h2>${styles}</main>`,
  ].join('')
}

export function brandSpecimen(input: BrandValue, options: BrandSpecimenOptions): DocumentValue {
  const brand = Brand.parse(input)
  return Document.parse({
    type: 'document',
    kind: 'book',
    title: 'Brand specimen',
    mode: 'continuous',
    settings: { scripts: 'refuse', dir: options.lang === 'he' ? 'rtl' : 'ltr', lang: options.lang },
    style: brand,
    children: [{ type: 'flow', title: 'Brand specimen', html: specimenHtml(brand) }],
  })
}
