import { describe, expect, test } from 'bun:test'
import { Page, Refusal } from '@segnavia/format'
import { type HtmlPage, htmlElementAttributes, resolvePageHtml } from '@segnavia/html'
import { type WebPageDocumentOptions, webPageDocument } from './web-page.ts'

const links = { protocols: ['https:', 'mailto:'], origins: ['https://give.example'] }

function page(html: string, fields: Record<string, unknown> = {}): HtmlPage {
  return resolvePageHtml(Page.parse({ body: { html }, ...fields }))
}

function build(html: string, options: Partial<WebPageDocumentOptions> = {}, fields: Record<string, unknown> = {}) {
  return webPageDocument(page(html, fields), { head: { title: 'Campaign' }, links, ...options })
}

function refusalOf(run: () => unknown): Refusal {
  try {
    run()
  } catch (error) {
    if (error instanceof Refusal) return error
    throw error
  }
  throw new Error('nothing was refused')
}

function elementsNamed(html: string, name: string) {
  return htmlElementAttributes(html)
    .filter((element) => element.name === name)
    .map((element) => element.attributes)
}

describe('web page document head', () => {
  test('writes every value escaped inside its own attribute', () => {
    const hostile = `"><script>alert(1)</script><a href='x'>&`
    const { html } = build('<p>Body</p>', {
      head: {
        title: `</title>${hostile}`,
        description: hostile,
        canonical: `https://host.example/p?q=${hostile}`,
        icon: `data:image/png;base64,${hostile}`,
        sharingImage: { src: `https://host.example/card.png?q=${hostile}`, alt: hostile },
      },
    })
    expect(elementsNamed(html, 'script')).toEqual([])
    expect(elementsNamed(html, 'a')).toEqual([])
    const address = '%22%3E%3Cscript%3Ealert(1)%3C/script%3E%3Ca%20href=%27x%27%3E&'
    expect(elementsNamed(html, 'meta').filter((attributes) => !attributes['http-equiv'])).toEqual([
      { charset: 'utf-8' },
      { name: 'viewport', content: 'width=device-width,initial-scale=1' },
      { name: 'description', content: hostile },
      { property: 'og:title', content: `</title>${hostile}` },
      { property: 'og:description', content: hostile },
      { property: 'og:url', content: `https://host.example/p?q=${address}` },
      { property: 'og:image', content: `https://host.example/card.png?q=${address}` },
      { property: 'og:image:alt', content: hostile },
    ])
    expect(elementsNamed(html, 'link')).toEqual([
      { rel: 'canonical', href: `https://host.example/p?q=${address}` },
      { rel: 'icon', href: `data:image/png;base64,${hostile}` },
    ])
  })

  test('keeps the host head over the one the author wrote', () => {
    const { html } = build(
      '<html lang="he" class="theme"><head><meta name="viewport" content="width=2000">' +
        '<meta property="og:title" content="Other"></head><body><p>שלום</p></body></html>',
      {},
      { lang: 'en' },
    )
    expect(elementsNamed(html, 'meta').filter((attributes) => attributes['name'] === 'viewport')).toHaveLength(1)
    expect(html).not.toContain('Other')
    expect(elementsNamed(html, 'html')[0]).toEqual({ dir: 'rtl', lang: 'he' })
  })

  test('puts the facts a link preview reads before host styles', () => {
    const { html } = build('<p>Body</p>', { css: '.house{color:red}' })
    expect(html.indexOf('og:title')).toBeLessThan(html.indexOf('.house{color:red}'))
    expect(html.indexOf('.house{color:red}')).toBeLessThan(html.indexOf('<p>Body'))
  })

  test('refuses addresses a public page cannot use, naming what clears them', () => {
    const image = { src: '/card.png', alt: '' }
    for (const [head, subject, clears] of [
      [{ canonical: '/p' }, 'head.canonical', 'absolute http or https URL'],
      [{ canonical: 'javascript:alert(1)' }, 'head.canonical', 'absolute http or https URL'],
      [{ sharingImage: image }, 'head.sharingImage.src', 'absolute http or https URL'],
      [{ sharingImage: { ...image, src: 'data:image/png;base64,AA==' } }, 'head.sharingImage.src', 'absolute http or https URL'],
      [{ icon: '/icon.png' }, 'head.icon', 'absolute URL at an approved origin'],
      [{ icon: 'https://host.example/icon.png' }, 'head.icon', 'add { origin: "https://host.example", kinds: ["image"] } to origins'],
    ] as const) {
      const refusal = refusalOf(() => build('<p>Body</p>', { head: { title: 'P', ...head } }))
      expect(refusal.code).toBe('web-page')
      expect(refusal.subject).toBe(subject)
      expect(refusal.message).toContain(clears)
    }
  })

  test('admits an icon its policy allows', () => {
    const favicon = build('<p>Body</p>', { head: { title: 'P', icon: '\n  data:image/x-icon;base64,AA==\n' } })
    expect(elementsNamed(favicon.html, 'link')).toEqual([{ rel: 'icon', href: 'data:image/x-icon;base64,AA==' }])
    const origins = [{ origin: 'https://host.example', kinds: ['image'] as const }]
    const built = build('<p>Body</p>', { head: { title: 'P', icon: 'https://host.example/icon.png' }, origins: origins.values() })
    expect(elementsNamed(built.html, 'link')).toEqual([{ rel: 'icon', href: 'https://host.example/icon.png' }])
    expect(/img-src ([^;]*)/.exec(built.policy)?.[1]).toContain('https://host.example')
  })
})

