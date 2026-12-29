import { expect, test } from 'bun:test'
import { Document, deckFromDocument } from '@segnavia/format'
import { htmlSlideDocument } from './print-document.ts'

const slide = '<p data-segnavia-delivery="quietly">Words.</p>'

test('a delivery survives deck lowering and appears before the printed slide text', () => {
  const document = Document.parse({
    type: 'document',
    kind: 'deck',
    title: 'Deck',
    settings: { lang: 'he' },
    deliveries: [{ name: 'quietly', labels: { en: 'Quietly:', he: 'בשקט:' } }],
    children: [{ type: 'slide', content: { kind: 'html', html: slide } }],
  })

  expect(htmlSlideDocument(deckFromDocument(document), slide, { nonce: 'known' })).toContain(
    '<span data-segnavia-delivery-label lang="he" dir="rtl">בשקט:</span> Words.',
  )
})
