import { expect, test } from 'bun:test'
import { sanitizeNamingImages } from './image-refusals.ts'
import { sanitize } from './sanitize.ts'

const named = (markup: string, origins: Parameters<typeof sanitizeNamingImages>[1] = {}) =>
  sanitizeNamingImages(markup, origins).imageRefusals.map(({ url, reason }) => `${reason} ${url}`)

test('names every image address sanitizing takes out, and no kept one', () => {
  const markup =
    '<div style="background:url(one.png), url(two.png)"><img src="three.png"><video poster="four.png"></video>' +
    '<table background="five.png"></table><picture><source srcset="six.png 1x"></picture>' +
    '<svg><image href="seven.png"/><feImage xlink:href="app:eight"/><use href="file.svg#mark"/></svg></div>' +
    '<style>a{background:url(nine.png)}</style><button style="background:url(ten.png)"><img src="eleven.png"></button>' +
    '<video><source src="clip.webm"></video><img src="https://images.unsplash.com/kept.png">'
  const result = sanitizeNamingImages(markup)

  expect(result.html).toBe(sanitize(markup))
  expect(result.imageRefusals.map((refusal) => refusal.url).sort()).toEqual(
    [
      'app:eight',
      'eleven.png',
      'five.png',
      'four.png',
      'nine.png',
      'one.png',
      'seven.png',
      'six.png',
      'ten.png',
      'three.png',
      'two.png',
    ].sort(),
  )
})

test('names each candidate of a removed srcset, and why', () => {
  const origins = [{ origin: 'https://host.example', kinds: ['image' as const] }]

  expect(named('<img srcset="a.png 1x, https://host.example/b.png 2x">', { origins })).toEqual([
    'not-absolute a.png',
    'removed-markup https://host.example/b.png',
  ])
})

test('names an address removed from one place though another keeps it', () => {
  const address = 'https://images.unsplash.com/x.png'

  expect(named(`<img src="${address}"><table background="${address}"></table>`)).toEqual([`removed-markup ${address}`])
})
