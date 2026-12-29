import { expect, test } from 'bun:test'
import { Document } from './document.ts'

const deliveries = [{ name: 'quietly', labels: { en: 'Quietly' } }]
const marker = 'data-segnavia-delivery="quietly"'
const page = (html: string) => ({ type: 'document', kind: 'page', deliveries, children: [{ type: 'page', body: { html } }] })

test('a delivery needs at least one translation and one declared name per element', () => {
  const input = page(`<p ${marker}>Words</p>`)
  expect(() => Document.parse({ ...input, deliveries: [] })).toThrow('undeclared delivery')
  expect(() => Document.parse({ ...input, deliveries: [{ name: 'quietly', labels: {} }] })).toThrow('at least one language label')
  expect(() => Document.parse(page('<p data-segnavia-delivery="quietly loudly">Words</p>'))).toThrow('needs one name')
  expect(() => Document.parse(page(`<p ${marker} ${marker}>Words</p>`))).toThrow('needs one name')
  expect(() => Document.parse(page('<!-- <img data-segnavia-delivery="missing"> -->'))).not.toThrow()
})

test('a delivery needs an element that can hold a label in body HTML', () => {
  for (const tag of ['br', 'img', 'video']) {
    expect(() => Document.parse(page(`<${tag} ${marker}>`))).toThrow(`cannot label <${tag}>`)
  }
  const book = {
    type: 'document',
    kind: 'book',
    title: 'Book',
    mode: 'continuous',
    deliveries,
    children: [{ type: 'section', title: 'Section', children: [{ type: 'flow', html: 'Words' }] }],
  }
  const html = `<span ${marker}>Words</span>`
  expect(() => Document.parse({ ...book, templates: [{ type: 'template', name: 'layout', html }] })).toThrow('belongs in body HTML')
  const regions = { head: { edge: 'blockStart', html } }
  expect(() => Document.parse({ ...book, parentPages: [{ type: 'parentPage', name: 'body', regions }] })).toThrow('belongs in body HTML')
})
