import { describe, expect, test } from 'bun:test'
import { activeContentFindings, activeContentText, assetOriginRefusals, findActiveContent, safeImageSource, sanitize } from './sanitize.ts'

test('returns structured active-content findings with their asset refusals', () => {
  const html =
    '<form></form><p onclick="go()"></p><img src="https://outside.example/image.png"><style>a{background:url(https://outside.example/style.png)}@import url(https://outside.example/import.css);</style><div style="background:url(https://outside.example/attribute.png)"></div><img srcset="https://outside.example/set.png 2x">'
  const findings = activeContentFindings(html)
  const text = [
    '<form>',
    'p[onclick]',
    'img[src] https://outside.example/image.png at origin https://outside.example is not approved for image; add { origin: "https://outside.example", kinds: ["image"] } to origins to clear this refusal',
    '<style> url()',
    '<style> @import',
    'div[style] url()',
    'img[srcset] https://outside.example/set.png at origin https://outside.example is not approved for image; add { origin: "https://outside.example", kinds: ["image"] } to origins to clear this refusal',
  ]
  expect(findings.map(activeContentText)).toEqual(text)
  expect(findActiveContent(html)).toEqual(text)

  const refusalKey = (refusal: (typeof findings)[number]['refusals'][number]) => `${refusal.kind}:${refusal.url}:${refusal.reason}`
  expect(
    findings
      .flatMap(({ refusals }) => refusals)
      .map(refusalKey)
      .sort(),
  ).toEqual(assetOriginRefusals(html).map(refusalKey).sort())
  expect(findings.find(({ element, construct }) => element === 'style' && construct === 'url()')?.refusals.map(({ url }) => url)).toEqual([
    'https://outside.example/style.png',
  ])
  expect(findings.find(({ element, construct }) => element === 'style' && construct === '@import')?.refusals.map(({ url }) => url)).toEqual(
    ['https://outside.example/import.css'],
  )
  expect(findings.find(({ element, attribute }) => element === 'div' && attribute === 'style')?.refusals.map(({ url }) => url)).toEqual([
    'https://outside.example/attribute.png',
  ])
  expect(findings.filter(({ element }) => element === 'form' || element === 'p').every(({ refusals }) => refusals.length === 0)).toBe(true)
})

test('pairs a CSS refusal once when its removed unit names nested constructs', () => {
  const html = '<style>a{content:src(url(https://outside.example/image.png))}</style>'
  const findings = activeContentFindings(html)
  expect(findings.map(({ construct, refusals }) => ({ construct, urls: refusals.map(({ url }) => url) }))).toEqual([
    { construct: 'src()', urls: [] },
    { construct: 'url()', urls: ['https://outside.example/image.png'] },
  ])
  expect(findings.flatMap(({ refusals }) => refusals)).toEqual(assetOriginRefusals(html))
})

test('pairs repeated CSS constructs with every refusal in source order', () => {
  const html = '<style>a{background:url(https://outside.example/one.png)}b{background:url(https://outside.example/two.png)}</style>'
  expect(findActiveContent(html)).toEqual(['<style> url()'])
  const findings = activeContentFindings(html)
  expect(findings).toHaveLength(1)
  expect(findings[0]?.refusals.map(({ url }) => url)).toEqual(['https://outside.example/one.png', 'https://outside.example/two.png'])
})

test('attributes an import refusal to only the import construct', () => {
  const html = '<div style="@import url(https://outside.example/a.css);">x</div>'
  const findings = activeContentFindings(html)
  expect(findings.map(({ construct, refusals }) => ({ construct, urls: refusals.map(({ url }) => url) }))).toEqual([
    { construct: '@import', urls: ['https://outside.example/a.css'] },
    { construct: 'url()', urls: [] },
  ])
  expect(findings.flatMap(({ refusals }) => refusals)).toEqual(assetOriginRefusals(html))
})

test('deduplicates removed CSS constructs before restoring authored URLs', () => {
  const html = '<style>a{--segnavia-keep-with:url(https://bad.example/a.png)}b{--segnavia-keep-with:url(https://bad.example/a.png)}</style>'
  const keepWith = '<style> --segnavia-keep-with: url(https://bad.example/a.png); the accepted values are next and previous'
  expect(findActiveContent(html)).toEqual(['<style> url()', keepWith, keepWith])
})

