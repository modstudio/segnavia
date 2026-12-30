import { expect, test } from 'bun:test'
import { refuseActiveDocumentHtml } from './map-document.ts'

test('refuses active content found only in a master head', () => {
  expect(() => {
    refuseActiveDocumentHtml(
      [{ html: '<p>safe</p>' }],
      [{ name: 'unsafe', regions: { head: { edge: 'blockStart', html: '<script>unsafe</script>' } } }],
    )
  }).toThrow('the imported document contains active content')
})

test('refuses active content where an origin is approved', () => {
  expect(() => {
    refuseActiveDocumentHtml([{ html: '<script>unsafe</script>' }], [], {
      origins: [{ origin: 'https://host.example', kinds: ['image'] }],
    })
  }).toThrow('the imported document contains active content')
})
