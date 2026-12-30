import { expect, test } from 'bun:test'
import { sanitize } from '@segnavia/html'
import { droppedImageAddresses } from './dropped-images.ts'

test('names every image address sanitizing takes out, and no kept one', () => {
  const markup =
    '<div style="background:url(one.png), url(two.png)"><img src="data:image/png;base64,AA==">' +
    '<img srcset="three.png 1x, four.png 2x"><video poster="five.png"></video><table background="six.png"></table>' +
    '<svg><image href="seven.png"/><feImage xlink:href="app:eight"/><use href="file.svg#mark"/></svg></div>' +
    '<style>a{background:url(nine.png)}</style><img src="https://images.unsplash.com/kept.png">'

  expect(droppedImageAddresses(markup, sanitize(markup), {}).sort()).toEqual(
    ['app:eight', 'five.png', 'nine.png', 'one.png', 'seven.png', 'six.png', 'three.png 1x, four.png 2x', 'two.png'].sort(),
  )
})