test('restores authored URLs in removed CSS labels', () => {
  const options = { origins: [{ origin: 'https://ok.example', kinds: ['image'] as const }] }
  const cases = [
    {
      html: '<p style="--segnavia-keep-with: url(https://ok.example/a.png)">x</p>',
      expected: ['p[style] --segnavia-keep-with: url(https://ok.example/a.png); the accepted values are next and previous'],
    },
    {
      html: '<style>p { --segnavia-keep-with: url(https://ok.example/a.png) }</style>',
      expected: ['<style> --segnavia-keep-with: url(https://ok.example/a.png); the accepted values are next and previous'],
    },
    {
      html: '<p style="--segnavia-keep-with: url(https://bad.example/a.png)">x</p>',
      expected: [
        'p[style] url()',
        'p[style] --segnavia-keep-with: url(https://bad.example/a.png); the accepted values are next and previous',
      ],
    },
  ]

  for (const { html, expected } of cases) {
    expect(findActiveContent(html, options)).toEqual(expected)
    expect(activeContentFindings(html, options).map(activeContentText)).toEqual(expected)
  }
})

test('removes library-owned generated contents markers from author HTML', () => {
  expect(sanitize('<a data-segnavia-generated-contents-page class="segnavia-contents-page" href="#topic">Topic</a>')).toBe(
    '<a class="segnavia-contents-page" href="#topic">Topic</a>',
  )
})

test('removes the library-owned sound handle from author HTML', () => {
  expect(sanitize('<p data-segnavia-sound="0">Authored</p>')).toBe('<p>Authored</p>')
})

const fetches =
  '<svg><image href="https://outside.example/a.png"/><use xlink:href="https://outside.example/s.svg#x"/><filter><feImage href="https://outside.example/f.png"/></filter></svg>'

describe('href fetches', () => {
  test('treats SVG image href attributes as image assets', () => {
    const options = { origins: [{ origin: 'https://images.example', kinds: ['image'] as const }] }
    const approved =
      '<svg><image href="https://images.example/a.png"/><image xlink:href="https://images.example/b.png"/><filter><feImage href="https://images.example/c.png"/></filter></svg>'
    expect(sanitize(approved, options)).toBe(approved)
    expect(assetOriginRefusals(approved, options)).toEqual([])

    const relative = '<svg><image href="images/a.png"/></svg>'
    expect(assetOriginRefusals(relative, options)).toMatchObject([{ url: 'images/a.png', kind: 'image', reason: 'not-absolute' }])
    expect(assetOriginRefusals('<svg><feImage href="https://outside.example/a.png"/></svg>', options)).toMatchObject([
      { url: 'https://outside.example/a.png', kind: 'image', reason: 'unapproved-origin' },
    ])
    expect(sanitize('<svg><image href="#logo"/><image href="data:image/png;base64,AAA"/></svg>', options)).toBe(
      '<svg><image href="#logo"/><image href="data:image/png;base64,AAA"/></svg>',
    )
  })

  test('a link policy does not admit external href fetches', () => {
    const links = { protocols: ['https:', 'mailto:'], fragments: true }
    expect(sanitize(fetches, { links })).toBe('<svg><image/><use/><filter><feImage/></filter></svg>')
  })

  test('the legacy link origin policy does not admit same-origin href fetches', () => {
    const inside = fetches.replaceAll('https://outside.example', 'https://inside.example')
    expect(sanitize(inside, { linkOrigins: ['https://inside.example'] })).toBe('<svg><image/><use/><filter><feImage/></filter></svg>')
  })

  test('a non-link href keeps safe same-document and data image fetches', () => {
    const html = '<svg><use href="#x"/><image href="data:image/png;base64,AAA"/><image href="data:image/bmp;base64,AAA"/></svg>'
    expect(sanitize(html, { links: { protocols: ['https:'], fragments: false } })).toBe(
      '<svg><use href="#x"/><image href="data:image/png;base64,AAA"/><image/></svg>',
    )
    expect(sanitize('<svg><use href="#x"/></svg>', { linkOrigins: ['https://inside.example'] })).toBe('<svg><use href="#x"/></svg>')
  })

  test('judges fetches as the URL parser reads them', () => {
    const html =
      '<svg><image href="&#127;#x"/><image href="&#127;data:image/png;base64,AAA"/></svg><img src="&#127;data:image/png;base64,AAA">'
    expect(sanitize(html, { links: { protocols: ['https:'] } })).toBe('<svg><image/><image/></svg><img>')
    expect(safeImageSource('\x7fdata:image/png;base64,AAA')).toBe(false)
    expect(safeImageSource('\tdata:image/png;base64,AAA')).toBe(true)
    expect(safeImageSource(' data:image/png;base64,AAA')).toBe(true)
  })

  test('still refuses a link whose parser-readable scheme is javascript', () => {
    expect(sanitize('<a href="java&#9;script:alert(1)">x</a>', { links: { protocols: ['https:'] } })).toBe('<a>x</a>')
  })

  test('an SVG link remains governed by LinkPolicy', () => {
    const html = '<svg><a href="https://outside.example">outside</a></svg>'
    expect(sanitize(html, { links: { protocols: ['https:'] } })).toBe(html)
    expect(sanitize(html, { links: { protocols: ['mailto:'] } })).toBe('<svg><a>outside</a></svg>')
  })
})