describe('web page document isolation', () => {
  test('holds no script and returns a sandboxed policy that refuses them', () => {
    const { html, policy } = build('<p onclick="x()">Body</p><script>x()</script><iframe src="https://give.example"></iframe>')
    expect(html).not.toMatch(/<script|<iframe|onclick/i)
    expect(policy.split('; ')).toContain("script-src 'none'")
    expect(policy.split('; ').at(-1)).toBe('sandbox allow-popups allow-popups-to-escape-sandbox')
  })

  test('keeps admitted links and removes the rest', () => {
    const { html } = build(
      '<a id="in" target="_blank" href="https://give.example/now">In</a><a id="mail" href="mailto:a@give.example">Mail</a><a id="end" href="#end">End</a><a id="out" href="https://other.example/">Out</a><a id="near" href="/give">Near</a>',
    )
    expect(elementsNamed(html, 'a')).toEqual([
      { id: 'in', target: '_blank', href: 'https://give.example/now' },
      { id: 'mail', href: 'mailto:a@give.example' },
      { id: 'end', href: '#end' },
      { id: 'out' },
      { id: 'near' },
    ])
  })

  test('attribute text that looks like a root cannot release a refused link', () => {
    const { html } = build(`<p title="<html><a href='https://other.example/'>x</a>">Body</p>`, {}, { lang: 'en' })
    expect(elementsNamed(html, 'a')).toEqual([])
    expect(elementsNamed(html, 'p')).toEqual([{ title: "<html><a href='https://other.example/'>x</a>" }])
  })

  test('refuses pages it cannot serve whole, naming what clears them', () => {
    const scripted = refusalOf(() => build('<p>Body</p>', {}, { scripts: 'sandboxed' }))
    expect(scripted.subject).toBe('scripts')
    expect(scripted.message).toContain("set scripts to 'refuse'")
    const printedPages = { parents: [{ name: 'body', regions: {} }], parentRules: [{ parent: 'body' }] }
    const printed = refusalOf(() => build('<p>Body</p>', {}, { print: { paper: 'letter' }, printedPages }))
    expect(printed.subject).toBe('printedPages')
    expect(printed.message).toContain('remove printedPages')
    const unfilled = refusalOf(() =>
      build('<h1 data-slot-value="name">Name</h1>', {}, { slots: [{ key: 'name', label: 'Name', type: 'text' }] }),
    )
    expect(unfilled.subject).toBe('slots')
    expect(unfilled.message).toContain('slots "name"; fill the page')
  })
})
