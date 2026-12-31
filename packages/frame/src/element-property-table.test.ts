import { expect, test } from 'bun:test'
import { ELEMENT_PROPERTIES, ELEMENT_PROPERTY_DESCRIPTORS, ITEM_SETTINGS_TAG } from './element-properties.ts'
import { HEADLESS_ELEMENT_NAMES } from './headless-elements.ts'
import { STYLED_ELEMENT_NAMES } from './styled-elements.ts'

test('the table covers every public frame element and safe event name', () => {
  const tags = new Set<string>(ELEMENT_PROPERTY_DESCRIPTORS.map(({ tag }) => tag))
  for (const tag of [...HEADLESS_ELEMENT_NAMES, ...STYLED_ELEMENT_NAMES, ITEM_SETTINGS_TAG]) expect(tags.has(tag)).toBeTrue()
  for (const { events } of ELEMENT_PROPERTY_DESCRIPTORS) {
    for (const name of events) expect(name).not.toMatch(/(?:once|passive|capture)$/i)
  }
  expect(ELEMENT_PROPERTIES.board.properties).toContain('selected')
  expect(ELEMENT_PROPERTIES.board.properties).toContain('origins')
  for (const property of ['anchors', 'asOf', 'moment'] as const) expect(ELEMENT_PROPERTIES.board.properties).toContain(property)
  for (const element of ['stage', 'thumbnail', 'board', 'page', 'paper', 'document', 'book', 'player'] as const) {
    expect(ELEMENT_PROPERTIES[element].properties).toContain('forms')
  }
  expect(ELEMENT_PROPERTIES.printedPages.properties).not.toContain('forms')
  expect(ELEMENT_PROPERTIES.page.properties).toContain('profile')
  expect(ELEMENT_PROPERTIES.page.properties).toContain('newId')
  expect(ELEMENT_PROPERTIES.page.events).toEqual([
    'asof',
    'ready',
    'preflight',
    'fontfailure',
    'error',
    'composeprogress',
    'segnavia-link-follow',
  ])
  for (const property of ['anchors', 'asOf', 'moment'] as const) expect(ELEMENT_PROPERTIES.paper.properties).toContain(property)
  expect(ELEMENT_PROPERTIES.paper.events).toEqual(['asof', 'fontfailure', 'error', 'change', 'marksomitted', 'segnavia-link-follow'])
  expect(ELEMENT_PROPERTIES.book.properties).toContain('profile')
  for (const property of ['anchors', 'asOf', 'moment'] as const) expect(ELEMENT_PROPERTIES.book.properties).toContain(property)
  expect(ELEMENT_PROPERTIES.book.events).toEqual([
    'asof',
    'preflight',
    'fontfailure',
    'ready',
    'error',
    'composeprogress',
    'segnavia-link-follow',
  ])
  expect(ELEMENT_PROPERTIES.document.properties).toContain('profile')
  expect(ELEMENT_PROPERTIES.document.events).toEqual([
    'asof',
    'preflight',
    'fontfailure',
    'error',
    'segnavia-document-slots',
    'segnavia-document-page',
    'segnavia-document-change',
  ])
  expect(ELEMENT_PROPERTIES.stage.properties).toContain('profile')
  for (const property of ['anchors', 'asOf', 'moment'] as const) expect(ELEMENT_PROPERTIES.stage.properties).toContain(property)
  expect(ELEMENT_PROPERTIES.stage.events).toEqual([
    'asof',
    'segnavia-controller',
    'segnavia-fit',
    'segnavia-frame-mount',
    'segnavia-frame-release',
    'preflight',
    'fontfailure',
    'error',
    'refusalchange',
    'segnavia-link-follow',
  ])
  for (const property of ['anchors', 'asOf', 'moment'] as const) expect(ELEMENT_PROPERTIES.thumbnail.properties).toContain(property)
  expect(ELEMENT_PROPERTIES.thumbnail.events).toEqual(['asof', 'segnavia-thumbnail-error'])
  for (const property of ['anchors', 'asOf', 'moment'] as const) expect(ELEMENT_PROPERTIES.player.properties).toContain(property)
})