describe('srcset image origins', () => {
  const options = { origins: [{ origin: 'https://images.example', kinds: ['image'] as const }] }

  test('keeps an approved img srcset when author scripts are refused', () => {
    const html = '<img srcset="https://images.example/small.png 1x, https://images.example/large.png 2x">'
    expect(sanitize(html, options)).toBe(html)
  })

  test('removes a mixed img srcset and names its first refused origin', () => {
    const refused = 'https://outside.example/large.png'
    const html = `<img srcset="https://images.example/small.png 320w, ${refused} 640w">`
    expect(sanitize(html, options)).toBe('<img>')
    expect(findActiveContent(html, options)).toEqual([expect.stringContaining(`${refused} at origin https://outside.example`)] as string[])
  })

  test('judges a picture source srcset by the same image policy', () => {
    const kept = '<picture><source srcset="https://images.example/wide.png 2x"><img></picture>'
    const removed = '<picture><source srcset="https://outside.example/wide.png 2x"><img></picture>'
    expect(sanitize(kept, options)).toBe(kept)
    expect(sanitize(removed, options)).toBe('<picture><source><img></picture>')
  })

  test('keeps a data-image srcset', () => {
    const html = '<img srcset="data:image/png;base64,AAAA 1x, data:image/webp;base64,BBBB 2x">'
    expect(sanitize(html)).toBe(html)
  })

  test('removes an unapproved srcset with an invalid descriptor', () => {
    const html = '<img srcset="https://outside.example/a.png 3q">'
    expect(sanitize(html, options)).toBe('<img>')
    expect(findActiveContent(html, options)).toEqual([
      'img[srcset] srcset could not establish a readable candidate list; use a valid srcset candidate list or a supported data-image srcset to clear this refusal',
    ])
    expect(assetOriginRefusals(html, options)).toEqual([
      {
        url: 'https://outside.example/a.png 3q',
        kind: 'image',
        reason: 'unreadable-srcset',
        message: 'srcset could not establish a readable candidate list',
        advice: 'use a valid srcset candidate list or a supported data-image srcset to clear this refusal',
        adviceFor: 'author',
      },
    ])
  })

  test('removes an approved srcset candidate with two descriptors', () => {
    const html = '<img srcset="https://images.example/a.png 1x 2x">'
    expect(sanitize(html, options)).toBe('<img>')
  })

  test('removes an empty srcset as before', () => {
    expect(sanitize('<img srcset="">', options)).toBe('<img>')
  })
})

test('CSS fragment references do not name asset fetches', () => {
  const html = '<style>.a{fill:url(#grad);clip-path:url("#clip")}</style><svg><rect style="fill:url(#g2)"/></svg>'
  expect(assetOriginRefusals(html)).toEqual([])
})

test('an author refusal-marker literal survives sanitizing unchanged', () => {
  const html = '<style>.a::after{content:"segnavia-refused-asset-0"}</style>'
  expect(sanitize(html)).toBe(html)
})

test('an opaque script source refusal has no origin', () => {
  expect(assetOriginRefusals('<script src="data:text/javascript,alert(1)"></script>')).toEqual([
    {
      url: 'data:text/javascript,alert(1)',
      kind: 'script',
      reason: 'scripts-off',
      message: 'data:text/javascript,alert(1) is refused because scripts are off',
      advice: 'enable scripts to clear this refusal',
      adviceFor: 'host',
    },
  ])
})
